import { database, rows } from './db.server';
import { tenant } from './tenant.server';
import { normalizeBrand, type Brand } from './brand';

/** Brand in force: what the restaurant saved in «Mi restaurante», over the factory values. */
export async function readBrand(conn: Parameters<typeof rows>[0] = database()): Promise<Brand> {
  try {
    const [r] = await rows<{ value: string | null }>(conn, "SELECT value FROM site_settings WHERE tenant_id={T} AND `key`='brand'");
    return normalizeBrand(r?.value ? JSON.parse(r.value) : { name: tenant().name });
  } catch { return normalizeBrand(null); }
}
