package com.bodegakelly.sistema_local.repository;

import com.bodegakelly.sistema_local.model.Categoria;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategoriaRepository extends JpaRepository<Categoria, Long> {}