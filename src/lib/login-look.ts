import { z } from 'zod';

/** Photo behind the sign-in card: one for computers and another for phones. The numbers say how it is framed. */
export type LoginPhoto = { src: string; x: number; y: number; zoom: number };
export type LoginLook = { pc: LoginPhoto; phone: LoginPhoto; blur: number };
export const SCREENS = ['pc', 'phone'] as const;
export type Screen = (typeof SCREENS)[number];
export const DEFAULT_LOOK: LoginLook = {
  pc: { src: '/login/computador.webp', x: 100, y: 50, zoom: 1 },
  phone: { src: '/login/celular.webp', x: 51, y: 24, zoom: 1.53 },
  blur: 16,
};
export const ZOOM_MAX = 3, BLUR_MAX = 30, PHOTO_MAX = 4_000_000;
const STORED = /^\/api\/photo\/[a-f0-9]{24}$/, FACTORY = SCREENS.map((s) => DEFAULT_LOOK[s].src);
export const isStored = (v: string) => STORED.test(v) || FACTORY.includes(v);

const range = (min: number, max: number) => z.number().finite().min(min).max(max);
const framing = { x: range(0, 100), y: range(0, 100), zoom: range(1, ZOOM_MAX) };
const photo = (src: z.ZodType<string>) => z.object({ src, ...framing });
const upload = z.string().max(PHOTO_MAX, 'La foto pesa demasiado: usa una más liviana').refine((v) => isStored(v) || /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(v), 'La foto no es válida. Usa JPG, PNG o WebP.');
export const lookInput = z.object({ pc: photo(upload), phone: photo(upload), blur: range(0, BLUR_MAX) });

/** What is saved, or the original of whatever is missing or damaged. */
export function normalizeLook(v: unknown): LoginLook {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, saved = photo(z.string().refine(isStored));
  const one = (s: Screen) => { const r = saved.safeParse(o[s]); return r.success ? r.data : DEFAULT_LOOK[s]; };
  const blur = range(0, BLUR_MAX).safeParse(o['blur']);
  return { pc: one('pc'), phone: one('phone'), blur: blur.success ? blur.data : DEFAULT_LOOK.blur };
}
