/** Calendar days in the restaurant's time zone (daylight saving included). Pure. */
import { timeZone } from "./money";

const formats = new Map<string, Intl.DateTimeFormat>();
function parts(at: number, tz: string) {
  let f = formats.get(tz);
  if (!f) formats.set(tz, f = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }));
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p["year"]}-${p["month"]}-${p["day"]}`, hour: Number(p["hour"]), utc: Date.UTC(Number(p["year"]), Number(p["month"]) - 1, Number(p["day"]), Number(p["hour"]), Number(p["minute"]), Number(p["second"])) };
}
export const zoneParts = (at: Date | string | number, tz = timeZone()) => { const { day, hour } = parts(new Date(at).getTime(), tz); return { day, hour }; };
export const dayIn = (at: Date = new Date(), tz = timeZone()) => parts(at.getTime(), tz).day;
/** Instant when the wall clock of the zone reads `day` at `hour`:`minute`. */
export function zoneTime(day: string, hour = 0, minute = 0, tz = timeZone()): Date {
  const wanted = Date.parse(`${day}T00:00:00Z`) + hour * 3_600_000 + minute * 60_000;
  let at = wanted;
  // Twice, so days when the clock changes are also right.
  for (let i = 0; i < 2; i++) at = wanted - (parts(at, tz).utc - Math.floor(at / 1000) * 1000);
  return new Date(at);
}
/** Minutes left until closing time, or null when it is closed. Hours may cross midnight (18:00 → 02:00). */
export function minutesToClose(b: { days: number[]; open: string; close: string }, at: Date = new Date(), tz = timeZone()): number | null {
  const num = (t: string) => { const [h = 0, m = 0] = t.split(":").map(Number); return h * 60 + m; }, now = wallClock(at, tz), t = num(now.time), open = num(b.open), close = num(b.close), before = (now.weekday + 6) % 7;
  if (open < close) return b.days.includes(now.weekday) && t >= open && t < close ? close - t : null;
  if (t >= open && b.days.includes(now.weekday)) return close + 1440 - t;
  return t < close && b.days.includes(before) ? close - t : null;
}
/** Date, weekday (0 = Sunday) and time of the clock on the wall. */
export function wallClock(at: Date = new Date(), tz = timeZone()): { day: string; weekday: number; time: string } {
  const p = parts(at.getTime(), tz), d = new Date(p.utc);
  return { day: p.day, weekday: d.getUTCDay(), time: d.toISOString().slice(11, 16) };
}
