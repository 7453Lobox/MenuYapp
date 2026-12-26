#!/bin/bash
# Instala MenuyApp en un servidor con Hestia, en su propia carpeta, base de datos y puerto.
# Uso:  bash instalar.sh prueba.midominio.com [usuario-hestia] [puerto]
# No modifica ningún otro sitio. Si algo no cuadra, se detiene ANTES de tocar nada.
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=deploy/comun.sh
. "$AQUI/comun.sh"

DOMINIO=${1:-}; USUARIO=${2:-}; PUERTO=${3:-3008}
es_root
dominio_valido "$DOMINIO" || alto "Escribe el dominio de prueba. Ejemplo: bash instalar.sh prueba.midominio.com"
[[ "$PUERTO" =~ ^[0-9]{4,5}$ ]] || alto "El puerto debe ser un número, por ejemplo 3008."

paso "Reviso el servidor (todavía no cambio nada)"
[ -x "$HESTIA_BIN/v-list-web-domain" ] || alto "No encuentro Hestia en este servidor."
[ -f "$AQUI/app/server/index.mjs" ] || alto "Al paquete le falta el programa. Vuelve a subir el ZIP completo."
[ ! -e "$FICHA" ] || alto "MenuyApp ya está instalado. Para poner una versión nueva usa: bash actualizar.sh"
[ ! -e "/etc/systemd/system/$SERVICIO" ] || alto "Ya existe un servicio llamado menuyapp en este servidor. Avísame y lo revisamos; no lo he tocado."
NODE=$(readlink -f "$(command -v node || true)" || true)
[ -n "$NODE" ] || alto "Falta Node en el servidor."
"$NODE" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=12)||(a===20&&b>=19)?0:1)' || alto "Node es muy antiguo ($("$NODE" -v)). Hace falta 20.19, 22.12 o más nuevo."
case $NODE in /root/*) alto "Node está instalado solo para root ($NODE) y el sitio no podría usarlo. Avísame y lo resolvemos." ;; esac
if ss -ltnH | awk '{print $4}' | grep -qE "[:.]$PUERTO\$"; then alto "El puerto $PUERTO está ocupado por otro programa. Repite con otro: bash instalar.sh $DOMINIO ${USUARIO:-usuario} 3009"; fi
[ ! -e "$HESTIA_TPL/node-$PUERTO.tpl" ] || grep -q "MenuyApp" "$HESTIA_TPL/node-$PUERTO.tpl" || alto "Hestia ya tiene una plantilla node-$PUERTO de otro proyecto. Repite con otro puerto: bash instalar.sh $DOMINIO ${USUARIO:-usuario} 3009"
EXISTE=$(dueno_de "$DOMINIO")
[ -z "$EXISTE" ] || [ -z "$USUARIO" ] || [ "$EXISTE" = "$USUARIO" ] || alto "$DOMINIO pertenece al usuario $EXISTE de Hestia, no a $USUARIO."
USUARIO=${EXISTE:-${USUARIO:-$(stat -c %U "$AQUI")}}
[ "$USUARIO" != root ] || alto "Dime el usuario de Hestia: bash instalar.sh $DOMINIO tu-usuario"
"$HESTIA_BIN/v-list-user" "$USUARIO" >/dev/null 2>&1 || alto "El usuario $USUARIO no existe en Hestia."
CARPETA="/home/$USUARIO/web/$DOMINIO/private/menuyapp"
[ ! -e "$CARPETA" ] || alto "Ya existe la carpeta $CARPETA. No la toco; revísala primero."
if [ -n "$EXISTE" ]; then
  ANTES=$(plantilla_de "$USUARIO" "$DOMINIO")
  case $ANTES in node-*) alto "$DOMINIO ya muestra otro programa ($ANTES). Usa un subdominio nuevo para la prueba." ;; esac
else ANTES=default; fi
BASE="${USUARIO}_menuyapp"
BASES=$(mariadb -N -e "SHOW DATABASES" 2>/dev/null) || alto "La base de datos del servidor no contesta. Revisa en Hestia → Servidor que MariaDB esté encendida."
if grep -qx "$BASE" <<<"$BASES"; then alto "Ya existe la base de datos $BASE. No la toco; revísala primero."; fi
[ "$(df -Pm "/home/$USUARIO" | awk 'NR==2 {print $4}')" -gt 500 ] || alto "Queda menos de 500 MB libres en el disco."
bien "Node $("$NODE" -v), puerto $PUERTO libre, usuario $USUARIO"

# Si algo falla a medias, se borra solo lo que este guion acaba de crear, para poder repetirlo limpio.
CREE_CARPETA=0; CREE_BASE=0; CREE_SERVICIO=0; CONECTADO=0; TERMINADO=0
deshacer() {
  [ "$TERMINADO" = 0 ] || return 0
  set +e
  if [ "$CONECTADO" = 1 ]; then plantilla "$USUARIO" "$DOMINIO" "${ANTES:-default}" >/dev/null 2>&1; fi
  if [ "$CREE_SERVICIO" = 1 ]; then
    journalctl -u "$SERVICIO" -n 40 --no-pager > /root/menuyapp-fallo.log 2>&1
    systemctl disable --now "$SERVICIO" >/dev/null 2>&1; rm -f "/etc/systemd/system/$SERVICIO" "$FICHA"; systemctl daemon-reload
  fi
  if [ "$CREE_BASE" = 1 ]; then "$HESTIA_BIN/v-delete-database" "$USUARIO" "$BASE" >/dev/null 2>&1; fi
  if [ "$CREE_CARPETA" = 1 ]; then rm -rf "$CARPETA"; fi
  printf '\n↩️  La instalación no terminó y quité lo que había creado. Tus otros sitios siguen igual.\n' >&2
}
trap deshacer EXIT

paso "Dominio"
if [ -z "$EXISTE" ]; then "$HESTIA_BIN/v-add-web-domain" "$USUARIO" "$DOMINIO" '' yes none; bien "$DOMINIO creado en Hestia"; else bien "$DOMINIO ya estaba en Hestia"; fi

paso "Programa y base de datos"
mkdir -p "$CARPETA"; CREE_CARPETA=1
CLAVE=$(openssl rand -hex 24)
"$HESTIA_BIN/v-add-database" "$USUARIO" menuyapp menuyapp "$CLAVE" mysql; CREE_BASE=1
mariadb "$BASE" < "$AQUI/database/schema.sql"
( umask 077
  cp "$AQUI/env.ejemplo" "$CARPETA/.env"
  poner "$CARPETA/.env" MYSQL_URL "mysql://$BASE:$CLAVE@127.0.0.1:3306/$BASE"
  poner "$CARPETA/.env" APP_ORIGIN "https://$DOMINIO"
  poner "$CARPETA/.env" PORT "$PUERTO"
  poner "$CARPETA/.env" FE_SECRET_KEY "$(openssl rand -hex 32)"
  poner "$CARPETA/.env" NOINDEX 1 )
chmod 600 "$CARPETA/.env"; chown "$USUARIO:$USUARIO" "$CARPETA" "$CARPETA/.env"
colocar "$AQUI" "$CARPETA" "$USUARIO"
CREE_SERVICIO=1
sed -e "s|@USUARIO@|$USUARIO|g; s|@CARPETA@|$CARPETA|g; s|@NODE@|$NODE|g; s|@DOMINIO@|$DOMINIO|g" "$AQUI/plantillas/menuyapp.service" > "/etc/systemd/system/$SERVICIO"
printf 'USUARIO=%s\nDOMINIO=%s\nCARPETA=%s\nBASE=%s\nPUERTO=%s\n' "$USUARIO" "$DOMINIO" "$CARPETA" "$BASE" "$PUERTO" > "$FICHA"
systemctl daemon-reload; systemctl enable --now "$SERVICIO"
responde "$PUERTO" || alto "El programa no arrancó. Envíame el archivo /root/menuyapp-fallo.log"
bien "MenuyApp funciona dentro del servidor"

paso "Conecto el dominio"
for x in tpl stpl; do sed "s/@PUERTO@/$PUERTO/g" "$AQUI/plantillas/node.$x" > "$HESTIA_TPL/node-$PUERTO.$x"; chmod 644 "$HESTIA_TPL/node-$PUERTO.$x"; done
CONECTADO=1
plantilla "$USUARIO" "$DOMINIO" "node-$PUERTO"
nginx -t >/dev/null 2>&1 || alto "El servidor web no aceptó la configuración. Envíame lo que muestra: nginx -t"
TERMINADO=1
bien "$DOMINIO conectado"
programar_copias; bien "Copia diaria programada (4:15 a. m.). Para guardarla también en Cloudflare: bash activar-copias.sh"

paso "Candado (HTTPS)"
if [ -f "/home/$USUARIO/conf/web/$DOMINIO/ssl/$DOMINIO.pem" ]; then bien "Ya tenía certificado"
elif "$HESTIA_BIN/v-add-letsencrypt-domain" "$USUARIO" "$DOMINIO"; then
  "$HESTIA_BIN/v-add-web-domain-ssl-force" "$USUARIO" "$DOMINIO" >/dev/null 2>&1 || true
  bien "Certificado instalado"
else aviso "No se pudo crear todavía. Revisa que $DOMINIO apunte a este servidor (en Cloudflare, nube gris) y luego ejecuta:
     $HESTIA_BIN/v-add-letsencrypt-domain $USUARIO $DOMINIO"; fi

paso "Tu cuenta de Súper Admin"
if [ -t 0 ]; then
  (cd "$CARPETA" && "$NODE" "--env-file=$CARPETA/.env" "$AQUI/cuenta.mjs") || aviso "La cuenta no quedó creada. Repite: bash cuenta.sh"
else aviso "Créala con: bash cuenta.sh"; fi
printf '\n✅ Listo: https://%s\n   Entra en https://%s/ingresar\n' "$DOMINIO" "$DOMINIO"
