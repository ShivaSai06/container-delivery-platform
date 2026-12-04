package io.github.shivasai06.delivery;

import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Counts what this one process has served since it started. It is not a replacement for
 * CloudWatch: it resets on every restart and sees one task only, and the interface says so.
 * Health and readiness probes are counted separately so they do not hide real traffic.
 */
@Component
class RequestMetrics {

    record Snapshot(
            Instant since,
            long requests,
            long status2xx,
            long status3xx,
            long status4xx,
            long status5xx,
            Long latencyP50Ms,
            Long latencyP95Ms,
            Long latencyMaxMs,
            int latencySamples,
            long healthProbes,
            long readyProbes,
            Instant lastReadyProbe) {}

    private static final int WINDOW = 512;

    private final Instant since;
    private final Clock clock;
    private final AtomicLong[] byClass = {new AtomicLong(), new AtomicLong(), new AtomicLong(), new AtomicLong()};
    private final AtomicLong requests = new AtomicLong();
    private final AtomicLong healthProbes = new AtomicLong();
    private final AtomicLong readyProbes = new AtomicLong();
    private final AtomicReference<Instant> lastReadyProbe = new AtomicReference<>();
    private final long[] latencies = new long[WINDOW];
    private long recorded;

    @Autowired
    RequestMetrics() {
        this(Clock.systemUTC());
    }

    RequestMetrics(Clock clock) {
        this.clock = clock;
        this.since = clock.instant();
    }

    void record(String path, int status, long millis) {
        if (path.equals("/health")) {
            healthProbes.incrementAndGet();
            return;
        }
        if (path.equals("/ready")) {
            readyProbes.incrementAndGet();
            lastReadyProbe.set(clock.instant());
            return;
        }
        requests.incrementAndGet();
        int index = status / 100 - 2;
        if (index >= 0 && index < byClass.length) {
            byClass[index].incrementAndGet();
        }
        synchronized (latencies) {
            latencies[(int) (recorded % WINDOW)] = millis;
            recorded++;
        }
    }

    Snapshot snapshot() {
        long[] window;
        synchronized (latencies) {
            window = Arrays.copyOf(latencies, (int) Math.min(recorded, WINDOW));
        }
        Arrays.sort(window);
        return new Snapshot(
                since,
                requests.get(),
                byClass[0].get(),
                byClass[1].get(),
                byClass[2].get(),
                byClass[3].get(),
                percentile(window, 50),
                percentile(window, 95),
                window.length == 0 ? null : window[window.length - 1],
                window.length,
                healthProbes.get(),
                readyProbes.get(),
                lastReadyProbe.get());
    }

    /** Nearest-rank percentile of a sorted array, or null when there is nothing to rank. */
    static Long percentile(long[] sorted, int percent) {
        if (sorted.length == 0) {
            return null;
        }
        int rank = (int) Math.ceil(percent / 100.0 * sorted.length);
        return sorted[Math.max(0, rank - 1)];
    }
}
