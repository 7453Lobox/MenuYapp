import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { Design, Plan, Saved } from '@/templates/design';

export type DesignBox = { live: Design | null; draft: Design | null; saved: Saved[]; versions: { id: string; at: string; by: string; d: Design }[]; plans: Plan[]; /** Scheduled design showing right now. */ now: string | null };
const design = z.record(z.string(), z.unknown()), id = z.string().min(1).max(36);
const plan = z.object({ id: z.string().max(36), saved: id, on: z.boolean(), days: z.array(z.number().int().min(0).max(6)).min(1, 'Elige al menos un día').max(7), from: z.string().max(5), to: z.string().max(5), start: z.string().max(10), end: z.string().max(10) })
  .refine((p) => !p.start || !p.end || p.start <= p.end, 'La fecha final debe ser después de la inicial');
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('get') }), z.object({ action: z.literal('draft'), design: design.nullable() }), z.object({ action: z.literal('publish'), design }),
  z.object({ action: z.literal('save'), id: z.string().max(36).optional(), name: z.string().trim().min(1, 'Ponle un nombre').max(40), design }),
  z.object({ action: z.literal('remove'), id }), z.object({ action: z.literal('plans'), plans: z.array(plan).max(10, 'Puedes programar hasta 10') }),
]);
export type DesignInput = z.input<typeof input>;
/** Owner and administrator: the design editor. Nothing changes for the customers until «Publicar». */
export const designAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return input.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); } })
  .handler(async ({ data }): Promise<DesignBox> => {
    const { requireActor } = await import('./pos.server');
    const { canEditMenu } = await import('./team-rules');
    const actor = await requireActor(canEditMenu);
    const { randomUUID } = await import('node:crypto');
    const { MAX_SAVED, MAX_VERSIONS, normalizeBox, pickDesign, putBox, putLive, readDesign } = await import('./design.server');
    const { newDesign, normalizeDesign, variant } = await import('@/templates/design');
    const { template } = await import('@/templates/registry');
    const { tenant } = await import('./tenant.server');
    const { country } = await import('./country');
    const tz = country(tenant().country).tz, answer = (live: Design | null, box: ReturnType<typeof normalizeBox>): DesignBox => ({ live, ...box, now: pickDesign(live, box, new Date(), tz).plan });
    if (data.action === 'get') { const r = await readDesign(); return answer(r.live, r.box); }
    const { inTransaction } = await import('./create.server');
    const { audit } = await import('./session.server');
    const { diff } = await import('./audit');
    const valid = (x: unknown) => { const d = normalizeDesign(x); if (!d) throw new Error('Ese diseño no es válido'); return d; };
    const out = await inTransaction(async (conn) => {
      // The row of the restaurant is the lock: two people saving at once never lose a design.
      await conn.execute('SELECT id FROM tenants WHERE id={T} FOR UPDATE');
      let { live, box } = await readDesign(conn); const name = (d: Design | null) => variant(d?.v)?.name ?? '';
      if (data.action === 'draft') box = { ...box, draft: data.design ? valid(data.design) : null };
      if (data.action === 'publish') {
        const next = valid(data.design), old = live ?? newDesign(template(tenant().template).id);
        if (JSON.stringify(old) !== JSON.stringify(next)) {
          box = { ...box, versions: [{ id: randomUUID(), at: new Date().toISOString(), by: actor.email, d: old }, ...box.versions].slice(0, MAX_VERSIONS) };
          await audit('design.publish', name(next), null, conn, { changes: diff({ ...old, v: name(old), show: JSON.stringify(old.show) }, { ...next, v: name(next), show: JSON.stringify(next.show) }, { v: 'Plantilla', mode: 'Claro u oscuro', pal: 'Paleta', bg: 'Fondo', fg: 'Texto', title: 'Títulos', primary: 'Color principal', accent: 'Acento', own: 'Colores de la marca', font: 'Letra', list: 'Platos', cats: 'Categorías', head: 'Encabezado', deco: 'Fondo decorado', shape: 'Fotos', btn: 'Botones', logo: 'Logo', open: 'Abrir categorías', show: 'Qué ve el cliente' }) });
        }
        box = { ...box, draft: null }; live = next; await putLive(conn, next);
      }
      if (data.action === 'save') {
        const d = valid(data.design), at = box.saved.findIndex((s) => s.id === data.id);
        if (at < 0 && box.saved.length >= MAX_SAVED) throw new Error(`Puedes guardar hasta ${MAX_SAVED} diseños. Borra uno que ya no uses.`);
        box = { ...box, saved: at < 0 ? [...box.saved, { id: randomUUID(), name: data.name, d }] : box.saved.map((s, i) => (i === at ? { ...s, name: data.name, d } : s)) };
      }
      if (data.action === 'remove') box = { ...box, saved: box.saved.filter((s) => s.id !== data.id), plans: box.plans.filter((p) => p.saved !== data.id) };
      if (data.action === 'plans') { box = { ...box, plans: data.plans }; await audit('design.plan', `${data.plans.filter((p) => p.on).length} activos`, null, conn); }
      box = normalizeBox(box); await putBox(conn, box);
      return { live, box };
    });
    if (data.action !== 'draft') (await import('./realtime.server')).publish({ type: 'menu' });
    return answer(out.live, out.box);
  });
