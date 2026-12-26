#!/bin/bash
# Activa las copias diarias en Cloudflare R2: pide las claves, las prueba y hace la primera copia.
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=deploy/comun.sh
. "$AQUI/comun.sh"
es_root; [ -f "$FICHA" ] || alto "MenuyApp aún no está instalado."
[ -t 0 ] || alto "Ejecuta este guion a mano: necesita que escribas las claves."
umask 077
pedir() { local v=""; while [ -z "$v" ]; do read -r -p "$1: " v; v=${v//[[:space:]]/}; done; printf -v "$2" '%s' "$v"; }
secreto() { local v=""; while [ -z "$v" ]; do read -r -s -p "$1 (no se ve al pegar): " v; echo; v=${v//[[:space:]]/}; done; printf -v "$2" '%s' "$v"; }

paso "Datos de Cloudflare R2"
pedir "1. Dirección S3 o Account ID" CUENTA
if [[ "$CUENTA" =~ ^[a-f0-9]{32}$ ]]; then DIRECCION="https://$CUENTA.r2.cloudflarestorage.com"
elif [[ "$CUENTA" =~ ^(https://[a-f0-9]{32}(\.eu|\.fedramp)?\.r2\.cloudflarestorage\.com) ]]; then DIRECCION=${BASH_REMATCH[1]}
else alto "Eso no parece ni la dirección (https://….r2.cloudflarestorage.com) ni el Account ID de 32 caracteres."; fi
pedir "2. Nombre del bucket" DEPOSITO
[[ "$DEPOSITO" =~ ^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$ ]] || alto "El nombre del bucket va en minúsculas, por ejemplo menuyapp-copias."
pedir "3. Access Key ID" IDCLAVE
secreto "4. Secret Access Key" SECRETO

CLAVE=""; NUEVA=0; [ ! -f "$NUBE" ] || CLAVE=$(dato "$NUBE" BACKUP_KEY)
if [ -z "$CLAVE" ]; then
  read -r -p "5. Si ya tienes una clave de recuperación de otro servidor, pégala. Si no, pulsa Enter: " CLAVE; CLAVE=${CLAVE//[[:space:]]/}
  if [ -z "$CLAVE" ]; then CLAVE=$("$(node_de)" "$AQUI/nube.mjs" clave); NUEVA=1; fi
fi

paso "Pruebo que se pueda guardar, leer y borrar"
FINAL=$NUBE; NUBE=$(mktemp); trap 'rm -f "$NUBE.error"; [ "$NUBE" = "$FINAL" ] || rm -f "$NUBE"' EXIT
printf 'R2_ENDPOINT=%s\nR2_BUCKET=%s\nR2_ACCESS_KEY_ID=%s\nR2_SECRET_ACCESS_KEY=%s\nBACKUP_KEY=%s\n' "$DIRECCION" "$DEPOSITO" "$IDCLAVE" "$SECRETO" "$CLAVE" > "$NUBE"
nube probar >/dev/null 2>"$NUBE.error" || alto "No funcionó: $(tail -1 "$NUBE.error")
   No cambié nada. Revisa los datos y repite: bash activar-copias.sh"
rm -f "$NUBE.error"; install -m 600 -o root -g root "$NUBE" "$FINAL"; rm -f "$NUBE"; NUBE=$FINAL
bien "Cloudflare responde bien"

if [ "$NUEVA" = 1 ]; then
  printf '\n🔑 TU CLAVE DE RECUPERACIÓN\n\n      %s\n\n   Guárdala AHORA fuera de este servidor (tu gestor de contraseñas o impresa).\n   Sin ella nadie puede abrir las copias: ni Cloudflare, ni yo, ni tú. No la envíes por chat.\n\n' "$CLAVE"
  R=""; while [ "$R" != GUARDADA ]; do read -r -p "   Cuando la tengas guardada escribe GUARDADA: " R; done
fi
programar_copias; bien "Copia automática todos los días a las 4:15 de la mañana (hora del servidor)"
paso "Primera copia"; bash "$AQUI/respaldo.sh"
paso "La descargo y la abro para comprobar que sirve"; bash "$AQUI/restaurar.sh" --comprobar
printf '\n✅ Listo. Si este servidor se daña, tus datos están a salvo.\n'
