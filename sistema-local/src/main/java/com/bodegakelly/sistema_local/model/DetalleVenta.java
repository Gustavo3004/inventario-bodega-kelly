package com.bodegakelly.sistema_local.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.Data;
import java.math.BigDecimal;

@Entity
@Table(name = "detalle_ventas")
@Data
public class DetalleVenta {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "venta_id", nullable = false)
    @JsonIgnore
    private Venta venta;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "producto_id", nullable = false)
    private ProductoVariante producto;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal cantidad;

    @Column(name = "costo_unitario_momento", nullable = false, precision = 10, scale = 2)
    private BigDecimal costoUnitarioMomento;

    @Column(name = "precio_unitario_momento", nullable = false, precision = 10, scale = 2)
    private BigDecimal precioUnitarioMomento;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal subtotal;

    @Column(name = "ganancia_item", nullable = false, precision = 10, scale = 2)
    private BigDecimal gananciaItem;
}