#!/bin/bash
# Pasa MenuyApp del dominio de prueba al definitivo, que ya debe existir en Hestia y tener candado.
# Uso:  bash dominio.sh menuyapp.midominio.com
#       bash dominio.sh --volver
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=deploy/comun.sh
. "$AQUI/comun.sh"
es_root; [ -f "$FICHA" ] || alto "MenuyApp aún no está instalado. Usa instalar.sh"
# shellcheck source=/dev/null
. "$FICHA"
ENV="$CARPETA/.env"; NOTA="$CARPETA/dominio-anterior"

if [ "${1:-}" = --volver ]; then
  [ -f "$NOTA" ] || alto "No hay un cambio de dominio que deshacer."
  read -r D U T O N < "$NOTA"
  plantilla "$U" "$D" "$T"
  poner "$ENV" APP_ORIGIN "$O"; poner "$ENV" NOINDEX "${N:-}"
  systemctl restart "$SERVICIO"; rm -f "$NOTA"
  bien "$D volvió a como estaba"; exit 0
fi

NUEVO=${1:-}; dominio_valido "$NUEVO" || alto "Escribe el dominio definitivo. Ejemplo: bash dominio.sh menuyapp.midominio.com"
[ ! -f "$NOTA" ] || alto "Ya hay un cambio de dominio hecho. Para deshacerlo: bash dominio.sh --volver"
DUENO=$(dueno_de "$NUEVO"); [ -n "$DUENO" ] || alto "$NUEVO no existe en Hestia. Créalo primero, con su candado."
[ -f "/home/$DUENO/conf/web/$NUEVO/ssl/$NUEVO.pem" ] || alto "$NUEVO todavía no tiene candado (certificado) en Hestia."
VIEJA=$(plantilla_de "$DUENO" "$NUEVO")
bash "$AQUI/respaldo.sh"
echo "$NUEVO $DUENO ${VIEJA:-default} $(dato "$ENV" APP_ORIGIN) $(dato "$ENV" NOINDEX)" > "$NOTA"
plantilla "$DUENO" "$NUEVO" "node-$PUERTO"
if ! nginx -t >/dev/null 2>&1; then bash "$0" --volver; alto "El servidor web no aceptó el cambio y lo deshice."; fi
poner "$ENV" APP_ORIGIN "https://$NUEVO"; poner "$ENV" NOINDEX ""
systemctl restart "$SERVICIO"
if ! responde "$PUERTO"; then bash "$0" --volver; alto "El programa no respondió y deshice el cambio."; fi
bien "MenuyApp está en https://$NUEVO (antes mostraba la plantilla ${VIEJA:-default})"
echo "   Para deshacerlo: bash dominio.sh --volver"
