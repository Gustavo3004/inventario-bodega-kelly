echo "Verificando que nginx (sirve el frontend) esté corriendo..."
brew services start nginx

echo ""
echo "Cargando variables de entorno (.env)..."
set -a
source "$(dirname "$0")/.env"
set +a

echo "Iniciando backend de Bodega Kelly..."
cd "$(dirname "$0")/sistema-local"
./mvnw spring-boot:run

echo ""
echo "El backend se detuvo. Presiona Enter para cerrar esta ventana."
read
