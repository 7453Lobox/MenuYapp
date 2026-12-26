#!/bin/bash
# Recupera una copia. Uso:
#   bash restaurar.sh                     (ver las copias que hay)
#   bash restaurar.sh --comprobar [COPIA] (bajarla y abrirla sin cambiar nada)
#   bash restaurar.sh COPIA               (volver a esa copia; antes guarda cómo está todo ahora)
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=deploy/comun.sh
. "$AQUI/comun.sh"
es_root; [ -f "$FICHA" ] || alto "MenuyApp aún no está instalado. En un servidor nuevo: primero instalar.sh, luego activar-copias.sh con tu clave de recuperación, y después este guion."
# shellcheck source=/dev/null
. "$FICHA"
umask 077
DIR="$CARPETA/copias"; mkdir -p "$DIR"; T=$(mktemp -d "$DIR/.trabajo.XXXXXX"); trap 'rm -rf "$T"' EXIT
aqui() { find "$DIR" -maxdepth 1 -name '*.sql.gz' -printf '%f  %k KB\n' | sed 's/\.sql\.gz//' | sort -r; }
fuera() { [ -f "$NUBE" ] || return 0; nube lista; }
# Deja la copia abierta en $T: base.sql.gz y .env
traer() {
  if [ "$2" != nube ] && [ -f "$DIR/$1.sql.gz" ]; then cp "$DIR/$1.sql.gz" "$T/base.sql.gz"; cp "$DIR/$1.env" "$T/.env"
  else [ -f "$NUBE" ] || alto "No está esa copia en el servidor y Cloudflare no está activado."
    nube bajar "$1" "$T/copia.tar" 2>"$T/error" || alto "No se pudo traer la copia: $(tail -1 "$T/error")"
    tar -C "$T" --no-same-owner -xf "$T/copia.tar" base.sql.gz .env; rm -f "$T/copia.tar"; fi
  gzip -t "$T/base.sql.gz" && zcat "$T/base.sql.gz" | tail -c 200 | grep -q 'Dump completed' || alto "La copia está incompleta. Usa otra."
}
MODO=${1:-}
if [ -z "$MODO" ]; then
  paso "En este servidor"; aqui; paso "En Cloudflare"; if [ -f "$NUBE" ]; then fuera || true; else echo "Sin activar (bash activar-copias.sh)"; fi
  printf '\nPara volver a una:  bash restaurar.sh NOMBRE\n'; exit 0
fi
if [ "$MODO" = --comprobar ]; then
  COPIA=${2:-}; ORIGEN=""; if [ -f "$NUBE" ]; then ORIGEN=nube; [ -n "$COPIA" ] || COPIA=$(fuera | awk 'NR==1 {print $1}'); else [ -n "$COPIA" ] || COPIA=$(aqui | awk 'NR==1 {print $1}'); fi
  [ -n "$COPIA" ] || alto "No hay ninguna copia todavía."
  traer "$COPIA" "$ORIGEN"; bien "La copia $COPIA se abre y está completa ($(zcat "$T/base.sql.gz" | grep -c '^CREATE TABLE') tablas)"; exit 0
fi
[[ "$MODO" =~ ^[0-9]{8}-[0-9]{6}$ ]] || alto "Escribe el nombre como sale en la lista, por ejemplo 20270115-041500."
traer "$MODO" ""
printf '\n⚠️  MenuyApp volverá a como estaba en la copia %s (hora UTC).\n   Los pedidos y cambios posteriores dejarán de verse. Antes guardo una copia de cómo está ahora.\n' "$MODO"
read -r -p "   Para seguir escribe RESTAURAR: " R; [ "$R" = RESTAURAR ] || { echo "No cambié nada."; exit 0; }
paso "Copia de cómo está ahora"; bash "$AQUI/respaldo.sh"; cp "$CARPETA/.env" "$DIR/antes-de-restaurar.env"; chmod 600 "$DIR/antes-de-restaurar.env"
# El estado de las copias es de este servidor, no de la copia que se recupera.
mariadb-dump --no-create-info --replace --skip-triggers --where="\`key\`='backup_last'" "$BASE" platform_settings > "$T/estado.sql"
paso "Recupero los datos"; systemctl stop "$SERVICIO"
if ! zcat "$T/base.sql.gz" | mariadb "$BASE"; then systemctl start "$SERVICIO"; alto "No terminó. Vuelve a la copia que acabo de guardar: bash restaurar.sh (es la primera de la lista)"; fi
ESQUEMA="$AQUI/schema.sql"; [ -f "$ESQUEMA" ] || ESQUEMA="$AQUI/database/schema.sql"; mariadb "$BASE" < "$ESQUEMA"; mariadb "$BASE" < "$T/estado.sql"
# La clave que abre los datos cifrados va con su copia. Las demás solo se completan si aquí faltan.
while IFS='=' read -r K V; do
  [[ "$K" =~ ^[A-Z][A-Z0-9_]*$ ]] && [ -n "$V" ] || continue
  case $K in MYSQL_URL|APP_ORIGIN|HOST|PORT|TRUST_PROXY|NOINDEX|DB_CONNECTIONS) continue ;; esac
  if [ "$K" = FE_SECRET_KEY ] || [ -z "$(dato "$CARPETA/.env" "$K")" ]; then poner "$CARPETA/.env" "$K" "$V"; fi
done < "$T/.env"
systemctl start "$SERVICIO"
responde "$PUERTO" || alto "Los datos quedaron, pero el sitio no responde. Envíame: journalctl -u $SERVICIO -n 40 --no-pager"
bien "MenuyApp volvió a la copia $MODO"
