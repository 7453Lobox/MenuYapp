import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const CLEAR_ALL_PHRASE = 'BORRAR TODO';

const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('status') }),
  z.object({ action: z.literal('seed'), days: z.number().int().min(7).max(120).default(60) }),
  z.object({ action: z.literal('clearDemo') }),
  z.object({ action: z.literal('clearAll'), password: z.string().min(1).max(72), phrase: z.literal(CLEAR_ALL_PHRASE) }),
]);

/** SuperAdmin tools for the Dashboard's sample data. Every action checks the SuperAdmin role on the server. */
export const demoAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => input.parse(d))
  .handler(async ({ data }) => {
    const demo = await import('./demo.server');
    const actor = await (await import('./session.server')).requireSuperadmin();
    if (data.action === 'seed') await demo.seedDemo(data.days);
    if (data.action === 'clearDemo') await demo.clearDemo();
    if (data.action === 'clearAll') await demo.clearAll(actor, data.password);
    if (data.action !== 'status') await (await import('./session.server')).audit(`data.${data.action}`, '', actor.id);
    return demo.demoStatus();
  });
