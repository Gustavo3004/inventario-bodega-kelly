package com.bodegakelly.sistema_local.service;

import com.bodegakelly.sistema_local.model.MovimientoFiado;
import com.bodegakelly.sistema_local.security.UsuarioActualHelper;
import org.springframework.stereotype.Service;

@Service
public class FiadoService {

    private final UsuarioActualHelper usuarioActualHelper;

    public FiadoService(UsuarioActualHelper usuarioActualHelper) {
        this.usuarioActualHelper = usuarioActualHelper;
    }

    protected void asignarAuditoria(MovimientoFiado movimiento) {
        if (movimiento != null) {
            movimiento.setRegistradoPor(usuarioActualHelper.obtenerNombreRegistrador());
            movimiento.setRolRegistrador(usuarioActualHelper.obtenerRolRegistrador());
        }
    }
}