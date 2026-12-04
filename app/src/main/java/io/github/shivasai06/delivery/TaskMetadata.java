package io.github.shivasai06.delivery;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Reads the ECS task metadata endpoint (version 4) that Fargate gives every container.
 * It needs no IAM permission. Everything returned is reduced to values that are safe to
 * publish: names and short IDs instead of ARNs, and never an account ID.
 */
@Component
class TaskMetadata {

    /** What the public interface may know about the running task. Null means unknown. */
    record Task(
            String cluster,
            String taskId,
            String family,
            String revision,
            String availabilityZone,
            String region,
            String launchType,
            Double cpuVcpu,
            Integer memoryMiB,
            String taskStatus,
            String imageRepository,
            String imageDigest,
            String containerHealth,
            Instant containerStartedAt,
            Long memoryUsedBytes,
            Long memoryLimitBytes) {}

    private static final Pattern ACCOUNT_ID = Pattern.compile("(?<!\\d)\\d{12}(?!\\d)");
    private static final Pattern DIGEST = Pattern.compile("sha256:[0-9a-f]{64}");
    private static final Duration CACHE_FOR = Duration.ofSeconds(10);

    private final String endpoint;
    private final JsonMapper json;
    private final Clock clock;
    private final HttpClient client =
            HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(1)).build();

    private volatile Optional<Task> cached = Optional.empty();
    private volatile Instant cachedAt = Instant.EPOCH;

    @Autowired
    TaskMetadata(@Value("${ECS_CONTAINER_METADATA_URI_V4:}") String endpoint, JsonMapper json) {
        this(endpoint, json, Clock.systemUTC());
    }

    TaskMetadata(String endpoint, JsonMapper json, Clock clock) {
        this.endpoint = endpoint == null ? "" : endpoint.strip();
        this.json = json;
        this.clock = clock;
    }

    boolean onEcs() {
        return !endpoint.isEmpty();
    }

    /** The latest reading, at most ten seconds old, or empty outside ECS or on error. */
    Optional<Task> read() {
        if (!onEcs()) {
            return Optional.empty();
        }
        Instant now = clock.instant();
        if (Duration.between(cachedAt, now).compareTo(CACHE_FOR) < 0) {
            return cached;
        }
        Optional<Task> fresh;
        try {
            fresh = Optional.of(parse(get("/task"), get(""), getOrNull("/stats")));
        } catch (Exception e) {
            fresh = Optional.empty();
        }
        cached = fresh;
        cachedAt = now;
        return fresh;
    }

    Task parse(String taskBody, String containerBody, String statsBody) {
        JsonNode task = json.readTree(taskBody);
        JsonNode container = json.readTree(containerBody);
        JsonNode stats = statsBody == null ? null : json.readTree(statsBody);

        String zone = safe(text(task, "AvailabilityZone"));
        String image = text(container, "Image");
        String digest = text(container, "ImageID");
        JsonNode limits = task.path("Limits");
        JsonNode memory = stats == null ? null : stats.path("memory_stats");

        return new Task(
                safe(afterLast(text(task, "Cluster"), '/')),
                safe(afterLast(text(task, "TaskARN"), '/')),
                safe(text(task, "Family")),
                safe(text(task, "Revision")),
                zone,
                zone == null ? null : zone.replaceAll("[a-z]$", ""),
                safe(text(task, "LaunchType")),
                limits.path("CPU").isNumber() ? limits.path("CPU").asDouble() : null,
                limits.path("Memory").isNumber() ? limits.path("Memory").asInt() : null,
                safe(text(task, "KnownStatus")),
                safe(repository(image)),
                digest != null && DIGEST.matcher(digest).matches() ? digest : null,
                safe(text(container.path("Health"), "status")),
                instant(text(container, "StartedAt")),
                memory != null && memory.path("usage").isNumber() ? memory.path("usage").asLong() : null,
                effectiveLimit(memory, limits));
    }

    /**
     * The limit that applies to the container: its own, or the task size when that is smaller. On Fargate a
     * container without its own limit reports an effectively infinite one.
     */
    private static Long effectiveLimit(JsonNode memory, JsonNode limits) {
        Long container = memory != null && memory.path("limit").isNumber() ? memory.path("limit").asLong() : null;
        Long task = limits.path("Memory").isNumber() ? limits.path("Memory").asLong() * 1024 * 1024 : null;
        if (container == null) {
            return task;
        }
        return task == null ? container : Math.min(container, task);
    }

    /** "123.dkr.ecr.region.amazonaws.com/name@sha256:..." becomes "name". */
    static String repository(String image) {
        if (image == null) {
            return null;
        }
        String path = image.contains("/") ? image.substring(image.indexOf('/') + 1) : image;
        int cut = path.indexOf('@');
        if (cut < 0) {
            cut = path.lastIndexOf(':');
        }
        return cut < 0 ? path : path.substring(0, cut);
    }

    /** Drops any value that could identify the account. */
    static String safe(String value) {
        if (value == null || value.isBlank() || value.contains("arn:") || ACCOUNT_ID.matcher(value).find()) {
            return null;
        }
        return value;
    }

    private static String afterLast(String value, char separator) {
        return value == null ? null : value.substring(value.lastIndexOf(separator) + 1);
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.path(field);
        return value.isString() || value.isNumber() ? value.asString() : null;
    }

    private static Instant instant(String value) {
        try {
            return value == null ? null : Instant.parse(value);
        } catch (RuntimeException e) {
            return null;
        }
    }

    private String getOrNull(String path) {
        try {
            return get(path);
        } catch (Exception e) {
            return null;
        }
    }

    private String get(String path) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create(endpoint + path))
                .timeout(Duration.ofSeconds(2))
                .GET()
                .build();
        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) {
            throw new IllegalStateException("metadata endpoint answered " + response.statusCode());
        }
        return response.body();
    }
}
