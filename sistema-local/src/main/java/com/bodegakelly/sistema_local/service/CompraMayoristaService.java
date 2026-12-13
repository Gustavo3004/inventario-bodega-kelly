package com.bodegakelly.sistema_local.service;

import com.bodegakelly.sistema_local.dto.*;
import com.bodegakelly.sistema_local.model.*;
import com.bodegakelly.sistema_local.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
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
        if (req.items() == null || req.items().isEmpty()) {
            throw new IllegalArgumentException("Agrega al menos un producto a la compra.");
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

        BigDecimal sumaCalculada = req.items().stream()
                .map(i -> i.costoPaquete() != null ? i.costoPaquete() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalFinal = (req.total() != null && req.total().compareTo(BigDecimal.ZERO) > 0)
                ? req.total()
                : sumaCalculada;

        CompraMayorista compra = CompraMayorista.builder()
                .proveedor(proveedor)
                .mayorista(nombreMayorista)
                .fechaCompra(req.fecha() != null ? req.fecha() : LocalDate.now())
                .nota(notaFinal)
                .totalCompra(totalFinal)
                .build();

        for (DetalleCompraItemRequest itemReq : req.items()) {
            String nombreProd = itemReq.producto() != null ? itemReq.producto().trim() : "";
            if (nombreProd.isEmpty()) {
                continue;
            }

            Producto producto = null;
            if (itemReq.productoId() != null) {
                producto = productoRepository.findById(itemReq.productoId()).orElse(null);
            }

            DetalleCompraMayorista detalle = DetalleCompraMayorista.builder()
                    .compra(compra)
                    .producto(producto)
                    .productoNombre(nombreProd)
                    .unidades(itemReq.unidades() != null ? itemReq.unidades() : 1)
                    .costoPaquete(itemReq.costoPaquete() != null ? itemReq.costoPaquete() : BigDecimal.ZERO)
                    .build();

            compra.getItems().add(detalle);
        }

        if (compra.getItems().isEmpty()) {
            throw new IllegalArgumentException("Ingresa el nombre de al menos un producto.");
        }

        CompraMayorista guardada = compraRepository.save(compra);
        return toResponse(guardada);
    }

    @Transactional
    public void eliminar(Long id) {
        if (!compraRepository.existsById(id)) {
            throw new IllegalArgumentException("La compra no existe.");
        }
        compraRepository.deleteById(id);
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
                detalles
        );
    }
}