/** The one palette of every chart, in both panels. Each hue is a light and a dark end, plus a flat tone for lines and dots. */
export const HUE = {
  cy: ["#19DDF2", "#1F6BFF", "#1F8BFF"], pink: ["#FF4FB0", "#E8127C", "#E8127C"], grn: ["#9BE03C", "#0FA958", "#17A85C"], vio: ["#B84DFF", "#5A2BFF", "#8E45FF"], warm: ["#FFC400", "#FF5A1F", "#EB7200"], teal: ["#4BE8D0", "#0B8F86", "#0FA3A3"], gray: ["#A9B4C6", "#69768C", "#7C8798"],
} as const;
export type Hue = keyof typeof HUE;
export const HUES = ["vio", "pink", "cy", "warm", "grn", "teal"] as const satisfies readonly Hue[];
export const flat = (h: Hue) => HUE[h][2];
export const across = (h: Hue) => `linear-gradient(90deg,${HUE[h][1]},${HUE[h][0]})`;
export const upward = (h: Hue) => `linear-gradient(180deg,${HUE[h][0]},${HUE[h][1]})`;
/** By place in a list: six hues and then neutral, so no colour ever means two things. */
export const hueAt = (i: number): Hue => HUES[i] ?? "gray";
/** Days or months without a record are zeros, not gaps. */
export function fillDates<T>(list: { k: string; v: T }[], none: T, from?: string, to?: string): { k: string; v: T }[] {
  const have = new Map(list.map((x) => [x.k, x.v])), keys = [...have.keys()].sort(), first = keys[0] ?? from, last = keys.at(-1) ?? to; if (!first || !last) return [];
  const month = first.length === 7, a = from && from.slice(0, first.length) < first ? from.slice(0, first.length) : first, b = to && to.slice(0, last.length) > last ? to.slice(0, last.length) : last, out: { k: string; v: T }[] = [];
  const d = new Date(`${month ? `${a}-01` : a}T12:00:00Z`);
  for (let i = 0; i < 800; i++) { const k = d.toISOString().slice(0, month ? 7 : 10); if (k > b) break; out.push({ k, v: have.get(k) ?? none }); if (month) d.setUTCMonth(d.getUTCMonth() + 1); else d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}
