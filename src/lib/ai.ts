import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { LANGS } from '@/i18n/langs';
import { safeErrors } from './access.functions';
import { MAX_PRICE, type OptionGroup } from './menu';

export type ScanDish = { category: string; name: string; desc: string; price: number; sizes: { name: string; price: number }[] };
export type ScanFile = { type: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf'; data: string };
export const MAX_PAGES = 6;
const price = z.number().int().min(0).max(MAX_PRICE, 'Hay un precio muy alto');
const dish = z.object({ category: z.string().trim().min(1, 'Cada plato necesita categoría').max(60), name: z.string().trim().min(1, 'Hay un plato sin nombre').max(80), desc: z.string().trim().max(400), price, sizes: z.array(z.object({ name: z.string().trim().min(1).max(60), price })).max(12) });
const file = z.object({ type: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']), data: z.string().max(11_000_000, 'El archivo pesa más de 8 MB').regex(/^[a-zA-Z0-9+/=]+$/) });

/** Smart helpers of the menu editor. Only owners and administrators. */
export const aiMenu = createServerFn({ method: 'POST' }).middleware([safeErrors])
  .inputValidator((d: unknown) => z.discriminatedUnion('action', [
    z.object({ action: z.literal('scan'), files: z.array(file).min(1, 'Sube una foto o un PDF').max(MAX_PAGES, `Máximo ${MAX_PAGES} archivos a la vez`) }),
    z.object({ action: z.literal('job'), id: z.string().uuid() }),
    z.object({ action: z.literal('add'), dishes: z.array(dish).min(1, 'Elige al menos un plato').max(400) }),
    z.object({ action: z.literal('translate'), langs: z.array(z.enum(LANGS)).min(1, 'Elige al menos un idioma') }),
    z.object({ action: z.literal('describe'), name: z.string().trim().min(2, 'Escribe primero el nombre del plato').max(80), notes: z.string().trim().max(400) }),
  ]).parse(d))
  .handler(async ({ data }) => {
    const { requireActor, tx } = await import('./pos.server');
    const { canEditMenu } = await import('./team-rules');
    await requireActor(canEditMenu);
    const ai = await import('./ai.server');
    if (data.action === 'job') return { job: ai.jobState(data.id) };
    const { must } = await import('./rate.server');
    const { tenantId } = await import('./tenant.server');
    if (data.action !== 'add') must(`ai:${tenantId()}`, 30, 10 * 60_000);
    if (data.action === 'scan') return { id: await ai.scanMenu(data.files) };
    if (data.action === 'translate') return { id: await ai.translateMenu(data.langs) };
    if (data.action === 'describe') return { desc: await ai.describeDish(data.name, data.notes) };
    const { addDishes } = await import('./menu-import.server');
    const added = await tx((conn) => addDishes(conn, data.dishes));
    const { publish } = await import('./realtime.server');
    publish({ type: 'menu' });
    return { added };
  });

/** Public: «¿No sabes qué pedir?». */
export const aiPick = createServerFn({ method: 'POST' }).middleware([safeErrors])
  .inputValidator((d: unknown) => z.object({ wish: z.string().trim().min(3).max(200), lang: z.enum(LANGS) }).parse(d))
  .handler(async ({ data }) => {
    const { sameOrigin, noStore } = await import('./session.server');
    sameOrigin(); noStore();
    const { must } = await import('./rate.server');
    const { clientIp, tenant } = await import('./tenant.server');
    if (tenant().demo) throw new Error('No disponible en la demostración');
    must(`pick:${clientIp()}`, 6, 10 * 60_000); must(`pick-t:${tenant().id}`, 60, 60 * 60_000);
    const { recommend } = await import('./ai.server');
    return { picks: await recommend(data.wish, data.lang) };
  });

export const sizesGroup = (sizes: ScanDish['sizes']): OptionGroup[] => (sizes.length < 2 ? [] : [{ id: 'tamano', name: 'Tamaño', kind: 'size', min: 1, max: 1, choices: sizes.map((s, n) => ({ id: `t${n + 1}`, name: s.name, price: s.price })) }]);
