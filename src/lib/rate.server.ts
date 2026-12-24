/** Request limits kept in memory (the application runs as one process). Fixed windows, cheap and predictable. */
type Slot = { n: number; until: number };
const slots = new Map<string, Slot>();
let swept = 0;
/** Counts one use of `key`; false when it went over `limit` in the window. */
export function hit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  if (now - swept > 60_000 || slots.size > 200_000) { swept = now; for (const [k, s] of slots) if (s.until <= now) slots.delete(k); }
  const s = slots.get(key);
  if (!s || s.until <= now) { slots.set(key, { n: 1, until: now + windowMs }); return true; }
  return ++s.n <= limit;
}
export const clearHits = (key: string) => { slots.delete(key); };
export const SLOW = 'Demasiados intentos seguidos. Espera unos minutos y vuelve a intentarlo.';
export function must(key: string, limit: number, windowMs: number, msg = SLOW) { if (!hit(key, limit, windowMs)) throw new Error(msg); }
