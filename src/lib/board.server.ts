/** The graphics of the Super Admin's first page. Every figure comes from the database: nothing is estimated except what is still to be charged. */
import { annualPrice, modulesMonthly, monthlyAmount, normalizeMode, planById, type Modules, type PlanId } from './billing';
import { readPricing } from './billing.server';
import type { BoardPeriod } from './control';
import { iso, parse, plus, range } from './control.server';
import { database, rows } from './db.server';
import { inForce, normalizeService } from './service';
import { dayIn } from './zone';

type Row = { id: number; slug: string; name: string; country: string; created: Date; test: number; plan: string | null; mode: string | null; extra: number; bonus: number; paid: string | null; cycle: string | null; service: string | null; modules: string | null; items: number; payments: number };
const DAY = 86_400_000, monthOf = (d: string) => d.slice(0, 7), endOfMonth = (d: string) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)).toISOString().slice(0, 10);

export async function board(tz: string, period: BoardPeriod) {
  const db = database(), zone = range({ days: 1, tz }).tz, today = dayIn(new Date(), zone), monday = plus(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
  const from = { today, week: monday, month: `${monthOf(today)}-01`, year: `${today.slice(0, 4)}-01-01` }[period], r = range({ days: 0, from, to: today, tz }), m = range({ days: 0, from: `${monthOf(today)}-01`, to: today, tz });
  const local = (c: string) => `DATE_ADD(${c}, INTERVAL ${r.offset} MINUTE)`, bucket = { today: "'%H'", week: "'%Y-%m-%d'", month: "'%Y-%m-%d'", year: "'%Y-%m'" }[period];
  const PAID = "p.status='paid' AND p.method<>'promocion' AND t.is_demo=0", since = range({ days: 30, tz }).a;
  const [list, orders, top, money, [mine], signups, [web], [demo], [leads], [asking], [pending], pricing] = await Promise.all([
    rows<Row>(db, `/*all-tenants*/ SELECT t.id,t.slug,t.name,t.country,t.created_at AS created,t.is_test AS test,s.plan,s.site_mode AS mode,COALESCE(s.extra_branches,0) AS extra,COALESCE(s.landing_bonus,0) AS bonus,DATE_FORMAT(s.paid_until,'%Y-%m-%d') AS paid,DATE_FORMAT(s.cycle_end,'%Y-%m-%d') AS cycle,
      (SELECT value FROM site_settings x WHERE x.tenant_id=t.id AND x.\`key\`='service') AS service,(SELECT value FROM site_settings x WHERE x.tenant_id=t.id AND x.\`key\`='modules') AS modules,(SELECT COUNT(*) FROM menu_items i WHERE i.tenant_id=t.id) AS items,
      (SELECT COUNT(*) FROM payments p WHERE p.tenant_id=t.id AND p.status='paid' AND p.method<>'promocion') AS payments FROM tenants t LEFT JOIN subscriptions s ON s.tenant_id=t.id WHERE t.is_demo=0 AND t.status='active'`),
    rows<{ b: string; mesa: number; fuera: number }>(db, `/*all-tenants*/ SELECT DATE_FORMAT(${local('o.created_at')},${bucket}) AS b,SUM(o.delivery='mesa') AS mesa,SUM(o.delivery<>'mesa') AS fuera FROM orders o JOIN tenants t ON t.id=o.tenant_id WHERE t.is_demo=0 AND o.is_demo=0 AND o.status<>'cancelled' AND o.created_at>=? AND o.created_at<? GROUP BY b`, [r.a, r.b]),
    rows<{ slug: string; name: string; n: number }>(db, "/*all-tenants*/ SELECT t.slug,t.name,COUNT(*) AS n FROM orders o JOIN tenants t ON t.id=o.tenant_id WHERE t.is_demo=0 AND o.is_demo=0 AND o.status<>'cancelled' AND o.created_at>=? AND o.created_at<? GROUP BY t.id ORDER BY n DESC,t.name LIMIT 5", [r.a, r.b]),
    rows<{ method: string; country: string; n: number }>(db, `/*all-tenants*/ SELECT p.method,t.country,SUM(p.amount-p.refunded) AS n FROM payments p JOIN tenants t ON t.id=p.tenant_id WHERE ${PAID} AND p.paid_at>=? AND p.paid_at<? GROUP BY 1,2`, [r.a, r.b]),
    rows<{ n: number }>(db, `/*all-tenants*/ SELECT COALESCE(SUM(p.amount-p.refunded),0) AS n FROM payments p JOIN tenants t ON t.id=p.tenant_id WHERE ${PAID} AND p.paid_at>=? AND p.paid_at<?`, [m.a, m.b]),
    rows<{ m: string; n: number }>(db, `SELECT DATE_FORMAT(${local('created_at')},'%Y-%m') AS m,COUNT(*) AS n FROM tenants WHERE is_demo=0 AND created_at>DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 MONTH) GROUP BY m`),
    rows<{ n: number }>(db, "SELECT COUNT(DISTINCT visitor) AS n FROM visits WHERE kind='web' AND at>=?", [since]), rows<{ n: number }>(db, "SELECT COUNT(DISTINCT visitor) AS n FROM visits WHERE kind='demo' AND at>=?", [since]), rows<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM leads WHERE created_at>=?', [since]),
    rows<{ n: number }>(db, "SELECT COUNT(*) AS n FROM leads WHERE status='new'"), rows<{ n: number }>(db, "/*all-tenants*/ SELECT COUNT(*) AS n FROM payments p JOIN tenants t ON t.id=p.tenant_id WHERE p.status='pending' AND p.method<>'wompi' AND t.is_demo=0"), readPricing(),
  ]);
  const all = list.map((x) => ({ ...x, state: inForce(normalizeService(parse(x.service))).state })), clients = all.filter((x) => x.state === 'active' && x.plan), open = all.filter((x) => x.state !== 'closed'), end = endOfMonth(today);
  /** What each client still owes until the last day of this month: the month that runs out and, if its year ends, the renewal. */
  const due = clients.reduce((s, x) => {
    const plan = x.plan as PlanId, extra = Number(x.extra), month = monthlyAmount(plan, extra, modulesMonthly((parse(x.modules) ?? {}) as Partial<Modules> as Modules, pricing), pricing);
    return s + (x.paid && x.paid <= end ? month : 0) + (x.cycle && x.cycle <= end ? annualPrice(plan, normalizeMode(plan, x.mode as never), !!Number(x.bonus), pricing, extra) : 0);
  }, 0);
  const recent = all.filter((x) => Date.now() - Date.parse(iso(x.created)) < 90 * DAY), plans = new Map<string, number>(), places = new Map<string, { n: number; money: number }>(), methods = new Map<string, number>();
  for (const x of clients) plans.set(x.plan!, (plans.get(x.plan!) ?? 0) + 1);
  for (const x of open) places.set(x.country, { n: (places.get(x.country)?.n ?? 0) + 1, money: 0 });
  for (const x of money) { const n = Number(x.n), p = places.get(x.country) ?? { n: 0, money: 0 }; p.money += n; places.set(x.country, p); methods.set(x.method, (methods.get(x.method) ?? 0) + n); }
  const keys: string[] = [];
  if (period === 'today') { const now = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: zone }).format(new Date())); for (let h = 0; h <= now; h++) keys.push(String(h).padStart(2, '0')); }
  else if (period === 'year') for (let i = 1; i <= Number(today.slice(5, 7)); i++) keys.push(`${today.slice(0, 4)}-${String(i).padStart(2, '0')}`);
  else for (let d = from; d <= today; d = plus(d, 1)) keys.push(d);
  const six = Array.from({ length: 6 }, (_, i) => { const d = new Date(`${monthOf(today)}-15T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 5 + i); return d.toISOString().slice(0, 7); });
  return {
    period, sample: all.some((x) => Number(x.test)), clients: clients.length,
    plans: [...plans].map(([id, n]) => ({ id, name: planById(id as PlanId, pricing).name, n })).sort((a, b) => b.n - a.n),
    month: { got: Number(mine?.n ?? 0), due, trials: recent.length, converted: recent.filter((x) => Number(x.payments)).length, open: open.length, ready: open.filter((x) => Number(x.items)).length, renew: clients.filter((x) => x.cycle && monthOf(x.cycle) === monthOf(today)).length },
    todo: { pending: Number(pending?.n ?? 0), ending: clients.filter((x) => x.paid && x.paid >= today && x.paid <= plus(today, 6)).length, late: clients.filter((x) => x.paid && x.paid < today).length, leads: Number(asking?.n ?? 0) },
    orders: keys.map((k) => { const x = orders.find((o) => o.b === k); return { k, fuera: Number(x?.fuera ?? 0), mesa: Number(x?.mesa ?? 0) }; }),
    methods: [...methods].map(([method, n]) => ({ method, n })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n),
    places: [...places].map(([code, x]) => ({ code, ...x })).sort((a, b) => b.n - a.n || b.money - a.money),
    top: top.map((x) => ({ ...x, n: Number(x.n) })), signups: six.map((k) => ({ m: k, n: Number(signups.find((x) => x.m === k)?.n ?? 0) })),
    funnel: { web: Number(web?.n ?? 0), demo: Number(demo?.n ?? 0), leads: Number(leads?.n ?? 0), clients: recent.filter((x) => Number(x.payments) && Date.now() - Date.parse(iso(x.created)) < 30 * DAY).length },
  };
}
export type Board = Awaited<ReturnType<typeof board>>;
