package com.bodegakelly.sistema_local.security;

import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Frena el adivinado de contraseñas: tras varios fallos se bloquea un rato (en memoria). */
@Service
public class LoginAttemptService {

    private static final int MAX_POR_CUENTA = 5;
    private static final int MAX_POR_IP = 20;
    private static final Duration VENTANA = Duration.ofMinutes(5);

    private record Intentos(int fallos, Instant ultimo) {
    }

    private final Map<String, Intentos> intentos = new ConcurrentHashMap<>();

    public boolean bloqueado(String cuenta, String ip) {
        return superado(claveCuenta(cuenta, ip), MAX_POR_CUENTA) || superado("ip|" + ip, MAX_POR_IP);
    }

    public void registrarFallo(String cuenta, String ip) {
        if (intentos.size() > 10_000) {
            intentos.values().removeIf(this::vencido);
        }
        sumar(claveCuenta(cuenta, ip));
        sumar("ip|" + ip);
    }

    public void limpiar(String cuenta, String ip) {
        intentos.remove(claveCuenta(cuenta, ip));
    }

    private String claveCuenta(String cuenta, String ip) {
        return "u|" + cuenta.toLowerCase() + "|" + ip;
    }

    private void sumar(String clave) {
        intentos.merge(clave, new Intentos(1, Instant.now()),
                (viejo, nuevo) -> vencido(viejo) ? nuevo : new Intentos(viejo.fallos() + 1, nuevo.ultimo()));
    }

    private boolean superado(String clave, int maximo) {
        Intentos i = intentos.get(clave);
        return i != null && !vencido(i) && i.fallos() >= maximo;
    }

    private boolean vencido(Intentos i) {
        return i.ultimo().plus(VENTANA).isBefore(Instant.now());
    }
}
