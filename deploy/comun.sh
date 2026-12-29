# Piezas compartidas por los guiones de MenuYApp. No se ejecuta solo.
# shellcheck shell=bash disable=SC2034
HESTIA_BIN=/usr/local/hestia/bin
HESTIA_TPL=/usr/local/hestia/data/templates/web/nginx
SERVICIO=menuyapp.service
FICHA=/etc/menuyapp.conf

bien() { printf '  ✅ %s\n' "$1"; }
aviso() { printf '  ⚠️  %s\n' "$1"; }
paso() { printf '\n▶ %s\n' "$1"; }
alto() { printf '\n⛔ %s\n' "$1" >&2; exit 1; }

es_root() { [ "$(id -u)" = 0 ] || alto "Entra como root (o con sudo -i) y repite el comando."; }
dominio_valido() { [[ "$1" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]]; }
# Dueño en Hestia de un dominio que ya existe.
dueno_de() { local d; for d in /home/*/web/"$1"; do [ -d "$d" ] && { d=${d#/home/}; echo "${d%%/*}"; return; }; done; return 0; }
plantilla_de() { "$HESTIA_BIN/v-list-web-domain" "$1" "$2" shell | awk '/^PROXY:/ {print $2; exit}'; }
# Cambia la plantilla de UN dominio y recarga el servidor web.
plantilla() { "$HESTIA_BIN/v-change-web-domain-proxy-tpl" "$1" "$2" "$3" && "$HESTIA_BIN/v-restart-proxy" yes; }
# Lee un dato del .env sin ejecutarlo.
dato() { sed -n "s/^$2=//p" "$1" | tail -1; }
# Cambia o agrega un dato del .env.
poner() { local t; t=$(mktemp); grep -v "^$2=" "$1" > "$t" || true; echo "$2=$3" >> "$t"; cat "$t" > "$1"; rm -f "$t"; }
# Espera hasta 20 segundos a que el programa conteste bien, incluida la base de datos.
responde() {
  local i
  for i in $(seq 1 20); do
    if curl -fsS -o /dev/null -m 5 "http://127.0.0.1:$1/" 2>/dev/null && curl -fsS -o /dev/null -m 5 "http://127.0.0.1:$1/demo/brasa" 2>/dev/null; then return 0; fi
    sleep 1
  done
  return 1
}
# Copia el programa a una carpeta nueva y deja `actual` apuntando a ella. Devuelve la carpeta en VERSION.
colocar() {
  local origen=$1 carpeta=$2 usuario=$3
  VERSION="$carpeta/versiones/$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$VERSION"
  cp -a "$origen/app/." "$VERSION/"
  chown -R "$usuario:$usuario" "$carpeta/versiones"
  apuntar "$VERSION" "$carpeta" "$usuario"
}
apuntar() { ln -sfn "$1" "$2/actual.nuevo"; mv -Tf "$2/actual.nuevo" "$2/actual"; chown -h "$3:$3" "$2/actual"; }
# --- Copias de seguridad. Todo esto es solo de root: ni el sitio web puede leer las claves de la nube.
GUIONES=/usr/local/lib/menuyapp
NUBE=/etc/menuyapp-nube.conf
TAREA=/etc/cron.d/menuyapp
RESPALDOS=/var/backups/menuyapp
UNIDAD=/etc/systemd/system/$SERVICIO
node_de() { local n; n=$(sed -n 's/^ExecStart=\([^ ]*\).*/\1/p' "$UNIDAD" 2>/dev/null | head -1); [ -x "$n" ] && echo "$n" || command -v node; }
# Deja DIR lista: solo root entra. Trae lo que había en la carpeta del sitio, que el propio sitio podía leer o borrar.
carpeta_copias() {
  local vieja="$CARPETA/copias"; DIR=$RESPALDOS
  [ ! -L "$DIR" ] || alto "$DIR es un acceso directo y no una carpeta. Escríbeme antes de seguir."
  install -d -m 700 -o root -g root "$DIR"
  if [ -d "$vieja" ] && [ ! -L "$vieja" ]; then
    # Solo archivos con nombre de copia; nunca accesos directos.
    find "$vieja" -maxdepth 1 -type f \( -name '[0-9]*-[0-9]*.sql.gz' -o -name '[0-9]*-[0-9]*.env' -o -name antes-de-restaurar.env -o -name .ultima-nube \) -exec mv -n -t "$DIR" -- {} + || aviso "Algunas copias siguen en $vieja (¿falta espacio?)"
    find "$DIR" -maxdepth 1 -type l -delete
    find "$DIR" -maxdepth 1 -type f -exec chown root:root {} + -exec chmod 600 {} +
    find "$vieja" -mindepth 1 -maxdepth 1 -type d -name '.trabajo.*' -exec rm -rf {} +
    if rmdir "$vieja" 2>/dev/null; then bien "Las copias anteriores pasaron a $DIR"; else aviso "Quedaron archivos en $vieja: revísalos."; fi
  fi
}
# Ejecuta una orden de la nube con las claves de su archivo. Nunca se ven en la lista de programas.
nube() ( local k; for k in R2_ENDPOINT R2_BUCKET R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY BACKUP_KEY; do export "$k=$(dato "$NUBE" "$k")"; done; "$(node_de)" "$AQUI/nube.mjs" "$@" )
# Deja los guiones de copia en una carpeta de root y programa la copia diaria a las 4:15.
programar_copias() {
  install -d -m 755 -o root -g root "$GUIONES"
  if [ "$AQUI" != "$GUIONES" ]; then
    install -m 755 -o root -g root "$AQUI/respaldo.sh" "$AQUI/restaurar.sh" "$AQUI/activar-copias.sh" "$GUIONES/"
    install -m 644 -o root -g root "$AQUI/comun.sh" "$AQUI/nube.mjs" "$AQUI/database/schema.sql" "$GUIONES/"
  fi
  if [ -f "$TAREA" ] && grep -vE '^[[:space:]]*(#|$)' "$TAREA" | grep -qv 'respaldo\.sh'; then aviso "$TAREA tiene otras tareas y no lo cambié."; return 0; fi
  printf '# Copia diaria de MenuYApp\n15 4 * * * root bash %s/respaldo.sh >/dev/null 2>&1\n' "$GUIONES" > "$TAREA"; chmod 644 "$TAREA"
}
