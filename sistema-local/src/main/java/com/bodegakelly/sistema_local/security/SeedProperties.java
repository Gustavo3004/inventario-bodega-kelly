package com.bodegakelly.sistema_local.security;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "app.seed")
@Getter
@Setter
public class SeedProperties {

    private SeedUser superadmin = new SeedUser();
    private SeedUser kelly = new SeedUser();
    private boolean forzarResetSuperadmin = false;

    @Getter
    @Setter
    public static class SeedUser {
        private String username = "";
        private String email = "";
        private String password = "";
    }
}