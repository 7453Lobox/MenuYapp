/**
 * Super Admin → «Datos de prueba». Sample restaurants with orders, payments, visits and leads, marked with is_test so they can be
 * erased exactly; and «empezar en cero», which also erases what real restaurants did while everything was being tested.
 */
import { randomUUID } from 'node:crypto';
import { TEMPLATE_IDS } from '@/templates/registry';
import { addMonths, annualPrice, monthlyAmount, modulesMonthly, NO_MODULES, normalizeMode, planLabel, type Modules, type PlanId } from './billing';
import { readPricing } from './billing.server';
import { createTenant, inTransaction } from './create.server';
import { database, rows } from './db.server';
import { demoOrders } from './demo-data';
import { insertOrders } from './demo.server';
import { publicMenu } from './menu';
import { readMenu } from './menu.server';
import { normalizeProvider } from './provider';
import { readProvider } from './provider.server';
import { DEFAULT_SERVICE } from './service';
import { audit } from './session.server';
import { forgetTenant, withTenant } from './tenant.server';

type Sum = { restaurants: number; orders: number; payments: number; visits: number; leads: number };
const DAY = 86_400_000, HOUR = 3_600_000, sql = (d: number) => new Date(d).toISOString().slice(0, 23).replace('T', ' '), iso = (d: number) => new Date(d).toISOString().slice(0, 10);
const COPY_AGE = 24 * HOUR;
const affected = (r: unknown) => (r as [{ affectedRows: number }])[0].affectedRows;

export async function status(actorId: string) {
  const db = database(), one = async (q: string) => Number((await rows<{ n: number }>(db, q))[0]?.n ?? 0);
  const count = async (t: 0 | 1): Promise<Sum> => {
    const [restaurants, orders, payments, visits, leads] = await Promise.all([one(`/*all-tenants*/ SELECT COUNT(*) AS n FROM tenants WHERE is_demo=0 AND is_test=${t}`), one(`/*all-tenants*/ SELECT COUNT(*) AS n FROM orders o JOIN tenants x ON x.id=o.tenant_id WHERE x.is_test=${t}`), one(`/*all-tenants*/ SELECT COUNT(*) AS n FROM payments p JOIN tenants x ON x.id=p.tenant_id WHERE x.is_test=${t}`), one(`SELECT COUNT(*) AS n FROM visits WHERE is_test=${t}`), one(`SELECT COUNT(*) AS n FROM leads WHERE is_test=${t}`)]);
    return { restaurants, orders, payments, visits, leads };
  };
  const [test, real, list, [me], copy, since] = await Promise.all([count(1), count(0),
    rows<{ slug: string; name: string; created: Date; orders: number; payments: number }>(db, '/*all-tenants*/ SELECT t.slug,t.name,t.created_at AS created,(SELECT COUNT(*) FROM orders o WHERE o.tenant_id=t.id) AS orders,(SELECT COUNT(*) FROM payments p WHERE p.tenant_id=t.id) AS payments FROM tenants t WHERE t.is_demo=0 AND t.is_test=0 ORDER BY t.name LIMIT 2000'),
    rows<{ on: number }>(db, 'SELECT totp IS NOT NULL AS `on` FROM accounts WHERE id=?', [actorId]), lastCopy(), setting('zero_at')]);
  return { test, real, twoStep: !!me?.on, copy, copyOk: fresh(copy), zeroAt: typeof since === 'string' ? since : '', list: list.map((r) => ({ slug: r.slug, name: r.name, created: new Date(r.created).toISOString(), orders: Number(r.orders), payments: Number(r.payments) })) };
}
const setting = async (key: string): Promise<unknown> => { const [r] = await rows<{ value: string }>(database(), 'SELECT value FROM platform_settings WHERE `key`=?', [key]); try { return JSON.parse(r?.value ?? 'null'); } catch { return null; } };
const lastCopy = async () => { const b = await setting('backup_last') as import('./control').Backup | null; return b?.ok ? b.at : ''; };
const fresh = (at: string) => !!at && Date.now() - Date.parse(at) < COPY_AGE;

/* ---------------- sample data ---------------- */
type Sample = [name: string, country: 'CO' | 'MX' | 'ES', plan: PlanId, daysAgo: number, state: 'active' | 'trial' | 'suspended', perDay: number];
/** Invented names. «(prueba)» goes in the name so nobody takes them for a client. */
const SAMPLES: Sample[] = [
  ['La Cazuela', 'CO', 'pro', 330, 'active', 5.2], ['Brasa y Leña', 'CO', 'multi', 305, 'active', 6.4], ['Café Amanecer', 'CO', 'pro', 280, 'active', 2.9], ['Taquería El Comal', 'MX', 'pro', 262, 'active', 4.1], ['Pizza Nostra Calle', 'CO', 'esencial', 240, 'active', 2.1],
  ['Mar Adentro', 'ES', 'pro', 215, 'active', 2.6], ['Burger Norte', 'CO', 'pro', 190, 'active', 4.7], ['Sushi Koi', 'CO', 'pro', 171, 'active', 3.2], ['Antojitos Lupita', 'MX', 'esencial', 150, 'active', 1.8], ['Tapas del Sur', 'ES', 'multi', 132, 'active', 3.4],
  ['Pollo Dorado', 'CO', 'pro', 118, 'active', 5.8], ['Dulce Vainilla', 'CO', 'esencial', 97, 'active', 1.4], ['La Terraza', 'MX', 'pro', 83, 'active', 2.4], ['Verde Menta', 'CO', 'pro', 70, 'suspended', 1.1], ['Wok del Barrio', 'CO', 'pro', 58, 'active', 2.7],
  ['El Rincón Paisa', 'CO', 'esencial', 46, 'active', 2.2], ['Cantina Azul', 'MX', 'pro', 37, 'active', 1.9], ['Horno de Piedra', 'ES', 'pro', 26, 'active', 1.6], ['Arepas Doña Luz', 'CO', 'pro', 11, 'trial', 1.2], ['Fuego Lento', 'CO', 'pro', 8, 'trial', 0.9], ['Sazón Costeño', 'CO', 'pro', 4, 'trial', 0.7], ['Mole y Maíz', 'MX', 'pro', 2, 'trial', 0.4],
];
const PHONE = { CO: '3000000000', MX: '5500000000', ES: '600000000' };
const CITY = { CO: ['Bogotá', 'Medellín', 'Cali', 'Barranquilla'], MX: ['Ciudad de México', 'Guadalajara'], ES: ['Madrid', 'Valencia'] };
const METHODS = ['breb', 'nequi', 'breb', 'wompi', 'bancolombia', 'nequi', 'daviplata', 'transferencia'] as const;
const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

let busy = false;
/** Seeding, clearing and starting over never run together. */
async function alone<T>(fn: () => Promise<T>): Promise<T> {
  if (busy) throw new Error('Todavía estamos terminando lo anterior. Espera unos segundos.');
  busy = true; try { return await fn(); } finally { busy = false; }
}
export const seed = (actorId: string) => alone(async () => {
  await erase();
  const now = Date.now(), pricing = await readPricing(), wa = (await readProvider(database()).catch(() => normalizeProvider(null))).whatsapp;
  try {
    for (const [n, x] of SAMPLES.entries()) await one(n, x, now, pricing, wa);
    await people(now);
  } catch (e) { await erase(); throw e; }
  await audit('platform.seed', `${SAMPLES.length} restaurantes de ejemplo`, actorId);
});
async function one(n: number, [name, code, plan, age, state, perDay]: Sample, now: number, pricing: Awaited<ReturnType<typeof readPricing>>, wa: string) {
  const rnd = random(7919 * (n + 1)), pick = <T,>(l: readonly T[]) => l[Math.floor(rnd() * l.length)]!, born = now - age * DAY, tpl = TEMPLATE_IDS[n % TEMPLATE_IDS.length]!;
  await inTransaction(async (conn) => {
    const t = await createTenant(conn, { name: `${name} (prueba)`, country: code, lang: 'es', template: tpl, whatsapp: code === 'CO' && wa ? wa : PHONE[code], city: pick(CITY[code]), sample: true, ownerId: null });
    await conn.execute('UPDATE tenants SET is_test=1,created_at=? WHERE id=?', [sql(born), t.id]);
    await withTenant(t, async () => {
      const mode = normalizeMode(plan, 'full'), extra = plan === 'multi' ? 2 : 0, label = planLabel(plan, mode, pricing);
      const modules: Modules = { ...NO_MODULES, ...(plan === 'esencial' ? {} : { caja: rnd() < .8, cocina: rnd() < .5, mesero: rnd() < .4, domicilios: rnd() < .5 }) };
      if (!modules.caja) Object.assign(modules, NO_MODULES);
      const monthly = monthlyAmount(plan, extra, modulesMonthly(modules, pricing), pricing), yearly = annualPrice(plan, mode, false, pricing, extra);
      const put = async (k: string, v: unknown) => { await conn.execute('INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)', [k, JSON.stringify(v)]); };
      const pay = async (p: { at: number; concept: string; months: number; amount: number; from?: string; to?: string; status?: string; note?: string; back?: number; via?: string; method?: string }) => {
        const method = p.method ?? pick(METHODS), st = p.status ?? 'paid', undone = st === 'voided' || !!p.back;
        await conn.execute("INSERT INTO payments(tenant_id,id,reference,concept,months,amount,method,status,created_at,paid_at,period_start,period_end,notify_status,proof_via,refunded,reversed_at,reverse_note,refund_via) VALUES ({T},?,?,?,?,?,?,?,?,?,?,?,'manual',?,?,?,?,?)",
          [randomUUID(), `PRUEBA-${randomUUID().slice(0, 13)}`, p.concept, p.months, p.amount, method, st, sql(p.at), st === 'pending' ? null : sql(p.at + HOUR), p.from ?? null, p.to ?? null, st === 'pending' ? 'whatsapp' : '', p.back ?? 0, undone ? sql(Math.min(now, p.at + 2 * DAY)) : null, p.note ?? '', p.back ? p.via ?? method : '']);
      };
      if (state === 'trial') await put('modules', modules.caja ? modules : { ...NO_MODULES, caja: true, cocina: true });
      else {
        const start = born + Math.min(12, age / 3) * DAY; let from = iso(start), until = plan === 'esencial' ? addMonths(from, 12) : addMonths(from, 1);
        await pay({ at: start, concept: `Plan ${label} · anualidad y primer mes`, months: 0, amount: yearly + monthly, from, to: until });
        // Month by month until today. One of every few is a little late, and the suspended one stopped paying.
        const stop = state === 'suspended' ? iso(now - 25 * DAY) : iso(now + (n % 3) * DAY);
        while (monthly > 0 && until < stop && (n % 5 !== 1 || until < iso(now - 5 * DAY))) { from = until; until = addMonths(from, 1); await pay({ at: Math.min(now - HOUR * (n + 1), Date.parse(`${from}T15:00:00Z`)), concept: `1 mes ${label}`, months: 1, amount: monthly, from, to: until }); }
        await conn.execute('UPDATE subscriptions SET plan=?,site_mode=?,extra_branches=?,started_at=?,paid_until=?,cycle_end=? WHERE tenant_id={T}', [plan, mode, extra, iso(start), until, addMonths(iso(start), 12)]);
        await put('modules', modules);
        await put('service', { ...DEFAULT_SERVICE, since: iso(start), ...(state === 'suspended' ? { state: 'suspended', since: iso(now - 10 * DAY), reason: 'Mensualidad pendiente de pago', action: 'Realiza el pago pendiente para reactivar tus servicios.' } : {}) });
        // Something of each kind in the history, to try every button.
        if (n === 2 || n === 7) await pay({ at: now - (n + 1) * 5 * HOUR, concept: `1 mes ${label}`, months: 1, amount: monthly, status: 'pending', method: n === 2 ? 'breb' : 'nequi' });
        if (n === 6) await pay({ at: now - 9 * DAY, concept: `1 mes ${label}`, months: 1, amount: monthly, status: 'voided', note: 'Lo registré dos veces.', method: 'efectivo' });
        if (n === 3) await pay({ at: now - 16 * DAY, concept: `6 meses ${label}`, months: 6, amount: monthly * 6, back: monthly, via: 'transferencia', note: 'Cobramos de más.', method: 'bancolombia' });
      }
      // Fewer orders at the beginning: a restaurant grows with time.
      const all = demoOrders(publicMenu(await readMenu(conn)), { days: Math.max(1, age), end: new Date(now), seed: 101 * (n + 3) });
      const orders = all.filter((o) => rnd() < (perDay / 14) * (0.55 + 0.75 * ((o.createdAt.getTime() - born) / Math.max(DAY, now - born))));
      await insertOrders(conn, orders, false);
      const views: unknown[][] = []; for (let i = 0; i < Math.min(160, Math.round(age * perDay * .6)); i++) views.push(visit(rnd, now - rnd() * Math.min(age, 60) * DAY, 'menu', t.id, code));
      await addVisits(conn, views);
    });
  });
}
const AWAY: [string, string][] = [['CO', 'Bogotá'], ['CO', 'Medellín'], ['CO', 'Cali'], ['MX', 'Ciudad de México'], ['MX', 'Monterrey'], ['ES', 'Madrid'], ['ES', 'Barcelona'], ['PE', 'Lima'], ['EC', 'Quito'], ['AR', 'Buenos Aires'], ['US', 'Miami'], ['CL', 'Santiago']];
function visit(rnd: () => number, at: number, kind: 'web' | 'menu' | 'demo', tenant: number | null, country?: string): unknown[] {
  const here = AWAY.filter((x) => !country || x[0] === country), [cc, city] = here[Math.floor(rnd() * here.length)]!, phone = rnd() < .78, apple = rnd() < .35;
  return [sql(at), sql(at + rnd() * 6 * 60_000), tenant, kind, Math.floor(rnd() * 2 ** 48).toString(16).padStart(16, '0'), kind === 'web' ? ['/', '/precios', '/plantillas', '/menu-3d'][Math.floor(rnd() * 4)] : kind === 'demo' ? '/r/demo-brasa/carta' : '/r/prueba/carta', 1 + Math.floor(rnd() * 5), cc, city,
    phone ? 'celular' : 'computador', phone ? (apple ? 'iPhone' : 'Android') : 'Computador', phone ? (apple ? 'iOS' : 'Android') : 'Windows', phone && apple ? 'Safari' : 'Chrome', phone ? '390x844' : '1440x900', 'es', ['Google', 'Instagram', 'WhatsApp', ''][Math.floor(rnd() * 4)]];
}
async function addVisits(conn: { execute: (q: string, v: never) => Promise<unknown> }, list: unknown[][]) {
  for (let i = 0; i < list.length; i += 200) { const part = list.slice(i, i + 200); await conn.execute(`INSERT INTO visits(at,last_at,tenant_ref,kind,visitor,path,pages,country,city,form,device,os,browser,screen,lang,source,is_test) VALUES ${part.map(() => '(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)').join(',')}`, part.flat() as never); }
}
/** Visits to the sales page and leads. */
async function people(now: number) {
  const rnd = random(4242), db = database(), list: unknown[][] = [];
  for (let i = 0; i < 1500; i++) list.push(visit(rnd, now - rnd() * 60 * DAY, 'web', null));
  for (let i = 0; i < 420; i++) list.push(visit(rnd, now - rnd() * 60 * DAY, 'demo', null));
  await addVisits(db as never, list);
  const NAMES = ['Ana', 'Julián', 'Marcela', 'Tomás', 'Lucía', 'Iván', 'Rosa', 'Mateo', 'Elena', 'Pablo', 'Irene', 'Samuel', 'Nora', 'Hugo'], KIND = ['llave', 'multi', 'ar', 'carta', 'duda'], ST = ['new', 'contacted', 'won', 'new', 'lost'];
  for (const [i, name] of NAMES.entries()) await db.execute('INSERT INTO leads(id,kind,name,contact,restaurant,country,lang,message,status,created_at,is_test) VALUES (UUID(),?,?,?,?,?,?,?,?,?,1)', [KIND[i % 5]!, `${name} (prueba)`, `prueba${i + 1}@example.com`, 'Restaurante de ejemplo', ['CO', 'CO', 'MX', 'ES'][i % 4]!, 'es', 'Mensaje de ejemplo para probar el panel.', ST[i % 5]!, sql(now - (i * 2 + rnd()) * DAY)]);
}
/** Only what carries the mark, plus the visits those sample menus received. */
async function erase(): Promise<number> {
  const db = database(), list = await rows<{ slug: string }>(db, 'SELECT slug FROM tenants WHERE is_test=1');
  await db.execute('DELETE v FROM visits v LEFT JOIN tenants t ON t.id=v.tenant_ref WHERE v.is_test=1 OR t.is_test=1');
  await db.execute('DELETE FROM leads WHERE is_test=1');
  const n = affected(await db.execute('DELETE FROM tenants WHERE is_test=1'));
  for (const t of list) forgetTenant(t.slug);
  await renumber();
  return n;
}
/** Sample payments used up receipt numbers: the next real one follows the last real one. */
const renumber = () => database().execute('/*all-tenants*/ ALTER TABLE payments AUTO_INCREMENT=1').then(() => undefined, () => { console.error('No se pudo reiniciar la numeración de los comprobantes'); });
export const clear = (actorId: string) => alone(async () => { const n = await erase(); await audit('platform.clear', `${n} restaurantes de ejemplo`, actorId); });

/* ---------------- starting production from zero ---------------- */
export type Zero = { password: string; code: string; what: { orders: boolean; payments: boolean; visits: boolean; slugs: string[] } };
/** Everything a restaurant records while working. Its menu, design, brand, team, plan and modules stay. */
const WORK = ['einvoices', 'commissions', 'commission_cuts', 'receipts', 'courier_settlements', 'kitchen_alerts', 'orders', 'table_tabs', 'cash_sessions', 'counters'];
export const zero = (actor: { id: string; password_hash: string | null }, d: Zero) => alone(async () => {
  const c = await import('./control.server'), db = database();
  await c.samePassword(actor as never, d.password); await c.secondStep(actor as never, d.code);
  if (!fresh(await lastCopy())) throw new Error('Primero guarda una copia de seguridad de hoy. Así puedes volver atrás si algo sale mal.');
  const gone = d.what.slugs.length ? await rows<{ id: number; slug: string; name: string }>(db, `SELECT id,slug,name FROM tenants WHERE is_demo=0 AND is_test=0 AND slug IN (${d.what.slugs.map(() => '?').join(',')})`, d.what.slugs) : [];
  if (gone.length !== new Set(d.what.slugs).size) throw new Error('La lista de restaurantes cambió. Revísala de nuevo.');
  // An invoice sent to the tax office cannot disappear from the books.
  const legal = await rows<{ name: string }>(db, `/*all-tenants*/ SELECT DISTINCT t.name FROM einvoices e JOIN tenants t ON t.id=e.tenant_id WHERE e.status='issued' AND e.environment='production' ${d.what.orders ? '' : `AND t.id IN (${gone.map(() => '?').join(',') || 'NULL'})`}`, d.what.orders ? [] : gone.map((t) => t.id));
  if (legal.length) throw new Error(`${legal.map((x) => x.name).join(', ')} ya emitió facturas electrónicas reales y esos pedidos no se pueden borrar.`);
  const done: [string, number][] = [];
  await inTransaction(async (conn) => {
    const run = async (label: string, q: string, v: (string | number)[] = []) => { const n = affected(await conn.execute(q, v)); if (label && n) done.push([label, n]); };
    if (d.what.orders) for (const t of WORK) await run(t === 'orders' ? 'Pedidos' : t === 'receipts' ? 'Cobros de caja' : '', `/*all-tenants*/ DELETE FROM ${t}`);
    if (d.what.payments) { await run('', '/*all-tenants*/ DELETE FROM payment_proofs'); await run('Pagos', '/*all-tenants*/ DELETE FROM payments'); if (!d.what.orders) { await run('', '/*all-tenants*/ DELETE FROM commissions'); await run('', '/*all-tenants*/ DELETE FROM commission_cuts'); } }
    if (d.what.visits) { await run('Visitas', 'DELETE FROM visits'); await run('Interesados', 'DELETE FROM leads'); }
    if (gone.length) {
      const ids = gone.map((t) => t.id), marks = ids.map(() => '?').join(',');
      // People who only worked in the erased restaurants. The Super Admin and anyone with another restaurant stay.
      const left = await rows<{ id: string }>(conn, `/*all-tenants*/ SELECT a.id FROM accounts a WHERE a.is_superadmin=0 AND a.id<>? AND EXISTS(SELECT 1 FROM user_roles r WHERE r.user_id=a.id AND r.tenant_id IN (${marks})) AND NOT EXISTS(SELECT 1 FROM user_roles r WHERE r.user_id=a.id AND r.tenant_id NOT IN (${marks}))`, [actor.id, ...ids, ...ids]);
      await run('', `DELETE FROM visits WHERE tenant_ref IN (${marks})`, ids);
      await run('Restaurantes', `DELETE FROM tenants WHERE id IN (${marks})`, ids);
      if (left.length) await run('Cuentas', `DELETE FROM accounts WHERE id IN (${left.map(() => '?').join(',')})`, left.map((x) => x.id));
    }
    await conn.execute("INSERT INTO platform_settings(`key`,value) VALUES ('zero_at',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(new Date().toISOString())]);
    await audit('platform.zero', gone.map((t) => t.name).join(', ').slice(0, 200), actor.id, conn, { changes: done.map(([field, n]) => ({ field, from: String(n), to: '0' })) });
  });
  for (const t of gone) forgetTenant(t.slug);
  await erase();
});
