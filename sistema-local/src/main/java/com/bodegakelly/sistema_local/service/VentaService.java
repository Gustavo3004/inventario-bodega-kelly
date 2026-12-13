package com.bodegakelly.sistema_local.service;

import com.bodegakelly.sistema_local.model.Venta;
import com.bodegakelly.sistema_local.security.UsuarioActualHelper;
import org.springframework.stereotype.Service;

@Service
public class VentaService {

    private final UsuarioActualHelper usuarioActualHelper;

    public VentaService(UsuarioActualHelper usuarioActualHelper) {
        this.usuarioActualHelper = usuarioActualHelper;
    }

    protected void asignarAuditoria(Venta venta) {
        if (venta != null) {
            venta.setRegistradoPor(usuarioActualHelper.obtenerNombreRegistrador());
            venta.setRolRegistrador(usuarioActualHelper.obtenerRolRegistrador());
        }
    }
}