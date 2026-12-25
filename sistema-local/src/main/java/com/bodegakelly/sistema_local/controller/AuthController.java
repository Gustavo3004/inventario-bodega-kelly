package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.dto.AuthResponse;
import com.bodegakelly.sistema_local.dto.CambiarEstadoRequest;
import com.bodegakelly.sistema_local.dto.CambiarPasswordRequest;
import com.bodegakelly.sistema_local.dto.CambiarRolRequest;
import com.bodegakelly.sistema_local.dto.LoginRequest;
import com.bodegakelly.sistema_local.dto.RegisterRequest;
import com.bodegakelly.sistema_local.dto.RestablecerPasswordRequest;
import com.bodegakelly.sistema_local.model.Usuario;
import com.bodegakelly.sistema_local.repository.UsuarioRepository;
import com.bodegakelly.sistema_local.security.JwtService;
import com.bodegakelly.sistema_local.security.LoginAttemptService;
import jakarta.servlet.http.HttpServletRequest;
import com.bodegakelly.sistema_local.service.SseService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final UsuarioRepository usuarioRepository;
    private final JwtService jwtService;
    private final PasswordEncoder passwordEncoder;
    private final SseService sseService;
    private final LoginAttemptService loginAttempts;
    private final com.bodegakelly.sistema_local.service.AuditoriaService auditoriaService;

    private Usuario obtenerSolicitante(Authentication authentication) {
        if (authentication == null || authentication.getName() == null) {
            return null;
        }
        String identificador = authentication.getName().trim();
        return usuarioRepository.findByUsernameOrEmail(identificador, identificador).orElse(null);
    }

    private boolean demasiadoLarga(String password) {
        return password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72;
    }

    private String normalizarRol(String rol) {
        return rol == null ? "" : rol.trim().toUpperCase();
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        String identificador = request.getUsername().trim();
        String ip = http.getRemoteAddr();

        if (loginAttempts.bloqueado(identificador, ip)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("message", "Demasiados intentos fallidos. Espera 5 minutos e inténtalo otra vez."));
        }

        Usuario usuario = usuarioRepository.findByUsernameOrEmail(identificador, identificador)
                .orElse(null);

        // Solo se avisa que la cuenta está inactiva a quien sabe la contraseña.
        if (usuario != null && Boolean.FALSE.equals(usuario.getActivo())
                && passwordEncoder.matches(request.getPassword(), usuario.getPassword())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "El usuario no se encuentra activo. Contacta al administrador."));
        }

        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(
                            identificador,
                            request.getPassword()
                    )
            );
        } catch (AuthenticationException e) {
            loginAttempts.registrarFallo(identificador, ip);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Usuario o contraseña incorrectos"));
        }

        loginAttempts.limpiar(identificador, ip);

        if (usuario == null) {
            usuario = usuarioRepository.findByUsernameOrEmail(identificador, identificador)
                    .orElseThrow();
        }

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
    public ResponseEntity<?> register(
            Authentication authentication,
            @Valid @RequestBody RegisterRequest request
    ) {
        Usuario solicitante = obtenerSolicitante(authentication);
        if (solicitante == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "No autenticado"));
        }

        String rolSolicitante = normalizarRol(solicitante.getRol());
        boolean esSuperAdmin = "SUPERADMIN".equals(rolSolicitante);
        boolean esAdmin = "ADMIN".equals(rolSolicitante);

        if (!esSuperAdmin && !esAdmin) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Sin permisos para crear usuarios"));
        }

        if (request.getPassword().trim().length() < 8) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "La contraseña debe tener al menos 8 caracteres"));
        }

        if (demasiadoLarga(request.getPassword())) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "La contraseña es demasiado larga (máximo 72)"));
        }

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
                : normalizarRol(request.getRol());

        if ("SUPERADMIN".equals(rolNormalizado)) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Solo puede existir una cuenta SUPERADMIN en el sistema"));
        }

        if (!List.of("ADMIN", "VISOR").contains(rolNormalizado)) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Rol no válido. Use ADMIN o VISOR"));
        }

        if (!esSuperAdmin && !"VISOR".equals(rolNormalizado)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Un ADMIN solo puede crear usuarios con rol VISOR"));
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
        sseService.notificar("usuarios");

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

    @PutMapping("/usuarios/{id}/rol")
    public ResponseEntity<?> cambiarRol(
            Authentication authentication,
            @PathVariable Long id,
            @Valid @RequestBody CambiarRolRequest body
    ) {
        Usuario solicitante = obtenerSolicitante(authentication);
        if (solicitante == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "No autenticado"));
        }

        Usuario objetivo = usuarioRepository.findById(id).orElse(null);
        if (objetivo == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "Usuario no encontrado"));
        }

        if (solicitante.getId().equals(objetivo.getId())) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "No puedes cambiar tu propio rol"));
        }

        String rolSolicitante = normalizarRol(solicitante.getRol());
        String rolObjetivo = normalizarRol(objetivo.getRol());
        String nuevoRol = normalizarRol(body.getRol());

        if ("SUPERADMIN".equals(rolObjetivo)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "No se puede modificar el rol de la cuenta SUPERADMIN"));
        }

        if ("SUPERADMIN".equals(nuevoRol)) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Solo puede existir una cuenta SUPERADMIN en el sistema"));
        }

        if (!List.of("ADMIN", "VISOR").contains(nuevoRol)) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Rol no válido. Use ADMIN o VISOR"));
        }

        boolean esSuperAdmin = "SUPERADMIN".equals(rolSolicitante);
        boolean esAdmin = "ADMIN".equals(rolSolicitante);

        if (!esSuperAdmin && !esAdmin) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Sin permisos para modificar roles"));
        }

        if (!esSuperAdmin) {
            if (!"VISOR".equals(rolObjetivo) || !"VISOR".equals(nuevoRol)) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                        .body(Map.of("message", "Un ADMIN solo puede gestionar usuarios VISOR"));
            }
        }

        objetivo.setRol(nuevoRol);
        usuarioRepository.save(objetivo);
        auditoriaService.registrar("CAMBIO_ROL", "Usuario '" + objetivo.getUsername() + "' ahora es " + nuevoRol);
        sseService.notificar("usuarios");

        return ResponseEntity.ok(Map.of(
                "message", "Rol actualizado correctamente",
                "username", objetivo.getUsername(),
                "rol", objetivo.getRol()
        ));
    }

    @PutMapping("/usuarios/{id}/estado")
    public ResponseEntity<?> cambiarEstado(
            Authentication authentication,
            @PathVariable Long id,
            @Valid @RequestBody CambiarEstadoRequest body
    ) {
        Usuario solicitante = obtenerSolicitante(authentication);
        if (solicitante == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "No autenticado"));
        }

        Usuario objetivo = usuarioRepository.findById(id).orElse(null);
        if (objetivo == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "Usuario no encontrado"));
        }

        String rolSolicitante = normalizarRol(solicitante.getRol());
        String rolObjetivo = normalizarRol(objetivo.getRol());
        boolean esSuperAdmin = "SUPERADMIN".equals(rolSolicitante);
        boolean esAdmin = "ADMIN".equals(rolSolicitante);

        if (!esSuperAdmin && !esAdmin) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Sin permisos para modificar usuarios"));
        }

        if ("SUPERADMIN".equals(rolObjetivo)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "No se puede modificar el estado de la cuenta SUPERADMIN"));
        }

        if (!esSuperAdmin && !"VISOR".equals(rolObjetivo)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Un ADMIN no puede modificar a otros ADMIN"));
        }

        if (solicitante.getId().equals(objetivo.getId())) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "No puedes desactivar tu propia cuenta"));
        }

        Boolean nuevoEstado = body.getActivo();

        objetivo.setActivo(nuevoEstado);
        usuarioRepository.save(objetivo);
        auditoriaService.registrar("CAMBIO_ESTADO", "Usuario '" + objetivo.getUsername() + "' "
                + (Boolean.TRUE.equals(nuevoEstado) ? "activado" : "desactivado"));
        sseService.notificar("usuarios");

        return ResponseEntity.ok(Map.of(
                "message", nuevoEstado ? "Usuario activado" : "Usuario desactivado",
                "username", objetivo.getUsername(),
                "activo", objetivo.getActivo()
        ));
    }

    @PutMapping("/usuarios/{id}/password")
    public ResponseEntity<?> restablecerPasswordUsuario(
            Authentication authentication,
            @PathVariable Long id,
            @Valid @RequestBody RestablecerPasswordRequest body
    ) {
        Usuario solicitante = obtenerSolicitante(authentication);
        if (solicitante == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "No autenticado"));
        }

        Usuario objetivo = usuarioRepository.findById(id).orElse(null);
        if (objetivo == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "Usuario no encontrado"));
        }

        String rolSolicitante = normalizarRol(solicitante.getRol());
        String rolObjetivo = normalizarRol(objetivo.getRol());
        boolean esSuperAdmin = "SUPERADMIN".equals(rolSolicitante);
        boolean esAdmin = "ADMIN".equals(rolSolicitante);

        if (!esSuperAdmin && !esAdmin) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Sin permisos para cambiar contraseñas"));
        }

        if ("SUPERADMIN".equals(rolObjetivo) && !solicitante.getId().equals(objetivo.getId())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "No se puede cambiar la contraseña de la cuenta SUPERADMIN"));
        }

        if (!esSuperAdmin && !"VISOR".equals(rolObjetivo)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Un ADMIN solo puede cambiar la contraseña de usuarios VISOR"));
        }

        String nuevaPassword = body.getPassword();

        if (demasiadoLarga(nuevaPassword)) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "La contraseña es demasiado larga (máximo 72)"));
        }

        objetivo.setPassword(passwordEncoder.encode(nuevaPassword));
        usuarioRepository.save(objetivo);
        auditoriaService.registrar("RESET_PASSWORD", "Contraseña restablecida para '" + objetivo.getUsername() + "'");
        sseService.notificar("usuarios");

        Map<String, String> respuesta = new HashMap<>();
        respuesta.put("message", "Contraseña actualizada correctamente");
        respuesta.put("username", objetivo.getUsername());
        if (solicitante.getId().equals(objetivo.getId())) {
            respuesta.put("token", jwtService.generarToken(objetivo));
        }
        return ResponseEntity.ok(respuesta);
    }

    @DeleteMapping("/usuarios/{id}")
    public ResponseEntity<?> eliminarUsuario(
            Authentication authentication,
            @PathVariable Long id
    ) {
        Usuario solicitante = obtenerSolicitante(authentication);
        if (solicitante == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "No autenticado"));
        }

        Usuario objetivo = usuarioRepository.findById(id).orElse(null);
        if (objetivo == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "Usuario no encontrado"));
        }

        if (solicitante.getId().equals(objetivo.getId())) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "No puedes eliminar tu propia cuenta"));
        }

        String rolSolicitante = normalizarRol(solicitante.getRol());
        String rolObjetivo = normalizarRol(objetivo.getRol());
        boolean esSuperAdmin = "SUPERADMIN".equals(rolSolicitante);
        boolean esAdmin = "ADMIN".equals(rolSolicitante);

        if (!esSuperAdmin && !esAdmin) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Sin permisos para eliminar usuarios"));
        }

        if ("SUPERADMIN".equals(rolObjetivo)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "No se puede eliminar la cuenta SUPERADMIN"));
        }

        if (!esSuperAdmin && !"VISOR".equals(rolObjetivo)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Un ADMIN solo puede eliminar usuarios VISOR"));
        }

        usuarioRepository.delete(objetivo);
        sseService.notificar("usuarios");

        return ResponseEntity.ok(Map.of(
                "message", "Usuario eliminado correctamente",
                "username", objetivo.getUsername()
        ));
    }

    @PutMapping("/cambiar-password")
    public ResponseEntity<?> cambiarPassword(
            Authentication authentication,
            @Valid @RequestBody CambiarPasswordRequest request,
            HttpServletRequest http
    ) {
        if (authentication == null || authentication.getName() == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "No autenticado"));
        }

        String identificador = authentication.getName().trim();
        Usuario usuario = usuarioRepository.findByUsernameOrEmail(identificador, identificador)
                .orElseThrow();

        String claveIntentos = "cambio:" + usuario.getUsername();
        if (loginAttempts.bloqueado(claveIntentos, http.getRemoteAddr())) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("message", "Demasiados intentos fallidos. Espera 5 minutos e inténtalo otra vez."));
        }

        if (!passwordEncoder.matches(request.getPasswordActual(), usuario.getPassword())) {
            loginAttempts.registrarFallo(claveIntentos, http.getRemoteAddr());
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("message", "La contraseña actual es incorrecta"));
        }

        if (demasiadoLarga(request.getPasswordNueva())) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "La contraseña es demasiado larga (máximo 72)"));
        }

        usuario.setPassword(passwordEncoder.encode(request.getPasswordNueva()));
        usuarioRepository.save(usuario);
        
        return ResponseEntity.ok(Map.of(
                "message", "Contraseña actualizada correctamente",
                "token", jwtService.generarToken(usuario)
        ));
    }
}