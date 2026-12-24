import { database, rows } from './db.server';
import { normalizeProvider, type Provider } from './provider';

/** Provider in force: what the SuperAdmin saved in «Cobros y contacto»; until then, PAY_* from the environment. */
export async function readProvider(conn: Parameters<typeof rows>[0] = database()): Promise<Provider> {
  const env = { nequi: process.env['PAY_NEQUI'], bancolombia: process.env['PAY_BANCOLOMBIA'], daviplata: process.env['PAY_DAVIPLATA'] };
  const [r] = await rows<{ value: string | null }>(conn, "SELECT value FROM platform_settings WHERE `key`='provider'");
  let saved: unknown = null;
  try { saved = r?.value ? JSON.parse(r.value) : null; } catch { /* unreadable copy: factory values */ }
  return normalizeProvider(saved, env);
}
