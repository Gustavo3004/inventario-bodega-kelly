package com.bodegakelly.sistema_local.dto;

import lombok.Data;
import java.math.BigDecimal;

@Data
public class AbonoFiadoDTO {
    private Long clienteId;
    private BigDecimal monto;
    private String nota;
}