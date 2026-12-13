package com.bodegakelly.sistema_local.dto;

import java.math.BigDecimal;

public record DetalleCompraItemResponse(
        Long productoId,
        String producto,
        Integer unidades,
        BigDecimal costoPaquete
) {}