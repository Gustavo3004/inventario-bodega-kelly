package com.bodegakelly.sistema_local.security;

import com.bodegakelly.sistema_local.model.Usuario;
import com.bodegakelly.sistema_local.repository.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
@RequiredArgsConstructor
public class UsuarioActualHelper {

    private final UsuarioRepository usuarioRepository;

    public Optional<Usuario> obtenerUsuarioActual() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return Optional.empty();
        }

        String identificador = extraerIdentificador(auth.getPrincipal());
        if (identificador == null || identificador.isBlank() || "anonymousUser".equalsIgnoreCase(identificador)) {
            return Optional.empty();
        }

        return usuarioRepository.findByUsernameOrEmail(identificador, identificador);
    }

    public String obtenerNombreRegistrador() {
        return obtenerUsuarioActual()
                .map(usuario -> {
                    String nombre = usuario.getNombreCompleto();
                    if (nombre != null && !nombre.isBlank()) {
                        return nombre.trim();
                    }
                    String username = usuario.getUsername();
                    return (username != null && !username.isBlank()) ? username.trim() : "Sistema";
                })
                .orElseGet(() -> {
                    Authentication auth = SecurityContextHolder.getContext().getAuthentication();
                    String id = auth != null ? extraerIdentificador(auth.getPrincipal()) : null;
                    return (id != null && !id.isBlank()) ? id.trim() : "Sistema";
                });
    }

    public String obtenerRegistrador() {
        return obtenerNombreRegistrador();
    }

    public String resolverRegistrador() {
        return obtenerNombreRegistrador();
    }

    public String obtenerRolRegistrador() {
        Optional<Usuario> usuarioOpt = obtenerUsuarioActual();
        if (usuarioOpt.isPresent()) {
            Usuario usuario = usuarioOpt.get();
            String rol = usuario.getRol();
            if (rol != null && !rol.isBlank()) {
                return normalizarRol(rol);
            }
        }

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getAuthorities() != null) {
            for (GrantedAuthority authority : auth.getAuthorities()) {
                if (authority != null && authority.getAuthority() != null && !authority.getAuthority().isBlank()) {
                    return normalizarRol(authority.getAuthority());
                }
            }
        }

        // Sin usuario ni rol detectable: no se inventa un rol con privilegios para
        // el registro de auditoría/movimientos, para no maquillar quién lo hizo.
        return "DESCONOCIDO";
    }

    private String extraerIdentificador(Object principal) {
        if (principal == null) {
            return null;
        }
        if (principal instanceof UserDetails userDetails) {
            return userDetails.getUsername();
        }
        if (principal instanceof Usuario usuario) {
            return usuario.getUsername();
        }
        return principal.toString();
    }

    private String normalizarRol(String rolRaw) {
        String limpio = rolRaw.trim().toUpperCase();
        if (limpio.startsWith("ROLE_")) {
            limpio = limpio.substring(5);
        }
        return limpio.isBlank() ? "DESCONOCIDO" : limpio;
    }
}