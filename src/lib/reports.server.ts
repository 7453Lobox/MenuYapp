/** Reports of the platform. Only real data: what was not recorded is said, never estimated. */
import { modulesMonthly, monthlyAmount } from './billing';
import { readPricing } from './billing.server';
import { country } from './country';
import type { Filter } from './control';
import { iso, parse, plus, range } from './control.server';
import { database, rows } from './db.server';
import type { Cell, Col, Report, ReportId } from './reports';
import { inForce, normalizeService, STATE_LABEL } from './service';

const c = (label: string, type: Col['type'] = 'text'): Col => ({ label, type });
const METHOD: Record<string, string> = { wompi: 'Wompi', breb: 'Bre-B', nequi: 'Nequi', bancolombia: 'Bancolombia', daviplata: 'Daviplata', efectivo: 'Efectivo', transferencia: 'Transferencia' };
const PLAN: Record<string, string> = { esencial: 'Esencial', pro: 'Pro', multi: 'Multi-Sedes' };
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
const gap = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const byMoney = (list: { currency: string; n: number }[]) => { const m = new Map<string, number>(); for (const x of list) m.set(x.currency, (m.get(x.currency) ?? 0) + x.n); return [...m].filter(([, n]) => n).sort((a, b) => b[1] - a[1]); };

type Base = { id: number; slug: string; name: string; country: string; currency: string; template: string; created: Date; plan: string; extra: number; paidUntil: string; service: string | null; modules: string | null; owner: string; items: number; lastOrder: Date | null; lastSeen: Date | null };
async function clients() {
  const db = database(), [list, pricing] = await Promise.all([rows<Base>(db, `/*all-tenants*/ SELECT t.id,t.slug,t.name,t.country,t.currency,t.template,t.created_at AS created,COALESCE(s.plan,'pro') AS plan,COALESCE(s.extra_branches,0) AS extra,COALESCE(DATE_FORMAT(s.paid_until,'%Y-%m-%d'),'') AS paidUntil,
    (SELECT value FROM site_settings x WHERE x.tenant_id=t.id AND x.\`key\`='service') AS service,(SELECT value FROM site_settings x WHERE x.tenant_id=t.id AND x.\`key\`='modules') AS modules,COALESCE(a.email,'') AS owner,(SELECT COUNT(*) FROM menu_items m WHERE m.tenant_id=t.id) AS items,
    (SELECT MAX(o.created_at) FROM orders o WHERE o.tenant_id=t.id AND o.is_demo=0) AS lastOrder,(SELECT MAX(b.last_sign_in) FROM user_roles r JOIN accounts b ON b.id=r.user_id WHERE r.tenant_id=t.id) AS lastSeen
    FROM tenants t LEFT JOIN subscriptions s ON s.tenant_id=t.id LEFT JOIN accounts a ON a.id=(SELECT r.user_id FROM user_roles r WHERE r.tenant_id=t.id AND r.role='owner' LIMIT 1) WHERE t.is_demo=0 AND t.status='active' ORDER BY t.name LIMIT 3000`), readPricing(db)]);
  return list.map((t) => { const raw = normalizeService(parse(t.service)), sv = inForce(raw); return { ...t, id: Number(t.id), items: Number(t.items), state: sv.state, trialEnds: raw.trialEnds, monthly: sv.state === 'active' ? monthlyAmount(t.plan, Number(t.extra), modulesMonthly((parse(t.modules) ?? {}) as Parameters<typeof modulesMonthly>[0], pricing), pricing) : 0 }; });
}
const REPORT: Record<ReportId, (r: ReturnType<typeof range>, today: string) => Promise<Report>> = {
  async ingresos(r) {
    const db = database(), PAID = "p.status='paid' AND p.method<>'promocion' AND p.paid_at>=? AND p.paid_at<?";
    const [list, [was], all, cuts] = await Promise.all([
      rows<{ at: Date; name: string; concept: string; method: string; reference: string; amount: number }>(db, `/*all-tenants*/ SELECT p.paid_at AS at,t.name,p.concept,p.method,p.reference,p.amount-p.refunded AS amount FROM payments p JOIN tenants t ON t.id=p.tenant_id WHERE ${PAID} ORDER BY p.paid_at DESC LIMIT 5000`, [r.a, r.b]),
      rows<{ n: number }>(db, `/*all-tenants*/ SELECT COALESCE(SUM(p.amount-p.refunded),0) AS n FROM payments p WHERE ${PAID}`, [r.before, r.a]), clients(),
      rows<{ currency: string; n: number }>(db, "/*all-tenants*/ SELECT t.currency,SUM(c.amount) AS n FROM commission_cuts c JOIN tenants t ON t.id=c.tenant_id WHERE c.status='paid' AND c.paid_at>=? AND c.paid_at<? GROUP BY t.currency", [r.a, r.b]),
    ]);
    const total = list.reduce((s, x) => s + Number(x.amount), 0), old = Number(was?.n ?? 0), by = new Map<string, number>();
    for (const x of list) { const d = new Date(new Date(x.at).getTime() + r.offset * 60_000).toISOString().slice(0, gap(r.from, r.to) > 62 ? 7 : 10); by.set(d, (by.get(d) ?? 0) + Number(x.amount)); }
    return {
      cards: [{ value: [total, 'COP'], type: 'money', label: 'recibido en el periodo', note: old ? `${total >= old ? '+' : ''}${pct(total - old, old)} % frente al periodo anterior` : 'Sin pagos en el periodo anterior' }, { value: list.length, type: 'num', label: 'pagos confirmados' }, { value: list.length ? [Math.round(total / list.length), 'COP'] : null, type: 'money', label: 'pago promedio' },
        { value: [all.reduce((s, x) => s + x.monthly, 0), 'COP'], type: 'money', label: 'mensualidades activas', note: 'Suma de lo que pagan al mes los restaurantes activos' }, ...cuts.map((x) => ({ value: [Number(x.n), x.currency] as Cell, type: 'money' as const, label: 'comisiones cobradas' }))],
      bars: { title: 'Ingresos', unit: 'recibidos', money: true, list: [...by].sort().map(([label, n]) => ({ label, n })) },
      cols: [c('Fecha', 'date'), c('Restaurante'), c('Concepto'), c('Medio'), c('Referencia'), c('Valor', 'money')], rows: list.map((x) => [iso(x.at), x.name, x.concept, METHOD[x.method] ?? x.method, x.reference, [Number(x.amount), 'COP']]),
    };
  },
  async cartera(_r, today) {
    const [all, wait] = await Promise.all([clients(), rows<{ tenant_id: number; n: number; amount: number }>(database(), "/*all-tenants*/ SELECT tenant_id,COUNT(*) AS n,SUM(amount) AS amount FROM payments WHERE status='pending' AND created_at>DATE_SUB(UTC_TIMESTAMP(), INTERVAL 60 DAY) GROUP BY tenant_id")]);
    const list = all.map((t) => { const end = t.state === 'trial' || (t.state === 'suspended' && t.trialEnds && !t.paidUntil) ? t.trialEnds : t.paidUntil, left = end ? gap(today, end) : null; return { t, end, left, wait: Number(wait.find((w) => Number(w.tenant_id) === t.id)?.amount ?? 0) }; }).sort((a, b) => (a.left ?? 9999) - (b.left ?? 9999));
    const paying = list.filter((x) => x.t.state === 'active'), over = paying.filter((x) => x.left != null && x.left < 0), soon = paying.filter((x) => x.left != null && x.left >= 0 && x.left <= 7), trial = list.filter((x) => x.t.state === 'trial' && x.left != null && x.left <= 7);
    return {
      cards: [{ value: over.length, type: 'num', label: 'vencidos', note: over.length ? 'Llama hoy' : 'Todos al día', bad: over.length > 0 }, { value: [over.reduce((s, x) => s + x.t.monthly, 0), 'COP'], type: 'money', label: 'mensualidad de los vencidos' }, { value: soon.length, type: 'num', label: 'vencen en 7 días' }, { value: trial.length, type: 'num', label: 'pruebas que terminan en 7 días' }],
      bars: null, cols: [c('Restaurante'), c('Plan'), c('Estado'), c('Vence', 'date'), c('Días', 'num'), c('Mensualidad', 'money'), c('Pago por confirmar', 'money'), c('Correo del dueño')],
      rows: list.map(({ t, end, left, wait: w }) => [t.name, PLAN[t.plan] ?? t.plan, STATE_LABEL[t.state], end || null, left, t.monthly ? [t.monthly, 'COP'] : null, w ? [w, 'COP'] : null, t.owner]),
    };
  },
  async restaurantes(r) {
    const db = database();
    const [all, use, dishes, seen] = await Promise.all([clients(),
      rows<{ tenant_id: number; n: number; cancelled: number; sales: number }>(db, "/*all-tenants*/ SELECT tenant_id,SUM(status<>'cancelled') AS n,SUM(status='cancelled') AS cancelled,SUM(IF(status<>'cancelled',total,0)) AS sales FROM orders WHERE is_demo=0 AND created_at>=? AND created_at<? GROUP BY tenant_id", [r.a, r.b]),
      rows<{ tenant_id: number; n: number }>(db, "/*all-tenants*/ SELECT o.tenant_id,SUM(i.quantity) AS n FROM orders o JOIN order_items i ON i.order_id=o.id WHERE o.is_demo=0 AND o.status<>'cancelled' AND o.created_at>=? AND o.created_at<? GROUP BY o.tenant_id", [r.a, r.b]),
      rows<{ tenant_ref: number; n: number }>(db, "SELECT tenant_ref,COUNT(*) AS n FROM visits WHERE kind='menu' AND at>=? AND at<? AND tenant_ref IS NOT NULL GROUP BY tenant_ref", [r.a, r.b])]);
    const list = all.map((t) => { const u = use.find((x) => Number(x.tenant_id) === t.id), n = Number(u?.n ?? 0), sales = Number(u?.sales ?? 0); return { t, n, sales, cancelled: Number(u?.cancelled ?? 0), dishes: Number(dishes.find((x) => Number(x.tenant_id) === t.id)?.n ?? 0), visits: Number(seen.find((x) => Number(x.tenant_ref) === t.id)?.n ?? 0) }; }).sort((a, b) => b.n - a.n);
    const n = list.reduce((s, x) => s + x.n, 0), v = list.reduce((s, x) => s + x.visits, 0);
    return {
      cards: [{ value: n, type: 'num', label: 'pedidos' }, ...byMoney(list.map((x) => ({ currency: x.t.currency, n: x.sales }))).map(([cur, x]) => ({ value: [x, cur] as Cell, type: 'money' as const, label: 'vendido por los restaurantes' })), { value: v, type: 'num', label: 'visitas a las cartas' }, { value: list.filter((x) => x.n).length, type: 'num', label: 'restaurantes con pedidos', note: `de ${list.length}` }],
      bars: { title: 'Los que más piden', unit: 'pedidos', list: list.filter((x) => x.n).slice(0, 15).map((x) => ({ label: x.t.name, n: x.n })) },
      cols: [c('Restaurante'), c('Pedidos', 'num'), c('Platos', 'num'), c('Ventas', 'money'), c('Pedido promedio', 'money'), c('Visitas', 'num'), c('Pedidos por cada 100 visitas', 'num'), c('Cancelados', 'pct')],
      rows: list.map((x) => [x.t.name, x.n, x.dishes, [x.sales, x.t.currency], x.n ? [Math.round(x.sales / x.n), x.t.currency] : null, x.visits, pct(x.n, x.visits), pct(x.cancelled, x.n + x.cancelled)]),
      note: 'Los pedidos que toma el mesero también cuentan, por eso puede haber más pedidos que visitas.',
    };
  },
  async riesgo(_r, today) {
    const all = await clients(), week = (d: Date | null) => (d ? gap(iso(d).slice(0, 10), today) : null);
    const list = all.filter((t) => t.state !== 'closed').map((t) => {
      const why: string[] = [], order = week(t.lastOrder), seen = week(t.lastSeen), old = gap(iso(t.created).slice(0, 10), today); let level = 0;
      if (t.state === 'suspended') { why.push('Está suspendido'); level += 3; }
      if (t.state === 'active' && t.paidUntil && t.paidUntil < today) { why.push(`Mensualidad vencida hace ${gap(t.paidUntil, today)} días`); level += 3; }
      if (t.state === 'trial' && t.trialEnds && gap(today, t.trialEnds) <= 5) { why.push(`La prueba termina ${t.trialEnds === today ? 'hoy' : `en ${gap(today, t.trialEnds)} días`}`); level += 2; }
      if (order == null ? old >= 5 : order >= 14) { why.push(order == null ? 'Nunca ha recibido un pedido' : `Sin pedidos hace ${order} días`); level += 2; }
      if (seen == null ? old >= 3 : seen >= 14) { why.push(seen == null ? 'Nadie ha entrado al panel' : `Nadie entra al panel hace ${seen} días`); level += 1; }
      if (t.items < 5) { why.push(t.items ? `Solo tiene ${t.items} platos` : 'No tiene platos'); level += 1; }
      return { t, why, level };
    }).filter((x) => x.level > 1).sort((a, b) => b.level - a.level);
    return {
      cards: [{ value: list.length, type: 'num', label: 'por atender', note: `de ${all.length} restaurantes`, bad: list.length > 0 }, { value: list.filter((x) => x.level >= 3).length, type: 'num', label: 'urgentes' }, { value: [list.reduce((s, x) => s + x.t.monthly, 0), 'COP'], type: 'money', label: 'mensualidades en riesgo' }],
      bars: null, cols: [c('Restaurante'), c('Prioridad'), c('Por qué'), c('Último pedido', 'date'), c('Último ingreso', 'date'), c('Mensualidad', 'money'), c('Correo del dueño')],
      rows: list.map(({ t, why, level }) => [t.name, level >= 3 ? 'Urgente' : 'Atender', why.join(' · '), t.lastOrder ? iso(t.lastOrder) : null, t.lastSeen ? iso(t.lastSeen) : null, t.monthly ? [t.monthly, 'COP'] : null, t.owner]),
    };
  },
  async altas(r) {
    const db = database(), [all, [web], leads, source] = await Promise.all([clients(), rows<{ n: number }>(db, "SELECT COUNT(DISTINCT visitor,DATE(at)) AS n FROM visits WHERE kind='web' AND at>=? AND at<?", [r.a, r.b]),
      rows<{ n: number; won: number }>(db, "SELECT COUNT(*) AS n,COALESCE(SUM(status='won'),0) AS won FROM leads WHERE created_at>=? AND created_at<?", [r.a, r.b]),
      rows<{ name: string; n: number }>(db, "SELECT source AS name,COUNT(*) AS n FROM visits WHERE kind='web' AND at>=? AND at<? GROUP BY source ORDER BY n DESC LIMIT 12", [r.a, r.b])]);
    const made = (t: { created: Date }) => iso(t.created), a = `${r.a.replace(' ', 'T')}Z`, b = `${r.b.replace(' ', 'T')}Z`, list = all.filter((t) => made(t) >= a && made(t) < b).sort((x, y) => (made(x) < made(y) ? 1 : -1)), people = Number(web?.n ?? 0), paid = list.filter((t) => t.state === 'active').length;
    return {
      cards: [{ value: people, type: 'num', label: 'personas en la web de ventas' }, { value: Number(leads[0]?.n ?? 0), type: 'num', label: 'interesados', note: `${Number(leads[0]?.won ?? 0)} ganados` }, { value: list.length, type: 'num', label: 'restaurantes nuevos', note: people ? `${pct(list.length, people)} % de quienes entraron` : undefined! }, { value: paid, type: 'num', label: 'ya pagan', note: list.length ? `${pct(paid, list.length)} % de los nuevos` : undefined! }],
      bars: { title: 'De dónde llega la gente', unit: 'visitas', list: source.map((x) => ({ label: x.name || 'Sin dato', n: Number(x.n) })) },
      cols: [c('Fecha', 'date'), c('Restaurante'), c('País'), c('Plantilla'), c('Plan'), c('Estado'), c('Platos', 'num'), c('Primer pedido')],
      rows: list.map((t) => [made(t), t.name, country(t.country).name, t.template, PLAN[t.plan] ?? t.plan, STATE_LABEL[t.state], t.items, t.lastOrder ? 'Ya recibió pedidos' : 'Todavía no']),
    };
  },
  async platos(r) {
    const db = database(), FROM = "FROM orders o JOIN order_items i ON i.order_id=o.id JOIN tenants t ON t.id=o.tenant_id LEFT JOIN menu_items m ON m.tenant_id=o.tenant_id AND m.id=i.item_id WHERE t.is_demo=0 AND o.is_demo=0 AND o.status<>'cancelled' AND o.created_at>=? AND o.created_at<?", AR = "MAX(m.model IS NOT NULL AND m.model NOT IN ('null','[]','{}',''))";
    const [list, have] = await Promise.all([
      rows<{ name: string; restaurant: string; currency: string; n: number; sales: number; ar: number; slug: string }>(db, `/*all-tenants*/ SELECT MAX(i.name) AS name,t.name AS restaurant,t.slug,t.currency,SUM(i.quantity) AS n,SUM(i.line_total) AS sales,COALESCE(${AR},0) AS ar ${FROM} GROUP BY t.id,i.item_id ORDER BY n DESC LIMIT 1000`, [r.a, r.b]),
      rows<{ slug: string; ar: number; plain: number }>(db, "/*all-tenants*/ SELECT t.slug,SUM(m.model IS NOT NULL AND m.model NOT IN ('null','[]','{}','')) AS ar,SUM(m.model IS NULL OR m.model IN ('null','[]','{}','')) AS plain FROM menu_items m JOIN tenants t ON t.id=m.tenant_id WHERE t.is_demo=0 GROUP BY t.id"),
    ]);
    // Compared inside the restaurants that use 3D: against the others it would mix big and small places.
    const uses = have.filter((x) => Number(x.ar)), slugs = new Set(uses.map((x) => x.slug)), inside = list.filter((x) => slugs.has(x.slug)), sum = (ar: boolean) => inside.filter((x) => !!Number(x.ar) === ar).reduce((s, x) => s + Number(x.n), 0), per = (n: number, d: number) => (d ? Math.round((n / d) * 10) / 10 : null);
    const ar = per(sum(true), uses.reduce((s, x) => s + Number(x.ar), 0)), plain = per(sum(false), uses.reduce((s, x) => s + Number(x.plain), 0));
    return {
      cards: [{ value: list.reduce((s, x) => s + Number(x.n), 0), type: 'num', label: 'platos pedidos' }, { value: ar, type: 'num', label: 'veces que se pide cada plato en 3D' }, { value: plain, type: 'num', label: 'veces que se pide cada plato sin 3D', note: 'En esos mismos restaurantes' }, { value: uses.length, type: 'num', label: 'restaurantes con platos en 3D' }],
      bars: { title: 'Los más pedidos', unit: 'pedidos', list: list.slice(0, 15).map((x) => ({ label: `${x.name} · ${x.restaurant}`, n: Number(x.n) })) },
      cols: [c('Plato'), c('Restaurante'), c('Veces pedido', 'num'), c('Ventas', 'money'), c('En 3D')], rows: list.map((x) => [x.name, x.restaurant, Number(x.n), [Number(x.sales), x.currency], Number(x.ar) ? 'Sí' : 'No']),
      note: 'La diferencia entre platos con y sin 3D es una pista, no una prueba: suelen ponerse en 3D los que ya se vendían más.',
    };
  },
};
export async function report(id: ReportId, f: Filter): Promise<Report & { from: string; to: string }> {
  const r = range(f); return { ...(await REPORT[id](r, plus(range({ days: 1, tz: f.tz }).to, 0))), from: r.from, to: r.to };
}
