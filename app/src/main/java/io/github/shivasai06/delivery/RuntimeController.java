package io.github.shivasai06.delivery;

import java.lang.management.ManagementFactory;
import java.lang.management.MemoryUsage;
import java.time.Clock;
import java.time.Instant;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Everything the operations interface shows about the running task, read at request time.
 * Read-only and safe to publish: no ARNs, no account ID, no environment variables.
 */
@RestController
class RuntimeController {

    record Jvm(String version, String architecture, int processors, long heapUsedBytes, long heapMaxBytes, int threads, long uptimeSeconds) {}

    record Runtime(
            Instant readAt,
            String environment,
            TaskMetadata.Task task,
            Jvm jvm,
            RequestMetrics.Snapshot requests) {}

    private final TaskMetadata metadata;
    private final RequestMetrics metrics;
    private final Clock clock;

    @Autowired
    RuntimeController(TaskMetadata metadata, RequestMetrics metrics) {
        this(metadata, metrics, Clock.systemUTC());
    }

    RuntimeController(TaskMetadata metadata, RequestMetrics metrics, Clock clock) {
        this.metadata = metadata;
        this.metrics = metrics;
        this.clock = clock;
    }

    @GetMapping("/api/runtime")
    Runtime runtime() {
        MemoryUsage heap = ManagementFactory.getMemoryMXBean().getHeapMemoryUsage();
        var jvm = new Jvm(
                java.lang.Runtime.version().toString(),
                System.getProperty("os.arch"),
                java.lang.Runtime.getRuntime().availableProcessors(),
                heap.getUsed(),
                heap.getMax(),
                ManagementFactory.getThreadMXBean().getThreadCount(),
                ManagementFactory.getRuntimeMXBean().getUptime() / 1000);
        return new Runtime(
                clock.instant(),
                metadata.onEcs() ? "aws-ecs-fargate" : "local",
                metadata.read().orElse(null),
                jvm,
                metrics.snapshot());
    }
}
