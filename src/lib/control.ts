import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { safeErrors } from './access.functions';
import { MAX_DISH, MAX_PERCENT } from './commission';
import { REPORTS, type ReportId } from './reports';

/** Typed by hand before erasing what real restaurants did. */
export const ZERO_PHRASE = 'EMPEZAR EN CERO';
/** Hours a temporary password works. */
export const TEMP_HOURS = 24;
export const BOARD_PERIODS = ['today', 'week', 'month', 'year'] as const;
export type BoardPeriod = (typeof BOARD_PERIODS)[number];

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Revisa las fechas');
/** The same filters for the map and the log: what is chosen in one is seen in the other. */
export const filterSchema = z.object({
  days: z.union([z.literal(1), z.literal(7), z.literal(30), z.literal(90), z.literal(365), z.literal(0)]).default(7), from: day.optional(), to: day.optional(), tz: z.string().max(40).regex(/^[A-Za-z_+\-/0-9]+$/).default('America/Bogota'),
  country: z.string().regex(/^([A-Z]{2}|--)?$/).default(''), slug: z.string().max(40).regex(/^[a-z0-9-]*$/).default(''), kind: z.enum(['', 'web', 'menu', 'demo', 'panel']).default(''),
  user: z.string().max(36).default(''), module: z.string().max(30).default(''), event: z.string().max(40).default(''), text: z.string().trim().max(80).default(''), alerts: z.boolean().default(false), op: z.string().max(12).regex(/^[a-f0-9]*$/).default(''), page: z.number().int().min(0).max(5000).default(0),
});
export type Filter = z.infer<typeof filterSchema>;
export type LogRow = { id: number; at: string; who: string; userId: string | null; role: string; restaurant: string; slug: string; action: string; detail: string; ref: string; changes: import('./audit').Change[]; op: string; together: number; ip: string; country: string; device: string; os: string; browser: string; seal: number | null; hash: string };
export type VisitRow = { id: number; at: string; minutes: number; kind: import('./visits').VisitKind; restaurant: string; slug: string; path: string; pages: number; country: string; city: string; form: string; device: string; os: string; browser: string; screen: string; lang: string; source: string; ip: string };
export type UserRow = { id: string; name: string; email: string; superadmin: boolean; blocked: boolean; twoStep: boolean; /** Until when their temporary password works. */ temp: string | null; lastSignIn: string | null; createdAt: string | null; sessions: number; places: { slug: string; name: string; role: string }[] };
export type SessionRow = { key: string; me: boolean; name: string; superadmin: boolean; since: string | null; seen: string | null; device: string; ip: string; country: string };
export type GrowthRow = { slug: string; name: string; country: string; currency: string; since: string; days: number; visits30: number; compare: import('./baseline').Compare; baseline: import('./baseline').Baseline | null };

/** Written by deploy/respaldo.sh each time it runs. */
export type Backup = { at: string; ok: boolean; size: number; cloud: 'ok' | 'off' | 'fail'; cloudAt: string; error?: string };
const ruleSchema = z.object({ kind: z.enum(['percent', 'dish']), rate: z.number().int().min(1, 'Escribe un valor mayor que cero').max(MAX_DISH, 'El valor por plato es muy alto'), waiter: z.boolean(), late: z.boolean() }).refine((r) => r.kind === 'dish' || r.rate <= MAX_PERCENT, 'El porcentaje puede ir de 0,01 a 30 %');
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('live') }),
  z.object({ action: z.literal('traffic'), f: filterSchema }), z.object({ action: z.literal('team'), f: filterSchema }),
  z.object({ action: z.literal('log'), f: filterSchema }), z.object({ action: z.literal('visits'), f: filterSchema }), z.object({ action: z.literal('export'), what: z.enum(['log', 'visits']), f: filterSchema }), z.object({ action: z.literal('verify') }),
  z.object({ action: z.literal('dashboard'), tz: filterSchema.shape.tz }), z.object({ action: z.literal('board'), tz: filterSchema.shape.tz, period: z.enum(BOARD_PERIODS) }),
  z.object({ action: z.literal('baseline'), slug: z.string().max(40), orders: z.number().int().min(0, 'Escribe los pedidos al mes').max(1_000_000), ticket: z.number().min(0).max(100_000_000), commission: z.number().min(0).max(60, 'La comisión va de 0 a 60 %'), how: z.string().trim().max(60) }),
  z.object({ action: z.literal('users') }), z.object({ action: z.literal('block'), id: z.string().uuid(), on: z.boolean() }), z.object({ action: z.literal('signOut'), id: z.string().uuid() }), z.object({ action: z.literal('tempPassword'), id: z.string().uuid(), password: z.string().min(1, 'Escribe tu contraseña').max(72) }),
  z.object({ action: z.literal('security') }), z.object({ action: z.literal('closeSession'), key: z.string().regex(/^[a-f0-9]{16}$/) }),
  z.object({ action: z.literal('totpStart'), password: z.string().min(1, 'Escribe tu contraseña').max(72) }), z.object({ action: z.literal('totpOn'), code: z.string().max(12) }), z.object({ action: z.literal('totpOff'), password: z.string().min(1, 'Escribe tu contraseña').max(72), code: z.string().max(12) }),
  z.object({ action: z.literal('report'), id: z.enum(Object.keys(REPORTS) as [ReportId, ...ReportId[]]), f: filterSchema }),
  z.object({ action: z.literal('commission') }), z.object({ action: z.literal('commissionRule'), rule: ruleSchema }), z.object({ action: z.literal('commissionSet'), slug: z.string().max(40), on: z.boolean(), rule: ruleSchema }),
  z.object({ action: z.literal('commissionAll'), on: z.boolean() }), z.object({ action: z.literal('commissionCut'), id: z.string().uuid(), status: z.enum(['pending', 'paid', 'waived']) }), z.object({ action: z.literal('commissionDetail'), slug: z.string().max(40), cut: z.union([z.string().uuid(), z.literal('')]) }),
  z.object({ action: z.literal('payments') }), z.object({ action: z.literal('modules') }), z.object({ action: z.literal('setModule'), slug: z.string().max(40), key: z.enum(['caja', 'cocina', 'mesero', 'domicilios', 'facturacion', 'ar', 'pagos']), on: z.boolean() }), z.object({ action: z.literal('system') }),
  z.object({ action: z.literal('testStatus') }), z.object({ action: z.literal('testSeed') }), z.object({ action: z.literal('testClear') }),
  z.object({ action: z.literal('testZero'), password: z.string().min(1, 'Escribe tu contraseña').max(72), code: z.string().max(12).default(''), phrase: z.literal(ZERO_PHRASE, { message: `Escribe ${ZERO_PHRASE}` }), what: z.object({ orders: z.boolean(), payments: z.boolean(), visits: z.boolean(), slugs: z.array(z.string().max(40).regex(/^[a-z0-9-]+$/)).max(2000) }) }),
]);
export type ControlInput = z.input<typeof input>;
/** SuperAdmin only: dashboard, live map, log, people, security and state of the platform. */
export const control = createServerFn({ method: 'POST' }).middleware([safeErrors]).inputValidator((d: unknown) => input.parse(d)).handler(async ({ data }) => {
  const { requireSuperadmin } = await import('./session.server');
  const actor = await requireSuperadmin();
  const m = await import('./control.server');
  switch (data.action) {
    case 'live': return { kind: 'live' as const, ...m.live() };
    case 'traffic': return { kind: 'traffic' as const, ...(await m.traffic(data.f)) };
    case 'team': return { kind: 'team' as const, ...(await m.team(data.f)) };
    case 'log': return { kind: 'log' as const, ...(await m.log(data.f)) };
    case 'visits': return { kind: 'visits' as const, ...(await m.visits(data.f)) };
    case 'export': return { kind: 'export' as const, csv: await m.exportCsv(data.what, data.f) };
    case 'verify': return { kind: 'verify' as const, ...(await m.verifyLog()) };
    case 'board': return { kind: 'board' as const, ...(await (await import('./board.server')).board(data.tz, data.period)) };
    case 'dashboard': return { kind: 'dashboard' as const, ...(await m.dashboard(data.tz)) };
    case 'baseline': await m.setBaseline(data); return { kind: 'ok' as const };
    case 'users': return { kind: 'users' as const, users: await m.users() };
    case 'block': await m.block(actor.id, data.id, data.on); return { kind: 'users' as const, users: await m.users() };
    case 'signOut': await m.signOut(data.id); return { kind: 'users' as const, users: await m.users() };
    case 'tempPassword': return { kind: 'temp' as const, ...(await m.tempPassword(actor, data.id, data.password)), users: await m.users() };
    case 'security': return { kind: 'security' as const, ...(await m.security(actor.id)) };
    case 'closeSession': await m.closeSession(data.key); return { kind: 'security' as const, ...(await m.security(actor.id)) };
    case 'totpStart': return { kind: 'totp' as const, ...(await m.totpStart(actor, data.password)) };
    case 'totpOn': return { kind: 'codes' as const, codes: await m.totpOn(actor, data.code) };
    case 'totpOff': await m.totpOff(actor, data.password, data.code); return { kind: 'security' as const, ...(await m.security(actor.id)) };
    case 'report': return { kind: 'report' as const, ...(await (await import('./reports.server')).report(data.id, data.f)) };
    case 'commission': return { kind: 'commission' as const, ...(await (await import('./commission.server')).overview()) };
    case 'commissionRule': { const k = await import('./commission.server'); await k.setGeneral(data.rule); return { kind: 'commission' as const, ...(await k.overview()) }; }
    case 'commissionSet': { const k = await import('./commission.server'); await k.setTenant(data.slug, data.on, data.rule); return { kind: 'commission' as const, ...(await k.overview()) }; }
    case 'commissionAll': { const k = await import('./commission.server'); await k.setAll(data.on); return { kind: 'commission' as const, ...(await k.overview()) }; }
    case 'commissionCut': { const k = await import('./commission.server'); await k.setCut(data.id, data.status); return { kind: 'commission' as const, ...(await k.overview()) }; }
    case 'commissionDetail': return { kind: 'commissionDetail' as const, ...(await (await import('./commission.server')).detail(data.slug, data.cut)) };
    case 'payments': return { kind: 'payments' as const, payments: await m.payments() };
    case 'modules': return { kind: 'modules' as const, list: await m.modules() };
    case 'setModule': await m.setModule(data.slug, data.key, data.on); return { kind: 'modules' as const, list: await m.modules() };
    case 'testStatus': return { kind: 'test' as const, ...(await (await import('./platform-test.server')).status(actor.id)) };
    case 'testSeed': { const k = await import('./platform-test.server'); await k.seed(actor.id); return { kind: 'test' as const, ...(await k.status(actor.id)) }; }
    case 'testClear': { const k = await import('./platform-test.server'); await k.clear(actor.id); return { kind: 'test' as const, ...(await k.status(actor.id)) }; }
    case 'testZero': { const k = await import('./platform-test.server'); await k.zero(actor, data); return { kind: 'test' as const, ...(await k.status(actor.id)) }; }
    case 'system': return { kind: 'system' as const, ...(await m.system()) };
  }
});
