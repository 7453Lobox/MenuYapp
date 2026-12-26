import mysql, { type Pool, type PoolConnection, type RowDataPacket } from 'mysql2/promise';
import { bindTenant } from './tenant-sql';
import { tenantId } from './tenant.server';

type Val = string | number | boolean | null;
let raw: Pool | undefined;
let safe: Pool | undefined;

/** Every statement goes through bindTenant: `{T}` becomes the current restaurant, and a query that forgets it is refused. */
const execute = (target: { execute: (sql: string, v?: Val[]) => Promise<unknown> }) => (sql: string, values: Val[] = []) => {
  const b = bindTenant(sql, values, tenantId);
  return target.execute(b.sql, b.values);
};
const guard = <T extends object>(o: T): T => new Proxy(o, {
  get(t, k) {
    if (k === 'execute') return execute(t as never);
    // Text protocol is not used by the application; refusing it leaves a single way to reach the data.
    if (k === 'query') return () => { throw new Error('Usa execute() con parámetros'); };
    if (k === 'getConnection') return async () => guard(await (t as unknown as Pool).getConnection());
    const v = Reflect.get(t, k, t) as unknown;
    return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
  },
});

export function database(): Pool {
  const url = process.env['MYSQL_URL'];
  if (!url) throw new Error('Configura MYSQL_URL en el servidor');
  raw ??= mysql.createPool({
    uri: url, connectionLimit: Number(process.env['DB_CONNECTIONS']) || 15, maxPreparedStatements: 400,
    multipleStatements: false, timezone: 'Z', supportBigNumbers: true, enableKeepAlive: true,
  }).on('connection', (c) => { (c as unknown as { query: (s: string) => void }).query("SET time_zone='+00:00'"); });
  return safe ??= guard(raw);
}
export async function rows<T>(conn: Pool | PoolConnection, sql: string, values: Val[] = []): Promise<T[]> {
  const [result] = await conn.execute<RowDataPacket[]>(sql, values);
  return result as T[];
}
