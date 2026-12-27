import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { PAY_METHODS, STAGES } from './pos';
import { MAX_TABLE, zonesError } from './mesas';
import { lineSchema } from './order';

const uuid = z.string().uuid();
const tableNo = z.string().trim().regex(/^\d{1,2}$/, 'Número de mesa no válido');
const payment = z.object({
  method: z.enum(PAY_METHODS),
  amount: z.number().int().positive().max(50_000_000),
  reference: z.string().trim().max(40).optional(),
  cashReceived: z.number().int().nonnegative().max(50_000_000).nullable().optional(),
  byCourier: z.boolean().optional(),
});
const customer = z.object({
  docType: z.enum(['13', '31', '22', '41', '48']),
  id: z.string().trim().max(20),
  name: z.string().trim().max(120),
  email: z.string().trim().max(120),
  phone: z.string().trim().max(20),
  address: z.string().trim().max(120),
}).nullable().optional();
const einvoiceConfig = z.object({
  environment: z.enum(['sandbox', 'production']),
  provider: z.literal('factus'),
  rangeId: z.number().int().positive().nullable(),
  creditRangeId: z.number().int().positive().nullable(),
  resolution: z.object({ number: z.string().trim().max(40), prefix: z.string().trim().max(10), from: z.number().int().nonnegative(), to: z.number().int().nonnegative(), startDate: z.string().max(10), endDate: z.string().max(10) }),
  issuer: z.object({ name: z.string().trim().max(120), nit: z.string().trim().max(20), address: z.string().trim().max(120), regime: z.string().trim().max(80) }),
  tax: z.object({ kind: z.enum(['inc', 'none']), rate: z.number().min(0).max(30), included: z.boolean() }),
});
const modules = z.object({ caja: z.boolean(), cocina: z.boolean(), domicilios: z.boolean(), mesero: z.boolean(), facturacion: z.boolean(), ar: z.boolean(), pagos: z.boolean().default(false) });
const posSettings = z.object({
  kitchenScreen: z.boolean(),
  printWithScreen: z.boolean(),
  docLabel: z.enum(['Comprobante de caja', 'Comprobante de venta']),
  prefix: z.string().trim().regex(/^[A-Z0-9-]{0,10}$/, 'El prefijo solo admite letras mayúsculas, números y guiones'),
  headerLines: z.array(z.string().trim().max(48)).max(4),
  footer: z.string().trim().max(80),
  dispatchTicket: z.boolean(),
  tipOptions: z.array(z.number().int().min(1).max(30)).min(1).max(3),
  tableZones: z.array(z.object({ name: z.string().trim().max(20), from: z.number().int().min(1).max(MAX_TABLE), to: z.number().int().min(1).max(MAX_TABLE) })).min(1).max(6)
    .superRefine((zones, ctx) => { const e = zonesError(zones); if (e) ctx.addIssue({ code: z.ZodIssueCode.custom, message: e }); }),
});

const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('settings') }),
  z.object({ action: z.literal('setModules'), modules }),
  z.object({ action: z.literal('setPos'), pos: posSettings }),
  z.object({ action: z.literal('queue') }),
  z.object({ action: z.literal('incoming') }),
  z.object({ action: z.literal('receive'), code: z.string().max(20) }),
  z.object({ action: z.literal('sendKitchen'), id: uuid }),
  z.object({ action: z.literal('kitchenBoard') }),
  z.object({ action: z.literal('setKitchen'), id: uuid, state: z.enum(STAGES) }),
  z.object({ action: z.literal('charge'), id: uuid, tip: z.number().int().nonnegative().max(10_000_000).nullable(), payments: z.array(payment).min(1).max(6), customer }),
  z.object({ action: z.literal('void'), id: uuid, reason: z.string().max(160) }),
  z.object({ action: z.literal('cancel'), id: uuid, reason: z.string().max(160) }),
  z.object({ action: z.literal('assign'), id: uuid, courierId: uuid }),
  z.object({ action: z.literal('deliver'), id: uuid, payments: z.array(payment).min(1).max(6).nullable().optional() }),
  z.object({ action: z.literal('courierMine') }),
  z.object({ action: z.literal('leave'), id: uuid }),
  z.object({ action: z.literal('settle'), courierId: uuid }),
  z.object({ action: z.literal('settlePreview'), courierId: uuid }),
  z.object({ action: z.literal('pendingCourierLog') }),
  z.object({ action: z.literal('collect'), id: uuid, method: z.enum(PAY_METHODS).nullable(), payments: z.array(payment).min(1).max(6).nullable() }),
  z.object({ action: z.literal('kitchenAlert'), itemId: z.string().max(100).nullable(), label: z.string().trim().min(2, 'Escribe qué falta').max(120), note: z.string().max(200) }),
  z.object({ action: z.literal('kitchenAlerts') }),
  z.object({ action: z.literal('seeAlert'), id: uuid, soldOut: z.boolean() }),
  z.object({ action: z.literal('openSession'), openingCash: z.number().int().nonnegative() }),
  z.object({ action: z.literal('closeSession'), counted: z.number().int().nonnegative(), notes: z.string().max(200) }),
  // Mesero
  z.object({ action: z.literal('tables') }),
  z.object({ action: z.literal('openTab'), table: tableNo, guests: z.number().int().min(1).max(50).nullable(), extras: z.array(tableNo).max(8).optional() }),
  z.object({ action: z.literal('setExtras'), tabId: uuid, extras: z.array(tableNo).max(8) }),
  z.object({ action: z.literal('sendRound'), tabId: uuid, token: uuid, lines: z.array(lineSchema).min(1).max(50), notes: z.string().max(200) }),
  z.object({ action: z.literal('requestBill'), tabId: uuid }),
  z.object({ action: z.literal('served'), id: uuid }),
  z.object({ action: z.literal('moveTab'), tabId: uuid, table: tableNo }),
  z.object({ action: z.literal('releaseTab'), tabId: uuid }),
  z.object({ action: z.literal('attachToTab'), id: uuid }),
  z.object({ action: z.literal('claimComanda'), id: uuid }),
  z.object({ action: z.literal('chargeTab'), tabId: uuid, items: z.array(z.object({ id: uuid, qty: z.number().int().min(1).max(200) })).max(100).optional(),
    amount: z.number().int().positive().max(50_000_000).optional(), tip: z.number().int().nonnegative().max(10_000_000), payments: z.array(payment).min(1).max(6), customer }),
  z.object({ action: z.literal('voidTab'), receiptId: uuid, reason: z.string().max(160) }),
  z.object({ action: z.literal('einvoiceSetup') }),
  z.object({ action: z.literal('setEinvoiceConfig'), config: einvoiceConfig }),
  z.object({ action: z.literal('setEinvoiceSecrets'), username: z.string().trim().max(120), password: z.string().max(200), clientId: z.string().trim().max(200), clientSecret: z.string().max(300) }),
  z.object({ action: z.literal('einvoiceTest') }),
  z.object({ action: z.literal('einvoiceRetry'), id: uuid }),
]);
export type PosInput = z.infer<typeof input>;
const READS = new Set<PosInput['action']>(['settings', 'queue', 'incoming', 'kitchenBoard', 'courierMine', 'settlePreview', 'pendingCourierLog', 'kitchenAlerts', 'tables', 'einvoiceSetup', 'einvoiceTest']);

/** Caja, cocina y domicilios. Each action checks its own role; messages from the rules reach the user as written. */
export const pos = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => {
    try { return input.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); }
  })
  .handler(async ({ data }) => {
    const s = await import('./pos.server');
    const { canUseCaja, canUseKitchen, canDeliver, canVoid, canEditMenu, canEditSite, canWait } = s.roles;
    const { publish } = await import('./realtime.server');
    const { audit } = await import('./session.server');
    const { diff } = await import('./audit');
    const out = await (async () => {
    try {
      switch (data.action) {
        case 'settings': return { kind: 'settings' as const, ...(await s.settingsFor(await s.requireActor(() => true))) };
        case 'setModules': {
          await s.requireActor((r) => r === 'superadmin');
          const was = await s.getModules();
          await s.setModules(data.modules);
          await audit('modules', '', null, undefined, { changes: diff(was, await s.getModules(), Object.fromEntries((await import('./pos')).MODULE_INFO.map((m) => [m.key, m.name]))) });
          return { kind: 'ok' as const };
        }
        case 'setPos': {
          await s.requireActor(canEditMenu);
          const was = await s.getPos();
          await s.setPos(data.pos);
          await audit('pos.settings', '', null, undefined, { changes: diff(was, data.pos) });
          return { kind: 'ok' as const };
        }
        case 'queue': await s.requireActor(canUseCaja); return { kind: 'queue' as const, ...(await s.queue()) };
        case 'incoming': await s.requireActor(canUseCaja); return { kind: 'incoming' as const, ...(await s.incoming()) };
        case 'receive': await s.requireActor(canUseCaja); return { kind: 'order' as const, order: await s.receive(data.code) };
        case 'sendKitchen': await s.requireActor(canUseCaja); return { kind: 'order' as const, order: await s.sendKitchen(data.id) };
        case 'kitchenBoard': await s.requireActor(canUseKitchen); return { kind: 'board' as const, ...(await s.kitchenBoard()) };
        case 'setKitchen': { const a = await s.requireActor(canUseKitchen); return { kind: 'order' as const, order: await s.setKitchen(a, data.id, data.state) }; }
        case 'charge': {
          const a = await s.requireActor(canUseCaja);
          const order = await s.charge(a, data.id, data.tip, data.payments, data.customer ?? null);
          // With the Facturación module, try to issue it now so the printed receipt carries the CUFE.
          if (order.receipt) { const e = await import('./einvoice.server'); await e.emitNow(order.receipt.id); return { kind: 'order' as const, order: await s.oneOrder(e.db(), data.id) }; }
          return { kind: 'order' as const, order };
        }
        case 'void': {
          const a = await s.requireActor(canVoid);
          const out = await s.voidReceipt(a, data.id, data.reason);
          await (await import('./einvoice.server')).settleVoidNow(out.voided.id);
          await audit('receipt.void', data.reason);
          return { kind: 'void' as const, ...out };
        }
        case 'cancel': { await s.requireActor(canUseCaja); const order = await s.cancelOrder(data.id, data.reason); await audit('order.cancel', data.reason, null, undefined, { ref: order.code ?? '' }); return { kind: 'order' as const, order }; }
        case 'assign': await s.requireActor(canUseCaja); return { kind: 'order' as const, order: await s.assignCourier(data.id, data.courierId) };
        case 'deliver': { const a = await s.requireActor((r) => canUseCaja(r) || canDeliver(r)); return { kind: 'order' as const, order: await s.markDelivered(a, data.id, data.payments ?? null) }; }
        case 'leave': { const a = await s.requireActor(canDeliver); return { kind: 'order' as const, order: await s.leave(a, data.id) }; }
        case 'courierMine': { const a = await s.requireActor(canDeliver); return { kind: 'courier' as const, ...(await s.courierMine(a)) }; }
        case 'settle': { const a = await s.requireActor(canUseCaja); return { kind: 'settle' as const, ...(await s.settle(a, data.courierId)) }; }
        case 'settlePreview': await s.requireActor(canUseCaja); return { kind: 'settlePreview' as const, ...(await s.settlePreview(data.courierId)) };
        case 'pendingCourierLog': await s.requireActor(canUseCaja); return { kind: 'pendingLog' as const, ...(await s.pendingCourierLog()) };
        case 'collect': { const a = await s.requireActor(canDeliver); return { kind: 'order' as const, order: await s.collect(a, data.id, data.method, data.payments) }; }
        case 'kitchenAlert': { const a = await s.requireActor(canUseKitchen); return { kind: 'ok' as const, ...(await s.raiseAlert(a, data.itemId, data.label, data.note)) }; }
        case 'kitchenAlerts': await s.requireActor((r) => canUseKitchen(r) || canWait(r)); return { kind: 'alerts' as const, alerts: await s.openAlerts() };
        case 'seeAlert': { const a = await s.requireActor(canUseCaja); return { kind: 'ok' as const, ...(await s.seeAlert(a, data.id, data.soldOut)) }; }
        case 'openSession': { const a = await s.requireActor(canUseCaja); const session = await s.startSession(a, data.openingCash); await audit('cash.open', `Base: ${data.openingCash}`); return { kind: 'session' as const, session }; }
        case 'closeSession': { const a = await s.requireActor(canUseCaja); const closed = await s.closeSession(a, data.counted, data.notes); await audit('cash.close', `Contado: ${data.counted}`); return { kind: 'closed' as const, ...closed }; }
        default: {
          const m = await import('./mesas.server');
          switch (data.action) {
            case 'tables': { const a = await s.requireActor(canWait); return { kind: 'tables' as const, me: a.id, ...(await m.board()) }; }
            case 'openTab': { const a = await s.requireActor(canWait); return { kind: 'tab' as const, tab: await m.openTab(a, data.table, data.guests, data.extras ?? []) }; }
            case 'setExtras': await s.requireActor(canWait); return { kind: 'tab' as const, tab: await m.setExtras(data.tabId, data.extras) };
            case 'sendRound': { const a = await s.requireActor(canWait); return { kind: 'tab' as const, tab: await m.sendRound(a, data.tabId, data.token, data.lines, data.notes) }; }
            case 'requestBill': await s.requireActor(canWait); return { kind: 'tab' as const, tab: await m.requestBill(data.tabId) };
            case 'served': await s.requireActor(canWait); return { kind: 'tab' as const, tab: await m.served(data.id) };
            case 'moveTab': await s.requireActor(canWait); return { kind: 'moved' as const, ...(await m.moveTab(data.tabId, data.table)) };
            case 'releaseTab': await s.requireActor(canWait); return { kind: 'ok' as const, ...(await m.releaseTab(data.tabId)) };
            case 'attachToTab': await s.requireActor(canUseCaja); return { kind: 'tab' as const, tab: await m.attachToTab(data.id) };
            case 'claimComanda': await s.requireActor(canUseCaja); return { kind: 'claim' as const, order: await m.claimComanda(data.id) };
            case 'chargeTab': {
              const a = await s.requireActor(canUseCaja);
              const out = await m.chargeTab(a, data.tabId, { items: data.items, amount: data.amount }, data.tip, data.payments, data.customer ?? null);
              const e = await import('./einvoice.server');
              await e.emitNow(out.receipt.id);
              const tab = await m.oneTab(e.db(), data.tabId);
              return { kind: 'tabCharged' as const, tab, receipt: tab.receipts.find((r) => r.id === out.receipt.id) ?? out.receipt };
            }
            case 'voidTab': {
              const a = await s.requireActor(canVoid);
              const tab = await m.voidTabReceipt(a, data.receiptId, data.reason);
              await (await import('./einvoice.server')).settleVoidNow(data.receiptId);
              await audit('receipt.void', data.reason);
              return { kind: 'tab' as const, tab };
            }
            case 'einvoiceRetry': {
              await s.requireActor(canUseCaja);
              const e = await import('./einvoice.server');
              await e.retry(data.id);
              return { kind: 'einvoices' as const, einvoices: await e.attention() };
            }
            default: {
              // Provider, resolution and taxes are filled in from Super Admin.
              await s.requireActor(canEditSite);
              const e = await import('./einvoice.server');
              switch (data.action) {
                case 'setEinvoiceConfig': { const was = await e.readConfig(), flat = (c: typeof was) => ({ env: c.environment, ...Object.fromEntries(Object.entries(c.resolution).map(([k, v]) => [`r_${k}`, v])), ...c.issuer, rate: c.tax.kind === 'none' ? 'Sin impuesto' : c.tax.rate }); await e.writeConfig(data.config); await audit('einvoice.data', '', null, undefined, { changes: diff(flat(was), flat(data.config), { env: 'Ambiente', name: 'Razón social', nit: 'NIT', address: 'Dirección', regime: 'Régimen', rate: 'Impuesto', r_number: 'Resolución', r_prefix: 'Prefijo', r_from: 'Desde', r_to: 'Hasta', r_startDate: 'Vigente desde', r_endDate: 'Vence' }) }); break; }
                case 'setEinvoiceSecrets': await e.writeSecrets(data); await audit('einvoice.keys'); break;
                case 'einvoiceTest': await audit('einvoice.test'); return { kind: 'ranges' as const, ranges: await e.testConnection() };
              }
              const config = await e.readConfig();
              return { kind: 'einvoiceSetup' as const, config, secrets: await e.secretsStatus(), keyReady: e.secretKeyReady(), lastNumber: await e.lastNumberUsed() };
            }
          }
        }
      }
    } catch (e) {
      if (s.isPosError(e) || (e instanceof Error && e.name === 'EInvoiceError')) throw new Error(e.message);
      console.error('Caja: error', e instanceof Error ? e.message.slice(0, 200) : 'Error');
      throw new Error('No se pudo completar la operación. Inténtalo de nuevo.');
    }
    })();
    // Everything that changes something is told to the restaurant's screens (and to the customer of that order).
    if (!READS.has(data.action)) publish({ type: 'orders' });
    if (data.action === 'seeAlert' && data.soldOut) publish({ type: 'menu' });
    if (out.kind === 'order') publish({ type: 'status', order: out.order.id });
    if (data.action === 'served') publish({ type: 'status', order: data.id });
    return out;
  });
