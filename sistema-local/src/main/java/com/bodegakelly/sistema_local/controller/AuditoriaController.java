package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.model.RegistroAuditoria;
import com.bodegakelly.sistema_local.service.AuditoriaService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/auditoria")
@RequiredArgsConstructor
public class AuditoriaController {

    private final AuditoriaService auditoriaService;

    @GetMapping
    public List<RegistroAuditoria> listar() {
        return auditoriaService.listarRecientes();
    }
}
