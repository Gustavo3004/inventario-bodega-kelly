#!/usr/bin/env bash
# Respaldo semanal cifrado de la base de datos de Bodega Kelly, enviado por
# correo (queda fuera del Mac, no solo en el disco local).
#
# Usa las credenciales del .env del proyecto (nunca las pide a mano).
# Requiere en el .env, ademas de lo que ya tiene el backend:
#   BACKUP_ENCRYPTION_PASSWORD=   (contraseña de cifrado, ya generada)
#   GMAIL_FROM=                   (tu correo gmail que envia)
#   GMAIL_APP_PASSWORD=           (contraseña de aplicacion de ese gmail, NO tu contraseña normal)
#   GMAIL_TO=                     (a donde llega el backup, puede ser el mismo correo)

set -euo pipefail

PROYECTO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$PROYECTO_DIR/.env"

if [ ! -f "$ENV_FILE" ]; then
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] ERROR: no se encontró $ENV_FILE" >&2
    exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

DB_USUARIO="${SPRING_DATASOURCE_USERNAME:-Gus3004}"
DB_NOMBRE="bodegakelly_db"
DESTINO="$HOME/backups-bodega-kelly"
DIAS_A_CONSERVAR=14

: "${SPRING_DATASOURCE_PASSWORD:?Falta SPRING_DATASOURCE_PASSWORD en .env}"
: "${BACKUP_ENCRYPTION_PASSWORD:?Falta BACKUP_ENCRYPTION_PASSWORD en .env}"
: "${GMAIL_APP_PASSWORD:?Falta GMAIL_APP_PASSWORD en .env (contraseña de aplicación de Gmail)}"
: "${GMAIL_FROM:?Falta GMAIL_FROM en .env}"
: "${GMAIL_TO:?Falta GMAIL_TO en .env}"

mkdir -p "$DESTINO"
chmod 700 "$DESTINO"

MARCA="$(date '+%Y%m%d_%H%M%S')"
SQL_GZ="$DESTINO/bodega_kelly_${MARCA}.sql.gz"
CIFRADO="$SQL_GZ.enc"

export MYSQL_PWD="$SPRING_DATASOURCE_PASSWORD"
mysqldump --single-transaction --skip-lock-tables --quick \
    -u "$DB_USUARIO" "$DB_NOMBRE" | gzip > "$SQL_GZ"
unset MYSQL_PWD

openssl enc -aes-256-cbc -pbkdf2 -iter 100000 -salt \
    -pass env:BACKUP_ENCRYPTION_PASSWORD \
    -in "$SQL_GZ" -out "$CIFRADO"

rm -f "$SQL_GZ"  # no dejamos el .sql sin cifrar en disco

python3 "$PROYECTO_DIR/deploy/enviar_backup_correo.py" "$CIFRADO" "$MARCA"

echo "[$(date '+%Y-%m-%d %H:%M:%S')] Backup cifrado y enviado por correo: $(basename "$CIFRADO")"

# Borra backups locales (ya cifrados) de mas de N dias; el correo es la copia real
find "$DESTINO" -name "bodega_kelly_*.sql.gz.enc" -mtime +"$DIAS_A_CONSERVAR" -delete
