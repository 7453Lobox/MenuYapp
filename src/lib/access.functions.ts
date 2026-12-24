import { createServerFn, createMiddleware } from '@tanstack/react-start';
import { z } from 'zod';
import { canEditMenu, canSetStock, canSeeTeam, assignableRoles, canManage, visibleMembers, normalizeLimits, roleCounts, roleFull, limitSlot, ROLE_LABEL, LIMITED_ROLES, MAX_ROLE_LIMIT, WEAK_PASSWORD_MSG, type TeamRole } from './team-rules';
import { categorySchema, itemSchema } from './menu';

export const strongPassword = z.string().min(8, WEAK_PASSWORD_MSG).max(72).refine((p) => new TextEncoder().encode(p).length <= 72 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && /[^a-zA-Z0-9]/.test(p), WEAK_PASSWORD_MSG);
const roleSchema = z.enum(['owner', 'admin', 'staff', 'caja', 'cocina', 'domiciliario', 'mesero']);
export const emailSchema = z.string().trim().toLowerCase().email('Correo no válido').max(255);
/** Name shown in the panel, tickets and the till so everyone knows who is who. */
export const personName = z.string().trim().min(2, 'Escribe el nombre (mínimo 2 letras)').max(60, 'El nombre es muy largo');
type Member = { id: string; email: string; display_name: string | null; role: TeamRole; lastSignIn: string | Date | null; created_in: number | null; places: number };

export const safeErrors = createMiddleware().server(async ({ next }) => {
  try { return await next(); } catch (error) {
    if (error instanceof z.ZodError) throw new Error(error.issues[0]?.message ?? 'Datos no válidos');
    if (error && typeof error === 'object' && 'code' in error && 'sqlState' in error) { console.error('Fallo de datos', String(error.code)); throw new Error('No se pudo completar la operación'); }
    throw error;
  }
});

/** Team of this restaurant only. `places` counts how many restaurants the person works with. */
const MEMBERS = `SELECT a.id,a.email,a.display_name,a.created_in,a.last_sign_in AS lastSignIn,r.role,(SELECT COUNT(*) FROM user_roles x WHERE x.user_id=a.id) AS places
  FROM user_roles r JOIN accounts a ON a.id=r.user_id WHERE r.tenant_id={T}`;

export const access = createServerFn({ method: 'POST' })
  .middleware([safeErrors])
  .inputValidator((input: unknown) => z.object({
    action: z.enum(['me', 'login', 'logout', 'forgot', 'reset', 'changePassword', 'adminMenu', 'saveMenu', 'deleteMenu', 'saveCategory', 'deleteCategory', 'sortMenu', 'stock', 'team', 'createMember', 'setMemberPassword', 'setMemberRole', 'setMemberName', 'setMyName', 'getRoleLimits', 'setRoleLimits', 'deleteMember', 'getQrLogo', 'setQrLogo']),
    payload: z.unknown().optional(),
  }).parse(input))
  .handler(async ({ data }) => {
    const { database, rows } = await import('./db.server');
    const { randomBytes, randomUUID } = await import('node:crypto');
    const bcrypt = await import('bcryptjs');
    const s = await import('./session.server');
    const { clearHits, must } = await import('./rate.server');
    const { clientIp, currentTenant, tenantId } = await import('./tenant.server');
    const { lockFor } = await import('./site.server');
    const { LOCKED_MSG } = await import('./service');
    const db = database(), p = data.payload;
    s.sameOrigin(); s.noStore();
    const actor = await s.sessionActor();
    const here = !!currentTenant();
    // Service suspended or closed (SuperAdmin → Gestionar): the team keeps its accounts but cannot use the panel.
    const locked = here && actor?.role ? await lockFor(actor.role) : null;

    if (data.action === 'me') {
      return {
        user: actor && (actor.role || !here) ? { id: actor.id, email: actor.email, name: actor.display_name ?? '' } : null,
        role: actor && !locked ? actor.role : null, locked, canPay: locked?.state === 'suspended' && canEditMenu(actor?.role), superadmin: !!actor?.is_superadmin,
        restaurants: actor && !here ? await s.myRestaurants(actor.id) : [],
      };
    }
    if (data.action === 'login') {
      const d = z.object({ email: emailSchema, password: z.string().max(72) }).parse(p);
      const who = `login:${d.email}`;
      must(`login-ip:${clientIp()}`, 30, 10 * 60_000); must(who, 8, 15 * 60_000);
      const [u] = await rows<{ id: string; password_hash: string | null; session_version: number; is_superadmin: boolean }>(db, 'SELECT id,password_hash,session_version,is_superadmin FROM accounts WHERE email=?', [d.email]);
      // Dummy hash keeps absent-account checks close to the normal password path.
      const valid = await bcrypt.compare(d.password, u?.password_hash ?? '$2b$12$C6UzMDM.H6dfI/f/IKcEe.9W9V7jqO4XJQ/bYLJuSyPo1cUjeWSGS');
      if (!u || !u.password_hash || !valid) { await s.audit('login.fail', '', u?.id ?? null); throw new Error('Correo o contraseña incorrectos'); }
      const restaurants = await s.myRestaurants(u.id);
      if (here && !u.is_superadmin) {
        const [r] = await rows<{ role: TeamRole }>(db, 'SELECT role FROM user_roles WHERE tenant_id={T} AND user_id=?', [u.id]);
        if (!r) throw new Error('Tu cuenta no tiene acceso a este restaurante');
        // The reason is only shown to someone with a valid account, and no session is opened.
        const lock = await lockFor(r.role);
        // The owner enters anyway when it is suspended: that is where the plan is chosen and paid.
        if (lock && !(lock.state === 'suspended' && canEditMenu(r.role))) return { ok: false as const, locked: lock };
      }
      clearHits(who);
      await db.execute('UPDATE accounts SET last_sign_in=UTC_TIMESTAMP() WHERE id=?', [u.id]);
      await s.issueSession(u); await s.audit('login', '', u.id);
      return { ok: true as const, superadmin: !!u.is_superadmin, restaurants };
    }
    if (data.action === 'logout') { await s.endSession(); return { ok: true as const }; }
    if (data.action === 'forgot') {
      const { email } = z.object({ email: emailSchema }).parse(p);
      must(`forgot-ip:${clientIp()}`, 10, 60 * 60_000); must(`forgot:${email}`, 4, 60 * 60_000);
      const { mailReady, sendMail } = await import('./mail.server');
      if (!mailReady()) throw new Error('El correo de recuperación aún no está activo. Escríbenos por WhatsApp y te ayudamos.');
      const [u] = await rows<{ id: string }>(db, 'SELECT id FROM accounts WHERE email=?', [email]);
      if (u) {
        const token = randomBytes(32).toString('hex');
        await db.execute('DELETE FROM password_resets WHERE expires_at<UTC_TIMESTAMP()');
        await db.execute('INSERT INTO password_resets VALUES (?,?,DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 MINUTE))', [s.sha(token), u.id]);
        // Not awaited: the answer takes the same time whether or not the account exists.
        void sendMail(email, 'Recupera tu acceso · MenuyApp', `Crea tu nueva contraseña: ${s.appOrigin()}/reset-password#${token}\nEl enlace sirve una sola vez y vence en 30 minutos. Si no lo pediste, ignora este correo.`)
          .then((ok) => { if (!ok) void db.execute('DELETE FROM password_resets WHERE token_hash=?', [s.sha(token)]); });
      }
      return { ok: true as const };
    }
    if (data.action === 'reset') {
      must(`reset-ip:${clientIp()}`, 15, 60 * 60_000);
      const d = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/, 'El enlace no es válido'), password: strongPassword }).parse(p);
      const hash = await bcrypt.hash(d.password, 12);
      const conn = await db.getConnection();
      try {
        await conn.beginTransaction();
        const [r] = await rows<{ user_id: string }>(conn, 'SELECT user_id FROM password_resets WHERE token_hash=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE', [s.sha(d.token)]);
        if (!r) throw new Error('El enlace venció. Pide uno nuevo.');
        await conn.execute('UPDATE accounts SET password_hash=? WHERE id=?', [hash, r.user_id]);
        await s.invalidate(conn, r.user_id);
        await conn.execute('DELETE FROM password_resets WHERE user_id=?', [r.user_id]);
        await conn.commit();
        await s.audit('password.reset', '', r.user_id);
        return { ok: true as const };
      } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
    }

    if (!actor) throw new Error('Inicia sesión');
    if (data.action === 'setMyName') {
      const d = z.object({ name: personName }).parse(p);
      await db.execute('UPDATE accounts SET display_name=? WHERE id=?', [d.name, actor.id]);
      return { ok: true as const };
    }
    if (data.action === 'changePassword') {
      const d = z.object({ current: z.string().max(72), password: strongPassword }).parse(p);
      must(`change:${actor.id}`, 8, 15 * 60_000);
      if (actor.password_hash && !await bcrypt.compare(d.current, actor.password_hash)) throw new Error('La contraseña actual no es correcta');
      await db.execute('UPDATE accounts SET password_hash=? WHERE id=?', [await bcrypt.hash(d.password, 12), actor.id]);
      await s.invalidate(db, actor.id);
      await s.issueSession({ ...actor, session_version: actor.session_version + 1 });
      await s.audit('password.change', '', actor.id);
      return { ok: true as const };
    }

    // From here on, everything belongs to one restaurant and needs a role in it.
    if (!here || !actor.role) throw new Error('Sin permiso');
    if (locked) throw new Error(LOCKED_MSG);
    const role = actor.role;
    if (data.action === 'adminMenu') { const { readMenu } = await import('./menu.server'); return { menu: await readMenu(db) }; }
    const { publish } = await import('./realtime.server');
    if (data.action === 'stock') {
      if (!canSetStock(role)) throw new Error('Sin permiso');
      const d = z.object({ item_id: z.string().regex(/^[a-zA-Z0-9_-]+$/).max(100), sold_out: z.boolean() }).parse(p);
      const { setSoldOut } = await import('./menu.server');
      await setSoldOut(db, d.item_id, d.sold_out); publish({ type: 'menu' });
      return { ok: true as const };
    }
    if (['saveMenu', 'deleteMenu', 'saveCategory', 'deleteCategory', 'sortMenu'].includes(data.action)) {
      if (!canEditMenu(role)) throw new Error('Sin permiso');
      const m = await import('./menu.server');
      const id = () => z.object({ id: z.string().regex(/^[a-zA-Z0-9_-]+$/).max(100) }).parse(p).id;
      const conn = await db.getConnection();
      try {
        await conn.beginTransaction();
        if (data.action === 'saveMenu') await m.saveItem(conn, itemSchema.parse(p));
        else if (data.action === 'deleteMenu') await m.removeItem(conn, id());
        else if (data.action === 'saveCategory') await m.saveCategory(conn, categorySchema.parse(p));
        else if (data.action === 'deleteCategory') await m.removeCategory(conn, id());
        else {
          const d = z.object({ kind: z.enum(['categories', 'menu_items']), ids: z.array(z.string().max(100)).max(1000) }).parse(p);
          for (const [n, x] of d.ids.entries()) await conn.execute(`UPDATE ${d.kind} SET sort=? WHERE tenant_id={T} AND id=?`, [n * 10, x]);
        }
        await conn.commit();
      } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
      publish({ type: 'menu' });
      return { ok: true as const };
    }
    if (data.action === 'getQrLogo' || data.action === 'setQrLogo') {
      if (!canEditMenu(role)) throw new Error('Sin permiso');
      if (data.action === 'setQrLogo') {
        const { value } = z.object({ value: z.string().max(2_000_000).regex(/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/).nullable() }).parse(p);
        if (value) await db.execute("INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},'qr_logo',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [value]);
        else await db.execute("DELETE FROM site_settings WHERE tenant_id={T} AND `key`='qr_logo'");
      }
      const [r] = await rows<{ value: string | null }>(db, "SELECT value FROM site_settings WHERE tenant_id={T} AND `key`='qr_logo'");
      return { value: r?.value ?? null };
    }
    const readLimits = async (c: Parameters<typeof rows>[0]) => {
      const [r] = await rows<{ value: string | null }>(c, "SELECT value FROM site_settings WHERE tenant_id={T} AND `key`='role_limits'");
      try { return normalizeLimits(r?.value ? JSON.parse(r.value) : null); } catch { return normalizeLimits(null); }
    };
    // SuperAdmin: how many accounts of each role this restaurant may have.
    if (data.action === 'getRoleLimits' || data.action === 'setRoleLimits') {
      if (role !== 'superadmin') throw new Error('Sin permiso');
      if (data.action === 'setRoleLimits') {
        const n = z.number().int().min(0).max(MAX_ROLE_LIMIT);
        const d = z.object(Object.fromEntries(LIMITED_ROLES.map((r) => [r, n])) as Record<(typeof LIMITED_ROLES)[number], typeof n>).parse(p);
        await db.execute("INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},'role_limits',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(d)]);
      }
      return { limits: await readLimits(db), counts: roleCounts(await rows<Member>(db, MEMBERS)) };
    }
    if (!canSeeTeam(role)) throw new Error('Sin permiso');
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      await conn.execute('SELECT id FROM tenants WHERE id={T} FOR UPDATE');
      const members = await rows<Member>(conn, MEMBERS);
      if (role !== 'superadmin' && members.find((m) => m.id === actor.id)?.role !== role) throw new Error('Tu acceso cambió. Inicia sesión de nuevo.');
      const safe = members.map((m) => ({ id: m.id, email: m.email, name: m.display_name ?? '', role: m.role, lastSignIn: m.lastSignIn ? new Date(m.lastSignIn).toISOString() : null }));
      const limits = await readLimits(conn);
      const full = (r: TeamRole, ignore?: string) => { if (roleFull(r, safe, limits, ignore)) { const k = limitSlot(r)!; throw new Error(`No hay cupo para otra cuenta de ${ROLE_LABEL[k]} (límite: ${limits[k]}). Elimina una o pide ampliar el plan.`); } };
      if (data.action === 'team') { await conn.commit(); return { limits, counts: roleCounts(safe), members: visibleMembers(role, safe), assignable: assignableRoles(role, safe) }; }
      let shared = false;
      if (data.action === 'createMember') {
        const d = z.object({ name: personName, email: emailSchema, password: strongPassword, role: roleSchema }).parse(p);
        if (!assignableRoles(role, safe).includes(d.role)) throw new Error('No puedes asignar ese rol');
        full(d.role);
        const [old] = await rows<{ id: string; is_superadmin: boolean }>(conn, 'SELECT id,is_superadmin FROM accounts WHERE email=? FOR UPDATE', [d.email]);
        if (old && (old.is_superadmin || safe.some((m) => m.id === old.id))) throw new Error('Ese correo ya tiene una cuenta');
        // Someone who already works with another restaurant keeps their own password; we only add the role here.
        const id = old?.id ?? randomUUID(); shared = !!old;
        if (!old) await conn.execute('INSERT INTO accounts(id,email,display_name,password_hash,created_in) VALUES (?,?,?,?,?)', [id, d.email, d.name, await bcrypt.hash(d.password, 12), tenantId()]);
        await conn.execute('INSERT INTO user_roles(tenant_id,user_id,role) VALUES ({T},?,?)', [id, d.role]);
        await s.audit('team.add', `${ROLE_LABEL[d.role]}`, actor.id, conn);
      } else {
        const d = z.object({ id: z.string().uuid(), password: strongPassword.optional(), role: roleSchema.optional(), name: personName.optional() }).parse(p);
        const target = members.find((m) => m.id === d.id);
        if (!target || d.id === actor.id || !canManage(role, target.role)) throw new Error('No puedes modificar esta cuenta');
        // Name and password belong to the person: only the restaurant that created the account, and only while it is the only one.
        const own = target.created_in === tenantId() && Number(target.places) === 1;
        if ((data.action === 'setMemberName' || data.action === 'setMemberPassword') && !own && role !== 'superadmin') throw new Error('Esta persona administra su propia cuenta. Pídele que haga el cambio desde «Mi cuenta».');
        if (data.action === 'setMemberName') await conn.execute('UPDATE accounts SET display_name=? WHERE id=?', [personName.parse(d.name), d.id]);
        if (data.action === 'deleteMember') {
          await conn.execute('DELETE FROM user_roles WHERE tenant_id={T} AND user_id=?', [d.id]);
          if (own) await conn.execute('DELETE FROM accounts WHERE id=?', [d.id]);
        }
        if (data.action === 'setMemberPassword') {
          await conn.execute('UPDATE accounts SET password_hash=? WHERE id=?', [await bcrypt.hash(strongPassword.parse(d.password), 12), d.id]);
          await s.invalidate(conn, d.id); await conn.execute('DELETE FROM password_resets WHERE user_id=?', [d.id]);
        }
        if (data.action === 'setMemberRole') {
          const next = roleSchema.parse(d.role);
          if (!assignableRoles(role, safe).includes(next)) throw new Error('No puedes asignar ese rol');
          if (limitSlot(next) !== limitSlot(target.role)) full(next, d.id);
          await conn.execute('UPDATE user_roles SET role=? WHERE tenant_id={T} AND user_id=?', [next, d.id]);
        }
        await s.audit(`team.${data.action}`, ROLE_LABEL[target.role], actor.id, conn);
      }
      await conn.commit();
      return { ok: true as const, shared };
    } catch (e) {
      await conn.rollback();
      if (e && typeof e === 'object' && 'code' in e && e.code === 'ER_DUP_ENTRY') throw new Error('Ese correo ya tiene una cuenta');
      throw e;
    } finally { conn.release(); }
  });
