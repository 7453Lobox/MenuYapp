# CLAUDE.md · MenuYApp

Contexto para futuras sesiones. Escribir siempre en **español** y en lenguaje sencillo: el dueño no es técnico.

## Qué es
SaaS y servicio «Llave en Mano» de menús digitales interactivos para restaurantes (Colombia, Latinoamérica, México y España), de Xatrix Design. Tres partes en un solo programa:
- **Web de ventas** en 6 idiomas (es, en, pt, fr, de, it): `src/routes/{-$lang}/`, `src/components/sales/`, `src/sales.css`.
- **Carta pública y panel** de cada restaurante: `/r/<nombre>`, `/r/<nombre>/carta`. **El panel es uno solo para todos:** `/panel/<nombre>` (`/r/<nombre>/admin` redirige). Mi cuenta: `/mi-cuenta`.
- **Diseño**: 10 categorías × 6 estilos (`src/templates/design.ts`), editor en `/panel/<nombre>/editor`, estilos en `src/look.css`. Sin diseño publicado, el menú se ve como la plantilla original. Las miniaturas viven en `public/t/v/`.
- **Súper Admin** de la plataforma: `/superadmin`, y la ficha de cada empresa en `/superadmin/<nombre>` (Marca, Contenido, Legal, Plan y sitio, Módulos, Cuentas por rol, Facturación, Datos de prueba, Borrar pedidos). **Todo eso es solo del Súper Admin** (`canEditSite` en el servidor); el restaurante no lo ve en su panel.

## Stack
TanStack Start + React 19 + Tailwind 4 + MySQL/MariaDB (mysql2, SQL directo). Salida `.output/server/index.mjs`. GSAP, zod, jspdf, qrcode, model-viewer.
Comandos: `npm install --legacy-peer-deps`, `npm run dev`, `npm run test`, `npm run build`, `npm run account`. Las pruebas con base de datos necesitan `TEST_MYSQL_URL` (base vacía de pruebas, nunca la real); sin ella se omiten.

## Reglas del código
- **Cada restaurante, aislado.** Toda consulta lleva `tenant_id={T}`; `db.server.ts` rechaza la que lo olvide. Las claves de react-query no llevan el restaurante: para pasar de uno a otro, enlace normal (`<a href>`), nunca navegación interna. Las consultas que miran todos los restaurantes empiezan con `/*all-tenants*/` y son solo del Súper Admin.
- Toda función del servidor para el equipo pasa por `requireActor` o `lockFor` (rol y suspensión). La sede del empleado la decide el servidor (`scope.server.ts`).
- **Todo en tiempo real.** Después de guardar algo que otros ven, llamar a `publish(...)` de `realtime.server.ts`. Vive en la memoria de UN proceso: no arrancar varios a la vez.
- Dinero en unidades menores enteras; mostrar con `fmt`/`money`.
- Todo módulo nuevo se activa por restaurante y se cobra aparte. Los cobros se calculan con `promoPrice`.
- «Medios de pago» (módulo `pagos`, `src/lib/diner-pay*`) es cómo pagan los comensales al restaurante; «Bre-B» de `provider.ts` es cómo pagan los restaurantes a MenuYApp. Nunca mezclar sus cuentas. Las cuentas del restaurante solo se entregan con el código secreto del pedido, nunca en la carta pública. Las claves de su Wompi van cifradas con `FE_SECRET_KEY`. Está en $0 y «Próximamente» hasta que se le ponga precio en Planes y precios.
- El nombre se escribe **MenuYApp**. En minúsculas quedan solo los nombres técnicos (`menuyapp`, `MenuyApp-VPS.zip`, `Conector-Impresoras-MenuyApp.zip` y la primera línea de las plantillas de Hestia, que `instalar.sh` busca así).
- Pagos por transferencia (`payment-notice.ts`, `payment-review.*`): la captura es obligatoria en el teléfono; en el computador puede ir por WhatsApp. Solo un pago en revisión a la vez. Las capturas viven en `payment_proofs`, solo las ven el Súper Admin y su restaurante, y se borran a los 12 meses. Los mensajes a clientes nunca llevan la dirección del Súper Admin.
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
- **Temas**: Marca, Oscuro y Claro (`my:super:look`); los colores están arriba en `super.css`, en `html[data-theme=…]:has(.pf)`. No escribir colores fijos en las secciones: usar las variables (`--t-ok`, `--t-bad`, `--su-bar`…). La portada es `super/Board.tsx` con datos de `board.server.ts`; cada plan, medio de pago y país conserva su color.
- **Menú**: el principal es el lateral (`SIDE` en `super/Frame.tsx`); el de arriba (`GROUPS`) es opcional y se recuerda en `my:super:menu`. Una sección nueva va en las dos listas. No cambiar la disposición sin avisar antes al dueño.
- **Gráficas** (`components/admin/charts.tsx`, `lib/hues.ts`, `charts.css`): un solo juego para este panel y el del restaurante. No dibujar barras aparte ni escribir colores: usar `Area`, `Prisms`, `Peaks`, `Ring`, `Bars`, `Spark` y los tonos de `HUE`. `<Defs />` va una vez por panel.
- **Clave temporal** (`tempPassword`): pide la contraseña del Súper Admin, dura `TEMP_HOURS`, se ve una sola vez y queda en `accounts.temp_until`. Con ella nadie entra hasta crear la suya. Quien guarde una contraseña en un sitio nuevo debe poner `temp_until=NULL`.
- **Anular pago / Devolver dinero** (`payment-reverse.*`): la fila nunca se borra. `undo_json` guarda cómo estaba el servicio antes de cada pago; quien aplique un pago en un sitio nuevo debe guardarlo con `snapshot()`. Todo ingreso se suma como `amount-refunded` con `status='paid'`.
- **Datos de prueba** (`platform-test.server.ts`): marcados con `is_test` en `tenants`, `leads` y `visits`. «Empezar en cero» pide contraseña, segundo paso si está activo, frase y una copia de las últimas 24 horas. Una tabla nueva con trabajo de los restaurantes va en `WORK`. Su prueba solo corre con `TEST_ZERO_URL` y una base que termine en `_zero`.
- **Pedidos cancelados**: no suman en ventas; usar `counted()` de `dashboard.ts`.
Las pestañas viven en `src/components/admin/super/`; los datos salen de `src/lib/control.ts` y `control.server.ts`. Los filtros van en la dirección (`useFilter`) y los comparten el mapa y la bitácora. Todo cambio importante llama a `audit(...)` con `changes` (antes y después). Cada registro va sellado con el anterior usando `FE_SECRET_KEY`: si se cambia esa clave, la bitácora aparece como alterada. Las visitas se cuentan sin cookies; la IP se guarda 30 días y se borra sola (`VISIT_IP_DAYS`, dicho también en la política de privacidad). El iPhone no dice su modelo exacto: se muestra el grupo por tamaño de pantalla. "Antes y después" solo usa datos anotados o medidos, nunca inventados.

## Comisiones, reportes y copias
- `commission.server.ts`: apagada de fábrica. Al encender un restaurante, cada pedido confirmado deja una línea fija en `commissions` con la regla de ese momento; el cancelado deja su devolución; el mes se cierra solo en `commission_cuts`. `syncOne` se puede repetir sin duplicar. La web promete «0 % de comisión»: si se activa para clientes nuevos hay que cambiar esos textos y los términos.
- `reports.server.ts`: todos los reportes devuelven tarjetas, barras y tabla con la misma forma; la pantalla, el Excel y la impresión salen de ahí.
- Dar un rol: siempre con `addToTeam` (`invites.server.ts`). Si el correo ya tenía cuenta sin comprobar, queda en `team_invites` y no hay rol hasta escribir la clave o comprobar el correo (`proven`). Nunca insertar en `user_roles` a una cuenta que ya existía sin pasar por ahí.
- Un pedido con comprobante vigente no se cancela ni vuelve a pendiente: usar `cancelOrder`/`setStatus` de `pos.server.ts`.
- Copias en `/var/backups/menuyapp` (solo root), nunca en la carpeta del sitio.
- Copias: `deploy/nube.mjs` (cifra y sube a R2), `respaldo.sh`, `activar-copias.sh`, `restaurar.sh`. Las claves de la nube viven en `/etc/menuyapp-nube.conf`, solo de root, nunca en `.env`. El estado queda en `platform_settings.backup_last`.
- `robot.server.ts`: Turnstile al entrar, registrarse, recuperar contraseña y pedir información. Si Cloudflare se cae, deja pasar.

## Publicación
Ver `deploy/LEEME.md`. `bash deploy/empaquetar.sh <carpeta>` arma el ZIP ya compilado; en el VPS, `instalar.sh`, `actualizar.sh`, `dominio.sh`, `respaldo.sh`, `activar-copias.sh` y `restaurar.sh`.
- El VPS tiene otros sitios: usar su propio puerto (3008 si está libre) y una plantilla de Hestia `node-PUERTO`. No tocar nginx a mano ni las plantillas de otros.
- NUNCA `fuser -k` ni cerrar procesos por puerto sin mirar antes con `ss -ltnp`.

## Forma de trabajar
Cambiar solo lo que se pide. Verificar con pruebas, compilación y navegador (escritorio y 360/390 px, sin desborde).

## Pendiente
- Probar con claves reales: Wompi, correo, Google/Facebook/Apple, IA y facturación electrónica (Factus, sandbox).
- Probar el conector de impresoras (`connector/`) en Windows con una impresora real, y el envío a WhatsApp y el 3D/AR en un iPhone y un Android físicos.
- Revisión de los textos legales por un abogado.
- **Portada de ventas**: los dibujos animados son `src/components/sales/Wins.tsx` (HTML propio, sin fotos de pantallas); toda cifra lleva «Ejemplo», se mueven solo a la vista y se quedan quietos con `prefers-reduced-motion`. En la calculadora de comisiones el porcentaje lo pone el dueño: no atribuir porcentajes a ninguna app. Testimonios solo reales y con permiso en `src/i18n/sales/quotes.ts`; vacío = sección oculta. Sin contadores, escasez ni cifras inventadas.
- **Documentos legales de la plataforma**: `src/i18n/sales/platform-legal.ts` (solo español), subir `LEGAL_SINCE` al cambiarlos. Los datos del responsable salen de Súper Admin → Cobros y contacto → Tus datos legales (`provider.legal`). Todo dato nuevo que se guarde en el navegador se declara en la política de cookies. «Listo en 5 minutos» es crear el menú con plantilla; «24 a 72 h» es solo Llave en Mano.

## Pedidos, estados y temas del panel
- **Un pedido nunca se esconde.** Los de la carta sin respuesta salen en `NewOrders.tsx`, arriba de todas las secciones y con o sin Caja (`incoming()` en `pos.server.ts`). Solo se van al aceptarlos o cancelarlos. No volver a poner límites de tiempo que los oculten.
- Cinco estados: Pendiente, En preparación, Terminado, En camino (solo domicilios) y Entregado. Se calculan en `stageOf` / `nextStage` / `prevStage` (`pos.ts`) a partir de `kitchen`, `dispatched_at`, `delivered_at` y `served_at`; no hay columna aparte. Lo que lleva un domiciliario lo entrega el domiciliario, no la cocina.
- «Mi pedido» (`OrderSent.tsx`) no se puede cerrar hasta la entrega (`canClose`). Vive en `localStorage` 24 h y también se abre con `?pedido=<token>` desde el mensaje de WhatsApp.
- Temas del panel: Marca (`panelCss` en `design.ts`), Oscuro y Claro (`panel.css`). Sin marca definida, Claro; con marca, la suya; lo que la persona elige manda.
- Gráficas del Resumen: `SalesBoard.tsx`. Colores fijos en `CHART`; cada plato conserva el suyo. Toda cifra dice de dónde sale. No mostrar domicilios ni descuentos: no se guardan.
