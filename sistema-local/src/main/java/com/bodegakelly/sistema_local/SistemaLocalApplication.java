package com.bodegakelly.sistema_local;

import com.bodegakelly.sistema_local.security.JwtProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties(JwtProperties.class)
public class SistemaLocalApplication {

    public static void main(String[] args) {
        // "Hoy" es el día en Perú aunque el servidor esté en UTC.
        java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone("America/Lima"));
        SpringApplication.run(SistemaLocalApplication.class, args);
    }
}