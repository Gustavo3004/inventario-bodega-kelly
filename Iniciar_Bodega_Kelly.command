#!/bin/bash
# Se ubica en la carpeta donde está este archivo (la raíz del proyecto)
RAIZ="$(cd "$(dirname "$0")" && pwd)"

if [ ! -d "$RAIZ/sistema-local" ] || [ ! -d "$RAIZ/bodega-kelly-web" ]; then
  echo "Pon este archivo en la carpeta principal del proyecto."
  exit 1
fi

# MySQL (si se instaló con Homebrew)
command -v brew >/dev/null 2>&1 && brew services start mysql >/dev/null 2>&1

abrir() {
  osascript -e "tell application \"Terminal\" to do script \"$1\"" >/dev/null
}

abrir "cd '$RAIZ/sistema-local' && ./mvnw spring-boot:run"
abrir "cd '$RAIZ/bodega-kelly-web' && npx ng serve --host 0.0.0.0"

echo "Esperando a que arranquen backend y frontend..."
for i in $(seq 90); do
  if nc -z localhost 8080 2>/dev/null && nc -z localhost 4200 2>/dev/null; then
    open "http://localhost:4200"
    IP="$(ipconfig getifaddr en0)"
    echo "Listo. Desde el celular (misma red Wi-Fi): http://$IP:4200"
    exit 0
  fi
  sleep 2
done

echo "No arrancó a tiempo. Revisa las otras ventanas de Terminal."
