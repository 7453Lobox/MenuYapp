import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { DINER_PAY_IDS, dinerPayLog, dinerPayNames, missing, normalizeDinerPay, payDef, QR_LIMIT, wompiKeys } from './diner-pay';
import type { PayInfo } from './diner-pay.server';

const entry = z.object({ on: z.boolean(), bank: z.string().max(40), type: z.string().max(20), number: z.string().max(80), holder: z.string().max(80), doc: z.string().max(30), url: z.string().max(400), note: z.string().max(120), qr: z.string().max(QR_LIMIT, 'La imagen del QR pesa demasiado') });
const key = (re: RegExp, what: string) => z.string().trim().regex(re, `${what} no parece válida. Cópiala completa desde Wompi.`);
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('get') }),
  z.object({ action: z.literal('save'), config: z.record(z.enum(DINER_PAY_IDS as [string, ...string[]]), entry) }),
  z.object({ action: z.literal('keys'), pub: key(wompiKeys.pub, 'La llave pública'), integrity: key(wompiKeys.integrity, 'La clave de integridad'), events: key(wompiKeys.events, 'La clave de eventos') }),
  z.object({ action: z.literal('dropKeys') }),
]);
export type DinerPayInput = z.input<typeof input>;

/** Owner and administrators: where the diners pay. Needs the «Medios de pago» module. */
export const dinerPayAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return input.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); } })
  .handler(async ({ data }) => {
    const s = await import('./pos.server'), m = await import('./diner-pay.server'), { tenant } = await import('./tenant.server');
    await s.requireActor(s.roles.canEditMenu);
    if (!(await s.getModules()).pagos) throw new Error('El módulo Medios de pago no está activo');
    const { audit } = await import('./session.server'), { secretKeyReady } = await import('./einvoice.server');
    if (data.action === 'save') {
      const was = await m.readDinerPay(), next = normalizeDinerPay(data.config), keys = !!(await m.readWompiKeys());
      const bad = DINER_PAY_IDS.find((k) => next[k].on && missing(k, next[k], keys));
      if (bad) throw new Error(`${payDef(bad).name}: ${missing(bad, next[bad], keys)}`);
      await m.saveDinerPay(next);
      const { diff } = await import('./audit');
      await audit('diner.pay', '', null, undefined, { changes: diff(dinerPayLog(was), dinerPayLog(next), dinerPayNames) });
    }
    if (data.action === 'keys') {
      if (new Set([data.pub.split('_')[1], data.integrity.split('_')[0], data.events.split('_')[0]]).size > 1) throw new Error('Mezclaste claves de prueba con claves de producción. Usa las tres del mismo tipo.');
      if (!secretKeyReady()) throw new Error('El servidor aún no puede guardar claves cifradas. Escríbenos.');
      await m.saveWompiKeys({ pub: data.pub, integrity: data.integrity, events: data.events });
      await audit('diner.keys', 'Guardó claves de Wompi');
    }
    if (data.action === 'dropKeys') { await m.saveWompiKeys(null); await audit('diner.keys', 'Borró las claves de Wompi'); }
    if (data.action !== 'get') (await import('./realtime.server')).publish({ type: 'menu' });
    const keys = await m.readWompiKeys(), t = tenant();
    return { config: await m.readDinerPay(), country: t.country, wompi: keys ? { test: keys.pub.startsWith('pub_test_'), end: keys.pub.slice(-4) } : null, webhook: `${process.env['APP_ORIGIN'] ?? ''}/api/public/cobro/${t.slug}` };
  });

/** Public: how to pay an order, only with its secret token. */
export const orderPay = createServerFn({ method: 'GET' }).inputValidator((d: unknown) => z.object({ token: z.string().uuid() }).parse(d)).handler(async ({ data }): Promise<PayInfo | null> => {
  const { must } = await import('./rate.server'), { clientIp, tenantId } = await import('./tenant.server');
  must(`orderpay:${tenantId()}:${clientIp()}`, 300, 60_000);
  return (await import('./diner-pay.server')).payInfo(data.token);
});
