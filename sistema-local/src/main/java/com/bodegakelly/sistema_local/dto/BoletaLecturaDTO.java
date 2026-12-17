package com.bodegakelly.sistema_local.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Data
public class BoletaLecturaDTO {
    private String tipoDocumento; 
    private String proveedorNombre;
    private String numeroComprobante;
    private String fechaEmision;
    private String moneda;
    private BigDecimal totalBoleta;
    private List<ItemBoletaLeidoDTO> items = new ArrayList<>();

    @Data
    public static class ItemBoletaLeidoDTO {
        private String descripcionBoleta;
        private BigDecimal cantidadPresentacion;
        private String presentacion; 
        private Integer unidadesPorPresentacion;
        private BigDecimal costoPresentacion;
        private BigDecimal costoUnitarioEstimado;
        private BigDecimal subtotalLinea;
        private Long productoSugeridoId;
        private String productoSugeridoNombre;
    }
}