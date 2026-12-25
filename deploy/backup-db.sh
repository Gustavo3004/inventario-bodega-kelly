#!/usr/bin/env bash
# Respaldo diario de la base de datos de Bodega Kelly.
# No toca credenciales a mano: las lee de application.properties (el archivo
# real en el servidor, nunca el de GitHub con placeholders).

set -euo pipefail

APP_PROPERTIES="/opt/bodega-kelly/sistema-local/application.properties"
DESTINO="/root/backups-bodega-kelly"
DIAS_A_CONSERVAR=14

mkdir -p "$DESTINO"

leer_valor() {
    grep "^$1=" "$APP_PROPERTIES" | tail -1 | cut -d'=' -f2-
}

URL=$(leer_valor "spring.datasource.url")
USUARIO=$(leer_valor "spring.datasource.username")
PASSWORD=$(leer_valor "spring.datasource.password")

# De jdbc:mysql://localhost:3306/bodega_kelly?... saca "bodega_kelly"
BASE_DATOS=$(echo "$URL" | sed -E 's#jdbc:mysql://[^/]+/([^?]+).*#\1#')

if [ -z "$BASE_DATOS" ] || [ -z "$USUARIO" ]; then
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] ERROR: no se pudo leer la configuración de la base de datos." >&2
    exit 1
fi

ARCHIVO="$DESTINO/bodega_kelly_$(date '+%Y%m%d_%H%M%S').sql.gz"

mysqldump --single-transaction --quick \
    -u "$USUARIO" -p"$PASSWORD" "$BASE_DATOS" | gzip > "$ARCHIVO"

echo "[$(date '+%Y-%m-%d %H:%M:%S')] Backup guardado en $ARCHIVO"

# Borra backups locales de mas de N dias (el espacio del droplet es limitado)
find "$DESTINO" -name "bodega_kelly_*.sql.gz" -mtime +"$DIAS_A_CONSERVAR" -delete
