#!/bin/bash
# Pone la versión de este paquete. Guarda una copia antes y, si la nueva no responde, vuelve sola a la anterior.
# Uso:  bash actualizar.sh            (poner la versión nueva)
#       bash actualizar.sh --volver   (regresar a la versión anterior)
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=deploy/comun.sh
. "$AQUI/comun.sh"
es_root; [ -f "$FICHA" ] || alto "MenuyApp aún no está instalado. Usa instalar.sh"
# shellcheck source=/dev/null
. "$FICHA"
ANTERIOR=$(readlink -f "$CARPETA/actual")

if [ "${1:-}" = --volver ]; then
  PREVIA=$(find "$CARPETA/versiones" -mindepth 1 -maxdepth 1 -type d | sort | awk -v a="$ANTERIOR" '$0 < a' | tail -1)
  [ -n "$PREVIA" ] || alto "No hay una versión anterior guardada."
  apuntar "$PREVIA" "$CARPETA" "$USUARIO"; systemctl restart "$SERVICIO"
  responde "$PUERTO" || alto "La versión anterior tampoco responde. Envíame: journalctl -u $SERVICIO -n 40 --no-pager"
  bien "Volviste a la versión $(basename "$PREVIA")"; exit 0
fi

[ -f "$AQUI/app/server/index.mjs" ] || alto "Al paquete le falta el programa. Vuelve a subir el ZIP completo."
paso "Copia de seguridad"; bash "$AQUI/respaldo.sh"
paso "Versión nueva"
mariadb "$BASE" < "$AQUI/database/schema.sql"
colocar "$AQUI" "$CARPETA" "$USUARIO"
systemctl restart "$SERVICIO"
if responde "$PUERTO"; then
  bien "Versión nueva funcionando"
  programar_copias && bien "Copia diaria programada (4:15 a. m.)"
  [ -f "$NUBE" ] || aviso "Las copias quedan solo en este servidor. Para guardarlas también en Cloudflare: bash activar-copias.sh"
  # Quedan las 5 últimas versiones.
  find "$CARPETA/versiones" -mindepth 1 -maxdepth 1 -type d | sort -r | tail -n +6 | while read -r v; do [ "$v" = "$(readlink -f "$CARPETA/actual")" ] || rm -rf "$v"; done
else
  journalctl -u "$SERVICIO" -n 40 --no-pager > "$CARPETA/ultimo-fallo.log" 2>&1 || true
  apuntar "$ANTERIOR" "$CARPETA" "$USUARIO"; systemctl restart "$SERVICIO"
  mv "$VERSION" "$CARPETA/fallida-$(basename "$VERSION")"
  if responde "$PUERTO"; then alto "La versión nueva no arrancó y volví a la anterior: el sitio sigue en línea. Envíame el archivo $CARPETA/ultimo-fallo.log"; fi
  alto "Ni la versión nueva ni la anterior responden. Envíame el archivo $CARPETA/ultimo-fallo.log"
fi
