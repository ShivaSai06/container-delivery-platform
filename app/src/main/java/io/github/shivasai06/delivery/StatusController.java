package io.github.shivasai06.delivery;

import java.util.List;
import java.util.Map;
import org.springframework.boot.availability.ApplicationAvailability;
import org.springframework.boot.availability.LivenessState;
import org.springframework.boot.availability.ReadinessState;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.ModelAndView;

/**
 * Health is "should this process be restarted"; ready is "should it receive traffic".
 * Neither response says anything about the internals.
 */
@RestController
class StatusController {

    private final ApplicationAvailability availability;

    StatusController(ApplicationAvailability availability) {
        this.availability = availability;
    }

    @GetMapping("/health")
    ResponseEntity<Map<String, String>> health() {
        return status(availability.getLivenessState() == LivenessState.CORRECT);
    }

    @GetMapping("/ready")
    ResponseEntity<Map<String, String>> ready() {
        return status(availability.getReadinessState() == ReadinessState.ACCEPTING_TRAFFIC);
    }

    /**
     * Browsers ask for HTML and get the operations interface. Every other client (curl,
     * scripts, monitors) keeps getting the original JSON index, so nothing that used it breaks.
     */
    @GetMapping("/")
    Object index(@RequestHeader(value = HttpHeaders.ACCEPT, required = false) String accept) {
        if (accept != null && accept.contains("text/html")) {
            return new ModelAndView("forward:/index.html");
        }
        return Map.of("service", "delivery-service",
                "endpoints", List.of("/health", "/ready", "/api/info", "/api/runtime"));
    }

    private static ResponseEntity<Map<String, String>> status(boolean up) {
        return ResponseEntity.status(up ? 200 : 503).body(Map.of("status", up ? "UP" : "DOWN"));
    }
}
