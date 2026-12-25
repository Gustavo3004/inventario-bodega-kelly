package com.bodegakelly.sistema_local.repository;

import com.bodegakelly.sistema_local.model.Categoria;
import com.bodegakelly.sistema_local.model.Marca;
import com.bodegakelly.sistema_local.model.ProductoBase;
import com.bodegakelly.sistema_local.model.ProductoVariante;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface ProductoVarianteRepository extends JpaRepository<ProductoVariante, Long> {

    List<ProductoVariante> findByActivoTrue();

    long countByCategoria(Categoria categoria);

    long countByMarca(Marca marca);

    long countByProducto(ProductoBase productoBase);

    @Query("SELECT p FROM ProductoVariante p WHERE p.activo = true AND p.stockActual <= p.stockMinimo")
    List<ProductoVariante> findProductosConStockBajo();

    // Bloquea la fila mientras se cambia el stock: dos ventas o compras a la vez no se pisan.
    @Query(value = "SELECT * FROM producto_variantes WHERE id = :id FOR UPDATE", nativeQuery = true)
    Optional<ProductoVariante> bloquearPorId(Long id);
}
