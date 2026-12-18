package com.bodegakelly.sistema_local.repository;

import com.bodegakelly.sistema_local.model.Categoria;
import com.bodegakelly.sistema_local.model.Producto;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface ProductoRepository extends JpaRepository<Producto, Long> {

    List<Producto> findByActivoTrue();

    long countByCategoria(Categoria categoria);

    @Query("SELECT p FROM Producto p WHERE p.activo = true AND p.stockActual <= p.stockMinimo")
    List<Producto> findProductosConStockBajo();
}