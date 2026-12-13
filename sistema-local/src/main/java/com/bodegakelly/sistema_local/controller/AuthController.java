package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.dto.AuthResponse;
import com.bodegakelly.sistema_local.dto.CambiarPasswordRequest;
import com.bodegakelly.sistema_local.dto.LoginRequest;
import com.bodegakelly.sistema_local.model.Usuario;
import com.bodegakelly.sistema_local.repository.UsuarioRepository;
import com.bodegakelly.sistema_local.security.JwtService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final UsuarioRepository usuarioRepository;
    private final JwtService jwtService;
    private final PasswordEncoder passwordEncoder;

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest request) {
        String identificador = request.getUsername().trim();

        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(
                            identificador,
                            request.getPassword()
                    )
            );
        } catch (BadCredentialsException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Usuario o contraseña incorrectos"));
        }

        Usuario usuario = usuarioRepository.findByUsernameOrEmail(identificador, identificador)
                .orElseThrow();

        String token = jwtService.generarToken(usuario);

        return ResponseEntity.ok(
                AuthResponse.builder()
                        .token(token)
                        .username(usuario.getUsername())
                        .email(usuario.getEmail())
                        .nombreCompleto(usuario.getNombreCompleto())
                        .rol(usuario.getRol())
                        .build()
        );
    }

    @PutMapping("/cambiar-password")
    public ResponseEntity<?> cambiarPassword(
            Authentication authentication,
            @Valid @RequestBody CambiarPasswordRequest request
    ) {
        if (authentication == null || authentication.getName() == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "No autenticado"));
        }

        String identificador = authentication.getName().trim();
        Usuario usuario = usuarioRepository.findByUsernameOrEmail(identificador, identificador)
                .orElseThrow();

        if (!passwordEncoder.matches(request.getPasswordActual(), usuario.getPassword())) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("message", "La contraseña actual es incorrecta"));
        }

        usuario.setPassword(passwordEncoder.encode(request.getPasswordNueva()));
        usuarioRepository.save(usuario);

        return ResponseEntity.ok(Map.of("message", "Contraseña actualizada correctamente"));
    }
}