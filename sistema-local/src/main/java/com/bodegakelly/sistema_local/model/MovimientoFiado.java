package com.bodegakelly.sistema_local.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "movimientos_fiado")
@Data
public class MovimientoFiado {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cliente_id", nullable = false)
    @JsonIgnore
    private ClienteFiado cliente;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "venta_id")
    @JsonIgnore
    private Venta venta;

    @Column(nullable = false)
    private String tipo; // "CARGO" o "ABONO"

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal monto;

    private String nota;

    @Column(name = "fecha_movimiento", nullable = false)
    private LocalDateTime fechaMovimiento = LocalDateTime.now();

    @Column(name = "registrado_por", length = 100)
    private String registradoPor;

    @Column(name = "rol_registrador", length = 30)
    private String rolRegistrador;

    @Enumerated(EnumType.STRING)
    @Column(name = "tipo_movimiento", nullable = false)
    private TipoMovimiento tipoMovimiento;

    public enum TipoMovimiento {
        CARGO,
        ABONO
    }

    public void setTipoMovimiento(TipoMovimiento tipoMovimiento) {
        this.tipoMovimiento = tipoMovimiento;
        if (tipoMovimiento != null) {
            this.tipo = tipoMovimiento.name();
        }
    }

    public void setTipo(String tipo) {
        this.tipo = tipo;
        if (tipo != null && !tipo.isBlank() && this.tipoMovimiento == null) {
            try {
                this.tipoMovimiento = TipoMovimiento.valueOf(tipo.trim().toUpperCase());
            } catch (IllegalArgumentException ignored) {
            }
        }
    }
}