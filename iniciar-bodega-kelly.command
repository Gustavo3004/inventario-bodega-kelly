#!/bin/bash
echo "Verificando que nginx (sirve el frontend) esté corriendo..."
brew services start nginx

echo ""
echo "Iniciando backend de Bodega Kelly..."
cd "/ruta/a/tu/proyecto/Bodega_Kelly_2.0/sistema-local"
./mvnw spring-boot:run

echo ""
echo "El backend se detuvo. Presiona Enter para cerrar esta ventana."
read
