package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.dto.AuthResponse;
import com.bodegakelly.sistema_local.dto.CambiarPasswordRequest;
import com.bodegakelly.sistema_local.dto.LoginRequest;
import com.bodegakelly.sistema_local.dto.RegisterRequest;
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

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody RegisterRequest request) {
        String usernameLimpio = request.getUsername().trim();

        if (usuarioRepository.findByUsernameOrEmail(usernameLimpio, usernameLimpio).isPresent()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Ese nombre de usuario ya existe"));
        }

        String emailLimpio = (request.getEmail() != null && !request.getEmail().isBlank())
                ? request.getEmail().trim()
                : null;

        if (emailLimpio != null && usuarioRepository.findByUsernameOrEmail(emailLimpio, emailLimpio).isPresent()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Ese correo ya está registrado"));
        }

        String rolNormalizado = (request.getRol() == null || request.getRol().isBlank())
                ? "VISOR"
                : request.getRol().trim().toUpperCase();

        if (!rolNormalizado.equals("ADMIN") && !rolNormalizado.equals("VISOR")) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Rol no válido. Use ADMIN o VISOR"));
        }

        String nombreFinal = (request.getNombreCompleto() != null && !request.getNombreCompleto().isBlank())
                ? request.getNombreCompleto().trim()
                : usernameLimpio;

        Usuario nuevoUsuario = new Usuario();
        nuevoUsuario.setUsername(usernameLimpio);
        nuevoUsuario.setEmail(emailLimpio);
        nuevoUsuario.setPassword(passwordEncoder.encode(request.getPassword()));
        nuevoUsuario.setNombreCompleto(nombreFinal);
        nuevoUsuario.setRol(rolNormalizado);
        nuevoUsuario.setActivo(true);

        usuarioRepository.save(nuevoUsuario);

        return ResponseEntity.status(HttpStatus.CREATED).body(
                Map.of(
                        "message", "Usuario creado correctamente",
                        "username", nuevoUsuario.getUsername(),
                        "rol", nuevoUsuario.getRol()
                )
        );
    }

    @GetMapping("/usuarios")
    public ResponseEntity<?> listarUsuarios() {
        var lista = usuarioRepository.findAll().stream()
                .map(u -> Map.of(
                        "id", u.getId(),
                        "username", u.getUsername(),
                        "email", u.getEmail() != null ? u.getEmail() : "",
                        "nombreCompleto", u.getNombreCompleto(),
                        "rol", u.getRol(),
                        "activo", Boolean.TRUE.equals(u.getActivo())
                ))
                .toList();

        return ResponseEntity.ok(lista);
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