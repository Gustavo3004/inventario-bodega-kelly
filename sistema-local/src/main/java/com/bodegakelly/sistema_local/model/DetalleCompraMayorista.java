package com.bodegakelly.sistema_local.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;

@Entity
@Table(name = "detalle_compras_mayoristas")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class DetalleCompraMayorista {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "compra_id", nullable = false)
    @JsonIgnore
    private CompraMayorista compra;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "producto_id")
    private ProductoVariante producto;

    @Column(name = "producto_nombre", nullable = false, length = 150)
    private String productoNombre;

    @Column(nullable = false)
    private Integer unidades;

    @Column(name = "costo_paquete", nullable = false, precision = 10, scale = 2)
    private BigDecimal costoPaquete;
}