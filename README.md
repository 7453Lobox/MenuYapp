# Happy Wok — Node + MySQL en Hestia

Destino: https://happywok.xatrix.co

## Incluido
Proyecto derivado de Cuadrados Burger v8 con la misma estructura técnica y el mismo panel, adaptado a la marca y carta de Happy Wok.

- **Sitio público nuevo** con animaciones de scroll (GSAP + ScrollTrigger): parallax en el inicio, franja en movimiento, sección fija con los 3 pasos (pinned), foto que crece a pantalla completa (expand), carrusel horizontal de los 13 arroces al bajar (scroll horizontal) y apariciones (reveal). Con «reducir movimiento» activado en el dispositivo todo se muestra estático. En celular, los pasos y el carrusel usan desplazamiento normal.
- **Carta impresa completa (46 platos y bebidas)** en `src/data/menu.ts`, con textos normalizados («porción de carne», «cervezas», «michelado»).
- **Tamaños Medio / Grande** con precio y costo de insumos propios para cada tamaño. En Dashboard y en la matriz Kasavana-Smith cada tamaño cuenta como un plato distinto.
- **Ejecutivo y Personal configurables:** el cliente elige arroz (y acompañante con pollo o cerdo en el Ejecutivo). El servidor valida la elección; queda en el pedido, en WhatsApp y en Dashboard («Ejecutivos y Personales»). No hay adicionales pagos.
- **Panel igual a Cuadrados:** Dashboard, Editar menú (vista de tarjetas y vista clásica), Menú Digital QR, Equipo y accesos, Mi contraseña, Suscripción y Pagos. Tres temas (Happy Wok, oscuro y claro). Roles SuperAdmin, Propietario, Administrador y Cocina/Caja; máximo 4 cuentas sin contar el SuperAdmin.
- Fotos y fuentes locales (Montserrat y DM Sans), MySQL, sesiones propias y carrito persistente. El ZIP incluye fuente, no dependencias instaladas ni archivos compilados: se compila en el VPS.

Cada pedido se valida y se guarda en MySQL antes de abrir WhatsApp (número 320 305 6948). En Ventas se incluyen todos los pedidos enviados, incluso los cancelados; cancelar solo cambia su estado de control interno. El costo de insumos es opcional y solo se muestra dentro del panel.

Suscripción y Pagos funcionan igual que en Cuadrados. **`database/import.sql` crea una suscripción Pro de ejemplo (18/12/2026, pagada hasta 18/01/2027, ciclo hasta 18/12/2027): ajusta esas fechas antes de entregar** con el `UPDATE` que trae comentado el archivo. Wompi queda deshabilitado hasta configurar sus cuatro credenciales reales.

### Fotos
Solo hay 4 fotos reales (bowl con queso, ejecutivo con crocante, bowl con carne y fachada). Los platos sin foto usan ilustraciones de la marca por categoría. Sube las fotos reales desde **Editar menú → Editar → Subir foto**.

## Novedades v5.8 · Botón «Aplicar» en Promociones
- Los días o meses gratis se aplican también desde Planes y precios → Promociones, con el botón **Aplicar**: muestra las fechas, pide confirmación y hace lo mismo que Gestionar. «Encender» solo publica la oferta.
- Si la promoción no incluye el plan actual, lo dice en lugar de mostrar el botón. Sin cambios en la base de datos.

## Novedades v5.7 · Promociones
- **Promociones** (Super Admin → Planes y precios): días o meses gratis, o un descuento en la mensualidad, con planes, vigencia y si la ve el cliente. Se guardan aparte: restaurar los precios de fábrica no las borra.
- Los días o meses gratis se aplican en Plan y sitio → Gestionar → «Aplicar promoción»: mueve la fecha de desactivación y deja un movimiento de $0 en Pagos. Empieza hoy, o cuando terminen los días ya pagados.
- El descuento vale para un pago y no se suma al de 6 o 12 meses: se aplica el mayor. También en Pagos y Wompi.
- Cada promoción se usa una sola vez y nunca afecta el pago anual.
- `update.sql` crea «Primer mes gratis» (Pro y Multi-Sedes, hasta el 10/01/2027). No mueve fechas hasta aplicarla.
- Base de datos: `payments.promo_id` y método `promocion`.

## Novedades v5.6 · Legal, cookies y regreso después del pedido
- Pie de página con Términos y condiciones, Privacidad, Envíos y entregas, Garantías y devoluciones, Tratamiento de datos y Cookies. Los textos se editan en Super Admin → Legal; los datos legales de la empresa se escriben en Super Admin → Marca → Identidad y de ahí los toman todas las páginas.
- Aviso de cookies: aceptar, solo necesarias o configurar. Se puede cambiar desde el pie. Rechazar borra lo que se había guardado.
- El cliente autoriza el tratamiento de sus datos antes de enviar el pedido y queda registrado (`orders.privacy_version`).
- Después de enviar el pedido la tienda vuelve al inicio con el carrito vacío y muestra el número del pedido.
- Datos de la portada ajustados en celular y logo de WhatsApp en el pie y en Visítanos.

## Novedades v5.5 · Contenido, Gestionar y QR de Instagram
- **Contenido** (Super Admin): textos y fotos de la landing, título y descripción para Google, dominio y prefijo de los pedidos. Sin nada guardado se ve igual que antes. El DNS, el certificado y `APP_ORIGIN` se cambian aparte en el servidor.
- **Gestionar** (Super Admin → Plan y sitio): período de prueba, fechas, registrar pago y activar (con efectivo y transferencia), suspender, página de mantenimiento y eliminar.
- Suspender deja la web como Digital Esencial y bloquea el panel con un aviso del motivo y lo que falta para reactivar. Eliminar cierra web y panel sin borrar datos; se restaura desde el mismo lugar.
- QR de Instagram al final de los comprobantes, configurable en Menú Digital QR.
- La sugerencia de «Tu pedido» sale a los 2 segundos, al azar, y al tocarla lleva a su categoría en la carta.
- El menú del Super Admin queda fijo a la izquierda, fuera de la ventana.
- Base de datos: `payments.method` acepta `efectivo` y `transferencia`.

## Novedades v5.4 · Super Admin «Cobros y contacto»
- Nueva sección en Comercial: nombre y WhatsApp del proveedor (quien cobra la suscripción) y cuentas de Nequi, Bancolombia y Daviplata con titular. Cada método se puede ocultar en Pagos; el servidor rechaza los ocultos.
- Se usa en Suscripción, Pagos, los avisos de pago por WhatsApp y el comprobante PDF. Pide confirmar mostrando lo que cambia.
- Se guarda en `site_settings` (`provider`); no hay tablas nuevas. Hasta que se guarde por primera vez siguen valiendo `PAY_NEQUI`, `PAY_BANCOLOMBIA` y `PAY_DAVIPLATA`; después manda lo guardado.
- La frase corta de cada plan (Suscripción) se edita en «Planes y precios» y queda en su historial.

## Novedades v5.3 · Super Admin con menú lateral y Marca
- Super Admin con menú lateral por grupos (Restaurante, Comercial, Sistema); en celular y tableta se abre como cajón. Cambiar de sección no pierde lo que se estaba editando.
- Nueva sección **Marca**: nombre, eslogan, frase, especialidad, logo, colores, dirección, mapa, WhatsApp de pedidos, redes, días y horas. Se aplica a la web, títulos para Google, icono de la pestaña, panel, QR, tickets y mensajes de WhatsApp.
- Se guarda en `site_settings` (`brand`, `brand_logo`); no hay tablas nuevas. Sin nada guardado se ve igual que antes.
- Los textos y fotos de la landing, el dominio y el prefijo de los pedidos se editan desde la v5.5 en Contenido.

## Novedades v5.2 · Planes y precios definidos
- Módulos al mes: Caja $43.300, Pantalla de cocina $36.700, Mesero $32.900 y Domicilios $27.100 (separados suman $140.000). Paquete Restaurante Completo: **$89.900**. Pro con el paquete: $159.900/mes.
- Los módulos se ofrecen solo en Pro y Multi-Sedes.
- Facturación electrónica: $25.000/mes de gestión; el restaurante contrata y paga a Factus directamente.
- Descripciones de los planes actualizadas. Son valores de fábrica: si ya hay precios guardados en «Planes y precios», mandan los guardados.

## Novedades v5.1 · Super Admin «Planes y precios»
- Nueva tarjeta en Super Admin para editar sin tocar código: planes (nombre, nombre Full, anual sin landing, valor de la landing, mensualidad, nota, características, próximamente), módulos (precio, descripción, planes donde se ofrece, próximamente), paquete (nombre, precio, módulos), descuentos de 6 y 12 meses, sede adicional y días de aviso.
- Un solo origen de precios: Suscripción, Pagos, Módulos y el cobro en el servidor (Wompi y transferencias) usan lo guardado en `site_settings.pricing`. Sin nada guardado se usan los valores de fábrica. Los cambios aplican a los pagos siguientes.
- Vista previa, avisos (paquete más caro que sus módulos, módulo sin plan), confirmación con lo que cambia, «Restaurar valores de fábrica» e historial de los últimos 50 cambios (tabla `pricing_log`).
- El paquete se cobra como paquete cuando están activos todos sus módulos. Un módulo «Próximamente» o no incluido en el plan no se puede activar.
- Suscripción muestra el límite real de cuentas (suma de «Cuentas por rol»).

## Novedades v5.0 · Fase 3: Facturación electrónica (módulo)
- Módulo «Facturación electrónica» (necesita Caja), con proveedor tecnológico **Factus** (Alegra y Siigo: próximamente). Happy Wok no habla con la DIAN: Factus numera, firma, reporta y devuelve número, CUFE y QR.
- **Super Admin → Facturación electrónica**: ambiente (pruebas o producción), credenciales del proveedor (cifradas con `FE_SECRET_KEY`, nunca se vuelven a mostrar), «Probar conexión» que trae los rangos de numeración, resolución DIAN, emisor (razón social, NIT) e impuesto al consumo (8 % incluido en los precios por defecto). Avisa si quedan pocos números o la resolución está por vencer.
- **Cobro** (pedidos y mesas, también por partes): «Consumidor final» o «Con datos del cliente» (CC, NIT, CE, pasaporte, PPT; correo para que le llegue la factura). La propina voluntaria no entra en la factura.
- **Comprobante**: número de factura, NIT, impuesto incluido, resolución, CUFE y QR (impresora térmica y navegador). En pruebas: «SIN VALIDEZ FISCAL».
- **Nunca bloquea la venta**: si el proveedor no responde, la factura queda pendiente y se reintenta sola; en Caja aparece «Facturas electrónicas por enviar» con «Reintentar». Al anular un comprobante facturado se emite la nota crédito. El cierre muestra emitidas y pendientes.
- Base de datos (`update.sql`): tabla `einvoices` con la collation de `receipts`.
- Nuevo en `.env`: `FE_SECRET_KEY` (ver pasos del VPS).
- Corrección: el ticket ya no corta las palabras más largas que el papel (las divide).

## Novedades v4.3
- **Cuentas por rol**: límite por rol en lugar del tope único de 4 cuentas. Por defecto: 1 Propietario, 1 Administrador, 2 Caja, 1 Cocina, 3 Mesero y 3 Domiciliario (meseros y domiciliarios ahora también cuentan). Se cambian por restaurante en Super Admin → «Cuentas por rol» (0 a 20). En «Equipo y accesos» se ve el uso de cada rol (ej. «Caja 1/2») y los roles sin cupo aparecen como «(completo)». El servidor también rechaza las cuentas que pasen el límite.
- Se quitaron los avisos para escribir el nombre; la tarjeta de cada empleado se lee mejor en celular.
- Sin cambios en la base de datos (los límites se guardan en `site_settings`).

## Novedades v4.2
- **Nombres**: cada cuenta tiene nombre (obligatorio al crearla; se edita en Equipo y en «Mi cuenta», antes «Mi contraseña»). Aparece en caja, comprobantes, cocina y mesas.
- **Cajera**: en el Dashboard solo ve «Hoy» (también lo exige el servidor) y ya no ve «Menú Digital QR».
- **Liquidar domiciliario**: ventana con cada domicilio, su medio de pago, totales por medio y el efectivo a recibir; al confirmar se imprime la liquidación.
- **Cierre de caja**: el aviso «sin liquidar en domiciliarios» abre la bitácora de origen; detalle de propinas (web / caja / por comprobante); el comprobante de cierre lleva las propinas, las observaciones y «Firma cajera».
- **Impresión desde el navegador**: la letra se ajusta al ancho del papel (antes los montos de la derecha se cortaban).
- **Domiciliario**: si hay que cobrar, el botón dice «Cobrar $X» y pide confirmar el pago; después aparece «Entregado» (rojo). Si el pedido aún no tiene comprobante, guarda cómo pagó y caja factura con ese medio. Botones del mismo tamaño; Mapa, Llamar y WhatsApp en una fila.
- **Cocina**: botón «Ingrediente faltante». Caja recibe la alerta con sonido («Visto» o «Marcar agotado») y el mesero un aviso corto.
- **Mesero**: carta con fotos y «Detalles» (solo lectura), aviso «Pedido agregado» con sonido, **unir mesas libres** al abrir o después (ej. «Mesa 7 + 8»).
- **Vista tarjetas / clásica**: funciona en Mesero (mapa y carta), Caja, Entregas y Cocina.
- **iPhone**: sin zoom automático al escribir (los campos usan 16 px y Safari no amplía); pellizcar para ampliar sigue funcionando.
- Base de datos (`update.sql`): `accounts.display_name`, cobro del domiciliario en `orders`, `table_tabs.extra_tables` y tabla `kitchen_alerts`, con collations declaradas. Se corrigió un paso antiguo que hacía fallar `update.sql` al ejecutarlo de nuevo con cuentas de mesero.

## Novedades v4.1
- Equipo: el rol «Cocina / Caja» ya no se ofrece al crear cuentas (las cuentas que ya lo tienen siguen funcionando). Orden de roles: Administrador, Caja, Cocina, Mesero, Domiciliario.
- Pedido por WhatsApp: se quitó la línea «Sede: …» del mensaje (restaurante de una sola sede).

## Novedades v4 · Fase 2: Mesero (módulo)
Se activa en **Super Admin → Módulos contratados → Mesero** y necesita el módulo Caja. Las zonas y los números de mesa se configuran en **Ajustes de caja → Mesas** (hasta 6 zonas y mesas del 1 al 99).
- Rol nuevo **Mesero**: en el celular solo ve la pestaña **Mesas**. No cuenta para el límite de cuentas del plan.
- **Mapa de mesas** por zonas con colores: libre, ocupada, pidió la cuenta y plato listo. El filtro «Mis mesas» muestra solo las del mesero.
- **Cuenta por mesa con rondas**: el mesero abre la mesa (número de personas), arma la ronda (tamaño, arroz, acompañante y nota por plato) y la envía. La comanda sale en la impresora de cocina, o en la pantalla de cocina si está activa, con «MESA n · RONDA n · mesero».
- **Aviso de plato listo**: cuando cocina termina una ronda, el mesero recibe sonido y aviso. Marca «Ya la llevé a la mesa».
- **Cambiar de mesa y unir mesas** (no se pueden unir mesas que ya tienen pagos) y **liberar** una mesa abierta por error.
- En **Caja → Mesas**: precuenta impresa con propina sugerida y **cobro de la mesa completo, en partes iguales o por platos**. Cada parte tiene su comprobante con el saldo pendiente. Al pagarse todo, la mesa queda libre. Anular un comprobante reabre la mesa.
- **QR de mesa**: el QR impreso lleva `?mesa=N`. El cliente que pide por WhatsApp desde ese QR ya tiene la mesa marcada, y en caja aparece «Sumar a la cuenta de Mesa N».
- En el Dashboard, las rondas de mesero aparecen como «Mesa (cobro en caja)».
- El comprobante de caja (también el de mesa) lleva el logo del restaurante: a color si se imprime desde el navegador y en blanco y negro en la impresora térmica. La comanda y la precuenta no lo llevan.
- Pantalla de cocina: la etiqueta de mesa se ve en verde y más grande.
- En el celular, los campos de nota del mesero usan letra de 16 px para que el iPhone no haga zoom al escribir.
- Base de datos: tabla nueva `table_tabs` y columnas nuevas en `orders` y `receipts`. Todo va en `update.sql`, con la collation de cada columna igualada a la de `orders` o `accounts`.

## Novedades v3.2
- Corregido de raíz el error de collation de la pestaña Caja: las tablas de cuentas (`accounts`, `user_roles`, `sessions`…) no fijaban collation y en MariaDB 11 tomaban `utf8mb4_uca1400_ai_ci`, mientras pedidos y caja usan `utf8mb4_unicode_ci`. `update.sql` ahora iguala las columnas de caja que guardan una cuenta (domiciliario, cajera, quién abre la caja) con la de `accounts`, y las instalaciones nuevas crean todas las tablas con la misma collation.

## Novedades v3.1
- Corregido: la pestaña Caja fallaba («No se pudo completar la operación») en servidores con MariaDB 11, porque las tablas de caja tenían otra collation (utf8mb4_unicode_ci frente a utf8mb4_uca1400_ai_ci). `update.sql` ahora las iguala a la de las tablas existentes.
- Pagos: las opciones de 1, 6 y 12 meses se muestran como filas, sin cortar el precio.

## Novedades v3 · Fase 1: Caja, Cocina y Domicilios (módulos)
Todo se activa por restaurante en **Super Admin → Módulos contratados**. Sin módulos, el sitio funciona igual que antes.

- **Pedido por WhatsApp con código**: cada pedido lleva `#HW-0142` en el mensaje. La caja lo confirma escribiendo el código (o tocando la tarjeta «Esperando su WhatsApp»). Los que no llegan en 30 min quedan como «No enviados» y no cuentan en el Dashboard.
- **Propina voluntaria** en «Tu pedido» (No / 5 % / 10 % / Otro). En caja se ve el valor que eligió el cliente; si no eligió, la cajera puede agregarla al cobrar. Va separada de las ventas.
- **Caja** (roles Caja, Administrador, Propietario): abrir caja con base, **Enviar comanda** y **Facturar** en cualquier orden, cobro **mixto** (efectivo con cambio, tarjeta, Nequi, Bancolombia, Daviplata, transferencia), **Comprobante de caja** con consecutivo (`HW-000123`), reimpresión, cancelación, **anulación** con motivo (solo administradores) y **cierre de caja** con efectivo esperado vs. contado.
- **Cocina**: con el interruptor «Tengo pantalla en cocina» (Ajustes de caja) aparece la pestaña Cocina con Pendiente · En preparación · Terminado, cronómetro y sonido. Sin pantalla, solo sale la comanda impresa y la caja marca «Terminado».
- **Domicilios**: rol **Domiciliario** (no cuenta en el límite de cuentas). La caja asigna, se imprime el ticket de despacho (dirección, lo que hay que cobrar y el cambio), el domiciliario marca «Entregado» desde su celular y la caja hace la **liquidación** del efectivo.
- **Impresoras**: Ajustes de caja → Impresoras. Con el **Conector de impresoras Happy Wok** (Windows, `public/downloads/Conector-Impresoras-HappyWok.zip`) los tickets salen directo en ESC/POS a una impresora USB instalada en Windows o de red (IP:9100), con corte y cajón monedero. Sin conector, se usa la impresión del navegador. Cada computador guarda sus impresoras.
- **Roles nuevos**: Caja, Cocina y Domiciliario (el anterior «Cocina / Caja» sigue funcionando).
- **Precios**: Pro $70.000/mes, Multi $90.000/mes; módulos: ver los precios vigentes en «Novedades v5.2». Pagos de 6 meses con 10 % y de 12 meses con 15 % de descuento.

**Actualizar**: los mismos pasos de siempre; `database/update.sql` es obligatorio (crea las tablas de caja y agrega columnas). Se puede ejecutar varias veces.

**Conector** (código en `connector/`): `connector/build.sh` vuelve a generar `HappyWokPrint.exe` y el ZIP. Para otro restaurante, cambia el dominio en `connector/config.json`.

## Novedades v2.3
- **QR para mesas**: PDF tamaño carta horizontal con 2 ejemplares por hoja y línea de corte.
  - Interruptor **Número de mesa**: «Todas las mesas» genera un ZIP con una hoja por cada 2 mesas (20 mesas = 10 hojas) más un PDF con todas; «Solo una mesa» genera una hoja con 2 copias de esa mesa.
  - Interruptor **Zona NFC**: agrega el icono y «Acerca tu teléfono aquí». Se pega encima una etiqueta NFC (NTAG213) grabada con el enlace de la carta.
- **Tu pedido**: miniatura del plato, cantidad entre la foto y el precio; a los 3 s sugiere una bebida (o postre, si los hay) cuando el pedido no tiene ninguna.
- **Celulares**: la página ya no queda más ancha que la pantalla (franja roja inclinada y filas de la carta); encabezado del panel en una sola línea.

## Novedades v2.2 · Correcciones
- La landing ya no tiene bloque de categorías: el menú está solo en la pestaña «Carta» (`/carta`).
- La página de la carta solo muestra el título «Menú Happy Wok» (centrado), los datos del local y la carta, con el fondo de iconos de wok en toda la página.
- Corregido: al ir de la landing a la carta sin recargar, la página se caía («This page didn't load») y quedaban pegadas las secciones «Fuego alto» y arroces. El logo vuelve siempre al hero.

## Novedades v2.1 · Fotos, modalidades del sitio y precios
- **Sonrisa de la marca** bajo «feliz.» en el hero: trazada en vector desde la imagen enviada, grande y animada.
- **Fotos reales generadas**: 9 categorías, los 2 primeros platos de cada categoría (el Ejecutivo conserva su foto original) y el paso 01 «Fuego alto». En WebP, ~2 MB en total.
- **Super Admin → «Plan y modalidad del sitio»** (solo SuperAdmin): plan, qué muestra la web y bono de landing. El cambio se ve en el sitio en menos de 15 s.
  - **Menú + Landing**: landing con animaciones + página `/carta` con pedidos.
  - **Solo menú**: `/` redirige a `/carta`; sin enlaces de la landing.
  - **Solo landing** (solo plan Esencial): `/carta` redirige a `/`; sin carrito, los botones piden por WhatsApp.
- **Precios** (anuales):
  - Digital Esencial: $1.150.000 · Menú **o** Landing.
  - Pro Autogestionable Full (con landing): $2.150.000 + $90.000/mes · sin landing: $1.500.000 + $90.000/mes.
  - Multi-Sedes & Cadenas (con landing): $2.650.000 + $90.000/mes · sin landing: $2.150.000 + $90.000/mes · + $650.000 y $90.000/mes por sede adicional.
  - **Landing de regalo**: en Pro/Multi con Menú + Landing, cobra el precio sin landing y muestra la insignia «Landing de regalo» en Suscripción.
- Base de datos: `database/update.sql` añade `subscriptions.site_mode` y `landing_bonus` (se puede ejecutar varias veces).

## Novedades v2
- **Carta en su propia página:** `https://happywok.xatrix.co/carta`. «Ver la carta», la pestaña «Carta» y las tarjetas de categorías de la página principal llevan ahí; `/carta#cat-arroces` abre una categoría directamente. El carrito es el mismo en las dos páginas.
- **QR negro y apuntando a `/carta`** por defecto (se puede cambiar en el panel).
- **Panel con más contraste** (crema, blanco y dorado) y pestaña **Pagos** reajustada para temas claros y celular.
- **Pestaña Super Admin** (solo SuperAdmin): cargar datos de prueba para el Dashboard (60 días, marcados como prueba), borrarlos sin tocar los pedidos reales, y borrar todos los pedidos con advertencia, contraseña del SuperAdmin y la frase `BORRAR TODO`. La verificación en dos pasos (2FA) queda pendiente de configurar.
- **Planes nuevos:** Digital Esencial $1.150.000/año · Pro Autogestionable $1.500.000/año + $90.000/mes · Multi-Sedes $2.150.000/año + $650.000 y $90.000/mes por sede adicional. Pro y Multi incluyen la landing principal.
- Las imágenes hiperrealistas de categorías, platos y el paso 01 se agregan cuando estén generadas (prompts en el documento compartido).

## Actualizar el VPS a v5.8 (sin tocar nginx ni otros sitios)
La app sigue en el puerto 3005 con la plantilla `node-3005`. No cambies nginx ni uses `fuser`.
Sube el ZIP desde Hestia a `/home/xatrix/web/happywok.xatrix.co/private/` y ejecuta los pasos por consola. Cada comprobación se detiene si algo no quedó bien: no sigas si una falla.

```bash
# 1) Descomprimir en una carpeta temporal y comprobar que es la versión nueva
rm -rf /root/happywok-new && mkdir -p /root/happywok-new
unzip -q -o /home/xatrix/web/happywok.xatrix.co/private/happy-wok-hestia_v5.8.zip -d /root/happywok-new
grep -c "serviceAdmin" /root/happywok-new/happy-wok/src/components/admin/PromosPanel.tsx   # debe ser mayor que 0; si no, el ZIP no es el correcto

# 2) Copiar sobre la app y comprobar la copia
cd /home/xatrix/web/happywok.xatrix.co/private/happy-wok    # siempre volver a entrar
cp -a .env /root/happywok-env-antes-v5.8                     # copia de tu configuración
cp -a /root/happywok-new/happy-wok/. .
grep -c "serviceAdmin" src/components/admin/PromosPanel.tsx    # debe ser mayor que 0; si no, los archivos no se copiaron

# 3) Respaldo, base de datos, dependencias, pruebas y compilación
mariadb-dump xatrix_happytrix_db > /root/happywok-antes-v5.8.sql && ls -lh /root/happywok-antes-v5.8.sql   # no debe pesar 0
mariadb xatrix_happytrix_db < database/update.sql
mariadb xatrix_happytrix_db -e "SHOW COLUMNS FROM orders LIKE 'privacy_version'"    # debe aparecer
mariadb xatrix_happytrix_db -e "SHOW COLUMNS FROM payments LIKE 'promo_id'; SHOW COLUMNS FROM payments LIKE 'method'"    # deben aparecer los dos; method debe incluir 'promocion'
mariadb xatrix_happytrix_db -e "SHOW COLUMNS FROM user_roles LIKE 'role'"   # debe incluir 'mesero'
mariadb xatrix_happytrix_db -e "SHOW COLUMNS FROM accounts LIKE 'display_name'; SHOW TABLES LIKE 'kitchen_alerts'; SHOW TABLES LIKE 'einvoices'; SHOW TABLES LIKE 'pricing_log'"   # deben aparecer los cuatro
grep -q '^FE_SECRET_KEY=.\{32,\}' .env || printf '\nFE_SECRET_KEY=%s\n' "$(openssl rand -hex 32)" >> .env   # solo la crea si falta; no la cambies después
npm install --legacy-peer-deps
npm run test
npm run build
ls -l .output/server/index.mjs   # debe existir y tener la hora de ahora; si no, NO reinicies (el sitio caería)

# 4) Permisos y reinicio
chown -R xatrix:xatrix /home/xatrix/web/happywok.xatrix.co/private/happy-wok
chmod 600 .env
systemctl restart happywok.service
curl -s http://127.0.0.1:3005/carta | grep -ao "<title>[^<]*"
```
Sirve igual desde cualquier versión anterior. El ZIP no trae `.env`, así que tu configuración se conserva. `update.sql` solo agrega lo que falta y se puede ejecutar más de una vez.

## Instalación nueva
1. Usa Node 22.12+ o 24 y MySQL 8 / MariaDB 10.6+, UTF-8 (utf8mb4). Necesitas acceso SSH y gestionar un servicio Node.
2. Descomprime en `/home/xatrix/web/happywok.xatrix.co/private/apps/happy-wok`, **fuera de public_html/public**. No publiques código ni `.env`.
3. Crea la base y su usuario en Hestia. Importa `database/import.sql` en esa base vacía (incluye esquema y datos iniciales). No vuelve a crear ni contiene contraseñas anteriores.
4. Copia `.env.example` como `.env`. Configura MYSQL_URL como URL `mysql://` con tus propios usuario, contraseña, host y base. Codifica caracteres especiales de la contraseña. Mantén APP_ORIGIN con el dominio real. Permisos `.env`: `chmod 600 .env`.
5. Ejecuta `npm install --legacy-peer-deps`, `npm run test` y `npm run build`.
6. Ejecuta `npm run account` en una terminal SSH. Escribe el correo del SuperAdmin inicial (`xatrixdesing@gmail.com`, reemplázalo si quieres) y una contraseña nueva (entrada oculta). Las cuentas exportadas no podrán ingresar hasta establecer una nueva contraseña. El comando también permite recuperar cuentas existentes sin revelar sus contraseñas. Protege SSH: quien administra el servidor puede restablecer accesos.
7. Inicia `npm run start`. Verifica con `curl -I http://127.0.0.1:3000`. Usa `happywok.service.example` con tu usuario y ruta real de Node para que siga activo. Instálalo como servicio systemd y habilítalo. No ejecutes la aplicación como root.
8. En Hestia, adapta una copia de las plantillas web HTTP y HTTPS para dirigir este dominio a `127.0.0.1:3000` (fragmento `nginx-location.example`). No agregues dos bloques `location /`. Asigna esa plantilla al dominio y activa certificado TLS.
9. En Cloudflare, apunta el subdominio a tu VPS y usa SSL **Full (strict)** con certificado válido. No caches `/admin`, `/reset-password` ni peticiones `/_serverFn/`. Nunca caches respuestas con cookies de sesión. Verifica que no se cacheen los cambios de menú ni los pedidos.
10. Comprueba desde el dominio: iniciar/cerrar sesión, crear un acceso, roles, editar menú, enviar un pedido de prueba y verlo en Dashboard. Elimina ese pedido de prueba desde MySQL si no debe quedar en las estadísticas.

## Actualizar una instalación existente
**No importes `database/import.sql`: sobrescribiría cambios de la carta.** No borres `.env` ni la base de datos.

1. Haz una copia de seguridad de la base y de la carpeta actual.
2. El ZIP contiene una carpeta raíz `happy-wok`. Extrae en una carpeta temporal y copia **su contenido** sobre la aplicación, no la carpeta raíz dentro de otra `happy-wok`. Conserva `.env`. Para este VPS, si subes el ZIP a `/root`:

```bash
mkdir -p /root/happywok-extraido
unzip /root/happy-wok-hestia_v1.zip -d /root/happywok-extraido
cp -a /root/happywok-extraido/happy-wok/. /home/xatrix/web/happywok.xatrix.co/private/apps/happy-wok/
```

El paquete no incluye `.env`, por lo que no reemplaza tu configuración.
3. Importa `database/update.sql` en la misma base por SSH (no necesitas phpMyAdmin):

```bash
cd /home/xatrix/web/happywok.xatrix.co/private/apps/happy-wok
mariadb -u happywok_db -p xatrix_happywok_db < database/update.sql
```

Revisa que no aparezca ningún error. La actualización solo agrega las columnas de tamaño (`price_large`, `cost_large`) si faltan; conserva cuentas, carta, pedidos, fotos, suscripción y pagos. Se puede ejecutar más de una vez.
4. Por SSH, entra a la carpeta de la aplicación y ejecuta:

```bash
npm install --legacy-peer-deps
npm run test
npm run build
chown -R xatrix:xatrix /home/xatrix/web/happywok.xatrix.co/private/apps/happy-wok
chmod 600 .env
sudo systemctl restart happywok.service
```

5. Revisa la carta, entra a `/admin`, abre **Dashboard** y haz un pedido controlado. Al enviarlo a WhatsApp debe aparecer como pendiente. Después puedes confirmarlo o cancelarlo; ambos estados siguen sumando en Ventas según la regla elegida.

## Recuperación de contraseña
Opcional: configura SMTP_URL y SMTP_FROM en `.env`, con una cuenta de correo de tu dominio y conexión TLS. Reinicia el servicio. Los enlaces vencen en 30 minutos y solo se usan una vez. Prueba un correo real antes de dar este flujo por operativo. Sin SMTP, el formulario lo comunica; el SuperAdmin puede asignar claves o puedes usar el comando SSH.
No se envían contraseñas por correo ni avisos de bienvenida.

## Seguridad y privacidad
- Credenciales MySQL/SMTP solo en `.env`, fuera de la carpeta pública. La aplicación no usa una API key pública para autenticar usuarios: utiliza cookies de sesión HttpOnly, hashes de sesión y autorización de servidor. Los hashes de contraseña no se devuelven al navegador.
- Roles separados, consultas parametrizadas y validación de datos. El límite de cuatro cuentas excluye el SuperAdmin y se comprueba bajo bloqueo transaccional. Dueño protegido; cocina/caja solo disponibilidad y consulta de pedidos.
- Los datos de clientes y pedidos solo se entregan a cuentas con acceso al panel. La carta pública no expone costos de insumos. Los precios, nombres, adicionales y salsas se vuelven a comprobar en el servidor antes de guardar un pedido.
- Cambiar contraseñas/roles revoca sesiones anteriores. Mantén HTTPS y copias de seguridad; ninguna revisión garantiza ser imposible de hackear.
- **Límite propio de peticiones pendiente de confirmación: no está implementado.** Antes de exposición pública, configura protección de intentos repetidos en Cloudflare/Hestia, con límites más estrictos para ingreso y recuperación. Su disponibilidad depende de tu plan y plantilla; no se afirma que estén activados en tu servidor.
- robots.txt/noindex no protege datos: las sesiones y permisos sí. La carta es pública para buscadores. No desactives la privacidad del panel para herramientas automatizadas.
- Los datos de cliente y carrito se guardan en ese navegador. No uses un equipo compartido para datos sensibles; borrar datos del sitio los elimina. Salir a WhatsApp no vacía el carrito.
- Guarda backups MySQL cifrados fuera del servidor, incluye imágenes/código/configuración; comprueba restauración periódicamente. No incluyas backups ni archivos .env en public_html.

## SEO/AEO/GEO y móvil
Títulos, descripciones, canonical, sitemap y datos estructurados del restaurante apuntan al dominio de arriba. Solo se incluye la dirección física de Barranquilla (Carrera 27 # 46-20) y el horario publicado por el restaurante: todos los días de 10:00 a. m. a 8:00 p. m. Esto no garantiza posiciones en Google ni menciones en IA. La carta es accesible sin sesión. El panel no se indexa.
El enlace WhatsApp usa la misma pestaña para evitar bloqueos de ventanas y mantiene el carrito. Verifica desde un iPhone físico que abre WhatsApp y vuelve correctamente; una prueba de navegador no prueba el sistema iOS instalado.

## Estado de verificación
Consulta `VERIFICACION.md`. La instalación en tu VPS, la configuración DNS/Cloudflare, SMTP y un iPhone físico requieren comprobación allí.

## Activar Wompi después
Añade a tu `.env` existente WOMPI_PUBLIC_KEY, WOMPI_PRIVATE_KEY, WOMPI_INTEGRITY_SECRET y WOMPI_EVENTS_SECRET. Todas deben ser del mismo ambiente (prueba o producción). No copies `.env.example` sobre `.env` ni compartas las claves en mensajes. Reinicia el servicio tras configurar.

URL de eventos: `https://happywok.xatrix.co/api/public/wompi-webhook`. Debe aceptar POST sin inicio de sesión ni desafíos de Cloudflare, manteniendo la verificación de firma dentro de la aplicación. La confirmación revisa monto y moneda contra el pago registrado y consulta a Wompi por ID desde el servidor con la llave privada. Nunca activa por el retorno del navegador. Prueba primero con el ambiente de pruebas y revisa un pago completo antes de usar dinero real.

Desde la v5.4 las cuentas se editan en Super Admin → Cobros y contacto. PAY_NEQUI, PAY_BANCOLOMBIA y PAY_DAVIPLATA solo valen mientras no se haya guardado nada allí: son textos públicos opcionales con el número/cuenta de destino de las renovaciones. Si no se configuran, la pestaña permite solicitar los datos por WhatsApp; no inventa cuentas. Un clic en «Ya pagué» solo registra una solicitud pendiente, no certifica una transferencia. El SuperAdmin debe comprobarla antes de confirmar. El módulo no bloquea el panel al vencer ni envía correos automáticos de cobro.

Documentación Wompi: https://docs.wompi.co/docs/colombia/seguimiento-de-transacciones/ y https://docs.wompi.co/docs/colombia/eventos/.
