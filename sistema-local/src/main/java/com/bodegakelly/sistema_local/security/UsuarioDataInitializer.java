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
        if (!usuarioRepository.existsByUsername("admin")) {
            usuarioRepository.save(Usuario.builder()
                    .username("admin")
                    .email("gustavorobles3014@gmail.com")
                    .password(passwordEncoder.encode("@dm1n"))
                    .nombreCompleto("Admin")
                    .rol("ADMIN")
                    .activo(true)
                    .build());
        }

        if (!usuarioRepository.existsByUsername("41189125")) {
            usuarioRepository.save(Usuario.builder()
                    .username("41189125")
                    .email("example@gmail.com")
                    .password(passwordEncoder.encode("Gustavo18"))
                    .nombreCompleto("Kelly")
                    .rol("VISOR")
                    .activo(true)
                    .build());
        }
    }
}