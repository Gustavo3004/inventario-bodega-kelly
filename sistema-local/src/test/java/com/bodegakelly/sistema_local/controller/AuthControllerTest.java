package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.dto.CambiarEstadoRequest;
import com.bodegakelly.sistema_local.dto.CambiarRolRequest;
import com.bodegakelly.sistema_local.model.Usuario;
import com.bodegakelly.sistema_local.repository.UsuarioRepository;
import com.bodegakelly.sistema_local.security.JwtService;
import com.bodegakelly.sistema_local.security.LoginAttemptService;
import com.bodegakelly.sistema_local.service.AuditoriaService;
import com.bodegakelly.sistema_local.service.SseService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

// cubre las reglas de quién puede cambiarle el rol o el estado a quién:
// la lógica más peligrosa del sistema (antes sin ninguna prueba).
@ExtendWith(MockitoExtension.class)
class AuthControllerTest {

    @Mock private AuthenticationManager authenticationManager;
    @Mock private UsuarioRepository usuarioRepository;
    @Mock private JwtService jwtService;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private SseService sseService;
    @Mock private LoginAttemptService loginAttempts;
    @Mock private AuditoriaService auditoriaService;
    @Mock private Authentication authentication;

    @InjectMocks
    private AuthController authController;

    private Usuario usuario(long id, String username, String rol) {
        return Usuario.builder().id(id).username(username).rol(rol).activo(true).build();
    }

    private void autenticarComo(Usuario solicitante) {
        when(authentication.getName()).thenReturn(solicitante.getUsername());
        when(usuarioRepository.findByUsernameOrEmail(solicitante.getUsername(), solicitante.getUsername()))
                .thenReturn(Optional.of(solicitante));
    }

    private CambiarRolRequest rolRequest(String rol) {
        CambiarRolRequest r = new CambiarRolRequest();
        r.setRol(rol);
        return r;
    }

    private CambiarEstadoRequest estadoRequest(boolean activo) {
        CambiarEstadoRequest r = new CambiarEstadoRequest();
        r.setActivo(activo);
        return r;
    }

    @Test
    void cambiarRol_adminNoPuedeAscenderUnVisorAAdmin() {
        Usuario admin = usuario(1L, "admin1", "ADMIN");
        Usuario visor = usuario(2L, "juan", "VISOR");
        autenticarComo(admin);
        when(usuarioRepository.findById(2L)).thenReturn(Optional.of(visor));

        ResponseEntity<?> resp = authController.cambiarRol(authentication, 2L, rolRequest("ADMIN"));

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(((Map<?, ?>) resp.getBody()).get("message")).isEqualTo("Un ADMIN solo puede gestionar usuarios VISOR");
        verify(usuarioRepository, never()).save(any());
    }

    @Test
    void cambiarRol_superadminSiPuedeAscenderUnVisorAAdmin() {
        Usuario superadmin = usuario(1L, "root", "SUPERADMIN");
        Usuario visor = usuario(2L, "juan", "VISOR");
        autenticarComo(superadmin);
        when(usuarioRepository.findById(2L)).thenReturn(Optional.of(visor));

        ResponseEntity<?> resp = authController.cambiarRol(authentication, 2L, rolRequest("ADMIN"));

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(visor.getRol()).isEqualTo("ADMIN");
        verify(usuarioRepository).save(visor);
    }

    @Test
    void cambiarRol_nadiePuedeModificarAlSuperadmin() {
        Usuario superadmin1 = usuario(1L, "root", "SUPERADMIN");
        Usuario superadminObjetivo = usuario(2L, "root2", "SUPERADMIN");
        autenticarComo(superadmin1);
        when(usuarioRepository.findById(2L)).thenReturn(Optional.of(superadminObjetivo));

        ResponseEntity<?> resp = authController.cambiarRol(authentication, 2L, rolRequest("ADMIN"));

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(((Map<?, ?>) resp.getBody()).get("message"))
                .isEqualTo("No se puede modificar el rol de la cuenta SUPERADMIN");
    }

    @Test
    void cambiarRol_noSePuedeCrearOtroSuperadmin() {
        Usuario superadmin = usuario(1L, "root", "SUPERADMIN");
        Usuario admin = usuario(2L, "ana", "ADMIN");
        autenticarComo(superadmin);
        when(usuarioRepository.findById(2L)).thenReturn(Optional.of(admin));

        ResponseEntity<?> resp = authController.cambiarRol(authentication, 2L, rolRequest("SUPERADMIN"));

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(((Map<?, ?>) resp.getBody()).get("message"))
                .isEqualTo("Solo puede existir una cuenta SUPERADMIN en el sistema");
    }

    @Test
    void cambiarRol_unVisorNoPuedeCambiarRoles() {
        Usuario visorSolicitante = usuario(1L, "pepe", "VISOR");
        Usuario otroVisor = usuario(2L, "juan", "VISOR");
        autenticarComo(visorSolicitante);
        when(usuarioRepository.findById(2L)).thenReturn(Optional.of(otroVisor));

        ResponseEntity<?> resp = authController.cambiarRol(authentication, 2L, rolRequest("ADMIN"));

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(((Map<?, ?>) resp.getBody()).get("message")).isEqualTo("Sin permisos para modificar roles");
    }

    @Test
    void cambiarEstado_unAdminNoPuedeDesactivarAOtroAdmin() {
        Usuario admin1 = usuario(1L, "admin1", "ADMIN");
        Usuario admin2 = usuario(2L, "admin2", "ADMIN");
        autenticarComo(admin1);
        when(usuarioRepository.findById(2L)).thenReturn(Optional.of(admin2));

        ResponseEntity<?> resp = authController.cambiarEstado(authentication, 2L, estadoRequest(false));

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(((Map<?, ?>) resp.getBody()).get("message")).isEqualTo("Un ADMIN no puede modificar a otros ADMIN");
        verify(usuarioRepository, never()).save(any());
    }

    @Test
    void cambiarEstado_unAdminNoPuedeDesactivarseASiMismo() {
        // La regla "no puedes desactivar tu propia cuenta" nunca llega a evaluarse
        // para un ADMIN: como él mismo también es ADMIN, lo frena antes la regla
        // de "un ADMIN no puede modificar a otros ADMIN". El resultado es el mismo
        // (no puede hacerlo), pero el mensaje que ve es ese, no el de "propia cuenta".
        Usuario admin = usuario(1L, "admin1", "ADMIN");
        autenticarComo(admin);
        when(usuarioRepository.findById(1L)).thenReturn(Optional.of(admin));

        ResponseEntity<?> resp = authController.cambiarEstado(authentication, 1L, estadoRequest(false));

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(((Map<?, ?>) resp.getBody()).get("message")).isEqualTo("Un ADMIN no puede modificar a otros ADMIN");
        verify(usuarioRepository, never()).save(any());
    }

    @Test
    void cambiarEstado_nadiePuedeDesactivarAlSuperadmin() {
        Usuario admin = usuario(1L, "admin1", "ADMIN");
        Usuario superadmin = usuario(2L, "root", "SUPERADMIN");
        autenticarComo(admin);
        when(usuarioRepository.findById(2L)).thenReturn(Optional.of(superadmin));

        ResponseEntity<?> resp = authController.cambiarEstado(authentication, 2L, estadoRequest(false));

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(((Map<?, ?>) resp.getBody()).get("message"))
                .isEqualTo("No se puede modificar el estado de la cuenta SUPERADMIN");
    }
}
