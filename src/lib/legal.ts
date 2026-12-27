/**
 * Legal pages of the site (Colombia): terms, privacy, delivery, warranty, personal data and cookies.
 * Edited in Super Admin → Legal and stored in site_settings "legal"; without a saved copy the factory texts apply.
 * Pure, so the site, the panel and the server share it.
 *
 * Texts use a light format: "## Title", "- item", **bold** and [text](link). Placeholders such as {titular} are filled
 * with the restaurant data, and a line whose data is still missing is left out instead of showing a gap.
 *
 * Rules behind the texts: Ley 1480 de 2011 (arts. 7-11, 47, 50, 51, 58) with Ley 2439 de 2024, Ley 1581 de 2012,
 * Decreto 1377 de 2013 (compiled in Decreto 1074 de 2015), Ley 1935 de 2018 and Ley 124 de 1994.
 */
import { brandInfo, type Brand } from "./brand";
import { isDay } from "./service";

export const LEGAL_DOCS = {
  terminos: "Términos y condiciones",
  privacidad: "Política de privacidad",
  envios: "Política de envíos y entregas",
  garantias: "Garantías y devoluciones",
  datos: "Tratamiento de datos",
  cookies: "Política de cookies",
} as const;
export type LegalSlug = keyof typeof LEGAL_DOCS;
export const LEGAL_SLUGS = Object.keys(LEGAL_DOCS) as LegalSlug[];
export const isLegalSlug = (v: string): v is LegalSlug => Object.hasOwn(LEGAL_DOCS, v);
export const LEGAL_MAX = 20_000;

const CONTACT = `- Responsable: {titular}
- NIT o cédula: {nit}
- Establecimiento: {nombre}
- Dirección: {direccion}, {ciudad}
- Dirección de notificaciones: {notificaciones}
- Teléfono y WhatsApp: {telefono}
- Correo: {correo}`;
const SIC = "También puedes acudir a la [Superintendencia de Industria y Comercio](https://www.sic.gov.co), que protege a los consumidores y los datos personales en Colombia.";

export const LEGAL_TEXTS: Record<LegalSlug, string> = {
  terminos: `Estas condiciones aplican a los pedidos que haces en {dominio}. Al enviar un pedido declaras que las leíste y las aceptas.

## Quiénes somos
${CONTACT}

## Cómo se hace un pedido
- Eliges los platos en la carta y revisas el resumen con cantidades, precio de cada producto y total.
- Escribes tus datos, eliges cómo lo recibes y cómo pagas, y aceptas estas condiciones.
- Al pulsar «Enviar pedido por WhatsApp» el pedido queda registrado con un número y se abre WhatsApp con el resumen escrito.
- **El pedido se confirma cuando nos envías ese mensaje y te respondemos.** Antes de eso puedes corregirlo o cancelarlo sin costo.
- La conversación de WhatsApp es tu constancia del pedido.

## Precios y pago
- Los precios están en la moneda que muestra la carta e incluyen los impuestos que correspondan.
- El valor del domicilio no está incluido en el total: te lo informamos por WhatsApp antes de preparar el pedido.
- Puedes pagar con los medios que aparecen en el pedido. En la página no se piden claves ni datos de tarjetas.
- **La propina es voluntaria.** Puedes aceptarla, cambiarla o no dejarla, según la Ley 1935 de 2018.

## Productos y disponibilidad
- Las fotos son ilustrativas; la presentación puede variar.
- Si un producto se agota después de tu pedido, te avisamos para cambiarlo, quitarlo o cancelar.
- **Alergias:** nuestros platos se preparan en una cocina donde se manejan distintos alimentos, como lácteos, huevo, soya, trigo y mariscos. Si tienes una alergia o restricción, cuéntanos antes de confirmar.

## Bebidas alcohólicas
- Prohíbese el expendio de bebidas embriagantes a menores de edad (Ley 124 de 1994). Podemos pedir el documento de identidad al entregar.
- El exceso de alcohol es perjudicial para la salud.

## Cancelaciones
- Puedes cancelar sin costo mientras no hayamos empezado a preparar tu pedido.
- Podemos cancelar un pedido si no logramos comunicarnos contigo, si la dirección está fuera de la zona de entrega o si no hay disponibilidad. Si ya pagaste, te devolvemos el dinero.

## Peticiones, quejas y reclamos
Escríbenos al WhatsApp {telefono} con tu número de pedido.
También puedes escribir a {correo}.
Respondemos los reclamos a más tardar en 15 días hábiles. ${SIC}

## Uso de la página
Los textos, fotos, logos y marcas de esta página no se pueden usar sin permiso de sus titulares. No está permitido hacer pedidos falsos ni usar datos de otras personas sin su autorización.

## Ley aplicable y cambios
Se aplica la ley colombiana, en especial la Ley 1480 de 2011 (Estatuto del Consumidor). Nada de lo escrito aquí limita los derechos que te da la ley. Si cambiamos estas condiciones, los pedidos ya hechos conservan las que estaban vigentes ese día.`,

  privacidad: `Te contamos en pocas palabras qué información usamos cuando visitas {dominio}. El detalle de tus derechos y de cómo reclamar está en [Tratamiento de datos](/legal/datos).

## Qué información usamos
- **La que escribes al pedir:** nombre, celular, dirección o número de mesa, forma de pago y notas.
- **La de tu pedido:** productos, valores, fecha y estado.
- **La técnica:** nuestros proveedores de alojamiento y seguridad procesan datos como la dirección IP para que la página funcione y para evitar abusos.

No pedimos claves, datos de tarjetas ni información sensible. Si escribes en las notas una alergia u otro dato de salud, es voluntario y solo lo usamos para preparar tu pedido.

## Para qué la usamos
- Preparar, cobrar y entregar tu pedido, y hablar contigo sobre él.
- Atender reclamos y cumplir obligaciones contables, tributarias y legales.
- Conocer las ventas del restaurante y mejorar el servicio.

No vendemos tu información ni la usamos para enviarte publicidad sin tu permiso.

## Con quién la compartimos
- **WhatsApp:** el resumen del pedido se envía por esa aplicación, que tiene sus propias políticas.
- **Proveedores de tecnología** que alojan, protegen y mantienen la página, y el de facturación electrónica si pides factura. Solo pueden usarla para prestarnos el servicio.
- **Quien entrega tu domicilio,** que recibe tu nombre, celular y dirección.
- **Autoridades,** cuando la ley lo exige.

Algunos de estos proveedores pueden tener servidores fuera de Colombia.

## Cuánto tiempo la guardamos
El tiempo necesario para atender tu pedido y cumplir las obligaciones contables, tributarias y legales. Después se elimina o se deja sin datos que te identifiquen.

## Cómo la protegemos
La página usa conexión cifrada y el panel del restaurante exige usuario y contraseña, con permisos según el cargo.

## Menores de edad
Los pedidos deben hacerlos personas mayores de edad. Si crees que un menor nos dio sus datos, escríbenos para borrarlos.

## Enlaces a otros sitios
La página enlaza a WhatsApp, Google Maps y redes sociales. Lo que ocurre allí depende de las políticas de cada servicio.

## Contacto
${CONTACT}`,

  envios: `Aquí te explicamos cómo recibes tu pedido de {nombre}.

## Formas de entrega
- **Domicilio:** lo llevamos a la dirección que escribas.
- **Recoger:** lo recoges en {direccion}, {ciudad}.
- **Mesa:** te lo servimos en el restaurante.

## Zona de entrega
Zona de cobertura: {cobertura}.
Confirmamos por WhatsApp si llegamos a tu dirección antes de preparar el pedido.

## Horario
Recibimos pedidos en este horario: {horario}. Los que lleguen por fuera se atienden cuando volvamos a abrir.

## Valor del domicilio
Depende de la dirección y no está incluido en el total de la página. **Te lo informamos por WhatsApp y tú decides si aceptas antes de que preparemos el pedido.**

## Tiempo de entrega
Tiempo estimado: {tiempo}.
Al confirmar el pedido te decimos la hora aproximada. Puede cambiar por la lluvia, el tráfico o la cantidad de pedidos; si hay una demora importante te avisamos y puedes cancelar si aún no se ha despachado.

## Al recibir tu pedido
- Revisa que esté completo y en buen estado.
- Ten a la mano el valor exacto o dinos con cuánto pagas si eliges efectivo.
- Si pediste bebidas alcohólicas, debe recibirlas una persona mayor de edad.

## Si no logramos entregar
Te llamamos o te escribimos al número del pedido. Si la dirección está incompleta o nadie recibe, acordamos contigo cómo entregarlo; un segundo viaje puede tener costo y te lo diremos antes.

## Si el pedido no llega
Escríbenos al WhatsApp {telefono}. Si pagaste y no lo recibiste, te devolvemos el dinero o lo enviamos de nuevo, como prefieras. Mira también [Garantías y devoluciones](/legal/garantias).`,

  garantias: `Queremos que tu pedido llegue como lo pediste. Si algo sale mal, esto es lo que puedes hacer.

## Qué cubre la garantía
Todo producto debe llegar completo, en buen estado y como se ofreció. Puedes reclamar si:
- Falta algo o llegó un producto distinto.
- Llegó en mal estado, derramado o mal preparado.
- No corresponde a lo que decía la carta.

Por ser alimentos preparados para consumo inmediato, la garantía legal cubre el tiempo en que el producto debe conservarse apto para consumirse (artículo 8 de la Ley 1480 de 2011).

## Cómo reclamar
- Escríbenos al WhatsApp {telefono} con tu número de pedido.
- Cuéntanos qué pasó y, si puedes, envía una foto.
- Hazlo apenas lo recibas: así podemos comprobarlo y resolverlo más rápido. Avisar después no te quita los derechos que da la ley.

## Qué hacemos
Reponemos el producto, lo completamos o te devolvemos el dinero. Si la falla es nuestra, no pagas el envío. Reclamar no tiene costo.

## Derecho de retracto
La ley permite arrepentirse de una compra a distancia dentro de los 5 días hábiles siguientes a la entrega. **Ese derecho no aplica a los alimentos preparados,** porque son perecederos y se hacen según tu pedido (artículo 47 de la Ley 1480 de 2011, numerales 3, 4 y 6).
Si compraste un producto que no está en esas excepciones, escríbenos dentro de ese plazo y devuélvelo sin usar. El transporte de la devolución va por tu cuenta y te reintegramos el dinero en máximo 15 días calendario desde que devuelvas el producto y nos des los datos para hacerlo.

## Cancelar el pedido
Puedes cancelar sin costo mientras no hayamos empezado a prepararlo. Si ya pagaste, te devolvemos el dinero.

## Reversión del pago
Si pagaste con un medio electrónico, puedes pedir que se reverse el pago cuando hubo fraude, no pediste la compra, no recibiste el producto, llegó defectuoso o no era el que pediste (artículo 51 de la Ley 1480 de 2011).
Tienes 5 días hábiles desde que te enteraste o debiste recibirlo para presentarnos la queja y avisar a tu banco o billetera.

## Tiempo de respuesta
Los problemas con un pedido del día los atendemos por WhatsApp en el horario del restaurante. Todo reclamo se responde a más tardar en 15 días hábiles.
Correo para reclamos: {correo}

## Si no quedas conforme
${SIC}`,

  datos: `Esta es la política de tratamiento de datos personales de {titular}, según la Ley 1581 de 2012 y el Decreto 1377 de 2013, compilado en el Decreto 1074 de 2015.

## Responsable del tratamiento
${CONTACT}

## Qué datos tratamos
Nombre, celular, dirección de entrega o número de mesa, forma de pago, notas e historial de pedidos. Si pides factura electrónica: tipo y número de documento, nombre o razón social y correo.

## Para qué los usamos
- Registrar, preparar, cobrar y entregar tus pedidos.
- Comunicarnos contigo sobre un pedido o un reclamo.
- Emitir comprobantes y facturas, y cumplir obligaciones legales.
- Hacer estadísticas de ventas para mejorar el servicio.

Los datos se recogen, guardan, consultan, actualizan y eliminan solo para estos fines. No los vendemos.

## Tu autorización
La pedimos antes de enviar el pedido, con una casilla que tú marcas. Junto al pedido guardamos la fecha y la versión de esta política como prueba. Sin esos datos no podemos preparar ni entregar tu pedido.

## Datos sensibles y de menores
No pedimos datos sensibles, como los de salud. Si decides contarnos una alergia, no estás obligado a hacerlo y solo la usamos para ese pedido. No tratamos a sabiendas datos de menores de edad sin autorización de sus padres o representantes.

## Quién más los trata por encargo nuestro
Proveedores de alojamiento, seguridad y soporte de la página, de mensajería, de facturación electrónica y quienes hacen los domicilios. Algunos pueden estar fuera de Colombia. Todos deben proteger los datos y usarlos solo para prestarnos el servicio.

## Tus derechos
- Conocer, actualizar y corregir tus datos.
- Pedir prueba de la autorización que nos diste.
- Saber qué uso les hemos dado.
- Pedir que los eliminemos o retirar tu autorización, salvo que debamos guardarlos por una obligación legal o contractual.
- Consultarlos gratis.
- Presentar quejas ante la Superintendencia de Industria y Comercio.

## Cómo ejercerlos
La administración de {nombre} atiende estas solicitudes en el WhatsApp {telefono}.
También por correo: {correo}
Dinos tu nombre, el celular con el que pediste y qué necesitas. Podemos hacerte preguntas para comprobar que eres el titular.
- **Consultas:** respondemos en máximo 10 días hábiles. Si no alcanzamos, te decimos por qué y respondemos en los 5 días hábiles siguientes.
- **Reclamos** (corregir, actualizar, eliminar o retirar la autorización): respondemos en máximo 15 días hábiles, y hasta 8 más si te explicamos la demora. Si falta información, te la pedimos en los 5 días siguientes; si no la recibimos en 2 meses, entendemos que desististe.

Después de reclamarnos, también puedes acudir a la [Superintendencia de Industria y Comercio](https://www.sic.gov.co).

## Seguridad
Usamos conexión cifrada, cuentas personales para el equipo y permisos según el cargo.

## Vigencia
Esta política rige desde el {vigencia}. La base de datos se conserva mientras el restaurante preste el servicio y durante los plazos contables, tributarios y legales. Si hay un cambio importante, lo avisaremos en esta página antes de aplicarlo.`,

  cookies: `Las cookies y el almacenamiento del navegador son pequeños datos que una página guarda en tu equipo. {dominio} usa solo los de esta página. **No usamos cookies de publicidad ni de seguimiento, ni servicios de analítica de terceros.**

## Tú decides
La primera vez te preguntamos qué aceptas. Las necesarias no se pueden apagar porque sin ellas no funciona el pedido. Las demás están apagadas hasta que las aceptes.
Puedes cambiar tu decisión cuando quieras en «Configurar cookies», al final de cualquier página. Si retiras un permiso, borramos de tu navegador lo que se había guardado con él.
Tu decisión se guarda 12 meses; después volvemos a preguntar.

## Terceros
La página está protegida por Cloudflare, que puede usar cookies técnicas de seguridad para distinguir personas de programas automáticos.
WhatsApp, Google Maps y las redes sociales solo usan sus propias cookies si abres sus enlaces.

## Desde tu navegador
También puedes borrar o bloquear estos datos en la configuración de tu navegador. Si bloqueas los necesarios, el carrito puede dejar de funcionar.`,
};

export type Legal = {
  on: boolean;
  coverage: string;
  time: string;
  /** Date the texts are in force from (YYYY-MM-DD). It is saved with each order as proof of what the customer accepted. */
  since: string;
  /** The menu has alcoholic drinks: shows the notice about minors. */
  alcohol: boolean;
  /** Only the texts that were edited. */
  texts: Partial<Record<LegalSlug, string>>;
};
export const DEFAULT_LEGAL: Legal = { on: true, coverage: "", time: "", since: "2026-12-24", alcohol: true, texts: {} };
/** What every public page needs to know. */
export type LegalFlags = Pick<Legal, "on" | "alcohol" | "since">;

export function normalizeLegal(v: unknown): Legal {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof Legal, unknown>>;
  const text = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
  const t = (o.texts && typeof o.texts === "object" ? o.texts : {}) as Record<string, unknown>;
  return {
    on: o.on !== false, alcohol: o.alcohol !== false,
    coverage: text(o.coverage, 200), time: text(o.time, 100),
    since: typeof o.since === "string" && isDay(o.since) ? o.since : DEFAULT_LEGAL.since,
    texts: Object.fromEntries(LEGAL_SLUGS.flatMap((k) => { const x = text(t[k], LEGAL_MAX).replace(/\r\n/g, "\n"); return x && x !== LEGAL_TEXTS[k] ? [[k, x]] : []; })),
  };
}
export const longDay = (d: string) => new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

/** The factory texts follow Colombian law. In other countries the sentences that quote it are left out; what the restaurant promises stays. */
const LOCAL_LAW = /Ley \d|Leyes|Decreto|Superintendencia|ley colombiana|fuera de Colombia|art[íi]culo \d|\bNIT\b/;
export const neutral = (text: string) => text.split("\n").map((line) => {
  if (!LOCAL_LAW.test(line)) return line;
  if (line.startsWith("- ")) return null;
  const kept = line.split(/(?<=[.:])\s+(?=[A-ZÁÉÍÓÚ¿])/).filter((x) => !LOCAL_LAW.test(x)).join(" ");
  return kept || null;
}).filter((x): x is string => x !== null).join("\n");
/** Fills the placeholders; a line that needs a piece of data the restaurant has not given yet is left out. */
export function fillLegal(source: string, l: Legal, b: Brand, domain: string, country = "CO"): string {
  const text = country === "CO" ? source : neutral(source);
  const info = brandInfo(b);
  const values: Record<string, string> = {
    titular: b.legalName || b.name, nombre: b.name, nit: b.nit, correo: b.email, notificaciones: b.notify, telefono: info.phone, direccion: b.address, ciudad: info.place,
    horario: info.hours, dominio: domain, cobertura: l.coverage, tiempo: l.time, vigencia: longDay(l.since),
  };
  return text.split("\n")
    .filter((line) => [...line.matchAll(/\{(\w+)\}/g)].every((m) => values[m[1]!] !== ""))
    .map((line) => line.replace(/\{(\w+)\}/g, (all, k: string) => values[k] ?? all)).join("\n");
}

export type LegalBlock = { t: "h"; v: string } | { t: "p"; v: string } | { t: "ul"; v: string[] };
export function legalBlocks(text: string): LegalBlock[] {
  const out: LegalBlock[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim(), last = out.at(-1);
    if (!line) continue;
    if (line.startsWith("## ")) out.push({ t: "h", v: line.slice(3) });
    else if (line.startsWith("- ")) { if (last?.t === "ul") last.v.push(line.slice(2)); else out.push({ t: "ul", v: [line.slice(2)] }); }
    else out.push({ t: "p", v: line });
  }
  // A title whose lines were all left out would be empty.
  return out.filter((b, i) => b.t !== "h" || (out[i + 1] && out[i + 1]!.t !== "h"));
}
export type LegalPart = { t: "text" | "b"; v: string } | { t: "a"; v: string; href: string };
/** Bold and links. Only https://, e-mail and pages of this site are turned into links. */
export const legalParts = (line: string): LegalPart[] =>
  line.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\((?:https:\/\/|mailto:|\/(?!\/))[^\s)]+\))/).filter(Boolean).map((s): LegalPart => {
    const a = s.match(/^\[([^\]]+)\]\((https:\/\/[^\s)]+|mailto:[^\s)]+|\/(?!\/)[^\s)]+)\)$/);
    return a ? { t: "a", v: a[1]!, href: a[2]! } : /^\*\*.+\*\*$/.test(s) ? { t: "b", v: s.slice(2, -2) } : { t: "text", v: s };
  });

/** Data the law asks to show (Ley 1480 art. 50, Decreto 1377 art. 13) and is still missing in «Marca». */
export function legalMissing(b: Brand): string[] {
  return [
    !b.legalName && "Razón social", !b.nit && "NIT o cédula", !b.email && "Correo de contacto", !b.notify && "Dirección de notificaciones",
  ].filter((x): x is string => !!x);
}
