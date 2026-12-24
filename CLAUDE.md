# CLAUDE.md · HAPPY WOK

Contexto para futuras sesiones. Escribir siempre en **español**.

## Cliente
- HAPPY WOK, restaurante en Barranquilla: "especialistas en arroces al Wok y Asados". Slogan: "Sabemos lo que te hará feliz".
- Carrera 27 # 46-20 · WhatsApp 3203056948 · Instagram happywokcol · Horario 10 a. m. – 8 p. m.

## Producción
- Dominio: https://happywok.xatrix.co (VPS con Hestia, detrás de Cloudflare).
- Node en el puerto **3005**, servicio systemd `happywok.service`, plantilla de proxy Hestia `node-3005`.
- Carpeta: `/home/xatrix/web/happywok.xatrix.co/private/happy-wok`.
- Base de datos: MariaDB 11.4, `xatrix_happytrix_db`.
- Otros sitios en el mismo VPS: Cuadrados Burger :3000, Garden House :3001, menuyapp :3002, mjautopartes :3007.
- Versión en producción: **v5.7** (desplegada el 24/12/2026 según el usuario, con los pasos del README). En GitHub (`main`) está la v5.8 (botón «Aplicar» en Promociones), aún sin desplegar.

## Stack
- TanStack Start + React 19 + Tailwind 4 + MySQL/MariaDB (mysql2). Salida Nitro: `.output/server/index.mjs`.
- GSAP (animaciones de scroll: Parallax, Reveal, Pinned, Expand, Horizontal), zod, bcryptjs, jspdf, qrcode.
- Réplica adaptada de "Cuadrados Burger".
- Comandos: `npm install --legacy-peer-deps`, `npm run test` (161 pruebas en v5.7; 154 en v5.6; 137 en v5.5; 122 en v5.4; 116 en v5.3; 109 en v5.2; 108 en v5.1; 69 en v3.2), `npm run build`, `npm run account`.
- Conector de impresoras para Windows en `connector/` (se compila con `connector/build.sh`; genera `public/downloads/Conector-Impresoras-HappyWok.zip`, que sí va en git porque el panel lo ofrece).

## Funcionalidad
- Sitio público: landing animada + `/carta` (46 platos, tamaños Medio/Grande, armador Ejecutivo/Personal). Pedidos por WhatsApp con código `#HW-0000`, propina voluntaria, sugerencia de bebida en "Tu pedido". QR de mesas en PDF (2 por hoja carta) con número de mesa y NFC.
- Panel `/admin`. Roles: SuperAdmin, Propietario, Administrador, Caja, Cocina, Domiciliario, Mesero y el antiguo "Cocina / Caja" (ocupa cupo de Caja). Límite de cuentas por rol (v4.3): por defecto 1 Propietario, 1 Administrador, 2 Caja, 1 Cocina, 3 Mesero, 3 Domiciliario; editable en Super Admin (`site_settings.role_limits`, `team-rules.ts`).
- Pestañas: Dashboard, Caja, Cocina, Mis entregas, Editar menú, Menú Digital QR, Equipo, Ajustes de caja (impresoras), Suscripción, Pagos, Super Admin (datos de prueba, plan y modalidad del sitio, módulos contratados).
- Fase 1 (v3): Caja (comprobante consecutivo, cobro mixto, propina, comandas, anulación, cierre), pantalla de cocina opcional, domicilios (asignación, ticket de despacho, liquidación), impresión ESC/POS con conector local.
- Fase 2 (v4), módulo Mesero (requiere Caja):
  - Archivos: `src/lib/mesas.ts` (lógica pura), `src/lib/mesas.server.ts` (cuentas de mesa) y `src/lib/order-lines.server.ts` (validación de platos compartida con la web).
  - Pantallas: `MeseroPanel.tsx` (pestaña Mesas) y `TabsSection.tsx` (Caja → Mesas).
  - Tabla `table_tabs`; los pedidos de una mesa son rondas (`orders.tab_id`, `round_no`, `source='mesero'`). Las zonas se guardan en `pos.tableZones`. El QR usa `?mesa=N`.
  - El comprobante lleva el logo (`Ticket.logo`; ESC/POS con imagen GS v 0, generada en `printing.ts`); la comanda y la precuenta no.
  - v4.2: nombre por cuenta (`accounts.display_name`; en SQL usar `nameSql()` de `pos.server.ts`), cobro del domiciliario (`orders.courier_collected_*`, acción `collect`), liquidación con vista previa (`settlePreview`), bitácora de efectivo pendiente, alertas de cocina (`kitchen_alerts`, módulo Cocina), mesas unidas (`table_tabs.extra_tables`, `setExtras`), cajera solo «Hoy» (`canSeeAllPeriods`) y sin QR (`canSeeQr`).
  - iPhone: `__root.tsx` pone `maximum-scale=1` solo en iOS (evita el zoom al escribir); todos los campos miden 16 px en móvil.
- Fase 3 (v5.0), módulo Facturación electrónica (requiere Caja), proveedor Factus V2 (Alegra/Siigo próximamente):
  - `src/lib/einvoice.ts` (reglas puras: documento Factus, impuesto incluido, cliente, resolución) y `src/lib/einvoice.server.ts` (cola en tabla `einvoices`, cliente HTTP, credenciales cifradas AES-256-GCM con `FE_SECRET_KEY`, reintentos desde el polling de Caja).
  - Configuración en `site_settings` (`einvoice`, `einvoice_secret`). `FACTUS_BASE_URL` en el entorno solo para pruebas locales con un servidor simulado.
  - Pantallas: `EInvoiceSetup.tsx` (Super Admin), `EInvoiceQueue.tsx` (pendientes y etiqueta por comprobante), opción de datos del cliente en `ChargeDialog`.
  - Pendiente: validar contra el sandbox real de Factus (claves exactas del QR y formato de errores).
  - En código de cliente usar `uid()` de `src/lib/uid.ts`, no `crypto.randomUUID` (no existe sin https, por ejemplo al probar en la red local).

- Super Admin (v5.3): menú lateral en `SuperAdminPanel.tsx` (`GROUPS` + `content`). Marca en `src/lib/brand.ts` (reglas y valores de fábrica), `brand.server.ts` (`readBrand`), `brand-context.tsx` (`useBrand()` en pantallas) y `currentBrand()` solo para tickets en el navegador. No escribir nombre, WhatsApp, dirección ni colores del restaurante en el código.
- Cobros y contacto (v5.4): datos del proveedor (nombre, WhatsApp, cuentas) en `src/lib/provider.ts` y `provider.server.ts` (`readProvider`), guardados en `site_settings.provider`. No escribir el WhatsApp ni las cuentas del proveedor en otras partes. La frase corta del plan es `Plan.desc` en `pricing`.
- Contenido (v5.5): `src/lib/content.ts` (textos de fábrica, fotos, dominio, prefijo), `site.server.ts` (`readContent`), `site-context.tsx` (`useSiteContent()`), pantalla `ContentPanel.tsx`. No escribir textos de la landing, el dominio ni el prefijo en el código. `orderCode(n, prefix)`; Caja busca también con los prefijos anteriores.
- Servicio (v5.5): `src/lib/service.ts` (reglas) y `service.server.ts` (pagos, fechas), en `site_settings.service`; pantalla `ServicePanel.tsx` (Super Admin → Plan y sitio → Gestionar). Suspendido = web como Digital Esencial y panel bloqueado para todos menos el SuperAdmin (`lockFor` en el servidor). Mantenimiento y Eliminar responden 503 con `ClosedPage`. Eliminar no borra datos y se puede restaurar. Nada se suspende solo al vencer.
- Toda función nueva del servidor para el equipo debe pasar por `requireActor` o `lockFor`, para respetar la suspensión.
- QR de Instagram (v5.5) al final de los comprobantes (`instagramLines` en `tickets.ts`); se configura en Menú Digital QR (`brand.igQr`, `brand.igText`).
- El menú del Super Admin va fuera de la ventana, fijo a la izquierda (cajón por debajo de 1100 px); ya no hay pestaña Super Admin.
- Legal (v5.6): textos y reglas en `src/lib/legal.ts` (seis páginas en `/legal/$doc`), textos editados, zona, tiempo y vigencia en `site_settings.legal`; la razón social, el NIT, el correo y la dirección de notificaciones salen solo de la marca (`Brand.legalName`, `nit`, `email`, `notify`). Son los datos del restaurante, nunca los de Xatrix. Pantalla `LegalPanel.tsx` (Super Admin → Legal, se puede apagar). Una línea cuyo dato falta no se muestra. `orders.privacy_version` guarda la versión de la política que aceptó el cliente; el servidor rechaza pedidos web sin esa autorización.
- Cookies (v5.6): `src/lib/consent.ts`. Todo lo que se guarde en el navegador del cliente debe estar en `CONSENT_CATS` (la política lo lista) y, si no es necesario, escribirse solo si `allowed(...)`. Si se agrega analítica o publicidad: categoría nueva, subir `VERSION` y corregir el texto de la política, que hoy dice que no se usan.
- Envío del pedido (v5.6): `src/lib/wa-handoff.ts`. En PC WhatsApp abre en otra pestaña; en celular abre la app. La tienda vuelve al inicio con el carrito vacío y muestra `OrderSent`.
- Promociones (v5.7): reglas en `src/lib/promos.ts`, servidor en `promos.server.ts`, lista en `site_settings.promos` (aparte de `pricing`), pantalla `PromosPanel.tsx` y aplicación en `service.server.ts` (acción `promo`), con botón en Gestionar y, desde la v5.8 (aún sin desplegar), también en `PromosPanel.tsx`. Todo cobro de mensualidad debe calcularse con `promoPrice`, no con `periodAmount`. Una promoción cuenta como usada por `payments.promo_id`; al cliente también le cuenta un pago pendiente reciente.
- Dirección del producto: el Super Admin se llevará a MenuyApp (multiempresa, proyecto aparte). Happy Wok es un restaurante personalizado, no una plantilla.

## Precios vigentes (valores de fábrica en `src/lib/billing.ts`; desde v5.1 el SuperAdmin los edita en «Planes y precios», guardados en `site_settings.pricing`, historial en `pricing_log`; servidor: `readPricing` en `billing.server.ts`)
- Digital Esencial: $1.150.000/año, menú O landing, sin mensualidad.
- Pro Autogestionable Full: con landing $2.150.000/año + $70.000/mes; sin landing $1.500.000/año + $70.000/mes. El SuperAdmin puede regalar la landing.
- Multi-Sedes & Cadenas: con landing $2.650.000/año + $90.000/mes; sin landing $2.150.000/año + $90.000/mes. Sede adicional: + $650.000 y $90.000/mes.
- Módulos/mes: Caja $43.300 · Pantalla de cocina $36.700 · Mesero $32.900 · Domicilios $27.100 (suman $140.000). Paquete Restaurante Completo (los cuatro) $89.900/mes. Solo en Pro y Multi-Sedes. Facturación electrónica: $25.000/mes de gestión; el restaurante paga a Factus directamente.
- Descuentos: 10 % pagando 6 meses, 15 % pagando 12 meses.
- Ejemplo: Pro Full + paquete completo = $159.900/mes + anualidad.
- Competencia: Fudo, armado equivalente $281.600/mes + IVA (Avanzado 118.900 + Mesas 12.900 + Monitor de Cocina 38.900 + Tu Delivery 110.900; fu.do/es-co/precios, 24/12/2026), con usuarios ilimitados, inventario y recetas.

## Reglas de trabajo
- Cambiar solo lo que se pide. Nada "de paso".
- Antes de algo grande, presentar el plan. Si algo es ambiguo, preguntar.
- Todo lo nuevo debe ser **modular**: se activa por restaurante desde Super Admin.
- Verificar: pruebas, compilación y navegador (escritorio y celular 360/390 px, sin desborde horizontal).
- `.env` nunca se sube a git ni va en el ZIP.
- **No generar el ZIP de despliegue hasta que se pida.** Al generarlo: excluir node_modules, .output, .env y connector/dist.

### Pasos de actualización del VPS (incluir siempre con el ZIP)
Subir un ZIP con el administrador de archivos de Hestia reemplaza la carpeta completa y borra node_modules y .output; por eso siempre hay que reinstalar y compilar.
```bash
cd /home/xatrix/web/happywok.xatrix.co/private/happy-wok   # siempre volver a entrar
mariadb xatrix_happytrix_db < database/update.sql
npm install --legacy-peer-deps
npm run test
npm run build
ls -l .output/server/index.mjs   # si no existe, NO reiniciar: el sitio cae (Cloudflare "Host Error")
chown -R xatrix:xatrix /home/xatrix/web/happywok.xatrix.co/private/happy-wok
chmod 600 .env
systemctl restart happywok.service
```

### VPS: prohibido
- NUNCA `fuser -k` ni matar procesos por puerto sin verificar antes con `ss -ltnp`.
- No modificar nginx; cada sitio usa su plantilla de proxy Hestia (node-PUERTO).

### Base de datos: collations
- MariaDB 11.4 usa por defecto `utf8mb4_uca1400_ai_ci`. Las tablas de pedidos y caja usan `utf8mb4_unicode_ci`; las de cuentas (`accounts`, `user_roles`, `sessions`…) usan uca1400.
- Toda tabla o columna nueva debe **declarar su collation**. Las columnas que se cruzan con `accounts.id` deben tener la misma collation que `accounts.id`.
- `update.sql` ya corrige esto (v3.2) y debe poder ejecutarse varias veces. Probar cambios de BD contra una base con collations mezcladas.

## Pendientes conocidos
- Probar el conector de impresoras (.exe) en el PC de caja con la impresora real del cliente (modelo aún desconocido).
- Revisar el responsive en móviles.
- Completar en Super Admin → Marca → Identidad los datos legales de Happy Wok (razón social, NIT, correo, dirección de notificaciones) y en Legal la zona y el tiempo de entrega; revisión de los textos por un abogado.
- Probar el envío del pedido en un iPhone y un Android físicos.
- Probar en papel (58 y 80 mm) el QR de Instagram de la factura.
- En producción (v5.7): aplicar «Primer mes gratis» en Gestionar (o con el botón «Aplicar» de Promociones desde la v5.8) cuando el cliente confirme (hasta el 10/01/2027), revisando antes la fecha de desactivación; escribir las cuentas en Cobros y contacto y hacer un pedido de prueba en producción.
- Multi-Sedes: la app todavía maneja una sola sede (`SEDES[0]`) y el cobro no suma las sedes adicionales; falta desarrollarlo antes de venderlo.
- Fase 3: hecha con Factus; falta probar con credenciales del sandbox real e implementar Alegra y Siigo.
- Propuesta comercial vigente: `Propuesta_Happy_Wok_v2.pdf` (fuera del repositorio, en la carpeta superior; su HTML está en `Happy Wok/`). Válida hasta el 10/01/2027, con el primer mes de mensualidad gratis en Pro y Multi-Sedes. Sin comparación con Fudo y con Facturación electrónica a $35.000/mes; el sistema trae $25.000 de fábrica (se cambia en Planes y precios).
- Del README: 2FA para "Borrar todos los pedidos", límite de peticiones (configurar en Cloudflare/Hestia), fechas reales de suscripción y credenciales Wompi.
