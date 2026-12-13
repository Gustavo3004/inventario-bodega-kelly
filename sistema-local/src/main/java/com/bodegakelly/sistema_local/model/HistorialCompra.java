package com.bodegakelly.sistema_local.model;

import jakarta.persistence.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "historial_compras")
@Data
public class HistorialCompra {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "producto_id", nullable = false)
    private Producto producto;

    @Column(name = "cantidad_comprada", nullable = false, precision = 10, scale = 2)
    private BigDecimal cantidadComprada;

    @Column(name = "costo_unitario_compra", nullable = false, precision = 10, scale = 2)
    private BigDecimal costoUnitarioCompra;

    @Column(name = "precio_venta_nuevo", nullable = false, precision = 10, scale = 2)
    private BigDecimal precioVentaNuevo;

    @Column(length = 100)
    private String proveedor;

    @Column(name = "fecha_compra", nullable = false)
    private LocalDateTime fechaCompra = LocalDateTime.now();
}