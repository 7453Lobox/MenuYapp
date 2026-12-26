#!/bin/bash
# Pone las claves de Cloudflare Turnstile (protección contra robots), revisa que sean las correctas y reinicia MenuyApp.
# Uso:  bash activar-robots.sh            (poner las claves)
#       bash activar-robots.sh --apagar   (quitarlas)
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=deploy/comun.sh
. "$AQUI/comun.sh"
es_root; [ -f "$FICHA" ] || alto "MenuyApp aún no está instalado."
# shellcheck source=/dev/null
. "$FICHA"
SITIO=""; SECRETA=""
if [ "${1:-}" != --apagar ]; then
  [ -t 0 ] || alto "Ejecuta este guion a mano: necesita que pegues las claves."
  printf '\nEn Cloudflare: Turnstile → tu widget → Settings. Las dos claves empiezan por 0x4.\n(No son las de R2: esas van en activar-copias.sh)\n\n'
  read -r -p "1. Site Key: " SITIO; SITIO=${SITIO//[[:space:]]/}
  [[ "$SITIO" =~ ^0x[A-Za-z0-9_-]{18,}$ ]] || alto "Esa no es la Site Key de Turnstile: debe empezar por 0x4. No cambié nada."
  read -r -s -p "2. Secret Key (no se ve al pegar): " SECRETA; echo; SECRETA=${SECRETA//[[:space:]]/}
  [[ "$SECRETA" =~ ^0x[A-Za-z0-9_-]{18,}$ ]] || alto "Esa no es la Secret Key de Turnstile: debe empezar por 0x4. No cambié nada."
  [ "$SITIO" != "$SECRETA" ] || alto "Pegaste la misma clave dos veces. No cambié nada."
  R=$(printf 'secret=%s&response=prueba' "$SECRETA" | curl -sS -m 10 -d @- https://challenges.cloudflare.com/turnstile/v0/siteverify 2>/dev/null || true)
  if grep -q 'invalid-input-secret' <<<"$R"; then alto "Cloudflare dice que la Secret Key no es válida. Cópiala de nuevo. No cambié nada."; fi
fi
poner "$CARPETA/.env" TURNSTILE_SITE_KEY "$SITIO"; poner "$CARPETA/.env" TURNSTILE_SECRET_KEY "$SECRETA"
systemctl restart "$SERVICIO"; responde "$PUERTO" || alto "El sitio no responde. Envíame: journalctl -u $SERVICIO -n 40 --no-pager"
if [ -n "$SITIO" ]; then bien "Protección encendida. Pruébala en una ventana de incógnito: https://$DOMINIO/ingresar"; else bien "Protección apagada: ya puedes entrar"; fi
