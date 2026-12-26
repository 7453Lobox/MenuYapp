#!/bin/bash
# Arma el ZIP para el VPS: programa ya compilado, base de datos, plantillas y guiones. Sin .env ni datos.
# Uso:  bash deploy/empaquetar.sh carpeta-de-salida
set -euo pipefail
cd "$(dirname "$0")/.."
SALIDA=$(realpath "${1:?Indica la carpeta de salida}")
L=$(mktemp); npx vite build >"$L" 2>&1 || { cat "$L"; exit 1; }; rm -f "$L"
[ -f .output/server/index.mjs ] || { echo "No se generó el programa"; exit 1; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; P="$T/menuyapp-vps"; mkdir -p "$P/database"
cp -a .output "$P/app"
npx rolldown scripts/account.mjs --platform node --format esm --file "$P/cuenta.mjs" >/dev/null
cp database/schema.sql "$P/database/"; cp .env.example "$P/env.ejemplo"
cp -a deploy/plantillas deploy/comun.sh deploy/instalar.sh deploy/actualizar.sh deploy/respaldo.sh deploy/restaurar.sh deploy/activar-copias.sh deploy/activar-robots.sh deploy/nube.mjs deploy/dominio.sh deploy/cuenta.sh deploy/LEEME.md "$P/"
if find "$P" -name '.env' | grep -q .; then echo "Hay un .env en el paquete: no se genera"; exit 1; fi
rm -f "$SALIDA/MenuyApp-VPS.zip"; (cd "$T" && zip -qr "$SALIDA/MenuyApp-VPS.zip" menuyapp-vps)
ls -lh "$SALIDA/MenuyApp-VPS.zip"
