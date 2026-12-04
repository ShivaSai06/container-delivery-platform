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

    @Bean
    OncePerRequestFilter headersAndAccessLog() {
        return new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(
                    HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                    throws ServletException, IOException {
                response.setHeader("X-Content-Type-Options", "nosniff");
                response.setHeader("X-Frame-Options", "DENY");
                response.setHeader("Cache-Control", "no-store");
                response.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
                response.setHeader("Strict-Transport-Security", "max-age=31536000");

                long started = System.nanoTime();
                try {
                    chain.doFilter(request, response);
                } finally {
                    String path = request.getRequestURI();
                    // Health checks arrive every few seconds and would drown everything else.
                    if (!path.equals("/health") && !path.equals("/ready")) {
                        log.info("{} {} {} {}ms", request.getMethod(), path, response.getStatus(),
                                (System.nanoTime() - started) / 1_000_000);
                    }
                }
            }
        };
    }
}
