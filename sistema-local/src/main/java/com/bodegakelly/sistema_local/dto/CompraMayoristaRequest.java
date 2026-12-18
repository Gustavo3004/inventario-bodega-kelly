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
        String archivoBoleta
) {}