package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.model.Sucursal;
import com.bodegakelly.sistema_local.repository.SucursalRepository;
import com.bodegakelly.sistema_local.service.SseService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

// De momento solo hay 1 sucursal activa (seedeada por la migración).
// Este controller deja la puerta abierta para cuando se abra un segundo local:
// no cambia nada del resto del sistema, solo permite listar/crear/editar sucursales.
@RestController
@RequestMapping("/api/sucursales")
@RequiredArgsConstructor
public class SucursalController {

    private final SucursalRepository sucursalRepository;
    private final SseService sseService;

    @GetMapping
    public List<Sucursal> listarTodas() {
        return sucursalRepository.findAll();
    }

    @GetMapping("/{id}")
    public ResponseEntity<Sucursal> obtenerPorId(@PathVariable Long id) {
        return sucursalRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<Sucursal> crear(@RequestBody Sucursal sucursal) {
        if (sucursal.getActivo() == null) {
            sucursal.setActivo(true);
        }
        Sucursal guardada = sucursalRepository.save(sucursal);
        sseService.notificar("sucursales");
        return ResponseEntity.ok(guardada);
    }

    @PutMapping("/{id}")
    public ResponseEntity<Sucursal> actualizar(@PathVariable Long id, @RequestBody Sucursal detalles) {
        return sucursalRepository.findById(id).map(sucursal -> {
            if (detalles.getNombre() != null && !detalles.getNombre().isBlank()) {
                sucursal.setNombre(detalles.getNombre().trim());
            }
            if (detalles.getDireccion() != null) {
                sucursal.setDireccion(detalles.getDireccion());
            }
            if (detalles.getActivo() != null) {
                sucursal.setActivo(detalles.getActivo());
            }
            Sucursal actualizada = sucursalRepository.save(sucursal);
            sseService.notificar("sucursales");
            return ResponseEntity.ok(actualizada);
        }).orElse(ResponseEntity.notFound().build());
    }
}
