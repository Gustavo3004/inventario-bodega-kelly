package com.bodegakelly.sistema_local.config;

import com.bodegakelly.sistema_local.model.Proveedor;
import com.bodegakelly.sistema_local.repository.ProveedorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class ProveedorDataInitializer implements CommandLineRunner {

    private final ProveedorRepository proveedorRepository;

    @Override
    public void run(String... args) {
        sembrar("Fuerzadex S.A.C.", null,
                "RUC 20555774045 - Distribuidor Alicorp: limpieza (Sapolio, Opal, Marsella), aceite Primor, detergente Bolivar, pastas Nicolini, pilas Duracell");
        sembrar("Distribuidora Disim S.R.L.", "2119460",
                "RUC 20101755771 - Helados D'Onofrio/Lamborghini, Sublime");
        sembrar("Goloplus S.A.C.", "960382414",
                "RUC 20481981043 - Bebidas en polvo Zuko, galletas Ducales");
        sembrar("Javicho Hnos S.A.C.", "967199896",
                "RUC 20608829980 - Bebidas AJE: Kolita, Pulp, agua Cielo");
    }

    private void sembrar(String nombre, String telefono, String referencia) {
        if (proveedorRepository.existsByNombreIgnoreCaseAndActivoTrue(nombre)) {
            return;
        }
        proveedorRepository.save(Proveedor.builder()
                .nombre(nombre)
                .telefono(telefono)
                .referencia(referencia)
                .activo(true)
                .build());
    }
}
