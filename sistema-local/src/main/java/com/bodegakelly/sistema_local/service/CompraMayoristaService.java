package com.bodegakelly.sistema_local.service;

import com.bodegakelly.sistema_local.dto.*;
import com.bodegakelly.sistema_local.model.*;
import com.bodegakelly.sistema_local.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class CompraMayoristaService {

    private final CompraMayoristaRepository compraRepository;
    private final ProveedorRepository proveedorRepository;
    private final ProductoRepository productoRepository;

    @Transactional(readOnly = true)
    public List<CompraMayoristaResponse> listar() {
        return compraRepository.findAllByOrderByIdDesc()
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public CompraMayoristaResponse registrar(CompraMayoristaRequest req) {
        if (req == null || req.items() == null || req.items().isEmpty()) {
            throw new IllegalArgumentException("Agrega al menos un producto a la compra.");
        }

        if (req.archivoBoleta() != null && !req.archivoBoleta().isBlank()
                && !req.archivoBoleta().matches("[0-9a-f-]{36}\\.(jpg|png|webp|pdf)(,[0-9a-f-]{36}\\.(jpg|png|webp|pdf))*")) {
            throw new IllegalArgumentException("El archivo de la boleta no es válido.");
        }
        Proveedor proveedor = null;
        String nombreMayorista = req.mayorista() != null ? req.mayorista().trim() : "";

        if (req.proveedorId() != null) {
            proveedor = proveedorRepository.findById(req.proveedorId())
                    .orElseThrow(() -> new IllegalArgumentException("El proveedor seleccionado no existe."));
            nombreMayorista = proveedor.getNombre();
        }

        if (nombreMayorista.isEmpty()) {
            throw new IllegalArgumentException("Selecciona o indica el mayorista / proveedor.");
        }

        String notaFinal = (req.nota() != null && !req.nota().trim().isEmpty())
                ? req.nota().trim()
                : "Boleta N." + (compraRepository.count() + 1);

        BigDecimal sumaCalculada = BigDecimal.ZERO;

        CompraMayorista compra = CompraMayorista.builder()
                .proveedor(proveedor)
                .mayorista(nombreMayorista)
                .fechaCompra(req.fecha() != null ? req.fecha() : LocalDateTime.now())
                .nota(notaFinal)
                .archivoBoleta(req.archivoBoleta())
                .totalCompra(BigDecimal.ZERO)
                .build();

        for (DetalleCompraItemRequest itemReq : req.items()) {
            String nombreProd = itemReq.producto() != null ? itemReq.producto().trim() : "";
            if (nombreProd.isEmpty()) {
                continue;
            }

            int unidades = itemReq.unidades() != null ? itemReq.unidades() : 0;
            if (unidades <= 0) {
                throw new IllegalArgumentException("Las unidades para '" + nombreProd + "' deben ser mayores a 0.");
            }

            BigDecimal costoPaquete = itemReq.costoPaquete() != null ? itemReq.costoPaquete() : BigDecimal.ZERO;
            if (costoPaquete.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("El costo para '" + nombreProd + "' no puede ser negativo.");
            }

            Producto producto = null;
            if (itemReq.productoId() != null) {
                producto = productoRepository.findById(itemReq.productoId()).orElse(null);
            }

            if (producto != null && Boolean.TRUE.equals(producto.getActivo())) {
                BigDecimal stockActual = producto.getStockActual() != null
                        ? producto.getStockActual()
                        : BigDecimal.ZERO;
                producto.setStockActual(stockActual.add(BigDecimal.valueOf(unidades)));
                producto.setUnidadesPaquete(unidades);

                if (costoPaquete.compareTo(BigDecimal.ZERO) > 0) {
                    producto.setCostoPaquete(costoPaquete);
                    BigDecimal costoUnitario = costoPaquete.divide(
                            BigDecimal.valueOf(unidades),
                            2,
                            RoundingMode.HALF_UP
                    );
                    producto.setCostoCompraActual(costoUnitario);
                }

                productoRepository.save(producto);
            }

            sumaCalculada = sumaCalculada.add(costoPaquete);

            DetalleCompraMayorista detalle = DetalleCompraMayorista.builder()
                    .compra(compra)
                    .producto(producto)
                    .productoNombre(nombreProd)
                    .unidades(unidades)
                    .costoPaquete(costoPaquete)
                    .build();

            compra.getItems().add(detalle);
        }

        if (compra.getItems().isEmpty()) {
            throw new IllegalArgumentException("Ingresa el nombre de al menos un producto.");
        }

        BigDecimal totalFinal = (req.total() != null && req.total().compareTo(BigDecimal.ZERO) > 0)
                ? req.total()
                : sumaCalculada;

        if (totalFinal.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("El total de la compra debe ser mayor a 0.");
        }

        compra.setTotalCompra(totalFinal);
        CompraMayorista guardada = compraRepository.save(compra);
        return toResponse(guardada);
    }

    @Transactional
    public void eliminar(Long id) {
        CompraMayorista compra = compraRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("La compra no existe."));

        if (compra.getItems() != null) {
            for (DetalleCompraMayorista det : compra.getItems()) {
                Producto producto = det.getProducto();
                if (producto != null && det.getUnidades() != null && det.getUnidades() > 0) {
                    BigDecimal stockActual = producto.getStockActual() != null
                            ? producto.getStockActual()
                            : BigDecimal.ZERO;
                    BigDecimal nuevoStock = stockActual.subtract(BigDecimal.valueOf(det.getUnidades()));
                    if (nuevoStock.compareTo(BigDecimal.ZERO) < 0) {
                        nuevoStock = BigDecimal.ZERO;
                    }
                    producto.setStockActual(nuevoStock);
                    productoRepository.save(producto);
                }
            }
        }

        compraRepository.delete(compra);
    }

    private CompraMayoristaResponse toResponse(CompraMayorista c) {
        List<DetalleCompraItemResponse> detalles = c.getItems().stream()
                .map(d -> new DetalleCompraItemResponse(
                        d.getProducto() != null ? d.getProducto().getId() : null,
                        d.getProductoNombre(),
                        d.getUnidades(),
                        d.getCostoPaquete()
                ))
                .toList();

        return new CompraMayoristaResponse(
                c.getId(),
                c.getProveedor() != null ? c.getProveedor().getId() : null,
                c.getMayorista(),
                c.getFechaCompra(),
                c.getNota(),
                c.getTotalCompra(),
                detalles,
                c.getArchivoBoleta()
        );
    }
}