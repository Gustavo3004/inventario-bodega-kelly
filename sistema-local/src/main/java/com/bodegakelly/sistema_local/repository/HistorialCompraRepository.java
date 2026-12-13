package com.bodegakelly.sistema_local.repository;

import com.bodegakelly.sistema_local.model.HistorialCompra;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface HistorialCompraRepository extends JpaRepository<HistorialCompra, Long> {
    List<HistorialCompra> findByProductoIdOrderByFechaCompraDesc(Long productoId);
}