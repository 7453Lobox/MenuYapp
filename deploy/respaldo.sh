#!/bin/bash
# Guarda la base de datos y la configuración. Conserva las últimas 14 copias.
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=deploy/comun.sh
. "$AQUI/comun.sh"
es_root; [ -f "$FICHA" ] || alto "MenuyApp aún no está instalado."
# shellcheck source=/dev/null
. "$FICHA"
umask 077
DIR="$CARPETA/copias"; mkdir -p "$DIR"; AHORA=$(date +%Y%m%d-%H%M%S)
mariadb-dump --single-transaction --quick --routines "$BASE" | gzip > "$DIR/$AHORA.sql.gz.parcial"
gzip -t "$DIR/$AHORA.sql.gz.parcial"; mv "$DIR/$AHORA.sql.gz.parcial" "$DIR/$AHORA.sql.gz"
cp "$CARPETA/.env" "$DIR/$AHORA.env"
find "$DIR" -maxdepth 1 -name '*.sql.gz' | sort -r | tail -n +15 | while read -r f; do rm -f "$f" "${f%.sql.gz}.env"; done
bien "Copia guardada: $DIR/$AHORA.sql.gz"
