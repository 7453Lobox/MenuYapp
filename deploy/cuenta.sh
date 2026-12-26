#!/bin/bash
# Crea la cuenta de Súper Admin o cambia la contraseña de una cuenta existente.
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=deploy/comun.sh
. "$AQUI/comun.sh"
es_root; [ -f "$FICHA" ] || alto "MenuyApp aún no está instalado."
# shellcheck source=/dev/null
. "$FICHA"
exec node "--env-file=$CARPETA/.env" "$AQUI/cuenta.mjs"
