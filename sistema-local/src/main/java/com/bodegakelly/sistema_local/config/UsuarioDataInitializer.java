package com.bodegakelly.sistema_local.config;

import com.bodegakelly.sistema_local.model.Usuario;
import com.bodegakelly.sistema_local.repository.UsuarioRepository;
import com.bodegakelly.sistema_local.security.SeedProperties;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class UsuarioDataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(UsuarioDataInitializer.class);

    private final UsuarioRepository usuarioRepository;
    private final PasswordEncoder passwordEncoder;
    private final SeedProperties seedProperties;

    @Override
    public void run(String... args) {
        String superadminUser = valorSeguro(seedProperties.getSuperadmin().getUsername(), "superadmin");
        String superadminEmail = valorSeguro(seedProperties.getSuperadmin().getEmail(), "");
        String superadminPass = valorSeguro(seedProperties.getSuperadmin().getPassword(), "");

        if (!superadminPass.isBlank()) {
            usuarioRepository.findByUsernameOrEmail(superadminUser, superadminUser).ifPresentOrElse(
                    existente -> {
                        boolean cambios = false;
                        if (!"SUPERADMIN".equalsIgnoreCase(existente.getRol())) {
                            existente.setRol("SUPERADMIN");
                            cambios = true;
                        }
                        // Plan B si se pierde el acceso: con app.seed.forzar-reset-superadmin=true
                        // (una sola vez, luego se quita) se restablece la contraseña del SUPERADMIN
                        // a la de app.seed.superadmin.password, sin tocar la base de datos a mano.
                        if (seedProperties.isForzarResetSuperadmin()) {
                            existente.setPassword(passwordEncoder.encode(superadminPass));
                            cambios = true;
                            log.warn("Contraseña del SUPERADMIN restablecida por app.seed.forzar-reset-superadmin. Quita esa propiedad ahora.");
                        }
                        if (cambios) {
                            usuarioRepository.save(existente);
                        }
                    },
                    () -> usuarioRepository.save(Usuario.builder()
                            .username(superadminUser)
                            .email(superadminEmail)
                            .password(passwordEncoder.encode(superadminPass))
                            .nombreCompleto("Superadmin")
                            .rol("SUPERADMIN")
                            .activo(true)
                            .build())
            );
        }

        String kellyUser = valorSeguro(seedProperties.getKelly().getUsername(), "kelly");
        String kellyEmail = valorSeguro(seedProperties.getKelly().getEmail(), "");
        String kellyPass = valorSeguro(seedProperties.getKelly().getPassword(), "");

        if (!kellyPass.isBlank() && !usuarioRepository.existsByUsername(kellyUser)) {
            usuarioRepository.save(Usuario.builder()
                    .username(kellyUser)
                    .email(kellyEmail)
                    .password(passwordEncoder.encode(kellyPass))
                    .nombreCompleto("Kelly Robles")
                    .rol("ADMIN")
                    .activo(true)
                    .build());
        }
    }

    private String valorSeguro(String valor, String porDefecto) {
        return valor == null ? porDefecto : valor.trim();
    }
}