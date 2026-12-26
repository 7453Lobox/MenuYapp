#!/bin/bash
# Guarda la base de datos y la configuración. Conserva 14 copias aquí y, si está activado, sube una cifrada a Cloudflare R2.
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=deploy/comun.sh
. "$AQUI/comun.sh"
es_root; [ -f "$FICHA" ] || alto "MenuyApp aún no está instalado."
# shellcheck source=/dev/null
. "$FICHA"
umask 077
DIR="$CARPETA/copias"; mkdir -p "$DIR"; AHORA=$(date -u +%Y%m%d-%H%M%S)
# Dos copias en el mismo segundo no se pisan.
while [ -e "$DIR/$AHORA.sql.gz" ]; do sleep 1; AHORA=$(date -u +%Y%m%d-%H%M%S); done
T=$(mktemp -d "$DIR/.trabajo.XXXXXX"); OK=false; PESO=0; ESTADO=off; FALLO=""
# Deja anotado cómo salió, para que el Súper Admin lo vea. Los textos van sin comillas.
anotar() {
  local limpio cuando; rm -rf "$T"; limpio=$(printf '%s' "$FALLO" | tr -d "\\\\\"'" | tr '\n\t' '  ' | cut -c1-200); cuando=$(cat "$DIR/.ultima-nube" 2>/dev/null || true)
  printf "INSERT INTO platform_settings(\`key\`,value) VALUES ('backup_last','{\"at\":\"%s\",\"ok\":%s,\"size\":%s,\"cloud\":\"%s\",\"cloudAt\":\"%s\",\"error\":\"%s\"}') ON DUPLICATE KEY UPDATE value=VALUES(value);" "$(date -u +%FT%TZ)" "$OK" "$PESO" "$ESTADO" "$cuando" "$limpio" | mariadb "$BASE" 2>/dev/null || true
}
trap anotar EXIT
FALLO="No se pudo leer la base de datos o falta espacio en el disco"
mariadb-dump --single-transaction --quick --routines "$BASE" | gzip > "$T/base.sql.gz"
gzip -t "$T/base.sql.gz"; cp "$CARPETA/.env" "$T/.env"
cp "$T/base.sql.gz" "$DIR/$AHORA.sql.gz"; cp "$T/.env" "$DIR/$AHORA.env"
OK=true; FALLO=""; PESO=$(stat -c %s "$T/base.sql.gz")
find "$DIR" -maxdepth 1 -name '*.sql.gz' | sort -r | tail -n +15 | while read -r f; do rm -f "$f" "${f%.sql.gz}.env"; done
bien "Copia guardada: $DIR/$AHORA.sql.gz"
if [ -f "$NUBE" ]; then
  ESTADO=fail; tar -C "$T" -cf "$T/$AHORA.tar" base.sql.gz .env; rm -f "$T/base.sql.gz"
  if nube subir "$T/$AHORA.tar" >/dev/null 2>"$T/error"; then ESTADO=ok; date -u +%FT%TZ > "$DIR/.ultima-nube"; bien "Copia cifrada en Cloudflare"
  else FALLO=$(tail -1 "$T/error"); aviso "La copia no subió a Cloudflare: $FALLO"; fi
else aviso "La copia está solo en este servidor. Para guardarla también en Cloudflare: bash activar-copias.sh"; fi
