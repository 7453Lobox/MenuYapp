import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { waDigits } from './brand';

const account = z.object({ on: z.boolean(), number: z.string().trim().max(80, 'El número de cuenta es muy largo'), holder: z.string().trim().max(80, 'El titular es muy largo') });
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('get') }),
  z.object({ action: z.literal('save'), provider: z.object({
    name: z.string().trim().min(2, 'Escribe tu nombre o el de tu empresa').max(40),
    whatsapp: z.string().max(30).transform((v) => waDigits(v, 'CO')).refine((v) => /^\d{10,15}$/.test(v), 'El WhatsApp no es válido: usa el celular o el número con indicativo'),
    accounts: z.object({ nequi: account, bancolombia: account, daviplata: account }),
  }) }),
  z.object({ action: z.literal('reset') }),
]);

/** SuperAdmin only: «Cobros y contacto». */
export const providerAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return input.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); } })
  .handler(async ({ data }) => {
    const { requireSuperadmin } = await import('./session.server');
    await requireSuperadmin();
    const { database, rows } = await import('./db.server');
    const { readProvider } = await import('./provider.server');
    const { normalizeProvider } = await import('./provider');
    const db = database();
    if (data.action === 'reset') await db.execute("DELETE FROM platform_settings WHERE `key`='provider'");
    if (data.action === 'save') await db.execute("INSERT INTO platform_settings(`key`,value) VALUES ('provider',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(normalizeProvider(data.provider))]);
    if (data.action !== 'get') (await import('./memo.server')).forgetMemo('sales:provider');
    const [saved] = await rows<{ n: number }>(db, "SELECT COUNT(*) AS n FROM platform_settings WHERE `key`='provider'");
    return { provider: await readProvider(db), custom: Number(saved?.n ?? 0) > 0 };
  });
