# MenuYApp en tu VPS con Hestia

MenuYApp va en su propia carpeta, base de datos y puerto. Tus otros sitios no se tocan.

## Antes de empezar
1. En Cloudflare crea un subdominio de prueba, por ejemplo `prueba`, tipo **A**, con la IP de tu VPS y la **nube gris** (solo DNS).
2. En Hestia → Archivos, sube `MenuyApp-VPS.zip` a la carpeta principal de tu usuario (`/home/xatrix`).

## Instalar
Entra por SSH como root y ejecuta, uno por uno (cambia el dominio y el usuario por los tuyos):

```bash
cd /home/xatrix && unzip -q -o MenuyApp-VPS.zip && cd menuyapp-vps
```
```bash
bash instalar.sh prueba.midominio.com xatrix
```

El instalador revisa todo antes de cambiar algo. Si el puerto 3008 está ocupado, lo dice y puedes repetir con otro al final del comando. Al terminar te pide el correo y la contraseña del Súper Admin (la contraseña no se ve al escribir).

Cuando el candado funcione, puedes poner la **nube naranja** en Cloudflare, con SSL en **Full (strict)**.

## Pasar al dominio definitivo
El sitio de prueba no aparece en buscadores. Cuando lo apruebes:

```bash
bash dominio.sh menuyapp.midominio.com
```
Para deshacerlo:
```bash
bash dominio.sh --volver
```

## Poner una versión nueva
Sube el ZIP nuevo al mismo lugar y ejecuta:

```bash
cd /home/xatrix && unzip -q -o MenuyApp-VPS.zip && cd menuyapp-vps && bash actualizar.sh
```
Guarda una copia antes y, si la nueva no arranca, vuelve sola a la anterior. Para volver tú: `bash actualizar.sh --volver`.

## Copias de seguridad
La copia diaria (4:15 a. m.) se programa sola al instalar o actualizar. Quedan 14 días en `/var/backups/menuyapp`, una carpeta que solo abre root. Para guardarlas también fuera del servidor, en Cloudflare R2:

1. En Cloudflare: **R2 Object Storage** → **Create bucket** → nombre `menuyapp-copias` → **Create bucket**. Déjalo privado.
2. En R2 → **Manage API tokens** → **Create API token**: permiso **Object Read & Write**, solo para el bucket `menuyapp-copias`. Copia la dirección S3, el **Access Key ID** y el **Secret Access Key** (este último se muestra una sola vez).
3. En el servidor, dentro de `menuyapp-vps`:
```bash
bash activar-copias.sh
```
Guarda la **clave de recuperación** que aparece fuera del servidor: sin ella las copias no se pueden abrir. En Cloudflare quedan los últimos 30 días y la primera copia de cada mes durante un año, cifradas. El estado se ve en Súper Admin → Sistema.

Ver las copias, comprobar la última y volver a una:
```bash
bash restaurar.sh
```
```bash
bash restaurar.sh --comprobar
```
```bash
bash restaurar.sh NOMBRE
```
**Si el servidor se pierde:** en el nuevo ejecuta `instalar.sh`, luego `activar-copias.sh` (pega tu clave de recuperación en el paso 5) y después `restaurar.sh NOMBRE`.

## Claves opcionales
Se escriben en `private/menuyapp/.env`. Nunca las envíes por chat. Lo que no tenga claves queda oculto.

| Función | Datos |
|---|---|
| Recuperar contraseña por correo | `SMTP_URL`, `SMTP_FROM` |
| Pagos con Wompi | los cuatro `WOMPI_…`, del mismo ambiente. Dirección de eventos: `https://TU-DOMINIO/api/public/wompi-webhook` |
| Entrar con Google, Facebook o Apple | sus claves. Dirección de regreso: `https://TU-DOMINIO/api/auth/google` (o `facebook`, `apple`) |
| Protección contra robots al entrar y registrarse | Ejecuta `bash activar-robots.sh`: pide las dos claves de Cloudflare → Turnstile y las revisa. Para apagarla: `bash activar-robots.sh --apagar` |
| Inteligencia artificial | `ANTHROPIC_API_KEY` (pago por uso) y `AI_MONTHLY_LIMIT` |

Después: `systemctl restart menuyapp`

## Si algo falla
```bash
journalctl -u menuyapp -n 40 --no-pager
```
