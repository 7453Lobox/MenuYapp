import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { emailSchema, personName, safeErrors } from './access.functions';
import type { ServiceState } from './service';
import type { TeamRole } from './team-rules';

export const CLOSE_PHRASE = 'CERRAR MI CUENTA';
export type MyPlace = { slug: string; name: string; role: TeamRole; logo: string; plan: string; state: ServiceState; until: string; owners: number };
export type MySession = { key: string; me: boolean; device: string; ip: string; country: string; since: string | null; seen: string | null };
export type MyAccount = { name: string; email: string; phone: string; photo: string; since: string | null; superadmin: boolean; hasPassword: boolean; providers: string[]; places: MyPlace[]; sessions: MySession[] };
const pass = z.string().min(1, 'Escribe tu contraseña').max(72);
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('get') }),
  z.object({ action: z.literal('save'), name: personName, phone: z.string().trim().max(24).regex(/^[\d\s()+.-]*$/, 'Revisa el teléfono'), photo: z.string().max(120_000, 'La foto pesa demasiado').regex(/^(data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+)?$/, 'La foto no es válida') }),
  z.object({ action: z.literal('email'), email: emailSchema, password: pass }),
  z.object({ action: z.literal('closeSession'), key: z.string().regex(/^[a-f0-9]{16}$/) }), z.object({ action: z.literal('closeOthers') }),
  z.object({ action: z.literal('closeAccount'), password: pass, phrase: z.literal(CLOSE_PHRASE, { message: `Escribe ${CLOSE_PHRASE} para confirmar` }) }),
]);
/** «Mi cuenta»: only about the person who is signed in, whatever restaurant is open. */
export type AccountInput = z.input<typeof input>;
export const myAccount = createServerFn({ method: 'POST' }).middleware([safeErrors])
  .inputValidator((d: unknown) => input.parse(d))
  .handler(async ({ data }): Promise<MyAccount | { closed: true }> => {
    const m = await import('./account.server'), { requireSession } = await import('./session.server'), a = await requireSession();
    switch (data.action) {
      case 'get': break;
      case 'save': await m.saveProfile(a, data); break;
      case 'email': await m.changeEmail(a, data.email, data.password); break;
      case 'closeSession': await m.dropSession(a, data.key); break;
      case 'closeOthers': await m.dropSession(a, null); break;
      case 'closeAccount': await m.closeAccount(a, data.password); return { closed: true };
    }
    return m.readAccount(a.id);
  });
