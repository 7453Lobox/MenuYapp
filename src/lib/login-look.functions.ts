import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { DEFAULT_LOOK, lookInput, type LoginLook } from './login-look';

/** Public: the photo every sign-in page shows. Signing in never depends on it. */
export const loginLook = createServerFn({ method: 'GET' }).handler(async (): Promise<LoginLook> => {
  try { return (await (await import('./login-look.server')).readLook()).look; } catch { return DEFAULT_LOOK; }
});

const input = z.discriminatedUnion('action', [z.object({ action: z.literal('get') }), z.object({ action: z.literal('save'), look: lookInput }), z.object({ action: z.literal('reset') })]);
/** SuperAdmin only: «Pantalla de ingreso». */
export const loginLookAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return input.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); } })
  .handler(async ({ data }) => {
    const { requireSuperadmin, audit } = await import('./session.server');
    await requireSuperadmin();
    const { readLook, saveLook } = await import('./login-look.server');
    if (data.action !== 'get') {
      const was = (await readLook()).look;
      await saveLook(data.action === 'save' ? data.look : null);
      const { diff } = await import('./audit'), now = (await readLook()).look;
      const flat = (l: LoginLook) => ({ pc: l.pc.src, phone: l.phone.src, frame: [l.pc, l.phone].map((p) => `${Math.round(p.x)}/${Math.round(p.y)}/${p.zoom.toFixed(2)}`).join(' · '), blur: String(l.blur) });
      await audit('login.look', '', null, undefined, { changes: diff(flat(was), flat(now), { pc: 'Foto de computador', phone: 'Foto de celular', frame: 'Encuadre', blur: 'Desenfoque' }) });
    }
    return readLook();
  });
