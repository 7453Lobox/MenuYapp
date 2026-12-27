import { LEGAL_LABEL, type Provider } from "@/lib/provider";

/**
 * Legal documents of the platform itself (not of each restaurant). Spanish is the version that applies.
 * {{QUIEN}} becomes the data of Super Admin → Cobros y contacto → Tus datos legales; what is empty is not mentioned.
 * Raise LEGAL_SINCE when a text changes.
 */
export const LEGAL_SINCE = "27 de diciembre de 2026";
export function legalText(text: string, l: Provider["legal"]) {
  const who = [`- **Responsable:** ${l.name || "Xatrix Design"}`, ...(["id", "address", "city", "phone"] as const).filter((k) => l[k]).map((k) => `- **${LEGAL_LABEL[k]}:** ${l[k]}`), "- **Correo:** [hola@menuyapp.com](mailto:hola@menuyapp.com)"];
  return text.replaceAll("{{QUIEN}}", who.join("\n").replaceAll("**NIT o cédula:**", "**Identificación:**"));
}

export const PLATFORM_LEGAL = {
  terminos: { title: "Términos y condiciones", text: `Estas condiciones aplican a los negocios que usan MenuYApp, un servicio de Xatrix Design. Al crear tu menú declaras que las leíste y las aceptas.

## Quién presta el servicio
{{QUIEN}}

## Qué incluye
MenuYApp te da una carta digital, la recepción de pedidos y los módulos que contrates. Lo que incluye cada plan está en [Precios](/precios).

## Tu cuenta
- Los datos que registras deben ser reales y tuyos o de tu negocio.
- Cuidas tu contraseña y decides qué personas de tu equipo entran y con qué permiso.
- Respondes por la carta que publicas: precios, fotos, ingredientes, alérgenos e impuestos.

## Prueba y pagos
- La prueba dura 14 días y no pide tarjeta. Al terminar no se cobra nada de forma automática.
- El precio que vale es el que ves en [Precios](/precios) el día en que pagas. Si cambia después, el nuevo aplica desde tu siguiente renovación.
- Los planes se pagan por año y los módulos por mes, en pesos colombianos.
- No cobramos comisión por pedido. Si usas una pasarela de pagos, ella cobra su propia tarifa.
- Si no renuevas, el panel queda en pausa y conservamos tus datos para que puedas volver.

## Servicio Llave en Mano
Tú nos entregas la carta, las fotos y tu marca, y nosotros montamos el menú. El plazo de 24 a 72 horas empieza cuando recibimos el material completo y el pago. Antes de publicar te lo mostramos para que lo revises.

## Retracto y cancelación
Si eres consumidor en Colombia, puedes retractarte dentro de los 5 días hábiles siguientes a la compra, con las excepciones de la Ley 1480 de 2011, entre ellas los servicios que ya empezaron con tu acuerdo y los hechos a tu medida. Puedes cancelar la renovación cuando quieras. Los pasos y los plazos están en [Garantías y devoluciones](/garantias).

## Pedidos de tus clientes
La venta es entre tu restaurante y tu cliente. MenuYApp transmite el pedido, pero no prepara, entrega ni cobra la comida.

## Contenido
Tu marca, tus fotos y tu carta son tuyas. Nos autorizas a guardarlas y mostrarlas para prestarte el servicio. El programa, las plantillas y la marca MenuYApp son de Xatrix Design.

## Uso indebido
No se permite publicar contenido ilegal, suplantar a otro negocio, atacar el servicio ni copiar datos de otros restaurantes con herramientas automáticas. Podemos suspender una cuenta que lo haga.

## Disponibilidad
Trabajamos para que el servicio esté siempre activo, pero puede haber pausas por mantenimiento o fallas de terceros, como internet o WhatsApp.

## Responsabilidad
Respondemos por el servicio que prestamos. No respondemos por los precios, ingredientes o promesas que publique el restaurante, ni por fallas de servicios ajenos. Nada de esto limita los derechos que la ley les da a los consumidores.

## Tus datos
Cómo cuidamos la información está en la [Política de privacidad](/privacidad), en [Tratamiento de datos](/tratamiento-de-datos) y en la [Política de cookies](/cookies).

## Cambios y ley aplicable
Si cambiamos algo importante, te avisamos por correo antes de que empiece a regir. Estas condiciones se rigen por la ley colombiana. Si eres consumidor en otro país, conservas además los derechos que tu ley no permite quitarte.

## Contacto
Escríbenos a [hola@menuyapp.com](mailto:hola@menuyapp.com).` },
  privacidad: { title: "Política de privacidad", text: `Xatrix Design, responsable de MenuYApp, trata tus datos según la Ley 1581 de 2012 de Colombia y, para personas en la Unión Europea, el Reglamento General de Protección de Datos.

## Quién responde
{{QUIEN}}

## Qué datos usamos
- **De quien crea una cuenta:** nombre, correo, contraseña cifrada, país, WhatsApp y datos del restaurante.
- **De quien nos escribe:** nombre, forma de contacto y mensaje.
- **De quien pide en un restaurante:** nombre, teléfono, dirección y pedido. En ese caso el responsable es el restaurante y nosotros los tratamos por encargo suyo.
- **De seguridad:** cuando entras a un panel o cambias algo, guardamos la fecha, la dirección de internet, el país y el tipo de equipo, para proteger las cuentas y saber quién hizo cada cambio.
- **De visitas:** contamos las visitas sin cookies. Anotamos la página, la dirección de internet, el país, la ciudad aproximada, el tipo de equipo y el sitio desde el que llegaste. El código que evita contar dos veces a la misma persona cambia cada día. La dirección de internet se borra a los 30 días. Si tu navegador pide no ser rastreado, no contamos tu visita.
- **De pagos por transferencia:** la captura del comprobante que nos envías. Solo la ven tu restaurante y nuestro equipo de pagos, y se borra a los 12 meses.
- **Cartas que subes:** si usas la lectura de cartas, la foto o el PDF se envía a un proveedor de inteligencia artificial solo para extraer los platos. No guardamos el archivo.

## Para qué
- Prestar el servicio, dar soporte y cobrar el plan.
- Proteger las cuentas y prevenir fraudes.
- Responder tus mensajes. No vendemos tus datos ni los usamos para publicidad de terceros.

## Con quién se comparten
Solo con quienes hacen falta para prestar el servicio: el proveedor del servidor, el del correo, la red que protege el sitio y comprueba que no seas un robot, el que guarda las copias de seguridad cifradas, el de inteligencia artificial cuando usas esas funciones y Wompi cuando pagas. Si entras con Google, Facebook o Apple, recibimos de ellos tu nombre y tu correo.

## Cuánto tiempo
Mientras tengas tu cuenta y después el tiempo que exijan las normas contables. Puedes pedir que los borremos antes cuando la ley lo permita.

## Tus derechos
Puedes conocer, corregir, actualizar, descargar o pedir que eliminemos tus datos, y retirar tu autorización, escribiendo a [hola@menuyapp.com](mailto:hola@menuyapp.com). Los pasos y los plazos están en [Tratamiento de datos](/tratamiento-de-datos). Si no quedas conforme, puedes acudir a la [Superintendencia de Industria y Comercio](https://www.sic.gov.co).

## Lo que guarda tu navegador
La web de MenuYApp guarda lo necesario para que entres a tu panel y recuerda la moneda que elegiste. No usa rastreadores de publicidad. La lista completa está en la [Política de cookies](/cookies).

## Seguridad
Las contraseñas se guardan cifradas, la conexión va protegida y cada restaurante accede solo a sus datos.` },
  garantias: { title: "Garantías y devoluciones", text: `Queremos que pagues solo cuando estés seguro. Por eso primero pruebas y después decides.

## Pruebas antes de pagar
Tienes 14 días para usar MenuYApp sin dar una tarjeta. Al terminar no se cobra nada de forma automática: si no te convence, simplemente no pagas.

## Si algo falla por culpa nuestra
Lo corregimos sin costo. Escríbenos qué pasó, desde cuándo y, si puedes, con una captura. Si no te prestamos el servicio como lo contrataste, puedes elegir entre que lo cumplamos o que te devolvamos el dinero, como lo permite la Ley 1480 de 2011.

La garantía no cubre fallas de tu internet, de tus equipos o de servicios ajenos como WhatsApp o tu banco, ni los datos que tu equipo cambie o borre. Aun así, te ayudamos a encontrar la causa.

## Si te arrepientes de la compra
Si eres consumidor en Colombia, tienes 5 días hábiles desde la compra para retractarte. La ley deja por fuera algunos casos, entre ellos los servicios que ya empezaron con tu acuerdo y lo que se hace a tu medida.

## Servicio Llave en Mano
- **Si no hemos empezado:** te devolvemos todo lo que pagaste.
- **Si ya empezamos:** te mostramos lo que llevamos y acordamos contigo la devolución de lo que falte por hacer.
- **Si la carta tiene un error nuestro:** lo corregimos sin costo.

## Módulos y renovación
Puedes apagar un módulo o no renovar tu plan cuando quieras. Lo que ya usaste no se devuelve, salvo que hayamos fallado nosotros.

## Cómo pedir una devolución
- Escribe a [hola@menuyapp.com](mailto:hola@menuyapp.com) desde el correo de tu cuenta.
- Dinos el nombre del restaurante, la referencia del pago y el motivo.
- Dinos a qué cuenta devolvemos el dinero. Nunca te pediremos claves ni códigos.

Cuando la devolución procede, el dinero vuelve en un máximo de 15 días calendario desde que tenemos esos datos.

## Reversión del pago
Si pagaste en línea con un medio electrónico y hubo fraude, un cobro que no pediste o un servicio que no recibiste o que no era el ofrecido, también puedes pedir la reversión. Avísanos a nosotros y a tu banco dentro de los 5 días hábiles siguientes a cuando te enteraste.

## Si pediste comida en un restaurante
La venta la hace el restaurante. Pídele a él el cambio o la devolución.

## Quién responde
{{QUIEN}}

Si no quedas conforme con la respuesta, puedes acudir a la [Superintendencia de Industria y Comercio](https://www.sic.gov.co). Si vives en otro país, conservas además los derechos de consumidor que te dé tu ley.` },
  datos: { title: "Tratamiento de datos personales", text: `Esta es la política de tratamiento de datos personales de MenuYApp, según la Ley 1581 de 2012 de Colombia y sus decretos reglamentarios. Qué datos usamos y con quién se comparten está explicado en la [Política de privacidad](/privacidad). Aquí encuentras cómo ejercer tus derechos.

## Responsable del tratamiento
{{QUIEN}}

## Cuándo respondemos nosotros y cuándo el restaurante
- **Nosotros somos responsables** de los datos de quienes crean una cuenta, trabajan en un panel, nos escriben o visitan nuestra web.
- **El restaurante es responsable** de los datos de quienes le piden comida. Nosotros los guardamos por encargo suyo. Si nos llega una solicitud sobre un pedido, se la pasamos al restaurante.

## Qué hacemos con los datos
Los recogemos, guardamos, consultamos, actualizamos y borramos para estas finalidades:
- Crear tu cuenta, prestar el servicio y dar soporte.
- Cobrar el plan y cumplir las obligaciones contables y de impuestos.
- Proteger las cuentas, prevenir fraudes y saber quién hizo cada cambio.
- Responder tus mensajes y contarte novedades importantes del servicio.

No vendemos datos ni los usamos para publicidad de terceros.

## Autorización
Nos autorizas al crear tu cuenta o al enviarnos un formulario. Puedes retirar esa autorización cuando quieras, salvo que debamos conservar algún dato por ley o por un contrato vigente.

## Datos sensibles y menores
No pedimos datos sensibles. Si escribes una alergia en un pedido, es opcional y solo sirve para prepararlo. Las cuentas de MenuYApp son para mayores de edad.

## Tus derechos
- Conocer, actualizar y corregir tus datos.
- Pedir prueba de la autorización que diste.
- Saber qué uso les hemos dado.
- Retirar la autorización o pedir que los borremos, cuando no haya un deber de conservarlos.
- Consultarlos gratis.
- Presentar una queja ante la Superintendencia de Industria y Comercio, después de haber hecho el trámite con nosotros.

## Cómo hacer una solicitud
Escribe a [hola@menuyapp.com](mailto:hola@menuyapp.com) con tu nombre, tu forma de contacto y lo que necesitas. Podemos pedirte una prueba de que eres tú, para no entregar tus datos a otra persona.
- **Consultas:** respondemos en máximo 10 días hábiles. Si no alcanzamos, te explicamos por qué y respondemos en máximo 5 días hábiles más.
- **Reclamos para corregir, actualizar o borrar:** respondemos en máximo 15 días hábiles. Si no alcanzamos, te explicamos por qué y respondemos en máximo 8 días hábiles más.
- **Si falta información en tu reclamo:** te la pedimos en los 5 días siguientes. Si pasan 2 meses sin respuesta, entendemos que desististe.

## Proveedores fuera de Colombia
Algunos proveedores que nos ayudan a prestar el servicio están en otros países. Les entregamos solo lo necesario para esa tarea.

## Personas en la Unión Europea
Además puedes pedir la portabilidad de tus datos, oponerte a un uso o limitarlo, y reclamar ante la autoridad de protección de datos de tu país.

## Vigencia
Conservamos los datos mientras tengas tu cuenta y después el tiempo que exija la ley. Si cambiamos esta política en algo importante, te avisamos antes por correo.` },
  cookies: { title: "Política de cookies", text: `Una cookie es un dato pequeño que una página guarda en tu navegador para reconocerlo después. MenuYApp usa pocas, y ninguna es de publicidad.

## Lo que guardamos en esta web
- **my_session:** mantiene abierta tu sesión después de entrar. Dura 12 horas o hasta que salgas.
- **my_oauth:** protege el ingreso con Google, Facebook o Apple. Dura 10 minutos.
- **my_sede:** recuerda la sede que elegiste en tu panel. Dura 12 meses.
- **my:app:currency:** recuerda la moneda en la que quieres ver los precios. Dura hasta que la borres.
- **my:app:draft:** guarda lo que vas llenando al crear tu menú, para que no lo pierdas. Se borra al terminar o al cerrar la pestaña.

En tu panel también recordamos ajustes de pantalla, sonido e impresión. Se quedan en tu equipo.

## Cómo contamos las visitas
Lo hacemos sin cookies. Si tu navegador pide no ser rastreado, no contamos tu visita. El detalle está en la [Política de privacidad](/privacidad).

## Servicios de otras empresas
- **Comprobación contra robots:** cuando el formulario la muestra, la hace Cloudflare y puede usar datos técnicos de tu navegador.
- **Ingreso con Google, Facebook o Apple:** si lo eliges, pasas por su página, que usa sus propias cookies.
- **Pago en línea:** si pagas con Wompi, pasas a su página, que usa las suyas.

## Los menús de los restaurantes
Cada restaurante tiene su propio aviso de cookies dentro de su menú. Allí el cliente elige qué permite.

## Cómo borrarlas
Puedes borrarlas o bloquearlas en los ajustes de tu navegador. Si bloqueas las necesarias, no podrás entrar a tu panel, pero sí ver la web.

## Quién responde
{{QUIEN}}` },
} as const;
