package io.github.shivasai06.delivery;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/** The metadata endpoint returns ARNs that contain the account ID; none of it may leak. */
class TaskMetadataTest {

    // Shaped like the ECS task metadata v4 responses. 123456789012 is a documentation placeholder.
    private static final String TASK = """
            {"Cluster":"arn:aws:ecs:ap-south-2:123456789012:cluster/container-delivery-platform",
             "TaskARN":"arn:aws:ecs:ap-south-2:123456789012:task/container-delivery-platform/0f1e2d3c4b5a69788796a5b4c3d2e1f0",
             "Family":"container-delivery-platform","Revision":"5","KnownStatus":"RUNNING",
             "Limits":{"CPU":0.25,"Memory":512},"AvailabilityZone":"ap-south-2b","LaunchType":"FARGATE"}
            """;
    private static final String CONTAINER = """
            {"Name":"app","DockerId":"abc",
             "Image":"123456789012.dkr.ecr.ap-south-2.amazonaws.com/container-delivery-platform@sha256:81530c310c58a71801e813bbf89578cdf1f9187d4a04ca81c04e44941e170eb1",
             "ImageID":"sha256:81530c310c58a71801e813bbf89578cdf1f9187d4a04ca81c04e44941e170eb1",
             "Health":{"status":"HEALTHY"},"StartedAt":"2026-12-04T07:23:01.5Z"}
            """;
    private static final String STATS = """
            {"memory_stats":{"usage":115343360,"limit":536870912}}
            """;

    private final TaskMetadata metadata = new TaskMetadata("http://metadata.invalid", JsonMapper.builder().build());

    @Test
    void keepsOnlyPublishableValues() {
        var task = metadata.parse(TASK, CONTAINER, STATS);

        assertThat(task.cluster()).isEqualTo("container-delivery-platform");
        assertThat(task.taskId()).isEqualTo("0f1e2d3c4b5a69788796a5b4c3d2e1f0");
        assertThat(task.family()).isEqualTo("container-delivery-platform");
        assertThat(task.revision()).isEqualTo("5");
        assertThat(task.availabilityZone()).isEqualTo("ap-south-2b");
        assertThat(task.region()).isEqualTo("ap-south-2");
        assertThat(task.cpuVcpu()).isEqualTo(0.25);
        assertThat(task.memoryMiB()).isEqualTo(512);
        assertThat(task.imageRepository()).isEqualTo("container-delivery-platform");
        assertThat(task.imageDigest()).startsWith("sha256:81530c31");
        assertThat(task.containerHealth()).isEqualTo("HEALTHY");
        assertThat(task.containerStartedAt()).isEqualTo(Instant.parse("2026-12-04T07:23:01.5Z"));
        assertThat(task.memoryUsedBytes()).isEqualTo(115343360L);
        assertThat(task.memoryLimitBytes()).isEqualTo(536870912L);
        assertThat(task.toString()).doesNotContain("123456789012", "arn:");
    }

    @Test
    void anUnlimitedContainerReportsTheTaskMemoryAsItsLimit() {
        // On Fargate the container has no limit of its own (stats report 2^63 rounded to a page);
        // the task size is what the kernel enforces.
        var unlimited = """
                {"memory_stats":{"usage":144474112,"limit":9223372036854771712}}
                """;

        var task = metadata.parse(TASK, CONTAINER, unlimited);

        assertThat(task.memoryUsedBytes()).isEqualTo(144474112L);
        assertThat(task.memoryLimitBytes()).isEqualTo(512L * 1024 * 1024);
    }

    @Test
    void toleratesMissingStatsAndFields() {
        var task = metadata.parse("{}", "{}", null);

        assertThat(task.cluster()).isNull();
        assertThat(task.imageDigest()).isNull();
        assertThat(task.memoryUsedBytes()).isNull();
    }

    @Test
    void refusesAnythingThatLooksLikeAnAccount() {
        assertThat(TaskMetadata.safe("arn:aws:iam::123456789012:role/x")).isNull();
        assertThat(TaskMetadata.safe("prefix-123456789012")).isNull();
        assertThat(TaskMetadata.safe("container-delivery-platform")).isEqualTo("container-delivery-platform");
    }

    @Test
    void outsideEcsThereIsNothingToRead() {
        var local = new TaskMetadata("", JsonMapper.builder().build());

        assertThat(local.onEcs()).isFalse();
        assertThat(local.read()).isEmpty();
    }

    @Test
    void anUnreachableEndpointIsReportedAsUnknown() {
        var unreachable = new TaskMetadata("http://127.0.0.1:9", JsonMapper.builder().build());

        assertThat(unreachable.read()).isEmpty();
    }

    @Test
    void repositoryNamesComeFromImageReferences() {
        assertThat(TaskMetadata.repository("host/name@sha256:abc")).isEqualTo("name");
        assertThat(TaskMetadata.repository("host/team/name:tag")).isEqualTo("team/name");
        assertThat(TaskMetadata.repository("name")).isEqualTo("name");
    }
}
