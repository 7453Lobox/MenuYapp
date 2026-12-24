import { database, rows } from './db.server';
import { normalizeLegal, type Legal } from './legal';

type Conn = Parameters<typeof rows>[0];
/** Legal data and texts in force. Errors are thrown: an order must not skip the authorization because this could not be read. */
export async function readLegal(conn: Conn = database()): Promise<Legal> {
  const [r] = await rows<{ value: string | null }>(conn, "SELECT value FROM site_settings WHERE tenant_id={T} AND `key`='legal'");
  return normalizeLegal(r?.value ? JSON.parse(r.value) : null);
}
