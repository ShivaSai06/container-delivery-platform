package io.github.shivasai06.delivery;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.availability.AvailabilityChangeEvent;
import org.springframework.boot.availability.LivenessState;
import org.springframework.boot.availability.ReadinessState;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.core.env.Environment;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "app.commit=0123456789abcdef0123456789abcdef01234567")
class ApiIntegrationTest {

    private static final String SHOWCASE = "https://projects.ju25.uk";

    private final HttpClient client = HttpClient.newHttpClient();

    @Autowired
    Environment environment;

    @Autowired
    ApplicationContext context;

    @AfterEach
    void restoreAvailability() {
        AvailabilityChangeEvent.publish(context, ReadinessState.ACCEPTING_TRAFFIC);
        AvailabilityChangeEvent.publish(context, LivenessState.CORRECT);
    }

    @Test
    void healthReportsUp() throws Exception {
        var response = get("/health");

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).isEqualTo("{\"status\":\"UP\"}");
    }

    @Test
    void healthFailsWhenTheApplicationIsBroken() throws Exception {
        AvailabilityChangeEvent.publish(context, LivenessState.BROKEN);

        var response = get("/health");

        assertThat(response.statusCode()).isEqualTo(503);
        assertThat(response.body()).isEqualTo("{\"status\":\"DOWN\"}");
    }

    @Test
    void readyFollowsTheReadinessState() throws Exception {
        assertThat(get("/ready").statusCode()).isEqualTo(200);

        AvailabilityChangeEvent.publish(context, ReadinessState.REFUSING_TRAFFIC);

        assertThat(get("/ready").statusCode()).isEqualTo(503);
        assertThat(get("/health").statusCode()).isEqualTo(200);
    }

    @Test
    void infoReportsTheBuiltVersionAndCommit() throws Exception {
        var response = get("/api/info");

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body())
                .contains("\"name\":\"delivery-service\"")
                .contains("\"version\":\"1.2.1\"")
                .contains("\"runtime\":\"Java " + Runtime.version().feature())
                .contains("\"commit\":\"0123456789abcdef0123456789abcdef01234567\"")
                .contains("\"startedAt\":\"");
    }

    @Test
    void rootPointsToTheEndpoints() throws Exception {
        var response = get("/");

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).contains("/health", "/ready", "/api/info");
    }

    @Test
    void unknownPathsAreNotFoundWithoutInternalDetails() throws Exception {
        var response = get("/does-not-exist");

        assertThat(response.statusCode()).isEqualTo(404);
        assertThat(response.body()).doesNotContain("Exception", "trace", "org.springframework");
    }

    @Test
    void onlyReadsAreAllowed() throws Exception {
        var request = HttpRequest.newBuilder(uri("/api/info"))
                .POST(HttpRequest.BodyPublishers.ofString("{}"))
                .build();

        assertThat(client.send(request, HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(405);
    }

    @Test
    void responsesCarrySecurityHeaders() throws Exception {
        var headers = get("/api/info").headers();

        assertThat(headers.firstValue("x-content-type-options")).hasValue("nosniff");
        assertThat(headers.firstValue("x-frame-options")).hasValue("DENY");
        assertThat(headers.firstValue("cache-control")).hasValue("no-store");
        assertThat(headers.firstValue("content-security-policy")).hasValue("default-src 'none'; frame-ancestors 'none'");
        assertThat(headers.firstValue("strict-transport-security")).hasValue("max-age=31536000");
        assertThat(headers.firstValue("server")).isEmpty();
    }

    @Test
    void onlyTheShowcaseSiteMayReadFromABrowser() throws Exception {
        assertThat(getFrom("/api/info", SHOWCASE).headers().firstValue("access-control-allow-origin"))
                .hasValue(SHOWCASE);

        var other = getFrom("/api/info", "https://example.org");

        assertThat(other.statusCode()).isEqualTo(403);
        assertThat(other.headers().firstValue("access-control-allow-origin")).isEmpty();
    }

    @Test
    void browsersAskingForTheRootGetTheInterface() throws Exception {
        var request = HttpRequest.newBuilder(uri("/")).header("Accept", "text/html,application/xhtml+xml").build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("content-type")).hasValueSatisfying(v -> assertThat(v).startsWith("text/html"));
        assertThat(response.body()).contains("control-plane-test-marker");
        assertThat(response.headers().firstValue("content-security-policy")).hasValue(WebConfig.PAGE_POLICY);
    }

    @Test
    void scriptsAskingForTheRootStillGetJson() throws Exception {
        var request = HttpRequest.newBuilder(uri("/")).header("Accept", "application/json").build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).contains("\"service\":\"delivery-service\"", "/api/info");
    }

    @Test
    void runtimeReportsTheProcessWithoutAccountDetails() throws Exception {
        get("/api/info");
        var response = get("/api/runtime");

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body())
                .contains("\"environment\":\"local\"", "\"task\":null", "\"architecture\":", "\"requests\":")
                .doesNotContain("arn:", "AWS_", "SECRET");
        assertThat(response.headers().firstValue("content-security-policy")).hasValue(WebConfig.API_POLICY);
    }

    @Test
    void runtimeIsReadOnly() throws Exception {
        var request = HttpRequest.newBuilder(uri("/api/runtime")).POST(HttpRequest.BodyPublishers.noBody()).build();

        assertThat(client.send(request, HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(405);
    }

    @Test
    void hashedAssetsAreCachedAndEverythingElseIsNot() throws Exception {
        var asset = get("/assets/test.css");

        assertThat(asset.statusCode()).isEqualTo(200);
        assertThat(asset.headers().firstValue("cache-control")).hasValue("public, max-age=31536000, immutable");
        assertThat(get("/health").headers().firstValue("cache-control")).hasValue("no-store");
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + environment.getProperty("local.server.port") + path);
    }

    private HttpResponse<String> get(String path) throws IOException, InterruptedException {
        return client.send(HttpRequest.newBuilder(uri(path)).build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> getFrom(String path, String origin) throws IOException, InterruptedException {
        var request = HttpRequest.newBuilder(uri(path)).header("Origin", origin).build();
        return client.send(request, HttpResponse.BodyHandlers.ofString());
    }
}
