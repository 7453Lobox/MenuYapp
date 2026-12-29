/** Names and colours of what the log records. Shared by the server, the panel and tests. */
export type Tone = 'add' | 'edit' | 'del' | 'alert' | 'info';
type Info = { module: string; label: string; text: string; tone: Tone };
const a = (module: string, label: string, text: string, tone: Tone = 'info'): Info => ({ module, label, text, tone });
export const ACTIONS: Record<string, Info> = {
  login: a('Seguridad', 'Ingreso', 'Entró al panel'), logout: a('Seguridad', 'Salida', 'Cerró sesión'), 'login.fail': a('Seguridad', 'Ingreso fallido', 'Escribió mal el correo o la contraseña', 'alert'),
  'login.block': a('Seguridad', 'Bloqueo', 'Se frenó por demasiados intentos seguidos', 'alert'), 'login.code': a('Seguridad', 'Código errado', 'La contraseña era correcta, pero no el código del segundo paso', 'alert'),
  'login.denied': a('Seguridad', 'Cuenta bloqueada', 'Intentó entrar con una cuenta bloqueada', 'alert'), 'login.social': a('Seguridad', 'Ingreso', 'Entró con su red social'), 'session.idle': a('Seguridad', 'Salida', 'Se cerró su sesión por inactividad'),
  'session.close': a('Seguridad', 'Sesión cerrada', 'Cerró una sesión abierta', 'del'), 'password.forgot': a('Seguridad', 'Recuperación', 'Pidió recuperar su contraseña'), 'password.reset': a('Seguridad', 'Contraseña', 'Creó una contraseña nueva con el enlace', 'edit'),
  'password.change': a('Seguridad', 'Contraseña', 'Cambió su contraseña', 'edit'), '2fa.recovery': a('Seguridad', 'Código de respaldo', 'Entró con un código de respaldo', 'alert'), 'log.verify': a('Seguridad', 'Verificación', 'Verificó la integridad de la bitácora'), '2fa.on': a('Seguridad', 'Segundo paso', 'Activó el código de seguridad', 'add'), '2fa.off': a('Seguridad', 'Segundo paso', 'Quitó el código de seguridad', 'alert'),
  'account.temp': a('Usuarios', 'Clave temporal', 'Creó una clave temporal para alguien', 'alert'), 'password.temp': a('Seguridad', 'Contraseña', 'Cambió su clave temporal por una propia', 'edit'), 'account.block': a('Usuarios', 'Bloqueo', 'Bloqueó una cuenta', 'alert'), 'account.unblock': a('Usuarios', 'Desbloqueo', 'Desbloqueó una cuenta', 'edit'), 'account.profile': a('Usuarios', 'Cambio', 'Cambió su perfil', 'edit'), 'account.email': a('Usuarios', 'Cambio', 'Cambió su correo', 'alert'), 'account.close': a('Usuarios', 'Eliminación', 'Cerró su cuenta', 'alert'), 'account.name': a('Usuarios', 'Cambio', 'Cambió su nombre', 'edit'),
  'team.invite': a('Usuarios', 'Invitación', 'Invitó a alguien que ya tenía cuenta', 'add'), 'team.join': a('Usuarios', 'Ingreso', 'Aceptó la invitación al equipo', 'add'),
  'team.add': a('Usuarios', 'Creación', 'Agregó a alguien al equipo', 'add'), 'team.deleteMember': a('Usuarios', 'Eliminación', 'Quitó a alguien del equipo', 'del'), 'team.setMemberRole': a('Usuarios', 'Cambio de rol', 'Cambió el rol de alguien', 'alert'),
  'team.setMemberPassword': a('Usuarios', 'Contraseña', 'Cambió la contraseña de alguien', 'edit'), 'team.setMemberName': a('Usuarios', 'Cambio', 'Cambió el nombre de alguien', 'edit'), 'team.limits': a('Usuarios', 'Cambio', 'Cambió cuántas cuentas puede tener', 'edit'),
  'restaurant.create': a('Restaurantes', 'Creación', 'Creó el restaurante', 'add'), support: a('Restaurantes', 'Soporte', 'Entró al restaurante como soporte'), baseline: a('Restaurantes', 'Cambio', 'Anotó cómo trabajaba antes de MenuYApp', 'edit'),
  'menu.add': a('Carta', 'Creación', 'Agregó un plato', 'add'), 'menu.edit': a('Carta', 'Cambio', 'Cambió un plato', 'edit'), 'menu.del': a('Carta', 'Eliminación', 'Borró un plato', 'del'), 'menu.stock': a('Carta', 'Disponibilidad', 'Cambió la disponibilidad de un plato', 'edit'),
  'menu.import': a('Carta', 'Creación', 'Cargó platos con el asistente', 'add'), 'category.save': a('Carta', 'Cambio', 'Guardó una categoría', 'edit'), 'category.del': a('Carta', 'Eliminación', 'Borró una categoría', 'del'),
  'design.publish': a('Página', 'Diseño', 'Publicó un diseño nuevo', 'edit'), 'design.plan': a('Página', 'Diseño', 'Cambió los diseños programados', 'edit'),
  brand: a('Página', 'Cambio', 'Cambió la marca', 'edit'), content: a('Página', 'Cambio', 'Cambió los textos de la página', 'edit'), legal: a('Página', 'Cambio', 'Cambió los textos legales', 'edit'), branch: a('Sedes', 'Cambio', 'Guardó una sede', 'edit'), 'branch.person': a('Sedes', 'Cambio', 'Cambió la sede de una persona', 'edit'),
  'cash.open': a('Caja', 'Apertura', 'Abrió la caja', 'add'), 'cash.close': a('Caja', 'Cierre', 'Cerró la caja', 'edit'), 'receipt.void': a('Caja', 'Anulación', 'Anuló un cobro', 'alert'), 'order.reopen': a('Caja', 'Cambio', 'Devolvió un pedido a pendiente', 'edit'), 'order.cancel': a('Caja', 'Cancelación', 'Canceló un pedido', 'del'), 'pos.settings': a('Caja', 'Cambio', 'Cambió los ajustes de caja', 'edit'),
  'diner.pay': a('Caja', 'Medios de pago', 'Cambió dónde pagan los clientes', 'alert'), 'diner.keys': a('Caja', 'Medios de pago', 'Cambió las claves de Wompi del restaurante', 'alert'), 'order.paid': a('Caja', 'Pago en línea', 'Un cliente pagó su pedido en línea', 'add'),
  modules: a('Módulos', 'Cambio', 'Cambió los módulos activos', 'edit'), 'modulo.retirar': a('Módulos', 'Cambio', 'Quitó un módulo', 'del'), 'einvoice.data': a('Factura', 'Cambio', 'Guardó los datos de facturación', 'edit'), 'einvoice.keys': a('Factura', 'Credenciales', 'Cambió las credenciales del proveedor', 'alert'), 'einvoice.test': a('Factura', 'Prueba', 'Probó la conexión con el proveedor'),
  plan: a('Suscripción', 'Cambio', 'Cambió el plan o el sitio', 'edit'), service: a('Suscripción', 'Cambio', 'Cambió el estado del servicio', 'edit'), 'payment.start': a('Pagos', 'Creación', 'Inició un pago', 'add'), 'payment.confirm': a('Pagos', 'Confirmación', 'Confirmó un pago', 'edit'), 'payment.proof': a('Pagos', 'Captura', 'Cambió la captura de su pago', 'edit'), 'payment.cancel': a('Pagos', 'Cancelación', 'Canceló su aviso de pago', 'del'), 'payment.resend': a('Pagos', 'Revisión', 'Pidió otra captura del pago', 'edit'), 'payment.reject': a('Pagos', 'Rechazo', 'Rechazó un pago', 'alert'), 'payment.thanks': a('Plataforma', 'Cambio', 'Cambió el mensaje de agradecimiento', 'edit'), 'payment.auto': a('Pagos', 'Confirmación', 'Wompi confirmó el pago', 'edit'),
  pricing: a('Plataforma', 'Cambio', 'Cambió los planes y precios', 'edit'), promos: a('Plataforma', 'Cambio', 'Cambió las promociones', 'edit'), provider: a('Plataforma', 'Cambio', 'Cambió las cuentas de cobro y el contacto', 'alert'), 'login.look': a('Plataforma', 'Cambio', 'Cambió la pantalla de ingreso', 'edit'), lead: a('Plataforma', 'Cambio', 'Cambió el estado de un interesado', 'edit'), 'log.export': a('Plataforma', 'Descarga', 'Descargó la bitácora'),
  'commission.on': a('Comisiones', 'Activación', 'Encendió la comisión por platos', 'alert'), 'commission.off': a('Comisiones', 'Apagado', 'Apagó la comisión por platos', 'edit'), 'commission.rule': a('Comisiones', 'Cambio', 'Cambió la regla de la comisión', 'edit'), 'commission.cut': a('Comisiones', 'Corte', 'Cambió el estado de un corte', 'edit'),
  'payment.void': a('Pagos', 'Anulación', 'Anuló un pago', 'alert'), 'payment.refund': a('Pagos', 'Devolución', 'Devolvió dinero a un restaurante', 'alert'), 'platform.seed': a('Datos', 'Creación', 'Cargó datos de prueba en el Súper Admin', 'add'), 'platform.clear': a('Datos', 'Eliminación', 'Borró los datos de prueba del Súper Admin', 'del'), 'platform.zero': a('Datos', 'Eliminación', 'Dejó la plataforma en cero para empezar', 'alert'),
  'data.seed': a('Datos', 'Creación', 'Cargó datos de prueba', 'add'), 'data.clearDemo': a('Datos', 'Eliminación', 'Borró los datos de prueba', 'del'), 'data.clearAll': a('Datos', 'Eliminación', 'Borró todos los pedidos', 'alert'),
};
export const actionInfo = (k: string): Info => ACTIONS[k] ?? a('Otros', 'Registro', k);
export const MODULES = [...new Set(Object.values(ACTIONS).map((x) => x.module))].sort((x, y) => x.localeCompare(y, 'es'));
export const actionsOf = (module: string) => Object.keys(ACTIONS).filter((k) => ACTIONS[k]!.module === module);
export const ALERTS = Object.keys(ACTIONS).filter((k) => ACTIONS[k]!.tone === 'alert');

export type Change = { field: string; from: string; to: string };
const SECRET = /pass|secret|token|clave|totp|hash|credential/i;
const show = (v: unknown): string => (v == null || v === '' ? '—' : typeof v === 'boolean' ? (v ? 'Sí' : 'No') : typeof v === 'string' ? (/^data:/.test(v) ? '(archivo)' : v) : typeof v === 'number' ? String(v) : JSON.stringify(v)).slice(0, 160);
/** What changed between two versions, field by field. Anything that looks like a password only says that it changed. */
export function diff(before: Record<string, unknown> | null | undefined, after: Record<string, unknown> | null | undefined, names: Record<string, string> = {}): Change[] {
  const b = before ?? {}, c = after ?? {}, out: Change[] = [];
  for (const k of new Set([...Object.keys(b), ...Object.keys(c)])) {
    const x = b[k] ?? '', y = c[k] ?? '';
    if (JSON.stringify(x) === JSON.stringify(y)) continue;
    const hide = SECRET.test(k);
    if (out.length < 20) out.push({ field: names[k] ?? k, from: hide ? '•••' : show(x), to: hide ? '•••' : show(y) });
  }
  return out;
}
