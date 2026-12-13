#!/bin/bash

RUTA_BACKEND="$HOME/Desktop/Proyectos Personales/Bodega_Kelly1.0/sistema-local"
RUTA_FRONTEND="$HOME/Desktop/Proyectos Personales/Bodega_Kelly1.0/bodega-kelly-web"

# Asegurar que MySQL esté corriendo (si lo instalaste con Homebrew)
if command -v brew >/dev/null 2>&1; then
  brew services start mysql >/dev/null 2>&1
fi

# 1. Iniciar Backend Spring Boot en una pestaña/ventana de Terminal
osascript -e "tell application \"Terminal\" to do script \"cd '$RUTA_BACKEND' && ./mvnw spring-boot:run\""

# 2. Iniciar Frontend Angular accesible por Wi-Fi (--host 0.0.0.0)
osascript -e "tell application \"Terminal\" to do script \"cd '$RUTA_FRONTEND' && ng serve --host 0.0.0.0\""

# 3. Esperar unos segundos y abrir la app en el navegador
sleep 7
open "http://localhost:4200"
