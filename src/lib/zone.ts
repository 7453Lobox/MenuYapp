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
