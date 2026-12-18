package com.bodegakelly.sistema_local.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record CompraMayoristaResponse(
        Long id,
        Long proveedorId,
        String mayorista,
        LocalDateTime fecha,
        String nota,
        BigDecimal total,
        List<DetalleCompraItemResponse> items,
        String archivoBoleta
) {}