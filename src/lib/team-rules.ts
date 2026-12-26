/** Panel access rules. Pure so they can be tested and shared by UI and server. */
export type TeamRole = "superadmin" | "owner" | "admin" | "staff" | "caja" | "cocina" | "domiciliario" | "mesero";

/** Accounts allowed per role (the hidden developer account never counts). Super Admin can change them per restaurant. */
export type LimitedRole = "owner" | "admin" | "caja" | "cocina" | "mesero" | "domiciliario";
export const LIMITED_ROLES: LimitedRole[] = ["owner", "admin", "caja", "cocina", "mesero", "domiciliario"];
export type RoleLimits = Record<LimitedRole, number>;
export const DEFAULT_ROLE_LIMITS: RoleLimits = { owner: 1, admin: 1, caja: 2, cocina: 1, mesero: 3, domiciliario: 3 };
export const MAX_ROLE_LIMIT = 20;
/** Quota a role uses; the older "Cocina / Caja" (staff) uses a Caja place. */
export const limitSlot = (r: TeamRole): LimitedRole | null => (r === "superadmin" ? null : r === "staff" ? "caja" : r);
export function normalizeLimits(v: unknown): RoleLimits {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  return Object.fromEntries(LIMITED_ROLES.map((r) => {
    const n = Number(o[r]);
    return [r, Number.isInteger(n) && n >= 0 && n <= MAX_ROLE_LIMIT ? n : DEFAULT_ROLE_LIMITS[r]];
  })) as RoleLimits;
}
export function roleCounts(list: { role: TeamRole; id?: string }[], ignoreId?: string): RoleLimits {
  const c = Object.fromEntries(LIMITED_ROLES.map((r) => [r, 0])) as RoleLimits;
  for (const m of list) { const s = limitSlot(m.role); if (s && m.id !== ignoreId) c[s]++; }
  return c;
}
/** True when no more accounts of this role fit (ignoreId: the account that is changing role). */
export function roleFull(role: TeamRole, list: { role: TeamRole; id?: string }[], limits: RoleLimits, ignoreId?: string): boolean {
  const s = limitSlot(role);
  return !!s && roleCounts(list, ignoreId)[s] >= limits[s];
}

export const WEAK_PASSWORD_MSG = "La contraseña es muy débil. Debe tener al menos 8 caracteres e incluir mayúsculas, minúsculas, números y símbolos.";
export const PASSWORD_HINT = "Mínimo 8 caracteres con mayúsculas, minúsculas, números y símbolos (ej. Cocina#2026).";
export const isWeakPasswordError = (msg: string | undefined) => !!msg && /weak|pwned|leaked|easy to guess|known to be/i.test(msg);

export const ROLE_LABEL: Record<TeamRole, string> = {
  superadmin: "SuperAdmin",
  owner: "Propietario",
  admin: "Administrador",
  staff: "Cocina / Caja",
  caja: "Caja",
  cocina: "Cocina",
  domiciliario: "Domiciliario",
  mesero: "Mesero",
};
/** Operating roles under the admins. "staff" is the older combined Cocina / Caja role. */
const OPERATORS: TeamRole[] = ["staff", "caja", "cocina", "domiciliario", "mesero"];

export const canEditMenu = (r: TeamRole | null | undefined) => r === "superadmin" || r === "owner" || r === "admin";
/** Brand, texts, legal pages and electronic invoicing of a restaurant: only the MenuyApp team, from Super Admin. */
export const canEditSite = (r: TeamRole | null | undefined) => r === "superadmin";
export const canSetStock = (r: TeamRole | null | undefined) => !!r && (canEditMenu(r) || r === "staff" || r === "caja" || r === "cocina");
/** Dashboard and menu availability: everyone but the delivery role. */
export const canSeeDashboard = (r: TeamRole | null | undefined) => canSetStock(r) && r !== "cocina";
/** Cashiers see only today's numbers; other periods and the QR menu stay with the admins. */
export const canSeeAllPeriods = (r: TeamRole | null | undefined) => canEditMenu(r);
export const canSeeQr = (r: TeamRole | null | undefined) => canEditMenu(r);
export const canUseCaja = (r: TeamRole | null | undefined) => canEditMenu(r) || r === "staff" || r === "caja";
export const canUseKitchen = (r: TeamRole | null | undefined) => canUseCaja(r) || r === "cocina";
export const canDeliver = (r: TeamRole | null | undefined) => r === "domiciliario";
/** Mesero module: waiters, and whoever runs the till, can open tables and send rounds. */
export const canWait = (r: TeamRole | null | undefined) => r === "mesero" || canUseCaja(r);
/** Voiding a receipt and changing caja settings stay with the admins. */
export const canVoid = (r: TeamRole | null | undefined) => canEditMenu(r);
export const canSeeTeam = (r: TeamRole | null | undefined) => canEditMenu(r);

/** Roles the actor may give to a new or existing account. */
export function assignableRoles(actor: TeamRole | null | undefined, existing: { role: TeamRole }[] = []): TeamRole[] {
  const hasOwner = existing.some((m) => m.role === "owner");
  // "staff" (old Cocina / Caja) is no longer offered; existing staff accounts keep working.
  const ops: TeamRole[] = ["caja", "cocina", "mesero", "domiciliario"];
  if (actor === "superadmin") return hasOwner ? ["admin", ...ops] : ["owner", "admin", ...ops];
  if (actor === "owner") return ["admin", ...ops];
  if (actor === "admin") return ops;
  return [];
}

/** Whether the actor may change the password, role or delete the target account. */
export function canManage(actor: TeamRole | null | undefined, target: TeamRole): boolean {
  if (target === "superadmin") return false;
  if (actor === "superadmin") return true;
  if (actor === "owner") return target === "admin" || OPERATORS.includes(target);
  if (actor === "admin") return OPERATORS.includes(target);
  return false;
}

/** The developer account never appears to anyone else. */
export const visibleMembers = <T extends { role: TeamRole }>(actor: TeamRole | null | undefined, list: T[]) =>
  actor === "superadmin" ? list : list.filter((m) => m.role !== "superadmin");

