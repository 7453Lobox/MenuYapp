import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { TeamRole } from './team-rules';

const branch = z.object({ id: z.string().uuid(), name: z.string().trim().min(2, 'Escribe el nombre de la sede').max(60), address: z.string().trim().max(120), whatsapp: z.string().trim().regex(/^(\d{8,15})?$/, 'El WhatsApp no es válido'), active: z.boolean(), sort: z.number().int().min(0).max(10000) });
export type BranchInput = z.infer<typeof branch>;
const input = z.discriminatedUnion('action', [z.object({ action: z.literal('get') }), z.object({ action: z.literal('save'), branch }), z.object({ action: z.literal('assign'), user: z.string().uuid(), branch: z.string().uuid().nullable() })]);
export type BranchAction = z.infer<typeof input>;
export type BranchView = { branches: BranchInput[]; max: number; people: { id: string; name: string; role: TeamRole; branch: string | null }[] };

/** Owner and administrator: branches of the plan Multi. */
export const branchAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return input.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); } })
  .handler(async ({ data }): Promise<BranchView> => {
    const { requireActor } = await import('./pos.server');
    const { canEditMenu } = await import('./team-rules');
    await requireActor(canEditMenu);
    const { database, rows } = await import('./db.server');
    const { publish } = await import('./realtime.server');
    const db = database();
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      const [s] = await rows<{ plan: string; extra_branches: number }>(conn, 'SELECT plan,extra_branches FROM subscriptions WHERE tenant_id={T} FOR UPDATE');
      const max = s?.plan === 'multi' ? 1 + Number(s.extra_branches) : 0;
      if (data.action === 'save') {
        const b = data.branch;
        const [n] = await rows<{ n: number }>(conn, 'SELECT COUNT(*) AS n FROM branches WHERE tenant_id={T} AND active=1 AND id<>?', [b.id]);
        if (b.active && Number(n?.n ?? 0) >= max) throw new Error('Tu plan no tiene más sedes disponibles. Agrégalas en Suscripción.');
        const [old] = await rows(conn, 'SELECT id FROM branches WHERE tenant_id={T} AND id=?', [b.id]);
        if (old) await conn.execute('UPDATE branches SET name=?,address=?,whatsapp=?,active=?,sort=? WHERE tenant_id={T} AND id=?', [b.name, b.address, b.whatsapp, b.active, b.sort, b.id]);
        else await conn.execute('INSERT INTO branches(tenant_id,id,name,address,whatsapp,active,sort) VALUES ({T},?,?,?,?,?,?)', [b.id, b.name, b.address, b.whatsapp, b.active, b.sort]);
      }
      if (data.action === 'assign') {
        if (data.branch && !(await rows(conn, 'SELECT id FROM branches WHERE tenant_id={T} AND id=?', [data.branch])).length) throw new Error('Esa sede no existe');
        await conn.execute("UPDATE user_roles SET branch_id=? WHERE tenant_id={T} AND user_id=? AND role<>'owner'", [data.branch, data.user]);
      }
      if (data.action !== 'get') await (await import('./session.server')).audit(data.action === 'save' ? 'branch' : 'branch.person', '', null, conn, { ref: data.action === 'save' ? data.branch.name : '' });
      const branches = await rows<BranchInput>(conn, 'SELECT id,name,address,whatsapp,active,sort FROM branches WHERE tenant_id={T} ORDER BY sort,name');
      const people = await rows<BranchView['people'][number]>(conn, "SELECT a.id,COALESCE(NULLIF(a.display_name,''),a.email) AS name,r.role,r.branch_id AS branch FROM user_roles r JOIN accounts a ON a.id=r.user_id WHERE r.tenant_id={T} ORDER BY name");
      await conn.commit();
      if (data.action !== 'get') publish({ type: 'menu' });
      return { branches: branches.map((b) => ({ ...b, active: !!b.active, sort: Number(b.sort) })), max, people };
    } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  });
