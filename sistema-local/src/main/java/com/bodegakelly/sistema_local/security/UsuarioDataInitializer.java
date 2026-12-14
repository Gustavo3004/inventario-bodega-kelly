package com.bodegakelly.sistema_local.security;

import com.bodegakelly.sistema_local.model.Usuario;
import com.bodegakelly.sistema_local.repository.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class UsuarioDataInitializer implements CommandLineRunner {

    private final UsuarioRepository usuarioRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(String... args) {
        usuarioRepository.findByUsernameOrEmail("superadmin", "superadmin").ifPresentOrElse(
                existente -> {
                    if (!"SUPERADMIN".equalsIgnoreCase(existente.getRol())) {
                        existente.setRol("SUPERADMIN");
                        usuarioRepository.save(existente);
                    }
                },
                () -> usuarioRepository.save(Usuario.builder()
                        .username("superadmin")
                        .email("gustavorobles3014@gmail.com")
                        .password(passwordEncoder.encode("@dm1n"))
                        .nombreCompleto("Superadmin")
                        .rol("SUPERADMIN")
                        .activo(true)
                        .build())
        );

        if (!usuarioRepository.existsByUsername("kelly")) {
            usuarioRepository.save(Usuario.builder()
                    .username("kelly")
                    .email("jesuskelly136@gmail.com")
                    .password(passwordEncoder.encode("Gustavo18"))
                    .nombreCompleto("Kelly Robles")
                    .rol("ADMIN")
                    .activo(true)
                    .build());
        }
    }
}