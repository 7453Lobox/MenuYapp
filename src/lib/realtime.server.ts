/**
 * Live updates: one room per restaurant. Phones, till, kitchen and waiters keep one light connection open and
 * are told WHAT changed; each screen then reads its data with its own permissions, so nothing private travels here.
 */
import { forgetMemo } from './memo.server';
import { tenantId } from './tenant.server';

/** billing: a payment of the subscription moved. public: the menu changed. order: one customer's order moved. staff: orders, tables, stock or till changed. */
export type LiveEvent = { type: 'menu' | 'orders' | 'tables' | 'alerts' | 'status' | 'billing'; order?: string };
type Client = { staff: boolean; order: string | null; send: (text: string) => void };
const g = globalThis as { __myRooms?: Map<number, Set<Client>> };
const rooms = (g.__myRooms ??= new Map());
export const MAX_CLIENTS = 5000;
export const liveCount = () => [...rooms.values()].reduce((n, r) => n + r.size, 0);

export function join(room: number, client: Client): () => void {
  let set = rooms.get(room);
  if (!set) rooms.set(room, set = new Set());
  set.add(client);
  return () => { set.delete(client); if (!set.size) rooms.delete(room); };
}
const pending = new Map<string, ReturnType<typeof setTimeout>>();
function deliver(room: number, e: LiveEvent) {
  const text = `data: ${JSON.stringify(e)}\n\n`;
  for (const c of rooms.get(room) ?? []) {
    if (e.type === 'menu' || (e.type === 'status' ? c.order === e.order || c.staff : c.staff)) { try { c.send(text); } catch { /* closed tab */ } }
  }
}
/** Tells the restaurant's screens. Many changes in the same instant go out as one notice (60 ms). */
export function publish(e: LiveEvent, room: number = tenantId()) {
  if (e.type === 'menu') forgetMemo(`${room}:`);
  const key = `${room}:${e.type}:${e.order ?? ''}`;
  if (pending.has(key)) return;
  pending.set(key, setTimeout(() => { pending.delete(key); if (e.type === 'menu') forgetMemo(`${room}:`); deliver(room, e); }, 60));
}
