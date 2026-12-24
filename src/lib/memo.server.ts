/** Very short memory for what hundreds of phones ask at the same time (the public menu). Emptied when it changes. */
const store = new Map<string, { until: number; value: Promise<unknown> }>();
export function memo<T>(key: string, ms: number, fn: () => Promise<T>): Promise<T> {
  const now = Date.now(), hit = store.get(key);
  if (hit && hit.until > now) return hit.value as Promise<T>;
  if (store.size > 5000) for (const [k, v] of store) if (v.until <= now) store.delete(k);
  const value = fn();
  store.set(key, { until: now + ms, value });
  value.catch(() => { if (store.get(key)?.value === value) store.delete(key); });
  return value;
}
export const forgetMemo = (prefix: string) => { for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k); };
