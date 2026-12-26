import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { LEGAL_MAX, LEGAL_SLUGS, type Legal, type LegalSlug } from './legal';
import { isDay } from './service';

/** Public: data and texts of the legal pages. */
export const getLegal = createServerFn({ method: 'GET' }).handler(async (): Promise<Legal> => {
  const { readLegal } = await import('./legal.server');
  return readLegal();
});

const text = (max: number) => z.string().trim().max(max);
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('save'), legal: z.object({
    on: z.boolean(), alcohol: z.boolean(), coverage: text(200), time: text(100),
    since: z.string().refine(isDay, 'Revisa la fecha de vigencia'),
    texts: z.object(Object.fromEntries(LEGAL_SLUGS.map((k) => [k, text(LEGAL_MAX).optional()])) as Record<LegalSlug, z.ZodOptional<z.ZodString>>),
  }) }),
  z.object({ action: z.literal('reset') }),
]);
/** Owner and administrator: «Legal». */
export const legalAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return input.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); } })
  .handler(async ({ data }): Promise<Legal> => {
    const { requireActor } = await import('./pos.server');
    const { canEditMenu } = await import('./team-rules');
    await requireActor(canEditMenu);
    const { database } = await import('./db.server');
    const { readLegal } = await import('./legal.server');
    const { normalizeLegal } = await import('./legal');
    const db = database();
    if (data.action === 'reset') {
      // Only the texts: the data of the restaurant is kept.
      const l = await readLegal(db);
      await db.execute("INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},'legal',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify({ ...l, texts: {} })]);
    } else await db.execute("INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},'legal',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(normalizeLegal(data.legal))]);
    await (await import('./session.server')).audit('legal');
    const { publish } = await import('./realtime.server'); publish({ type: 'menu' });
    return readLegal(db);
  });
