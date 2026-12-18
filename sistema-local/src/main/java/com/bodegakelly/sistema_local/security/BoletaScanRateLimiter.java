package com.bodegakelly.sistema_local.security;

import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;


@Service
public class BoletaScanRateLimiter {

    private static final int MAX_POR_VENTANA = 20;
    private static final Duration VENTANA = Duration.ofMinutes(10);

    private record Contador(AtomicInteger usos, Instant inicio) {
    }

    private final Map<String, Contador> contadores = new ConcurrentHashMap<>();

    public boolean permitido(String usuario) {
        if (contadores.size() > 5_000) {
            contadores.values().removeIf(c -> vencido(c.inicio()));
        }
        Contador c = contadores.compute(usuario, (k, actual) -> {
            if (actual == null || vencido(actual.inicio())) {
                return new Contador(new AtomicInteger(1), Instant.now());
            }
            actual.usos().incrementAndGet();
            return actual;
        });
        return c.usos().get() <= MAX_POR_VENTANA;
    }

    private boolean vencido(Instant inicio) {
        return inicio.plus(VENTANA).isBefore(Instant.now());
    }
}
