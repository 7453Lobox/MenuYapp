# MenuyApp

Menús digitales interactivos para restaurantes: carta con pedidos por WhatsApp sin comisión, platos en 3D y realidad aumentada, caja, cocina, meseros, domicilios y varias sedes, todo en tiempo real. Un producto de Xatrix Design.

## Probarlo en tu computador
Necesitas Node 22.12 o más nuevo y MariaDB 10.6+ (o MySQL 8).

```bash
npm install --legacy-peer-deps
```
Crea una base vacía, importa `database/schema.sql`, copia `.env.example` como `.env` y escribe `MYSQL_URL` y `APP_ORIGIN=http://localhost:3000`.
```bash
npm run account
```
```bash
npm run dev
```

## Publicarlo
[deploy/LEEME.md](deploy/LEEME.md) explica la instalación en un VPS con Hestia, las actualizaciones, las copias y cómo volver atrás.

## Carpetas
| Carpeta | Contenido |
|---|---|
| `src/routes` | Páginas y direcciones |
| `src/components` | Pantallas de la web, la carta y el panel |
| `src/lib` | Reglas; los archivos `.server.ts` solo corren en el servidor |
| `src/templates` | Las 10 plantillas |
| `database` | Estructura de la base de datos |
| `deploy` | Guiones para el VPS |
| `connector` | Conector de impresoras para Windows |

## Seguridad
Contraseñas cifradas, sesiones que el navegador no puede leer, permisos por rol y sede comprobados en el servidor, consultas con parámetros, límites de peticiones y datos separados por restaurante. Las claves viven solo en `.env`.
