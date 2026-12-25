package com.bodegakelly.sistema_local.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

// Esta es la fila que realmente se vende: tiene su propio stock, precio y
// código de barras. Antes se llamaba "Producto"; se renombró porque ahora
// varias presentaciones (ej. Inca Kola 600ml, 1L, 1.5L) pueden compartir una
// misma "plantilla" (ProductoBase) a través del campo opcional `producto`.
@Entity
@Table(name = "producto_variantes")
public class ProductoVariante {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 150)
    private String nombre;

    @Column(name = "codigo_barras", unique = true, length = 50)
    private String codigoBarras;

    @Column(name = "imagen_url", length = 500)
    private String imagenUrl;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "categoria_id", nullable = false)
    private Categoria categoria;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "marca_id")
    private Marca marca;

    // Plantilla a la que pertenece esta variante (ej. "Inca Kola"). Opcional:
    // un producto sin plantilla simplemente no se agrupa con nada, se ve suelto.
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "producto_base_id")
    private ProductoBase producto;

    // Cuánto contiene el producto (ej. 600 + "ML"), separado de la unidad de venta
    // (que dice CÓMO se vende: por UNIDAD, PAQUETE, KG, etc.). Ambos son opcionales
    // y conviven: una Coca de 600ml se vende por UNIDAD pero su gramaje es 600 ML.
    @Column(name = "cantidad_gramaje", precision = 10, scale = 3)
    private BigDecimal cantidadGramaje;

    @Column(name = "unidad_gramaje", length = 10)
    private String unidadGramaje;

    @Column(name = "unidad_medida", nullable = false, length = 20)
    private String unidadMedida = "UNIDAD";

    @Column(name = "unidades_paquete", nullable = false)
    private Integer unidadesPaquete = 1;

    @Column(name = "costo_paquete", nullable = false, precision = 10, scale = 2)
    private BigDecimal costoPaquete = BigDecimal.ZERO;

    // Precio de venta del paquete completo (ej. vender los 15 Cool Fresh juntos
    // a un precio por bulto, en vez de solo por unidad). Opcional: null = no se
    // vende el paquete completo. Solo tiene sentido si unidadesPaquete > 1.
    @Column(name = "precio_venta_paquete", precision = 10, scale = 2)
    private BigDecimal precioVentaPaquete;

    @Column(name = "costo_compra_actual", nullable = false, precision = 10, scale = 2)
    private BigDecimal costoCompraActual = BigDecimal.ZERO;

    @Column(name = "precio_venta_actual", nullable = false, precision = 10, scale = 2)
    private BigDecimal precioVentaActual = BigDecimal.ZERO;

    @Column(name = "stock_actual", nullable = false, precision = 10, scale = 3)
    private BigDecimal stockActual = BigDecimal.ZERO;

    @Column(name = "stock_minimo", nullable = false, precision = 10, scale = 3)
    private BigDecimal stockMinimo = new BigDecimal("5.000");

    @Column(nullable = false)
    private Boolean activo = true;

    @Column(name = "fecha_actualizacion")
    private LocalDateTime fechaActualizacion;

    @PrePersist
    @PreUpdate
    public void actualizarFecha() {
        this.fechaActualizacion = LocalDateTime.now();
    }

    // Getters y Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getNombre() { return nombre; }
    public void setNombre(String nombre) { this.nombre = nombre; }

    public String getCodigoBarras() { return codigoBarras; }
    public void setCodigoBarras(String codigoBarras) { this.codigoBarras = codigoBarras; }

    public String getImagenUrl() { return imagenUrl; }
    public void setImagenUrl(String imagenUrl) { this.imagenUrl = imagenUrl; }

    public Categoria getCategoria() { return categoria; }
    public void setCategoria(Categoria categoria) { this.categoria = categoria; }

    public Marca getMarca() { return marca; }
    public void setMarca(Marca marca) { this.marca = marca; }

    public ProductoBase getProducto() { return producto; }
    public void setProducto(ProductoBase producto) { this.producto = producto; }

    public BigDecimal getCantidadGramaje() { return cantidadGramaje; }
    public void setCantidadGramaje(BigDecimal cantidadGramaje) { this.cantidadGramaje = cantidadGramaje; }

    public String getUnidadGramaje() { return unidadGramaje; }
    public void setUnidadGramaje(String unidadGramaje) { this.unidadGramaje = unidadGramaje; }

    public String getUnidadMedida() { return unidadMedida; }
    public void setUnidadMedida(String unidadMedida) { this.unidadMedida = unidadMedida; }

    public Integer getUnidadesPaquete() { return unidadesPaquete; }
    public void setUnidadesPaquete(Integer unidadesPaquete) { this.unidadesPaquete = unidadesPaquete; }

    public BigDecimal getCostoPaquete() { return costoPaquete; }
    public void setCostoPaquete(BigDecimal costoPaquete) { this.costoPaquete = costoPaquete; }

    public BigDecimal getPrecioVentaPaquete() { return precioVentaPaquete; }
    public void setPrecioVentaPaquete(BigDecimal precioVentaPaquete) { this.precioVentaPaquete = precioVentaPaquete; }

    public BigDecimal getCostoCompraActual() { return costoCompraActual; }
    public void setCostoCompraActual(BigDecimal costoCompraActual) { this.costoCompraActual = costoCompraActual; }

    public BigDecimal getPrecioVentaActual() { return precioVentaActual; }
    public void setPrecioVentaActual(BigDecimal precioVentaActual) { this.precioVentaActual = precioVentaActual; }

    public BigDecimal getStockActual() { return stockActual; }
    public void setStockActual(BigDecimal stockActual) { this.stockActual = stockActual; }

    public BigDecimal getStockMinimo() { return stockMinimo; }
    public void setStockMinimo(BigDecimal stockMinimo) { this.stockMinimo = stockMinimo; }

    public Boolean getActivo() { return activo; }
    public void setActivo(Boolean activo) { this.activo = activo; }

    public LocalDateTime getFechaActualizacion() { return fechaActualizacion; }
    public void setFechaActualizacion(LocalDateTime fechaActualizacion) { this.fechaActualizacion = fechaActualizacion; }
}
