package io.github.shivasai06.delivery;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class RequestMetricsTest {

    private static final Instant NOW = Instant.parse("2026-12-04T12:00:00Z");

    private final RequestMetrics metrics = new RequestMetrics(Clock.fixed(NOW, ZoneOffset.UTC));

    @Test
    void startsEmptyWithoutInventingLatency() {
        var snapshot = metrics.snapshot();

        assertThat(snapshot.requests()).isZero();
        assertThat(snapshot.latencyP95Ms()).isNull();
        assertThat(snapshot.since()).isEqualTo(NOW);
    }

    @Test
    void countsStatusClassesAndKeepsProbesApart() {
        metrics.record("/api/info", 200, 5);
        metrics.record("/missing", 404, 2);
        metrics.record("/api/info", 503, 9);
        metrics.record("/health", 200, 1);
        metrics.record("/ready", 200, 1);
        metrics.record("/ready", 200, 1);

        var snapshot = metrics.snapshot();

        assertThat(snapshot.requests()).isEqualTo(3);
        assertThat(snapshot.status2xx()).isEqualTo(1);
        assertThat(snapshot.status4xx()).isEqualTo(1);
        assertThat(snapshot.status5xx()).isEqualTo(1);
        assertThat(snapshot.healthProbes()).isEqualTo(1);
        assertThat(snapshot.readyProbes()).isEqualTo(2);
        assertThat(snapshot.lastReadyProbe()).isEqualTo(NOW);
    }

    @Test
    void percentilesUseNearestRank() {
        for (int ms = 1; ms <= 100; ms++) {
            metrics.record("/api/info", 200, ms);
        }

        var snapshot = metrics.snapshot();

        assertThat(snapshot.latencyP50Ms()).isEqualTo(50);
        assertThat(snapshot.latencyP95Ms()).isEqualTo(95);
        assertThat(snapshot.latencyMaxMs()).isEqualTo(100);
    }

    @Test
    void latencyWindowIsBounded() {
        for (int i = 0; i < 2000; i++) {
            metrics.record("/api/info", 200, 1);
        }

        assertThat(metrics.snapshot().latencySamples()).isEqualTo(512);
        assertThat(metrics.snapshot().requests()).isEqualTo(2000);
    }
}
