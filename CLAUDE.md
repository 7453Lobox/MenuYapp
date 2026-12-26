# CLAUDE.md · MenuyApp

Contexto para futuras sesiones. Escribir siempre en **español** y en lenguaje sencillo: el dueño no es técnico.

## Qué es
SaaS y servicio «Llave en Mano» de menús digitales interactivos para restaurantes (Colombia, Latinoamérica, México y España), de Xatrix Design. Tres partes en un solo programa:
- **Web de ventas** en 6 idiomas (es, en, pt, fr, de, it): `src/routes/{-$lang}/`, `src/components/sales/`, `src/sales.css`.
- **Carta pública y panel** de cada restaurante: `/r/<nombre>`, `/r/<nombre>/carta`, `/r/<nombre>/admin`.
- **Súper Admin** de la plataforma: `/superadmin`.

## Stack
TanStack Start + React 19 + Tailwind 4 + MySQL/MariaDB (mysql2, SQL directo). Salida `.output/server/index.mjs`. GSAP, zod, jspdf, qrcode, model-viewer.
Comandos: `npm install --legacy-peer-deps`, `npm run dev`, `npm run test`, `npm run build`, `npm run account`. Las pruebas con base de datos necesitan `TEST_MYSQL_URL` (base vacía de pruebas, nunca la real); sin ella se omiten.

## Reglas del código
- **Cada restaurante, aislado.** Toda consulta lleva `tenant_id={T}`; `db.server.ts` rechaza la que lo olvide. Las que miran todos los restaurantes empiezan con `/*all-tenants*/` y son solo del Súper Admin.
- Toda función del servidor para el equipo pasa por `requireActor` o `lockFor` (rol y suspensión). La sede del empleado la decide el servidor (`scope.server.ts`).
- **Todo en tiempo real.** Después de guardar algo que otros ven, llamar a `publish(...)` de `realtime.server.ts`. Vive en la memoria de UN proceso: no arrancar varios a la vez.
- Dinero en unidades menores enteras; mostrar con `fmt`/`money`.
- Todo módulo nuevo se activa por restaurante y se cobra aparte. Los cobros se calculan con `promoPrice`.
- Marca, WhatsApp, cuentas y precios no se escriben en pantallas: salen de `brand`, `provider` y `billing` (editables en Súper Admin).
- En el navegador: `uid()` en vez de `crypto.randomUUID`; guardar con `lsKey` y declararlo en `CONSENT_CATS`.
- Tablas y columnas nuevas declaran su collation (`utf8mb4_unicode_ci`). `database/schema.sql` se ejecuta en cada actualización: debe poder repetirse sin borrar nada, y un cambio de columna va como `ALTER TABLE … ADD COLUMN IF NOT EXISTS`.
- Las claves van solo en `.env`, que nunca se sube a git ni al ZIP. Lo que no tenga claves queda oculto.

## Verdad en la web de ventas
La calculadora es una estimación. No inventar testimonios ni cifras. No decir que tiene inventario o recetas, ni que funciona sin internet. Facturación DIAN: «próximamente». Precios extranjeros solo con tasa del día; si no hay, en pesos.

## Precios de fábrica (`src/lib/billing.ts`; se editan en Súper Admin)
Digital Esencial $1.150.000/año · Pro $2.150.000/año + $70.000/mes (solo menú $1.500.000) · Multi-Sedes $2.650.000/año + $90.000/mes (solo menú $2.150.000; sede adicional $650.000 + $90.000/mes) · Caja $43.300, Cocina $36.700, Mesero $32.900, Domicilios $27.100, los cuatro $89.900 · 3D/AR $350.000 + $40.000/mes (incluye 10 platos, `arDishes`) · DIAN $35.000 · 10 % pagando 6 meses, 15 % pagando 12. Fuente: la propuesta comercial del dueño (24/12/2026); no hay plan mensual sin pago anual.

## Inteligencia artificial
`ai.server.ts` y `ai.ts`: leer la carta de una foto o PDF, traducir, describir y recomendar platos. Apagada sin `ANTHROPIC_API_KEY`. Tope mensual `AI_MONTHLY_LIMIT` y 15 % por restaurante.

## Súper Admin, bitácora y visitas
Las pestañas viven en `src/components/admin/super/`; los datos salen de `src/lib/control.ts` y `control.server.ts`. Los filtros van en la dirección (`useFilter`) y los comparten el mapa y la bitácora. Todo cambio importante llama a `audit(...)` con `changes` (antes y después). Cada registro va sellado con el anterior usando `FE_SECRET_KEY`: si se cambia esa clave, la bitácora aparece como alterada. Las visitas se cuentan sin cookies y sin guardar la IP. El iPhone no dice su modelo exacto: se muestra el grupo por tamaño de pantalla. "Antes y después" solo usa datos anotados o medidos, nunca inventados.

## Publicación
Ver `deploy/LEEME.md`. `bash deploy/empaquetar.sh <carpeta>` arma el ZIP ya compilado; en el VPS, `instalar.sh`, `actualizar.sh`, `dominio.sh` y `respaldo.sh`.
- El VPS tiene otros sitios: usar su propio puerto (3008 si está libre) y una plantilla de Hestia `node-PUERTO`. No tocar nginx a mano ni las plantillas de otros.
- NUNCA `fuser -k` ni cerrar procesos por puerto sin mirar antes con `ss -ltnp`.

## Forma de trabajar
Cambiar solo lo que se pide. Verificar con pruebas, compilación y navegador (escritorio y 360/390 px, sin desborde).

## Pendiente
- Probar con claves reales: Wompi, correo, Google/Facebook/Apple, IA y facturación electrónica (Factus, sandbox).
- Probar el conector de impresoras (`connector/`) en Windows con una impresora real, y el envío a WhatsApp y el 3D/AR en un iPhone y un Android físicos.
- Revisión de los textos legales por un abogado.
