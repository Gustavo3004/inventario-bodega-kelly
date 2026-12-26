package com.bodegakelly.sistema_local.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record CompraMayoristaRequest(
        Long proveedorId,
        String mayorista,
        LocalDateTime fecha,
        String nota,
        BigDecimal total,
        List<DetalleCompraItemRequest> items,
        String archivoBoleta,
        // true cuando el usuario ya vio el aviso de "costo por unidad mayor al
        // precio de venta" y confirmo que quiere guardar igual (ej. no lleva
        // conteo real de unidades por producto todavia).
        Boolean forzarCostos
) {}