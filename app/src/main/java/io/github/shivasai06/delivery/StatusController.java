package io.github.shivasai06.delivery;

import java.util.List;
import java.util.Map;
import org.springframework.boot.availability.ApplicationAvailability;
import org.springframework.boot.availability.LivenessState;
import org.springframework.boot.availability.ReadinessState;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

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

    @GetMapping("/")
    Map<String, Object> index() {
        return Map.of("service", "delivery-service", "endpoints", List.of("/health", "/ready", "/api/info"));
    }

    private static ResponseEntity<Map<String, String>> status(boolean up) {
        return ResponseEntity.status(up ? 200 : 503).body(Map.of("status", up ? "UP" : "DOWN"));
    }
}
