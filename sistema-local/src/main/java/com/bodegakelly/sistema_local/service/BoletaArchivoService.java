package com.bodegakelly.sistema_local.service;

import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

@Service
public class BoletaArchivoService {


    // Ruta FIJA (fuera del proyecto, en el home del usuario), NO relativa al directorio
    // de trabajo del proceso: antes era Path.of("boleta_proveedores"), relativa a donde
    // se ejecutaba el backend, así que si se arrancaba desde otra carpeta (IDE, terminal,
    // el .command script, etc.) el backend buscaba/guardaba en un lugar distinto cada vez
    // y las boletas ya guardadas "desaparecían" (404) aunque siguieran en disco.
    // Fuera de "public": solo se descarga con sesión iniciada.
    private final Path carpeta = Path.of(System.getProperty("user.home"), "BodegaKelly", "boleta_proveedores");

    public String guardar(MultipartFile archivo) {
        // El tipo se decide por el contenido real, no por lo que declare el navegador.
        String extension = archivo.isEmpty() ? null : detectarExtension(archivo);
        if (extension == null) {
            throw new IllegalArgumentException("Adjunta una imagen JPG, PNG, WEBP o un PDF.");
        }
        String nombre = UUID.randomUUID() + "." + extension;
        try {
            Files.createDirectories(carpeta);
            Files.copy(archivo.getInputStream(), carpeta.resolve(nombre));
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo guardar la boleta.", e);
        }
        return nombre;
    }

    private String detectarExtension(MultipartFile archivo) {
        try (InputStream in = archivo.getInputStream()) {
            byte[] b = in.readNBytes(12);
            String inicio = new String(b, StandardCharsets.ISO_8859_1);
            if (inicio.startsWith("\u00FF\u00D8\u00FF")) return "jpg";
            if (inicio.startsWith("\u0089PNG")) return "png";
            if (inicio.startsWith("RIFF") && inicio.startsWith("WEBP", 8)) return "webp";
            if (inicio.startsWith("%PDF")) return "pdf";
            return null;
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo leer la boleta.", e);
        }
    }

    public Path buscar(String nombre) {
        if (nombre == null || !nombre.matches("[0-9a-f-]{36}\\.(jpg|png|webp|pdf)")) return null;
        Path ruta = carpeta.resolve(nombre);
        return Files.exists(ruta) ? ruta : null;
    }
}
