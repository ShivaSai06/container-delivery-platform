package io.github.shivasai06.delivery;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.springframework.boot.info.BuildProperties;

class InfoControllerTest {

    private static final Instant STARTED = Instant.parse("2026-01-02T03:04:05Z");

    private static BuildProperties build() {
        var properties = new Properties();
        properties.setProperty("name", "delivery-service");
        properties.setProperty("version", "9.8.7");
        return new BuildProperties(properties);
    }

    @Test
    void combinesBuildDetailsWithTheCommit() {
        var info = new InfoController(build(), "abc123", STARTED).info();

        assertThat(info).isEqualTo(new InfoController.Info(
                "delivery-service", "9.8.7", "abc123", "Java " + Runtime.version(), STARTED));
    }

    @Test
    void saysUnknownWhenNoCommitWasSupplied() {
        assertThat(new InfoController(build(), "  ", STARTED).info().commit()).isEqualTo("unknown");
    }
}
