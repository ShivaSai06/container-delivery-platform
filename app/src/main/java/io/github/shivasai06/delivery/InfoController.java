package io.github.shivasai06.delivery;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.info.BuildProperties;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Says exactly which build is running, so a deployment can be proved rather than assumed. */
@RestController
class InfoController {

    record Info(String name, String version, String commit, String runtime, Instant startedAt) {}

    private final Info info;

    @Autowired
    InfoController(BuildProperties build, @Value("${app.commit:}") String commit) {
        this(build, commit, Instant.now().truncatedTo(ChronoUnit.SECONDS));
    }

    InfoController(BuildProperties build, String commit, Instant startedAt) {
        this.info = new Info(
                build.getName(),
                build.getVersion(),
                commit.isBlank() ? "unknown" : commit,
                "Java " + Runtime.version(),
                startedAt);
    }

    @GetMapping("/api/info")
    Info info() {
        return info;
    }
}
