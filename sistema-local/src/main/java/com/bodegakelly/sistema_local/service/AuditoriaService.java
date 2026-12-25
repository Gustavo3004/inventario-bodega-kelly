package com.bodegakelly.sistema_local.service;

import com.bodegakelly.sistema_local.model.RegistroAuditoria;
import com.bodegakelly.sistema_local.repository.RegistroAuditoriaRepository;
import com.bodegakelly.sistema_local.security.UsuarioActualHelper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class AuditoriaService {

    private final RegistroAuditoriaRepository repository;
    private final UsuarioActualHelper usuarioActualHelper;

    @Transactional
    public void registrar(String accion, String detalle) {
        try {
            RegistroAuditoria registro = new RegistroAuditoria();
            registro.setFecha(LocalDateTime.now());
            registro.setUsuario(usuarioActualHelper.obtenerNombreRegistrador());
            registro.setRol(usuarioActualHelper.obtenerRolRegistrador());
            registro.setAccion(accion);
            registro.setDetalle(detalle);
            repository.save(registro);
        } catch (Exception ignored) {
        }
    }

    @Transactional(readOnly = true)
    public List<RegistroAuditoria> listarRecientes() {
        return repository.findTop200ByOrderByFechaDesc();
    }
}
