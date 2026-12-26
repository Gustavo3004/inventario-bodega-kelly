package com.bodegakelly.sistema_local.exception;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.util.stream.Collectors;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler({IllegalArgumentException.class, IllegalStateException.class})
    public ResponseEntity<String> manejarErrorDeNegocio(RuntimeException e) {
        return ResponseEntity.badRequest().body(e.getMessage());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<String> manejarErrorDeValidacion(MethodArgumentNotValidException e) {
        String mensaje = e.getBindingResult().getFieldErrors().stream()
                .map(FieldError::getDefaultMessage)
                .filter(m -> m != null && !m.isBlank())
                .collect(Collectors.joining(". "));
        return ResponseEntity.badRequest().body(mensaje.isBlank() ? "Datos inválidos." : mensaje);
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<String> manejarArchivoDemasiadoGrande(MaxUploadSizeExceededException e) {
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                .body("El archivo es demasiado grande (máximo 10 MB). Usa una foto más comprimida o recorta la boleta.");
    }

    @ExceptionHandler(AsyncRequestNotUsableException.class)
    public void manejarClienteDesconectado(AsyncRequestNotUsableException e) {
        // El cliente (pestana cerrada, SSE cortado, red caida) ya no esta del otro lado
        // cuando esto se dispara: no hay a quien responderle, e intentar construir y
        // enviar un ResponseEntity aqui solo provoca otro "broken pipe" y ensucia los
        // logs como si fuera un error grave. No se hace nada mas: Spring ya sabe que la
        // respuesta quedo manejada con un metodo void.
        log.debug("Cliente se desconecto antes de recibir la respuesta (ignorado): {}", e.getMessage());
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<String> manejarErrorInesperado(Exception e) {
        log.error("Error inesperado no controlado en la API", e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body("Ocurrió un error inesperado. Intenta de nuevo en unos segundos.");
    }
}
