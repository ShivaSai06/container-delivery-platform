package io.github.shivasai06.delivery;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
class WebConfig implements WebMvcConfigurer {

    /** API responses never need to load anything. */
    static final String API_POLICY = "default-src 'none'; frame-ancestors 'none'";

    /** The operations interface loads its own scripts and styles and calls its own API, nothing else. */
    static final String PAGE_POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
            + "connect-src 'self'; font-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; "
            + "frame-ancestors 'none'";

    private static final Logger log = LoggerFactory.getLogger("http");

    private final String allowedOrigin;

    WebConfig(@Value("${app.allowed-origin}") String allowedOrigin) {
        this.allowedOrigin = allowedOrigin;
    }

    /** Lets the project showcase page read the two harmless endpoints from a browser. */
    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/health").allowedOrigins(allowedOrigin).allowedMethods("GET");
        registry.addMapping("/api/info").allowedOrigins(allowedOrigin).allowedMethods("GET");
    }

    static boolean isApi(String path) {
        return path.startsWith("/api/") || path.equals("/health") || path.equals("/ready");
    }

    @Bean
    OncePerRequestFilter headersAndAccessLog(RequestMetrics metrics) {
        return new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(
                    HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                    throws ServletException, IOException {
                String path = request.getRequestURI();
                response.setHeader("X-Content-Type-Options", "nosniff");
                response.setHeader("X-Frame-Options", "DENY");
                response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
                response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
                response.setHeader("Content-Security-Policy", isApi(path) ? API_POLICY : PAGE_POLICY);
                response.setHeader("Strict-Transport-Security", "max-age=31536000");
                // Built interface files carry a content hash in their name, so they never change.
                response.setHeader("Cache-Control",
                        path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-store");

                long started = System.nanoTime();
                try {
                    chain.doFilter(request, response);
                } finally {
                    long millis = (System.nanoTime() - started) / 1_000_000;
                    metrics.record(path, response.getStatus(), millis);
                    // Health checks arrive every few seconds and would drown everything else.
                    if (!path.equals("/health") && !path.equals("/ready")) {
                        log.info("{} {} {} {}ms", request.getMethod(), path, response.getStatus(), millis);
                    }
                }
            }
        };
    }
}
