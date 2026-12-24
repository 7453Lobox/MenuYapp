/**
 * The menu lives in the database: categories, dishes and the choices of each dish (sizes, sides, extras…).
 * Pure rules shared by the public menu, the waiter, the editor and the server.
 */
import { z } from 'zod';

export type Choice = { id: string; name: string; price: number; cost?: number | undefined; soldOut?: boolean | undefined };
/**
 * `size`: exactly one, and its price replaces the dish price.
 * `choice`: from `min` to `max`, and each price is added (0 = included).
 */
export type OptionGroup = { id: string; name: string; kind: 'size' | 'choice'; min: number; max: number; choices: Choice[] };
export type Model3d = { glb: string; usdz?: string | undefined; poster?: string | undefined };
export type MenuItem = {
  id: string; name: string; price: number; desc?: string | undefined; tag?: string | undefined; serves?: string | undefined; img?: string | undefined;
  soldOut?: boolean | undefined; options: OptionGroup[]; model?: Model3d | undefined;
  /** Texts in other languages: { en: { name, desc } }. */
  i18n?: Record<string, { name?: string; desc?: string }> | undefined;
};
export type Category = { id: string; name: string; img?: string | undefined; note?: string | undefined; i18n?: MenuItem['i18n']; items: MenuItem[] };
export type AdminItem = MenuItem & { categoryId: string; visible: boolean; soldOut: boolean; sort: number; cost?: number | undefined };
export type AdminCategory = Omit<Category, 'items'> & { visible: boolean; sort: number };
export type AdminMenu = { categories: AdminCategory[]; items: AdminItem[] };

/** A chosen option as it is kept in the cart and in the order. */
export type Picked = { g: string; id: string; group: string; name: string; price: number; size?: boolean | undefined };

const slugId = z.string().regex(/^[a-zA-Z0-9_-]+$/).min(1).max(100);
export const MAX_PRICE = 20_000_000;
const price = z.number().int('Revisa los precios').min(0, 'El precio no puede ser negativo').max(MAX_PRICE, 'El precio es muy alto');
export const imageUrl = z.string().max(500).refine((v) => /^https:\/\/[^\s"'<>]+$/.test(v) || /^\/(api\/media|t)\/[\w./-]+$/.test(v), 'La foto debe ser un enlace https://');
const uploadable = z.union([imageUrl, z.string().max(3_000_000, 'La foto pesa demasiado').regex(/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/, 'La foto no es válida')]);
const i18n = z.record(z.enum(['es', 'en', 'pt', 'fr', 'de', 'it']), z.object({ name: z.string().max(80).optional(), desc: z.string().max(400).optional() })).optional();
export const optionGroupSchema = z.object({
  id: slugId.max(40), name: z.string().trim().min(1, 'Cada grupo de opciones necesita nombre').max(40), kind: z.enum(['size', 'choice']),
  min: z.number().int().min(0).max(10), max: z.number().int().min(1).max(20),
  choices: z.array(z.object({ id: slugId.max(40), name: z.string().trim().min(1, 'Cada opción necesita nombre').max(60), price, cost: price.optional(), soldOut: z.boolean().optional() })).min(1, 'Agrega al menos una opción').max(40),
}).superRefine((g, c) => {
  if (new Set(g.choices.map((x) => x.id)).size !== g.choices.length) c.addIssue({ code: 'custom', message: 'Hay opciones repetidas' });
  if (g.kind === 'choice' && g.min > g.max) c.addIssue({ code: 'custom', message: `En «${g.name}», el mínimo no puede ser mayor que el máximo` });
  if (g.kind === 'choice' && g.min > g.choices.length) c.addIssue({ code: 'custom', message: `En «${g.name}» faltan opciones para cumplir el mínimo` });
});
export const itemSchema = z.object({
  id: slugId, categoryId: slugId.max(80), name: z.string().trim().min(1, 'Escribe el nombre del plato').max(80), price, cost: price.optional(),
  desc: z.string().trim().max(400).optional(), tag: z.string().trim().max(30).optional(), serves: z.string().trim().max(30).optional(), img: uploadable.optional(),
  options: z.array(optionGroupSchema).max(8).superRefine((gs, c) => {
    if (gs.filter((g) => g.kind === 'size').length > 1) c.addIssue({ code: 'custom', message: 'Un plato solo puede tener un grupo de tamaños' });
    if (new Set(gs.map((g) => g.id)).size !== gs.length) c.addIssue({ code: 'custom', message: 'Hay grupos de opciones repetidos' });
  }),
  model: z.object({ glb: imageUrl, usdz: imageUrl.optional(), poster: imageUrl.optional() }).optional(), i18n,
  visible: z.boolean(), soldOut: z.boolean(), sort: z.number().int().min(0).max(1_000_000),
});
export const categorySchema = z.object({ id: slugId.max(80), name: z.string().trim().min(1, 'Escribe el nombre de la categoría').max(60), note: z.string().trim().max(160).optional(), img: uploadable.optional(), visible: z.boolean(), sort: z.number().int().min(0).max(1_000_000), i18n });

export const sizeGroup = (i: Pick<MenuItem, 'options'>) => i.options.find((g) => g.kind === 'size');
export const extraGroups = (i: Pick<MenuItem, 'options'>) => i.options.filter((g) => g.kind === 'choice');
/** Lowest price a customer can pay for the dish. */
export function fromPrice(i: MenuItem): number {
  const s = sizeGroup(i);
  const base = s ? Math.min(...s.choices.map((c) => c.price)) : i.price;
  return base + extraGroups(i).reduce((sum, g) => sum + [...g.choices].map((c) => c.price).sort((a, b) => a - b).slice(0, g.min).reduce((a, b) => a + b, 0), 0);
}
/** "desde" is shown when the price depends on what is chosen. */
export const variablePrice = (i: MenuItem) => { const s = sizeGroup(i); return !!s && new Set(s.choices.map((c) => c.price)).size > 1; };
/** The dish needs a decision before it can be added. */
export const needsChoice = (i: MenuItem) => i.options.some((g) => g.kind === 'size' || g.min > 0);
export const basePrice = (i: MenuItem, picked: Picked[]) => picked.find((p) => p.size)?.price ?? i.price;

/** Checks the chosen ids against the dish and returns them with today's names and prices, or what is missing. */
export function pickOptions(i: MenuItem, chosen: { g: string; id: string }[]): { ok: true; picked: Picked[] } | { ok: false; error: string; group?: string } {
  const picked: Picked[] = [];
  const known = new Set(i.options.map((g) => g.id));
  if (chosen.some((c) => !known.has(c.g))) return { ok: false, error: `Las opciones de ${i.name} cambiaron. Elígelas de nuevo.` };
  for (const g of i.options) {
    const ids = [...new Set(chosen.filter((c) => c.g === g.id).map((c) => c.id))];
    const min = g.kind === 'size' ? 1 : g.min, max = g.kind === 'size' ? 1 : g.max;
    if (ids.length < min) return { ok: false, error: min > 1 ? `Elige ${min} en «${g.name}» para ${i.name}` : `Elige ${g.name.toLowerCase()} para ${i.name}`, group: g.id };
    if (ids.length > max) return { ok: false, error: `En «${g.name}» puedes elegir máximo ${max}`, group: g.id };
    for (const c of g.choices) {
      if (!ids.includes(c.id)) continue;
      if (c.soldOut) return { ok: false, error: `${c.name} está agotado. Elige otra opción.`, group: g.id };
      picked.push({ g: g.id, id: c.id, group: g.name, name: c.name, price: c.price, ...(g.kind === 'size' ? { size: true } : {}) });
    }
    if (ids.some((id) => !g.choices.some((c) => c.id === id))) return { ok: false, error: `Las opciones de ${i.name} cambiaron. Elígelas de nuevo.`, group: g.id };
  }
  return { ok: true, picked };
}
/** "Arroz: Costeño", "Extras: Queso, Tocineta (+$3.000)" — one line per group, for the kitchen, tickets and WhatsApp. */
export function choiceLines(picked: Pick<Picked, 'group' | 'name' | 'size' | 'price'>[], price?: (n: number) => string): string[] {
  const m = new Map<string, string[]>();
  for (const p of picked) if (!p.size) m.set(p.group, [...(m.get(p.group) ?? []), p.price && price ? `${p.name} (+${price(p.price)})` : p.name]);
  return [...m].map(([g, names]) => `${g}: ${names.join(', ')}`);
}
export const publicItem = ({ categoryId: _c, visible: _v, sort: _s, cost: _k, ...i }: AdminItem): MenuItem => ({ ...i, options: i.options.map((g) => ({ ...g, choices: g.choices.map(({ cost: _x, ...c }) => c) })) });
export const publicMenu = (m: AdminMenu): Category[] => m.categories.filter((c) => c.visible)
  .map(({ visible: _v, sort: _s, ...c }) => ({ ...c, items: m.items.filter((i) => i.visible && i.categoryId === c.id).map(publicItem) })).filter((c) => c.items.length);
/** Texts in the visitor's language, when the restaurant wrote them. */
export const tr = <T extends { name: string; i18n?: MenuItem['i18n'] }>(x: T, lang: string): { name: string; desc: string } => ({ name: x.i18n?.[lang]?.name || x.name, desc: x.i18n?.[lang]?.desc || (x as { desc?: string }).desc || (x as { note?: string }).note || '' });
