/** Subscription plans and payment math. Pure so UI, server and tests share it. */
export type PlanId = "esencial" | "pro" | "multi";
/**
 * `setup` is the yearly price WITHOUT the landing page; `landingAddon` is what the landing adds on Pro and Multi.
 * Digital Esencial includes one of the two (menu or landing), chosen per client.
 */
export type Plan = { id: PlanId; name: string; fullName?: string; setup: number; landingAddon: number; monthly: number; /** Short phrase under the plan name in Suscripción. */ desc: string; note: string; features: string[]; soon?: boolean };

/** What the public site shows: landing + menu, only the menu, or only the landing (no ordering). */
export type SiteMode = "full" | "menu" | "landing";
export const SITE_MODE_LABEL: Record<SiteMode, string> = { full: "Menú + Landing", menu: "Solo menú", landing: "Solo landing" };
export const LANDING_FEATURE = "Landing principal con animaciones de scroll";

export const PLANS: Plan[] = [
  { id: "esencial", name: "Digital Esencial", setup: 1150000, landingAddon: 0, monthly: 0, desc: "Tu carta o tu landing en internet, lista para recibir pedidos por WhatsApp", note: "Pago anual, sin mensualidad · Menú o landing, a elección",
    features: ["Carta web interactiva o landing principal", "Diseño con tu marca y tus colores", "Carrito con pedidos a WhatsApp (0% comisión)", "Opciones por plato, tamaños y extras", "Código QR listo para imprimir", "Alojamiento incluido por 12 meses", "Soporte y 3 actualizaciones al mes"] },
  { id: "pro", name: "Pro Autogestionable", fullName: "Pro Autogestionable Full", setup: 1500000, landingAddon: 650000, monthly: 70000, desc: "Administra tu carta desde el celular y suma caja, cocina, meseros y domicilios cuando los necesites", note: "+ $70.000/mes servidor y mantenimiento · Incluye landing · Con Restaurante Completo: $159.900/mes",
    features: ["Todo lo de Digital Esencial", "Landing principal con animaciones de scroll", "Panel para editar platos, precios y fotos desde el celular", "Disponible / Agotado al instante", "Dashboard de pedidos y ventas", "Menú Digital QR con tu logo y número de mesa", "Cuentas por rol con acceso seguro", "Módulos opcionales: Caja, Cocina, Mesero, Domicilios y platos en 3D/AR"] },
  { id: "multi", name: "Multi-Sedes & Cadenas", setup: 2150000, landingAddon: 500000, monthly: 90000, desc: "Todo lo de Pro para restaurantes con varias sedes", note: "+ $90.000/mes servidor y mantenimiento · Incluye landing · Sede adicional: $650.000/año + $90.000/mes",
    features: ["Todo lo de Pro Autogestionable", "Landing principal con animaciones de scroll", "Sedes ilimitadas", "WhatsApp por sede", "QR independiente por sede", "Cuentas por punto de venta", "Un solo cobro para todas tus sedes"] },
];
export const EXTRA_BRANCH_SETUP = 650000;
export const EXTRA_BRANCH_MONTHLY = 90000;
export const REMINDER_DAYS = 5;
/** Monthly fee of each contracted module. Caja, Pantalla de cocina, Mesero and Domicilios together are the "Restaurante Completo" pack. */
export const MODULE_PRICES = { caja: 43300, cocina: 36700, mesero: 32900, domicilios: 27100, facturacion: 35000, ar: 40000, /** Price still to be set by the owner in Planes y precios; until then it is not on sale. */ pagos: 0 } as const;
export const PACK_PRICE = 89900;
/** One-time setup of the 3D/AR add-on: preparing the first models. */
export const AR_SETUP = 350000;
export type ModuleKey = keyof typeof MODULE_PRICES;
export const MODULE_KEYS = Object.keys(MODULE_PRICES) as ModuleKey[];

/**
 * Everything the SuperAdmin can edit in «Planes y precios» (stored in site_settings "pricing").
 * Without a saved copy the factory values below apply, so nothing changes until someone edits them.
 */
export type ModulePricing = { price: number; desc: string; soon: boolean; plans: PlanId[] };
export type Pricing = {
  plans: Plan[];
  modules: Record<ModuleKey, ModulePricing>;
  pack: { name: string; price: number; modules: ModuleKey[] };
  discounts: { semester: number; year: number };
  extraBranch: { setup: number; monthly: number };
  arSetup: number;
  /** Dishes in 3D included in the module. */
  arDishes: number;
  reminderDays: number;
};
export const DEFAULT_PRICING: Pricing = {
  plans: PLANS,
  modules: {
    caja: { price: MODULE_PRICES.caja, desc: "", soon: false, plans: ["pro", "multi"] },
    cocina: { price: MODULE_PRICES.cocina, desc: "", soon: false, plans: ["pro", "multi"] },
    mesero: { price: MODULE_PRICES.mesero, desc: "", soon: false, plans: ["pro", "multi"] },
    domicilios: { price: MODULE_PRICES.domicilios, desc: "", soon: false, plans: ["pro", "multi"] },
    facturacion: { price: MODULE_PRICES.facturacion, desc: "", soon: true, plans: ["pro", "multi"] },
    ar: { price: MODULE_PRICES.ar, desc: "", soon: false, plans: ["pro", "multi"] },
    pagos: { price: MODULE_PRICES.pagos, desc: "", soon: true, plans: ["pro", "multi"] },
  },
  pack: { name: "Restaurante Completo", price: PACK_PRICE, modules: ["caja", "cocina", "mesero", "domicilios"] },
  discounts: { semester: 10, year: 15 },
  extraBranch: { setup: EXTRA_BRANCH_SETUP, monthly: EXTRA_BRANCH_MONTHLY },
  arSetup: AR_SETUP,
  arDishes: 10,
  reminderDays: REMINDER_DAYS,
};
const PLAN_IDS: PlanId[] = ["esencial", "pro", "multi"];
const int = (v: unknown, d: number, max = 100_000_000) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.min(max, Math.round(n)) : d; };
const str = (v: unknown, d: string, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : d);
/** Saved pricing merged over the factory values; anything missing or invalid falls back to the factory value. */
export function normalizePricing(v: unknown): Pricing {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof Pricing, unknown>>;
  const savedPlans = Array.isArray(o.plans) ? (o.plans as Partial<Plan>[]) : [];
  const plans = DEFAULT_PRICING.plans.map((d) => {
    const x = savedPlans.find((p) => p?.id === d.id) ?? {};
    const features = Array.isArray(x.features) ? x.features.filter((f): f is string => typeof f === "string" && !!f.trim()).map((f) => f.trim().slice(0, 120)).slice(0, 20) : d.features;
    const fullName = x.fullName === undefined ? d.fullName : str(x.fullName, d.fullName ?? "", 60);
    return {
      id: d.id, name: str(x.name, d.name, 60) || d.name, ...(fullName ? { fullName } : {}),
      setup: int(x.setup, d.setup), landingAddon: int(x.landingAddon, d.landingAddon), monthly: int(x.monthly, d.monthly),
      desc: str(x.desc, d.desc, 160), note: str(x.note, d.note, 160), features, ...((x.soon ?? d.soon) ? { soon: true } : {}),
    } satisfies Plan;
  });
  const mods = (o.modules && typeof o.modules === "object" ? o.modules : {}) as Partial<Record<ModuleKey, Partial<ModulePricing>>>;
  const modules = Object.fromEntries(MODULE_KEYS.map((k) => {
    const d = DEFAULT_PRICING.modules[k], x = mods[k] ?? {};
    return [k, { price: int(x.price, d.price), desc: str(x.desc, d.desc, 200), soon: typeof x.soon === "boolean" ? x.soon : d.soon,
      plans: Array.isArray(x.plans) ? PLAN_IDS.filter((id) => (x.plans as string[]).includes(id)) : d.plans }];
  })) as Pricing["modules"];
  const pk = (o.pack && typeof o.pack === "object" ? o.pack : {}) as Partial<Pricing["pack"]>;
  const ds = (o.discounts && typeof o.discounts === "object" ? o.discounts : {}) as Partial<Pricing["discounts"]>;
  const eb = (o.extraBranch && typeof o.extraBranch === "object" ? o.extraBranch : {}) as Partial<Pricing["extraBranch"]>;
  return {
    plans, modules,
    pack: { name: str(pk.name, DEFAULT_PRICING.pack.name, 60) || DEFAULT_PRICING.pack.name, price: int(pk.price, DEFAULT_PRICING.pack.price),
      modules: Array.isArray(pk.modules) ? MODULE_KEYS.filter((k) => (pk.modules as string[]).includes(k)) : DEFAULT_PRICING.pack.modules },
    discounts: { semester: int(ds.semester, DEFAULT_PRICING.discounts.semester, 90), year: int(ds.year, DEFAULT_PRICING.discounts.year, 90) },
    extraBranch: { setup: int(eb.setup, DEFAULT_PRICING.extraBranch.setup), monthly: int(eb.monthly, DEFAULT_PRICING.extraBranch.monthly) },
    arSetup: int(o.arSetup, DEFAULT_PRICING.arSetup),
    arDishes: Math.max(1, int(o.arDishes, DEFAULT_PRICING.arDishes, 1000)),
    reminderDays: int(o.reminderDays, DEFAULT_PRICING.reminderDays, 60),
  };
}
export const MODULE_NAME: Record<ModuleKey, string> = { caja: "Caja", cocina: "Pantalla de cocina", mesero: "Mesero", domicilios: "Domicilios", facturacion: "Facturación electrónica", ar: "Platos en 3D y realidad aumentada", pagos: "Medios de pago" };
const money = (n: number) => `$${n.toLocaleString("es-CO")}`;
/** Readable list of what changed between two pricings, for the change log. */
export function pricingDiff(a: Pricing, b: Pricing): string[] {
  const out: string[] = [];
  const cmp = <T,>(label: string, x: T, y: T, f: (v: T) => string = (v) => String(v)) => {
    if (JSON.stringify(x) !== JSON.stringify(y)) out.push(`${label}: ${f(x)} → ${f(y)}`);
  };
  const yn = (v: boolean) => (v ? "sí" : "no");
  const list = (v: string[]) => (v.length ? v.join(", ") : "ninguno");
  const pct = (v: number) => `${v} %`;
  for (const pb of b.plans) {
    const pa = a.plans.find((p) => p.id === pb.id);
    if (!pa) continue;
    cmp(`${pb.name} · nombre`, pa.name, pb.name);
    cmp(`${pb.name} · nombre Full`, pa.fullName ?? "", pb.fullName ?? "");
    cmp(`${pb.name} · anual sin landing`, pa.setup, pb.setup, money);
    cmp(`${pb.name} · valor de la landing`, pa.landingAddon, pb.landingAddon, money);
    cmp(`${pb.name} · mensualidad`, pa.monthly, pb.monthly, money);
    cmp(`${pb.name} · frase corta`, pa.desc, pb.desc);
    cmp(`${pb.name} · nota`, pa.note, pb.note);
    cmp(`${pb.name} · próximamente`, !!pa.soon, !!pb.soon, yn);
    if (JSON.stringify(pa.features) !== JSON.stringify(pb.features)) out.push(`${pb.name} · características actualizadas (${pb.features.length})`);
  }
  for (const k of MODULE_KEYS) {
    const ma = a.modules[k], mb = b.modules[k], n = MODULE_NAME[k];
    cmp(`${n} · precio`, ma.price, mb.price, money);
    cmp(`${n} · descripción`, ma.desc, mb.desc);
    cmp(`${n} · próximamente`, ma.soon, mb.soon, yn);
    cmp(`${n} · planes`, ma.plans as string[], mb.plans as string[], list);
  }
  cmp("Paquete · nombre", a.pack.name, b.pack.name);
  cmp("Paquete · precio", a.pack.price, b.pack.price, money);
  cmp("Paquete · módulos", a.pack.modules.map((k) => MODULE_NAME[k]), b.pack.modules.map((k) => MODULE_NAME[k]), list);
  cmp("Descuento 6 meses", a.discounts.semester, b.discounts.semester, pct);
  cmp("Descuento 12 meses", a.discounts.year, b.discounts.year, pct);
  cmp("Sede adicional · anual", a.extraBranch.setup, b.extraBranch.setup, money);
  cmp("Sede adicional · mensual", a.extraBranch.monthly, b.extraBranch.monthly, money);
  cmp("3D/AR · preparación inicial", a.arSetup, b.arSetup, money);
  cmp("3D/AR · platos incluidos", a.arDishes, b.arDishes);
  cmp("Días de aviso", a.reminderDays, b.reminderDays);
  return out;
}

/** Warnings shown before saving (they do not block it). */
export function pricingWarnings(p: Pricing): string[] {
  const out: string[] = [];
  const sum = p.pack.modules.reduce((s, k) => s + p.modules[k].price, 0);
  if (p.pack.modules.length < 2) out.push("El paquete debe tener al menos dos módulos para que aplique.");
  else if (p.pack.price > sum) out.push(`El paquete (${p.pack.price.toLocaleString("es-CO")}) cuesta más que sus módulos por separado (${sum.toLocaleString("es-CO")}).`);
  for (const k of MODULE_KEYS) if (!p.modules[k].soon && !p.modules[k].plans.length) out.push(`El módulo ${k} no se ofrece en ningún plan.`);
  for (const k of MODULE_KEYS) if (!p.modules[k].soon && !p.modules[k].price) out.push(`${MODULE_NAME[k]} está a la venta con precio $0: se entregaría gratis.`);
  for (const pl of p.plans) if (!pl.soon && !pl.features.length) out.push(`El plan ${pl.name} no tiene características.`);
  return out;
}

export const planById = (id: string, pr: Pricing = DEFAULT_PRICING) => pr.plans.find((p) => p.id === id) ?? pr.plans[1]!;
/** Modes each plan allows: Esencial is menu OR landing; Pro and Multi are full (with landing) or menu only. */
export const allowedModes = (plan: string): SiteMode[] => (plan === "esencial" ? ["menu", "landing"] : ["full", "menu"]);
export const normalizeMode = (plan: string, mode: string | null | undefined): SiteMode => {
  const allowed = allowedModes(plan);
  return (allowed as string[]).includes(mode ?? "") ? (mode as SiteMode) : allowed[0]!;
};
/** Price shown in the plan catalogue: Pro and Multi with the landing included. */
export const listPrice = (p: Plan) => p.setup + p.landingAddon;
export const listName = (p: Plan) => p.fullName ?? p.name;
/** Yearly price this client pays: the landing is charged unless it was given as a bonus. */
export const annualPrice = (plan: string, mode: SiteMode, landingBonus = false, pr: Pricing = DEFAULT_PRICING, extraBranches = 0) => {
  const p = planById(plan, pr);
  return p.setup + (mode === "full" && !landingBonus ? p.landingAddon : 0) + (plan === "multi" ? extraBranches * pr.extraBranch.setup : 0);
};
/** Plan name as the client has it, e.g. "Pro Autogestionable Full" when the landing is active. */
export const planLabel = (plan: string, mode: SiteMode, pr: Pricing = DEFAULT_PRICING) => {
  const p = planById(plan, pr);
  return mode === "full" && p.fullName ? p.fullName : p.name;
};
/** Features of the plan as contracted: without the landing line when the client has only the menu. */
export const planFeatures = (plan: string, mode: SiteMode, pr: Pricing = DEFAULT_PRICING) => {
  const p = planById(plan, pr);
  if (p.id === "esencial") return p.features.map((f) => (f === "Carta web interactiva o landing principal" ? (mode === "landing" ? LANDING_FEATURE : "Carta web interactiva") : f))
    .filter((f) => mode !== "landing" || !/Carrito|Opciones por plato/.test(f));
  return mode === "full" ? p.features : p.features.filter((f) => f !== LANDING_FEATURE);
};
export const nextPlan = (id: string, pr: Pricing = DEFAULT_PRICING) => { const i = pr.plans.findIndex((p) => p.id === id); return pr.plans[i + 1] ?? null; };

const day = (d: string | Date) => { const x = new Date(d); return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()); };
export const daysLeft = (paidUntil: string, today: Date = new Date()) => Math.round((day(paidUntil) - day(today)) / 86400000);
export const needsReminder = (paidUntil: string, today: Date = new Date(), pr: Pricing = DEFAULT_PRICING) => daysLeft(paidUntil, today) <= pr.reminderDays;

export function addMonths(iso: string, n: number): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}
/** Whole months still unpaid until the end of the yearly cycle. */
export function monthsToCycleEnd(paidUntil: string, cycleEnd: string): number {
  let m = 0;
  while (addMonths(paidUntil, m + 1) <= cycleEnd) m++;
  return m;
}
/** Whether the pack applies: every module of the pack is contracted. */
export const packApplies = (m: Partial<Record<ModuleKey, boolean>> | null | undefined, pr: Pricing = DEFAULT_PRICING) =>
  !!m && pr.pack.modules.length >= 2 && pr.pack.modules.every((k) => m[k]);
/** Monthly fee of the contracted modules: the pack price when all its modules are on, plus the others. */
export const modulesMonthly = (m: Partial<Record<ModuleKey, boolean>> | null | undefined, pr: Pricing = DEFAULT_PRICING) => {
  if (!m) return 0;
  const pack = packApplies(m, pr);
  return MODULE_KEYS.reduce((s, k) => s + (m[k] && !(pack && pr.pack.modules.includes(k)) ? pr.modules[k].price : 0), pack ? pr.pack.price : 0);
};
export const monthlyAmount = (plan: string, extraBranches = 0, modulesFee = 0, pr: Pricing = DEFAULT_PRICING) =>
  planById(plan, pr).monthly + (plan === "multi" ? extraBranches * pr.extraBranch.monthly : 0) + modulesFee;
/** Prepaid periods: 6 and 12 months with the discounts set in «Planes y precios» (10 % and 15 % by default). */
export const PERIODS = { month: { months: 1, discount: 0 }, semester: { months: 6, discount: 10 }, year: { months: 12, discount: 15 } } as const;
export type PeriodKind = keyof typeof PERIODS;
export const periodDiscount = (kind: PeriodKind, pr: Pricing = DEFAULT_PRICING) => (kind === "month" ? 0 : pr.discounts[kind]);
export const periodAmount = (kind: PeriodKind, monthly: number, pr: Pricing = DEFAULT_PRICING) =>
  Math.round((monthly * PERIODS[kind].months * (100 - periodDiscount(kind, pr))) / 100 / 100) * 100;
export const restOfYearAmount = (plan: string, paidUntil: string, cycleEnd: string, pr: Pricing = DEFAULT_PRICING) => monthsToCycleEnd(paidUntil, cycleEnd) * monthlyAmount(plan, 0, 0, pr);

/** New paid-until date: months are added from today if the plan already expired. */
export function extendPaidUntil(paidUntil: string, months: number, today: Date = new Date()): string {
  const t = new Date(today).toISOString().slice(0, 10);
  return addMonths(paidUntil < t ? t : paidUntil, months);
}

/* ---------- «Arma tu plan» ---------- */
export type Modules = Record<ModuleKey, boolean>;
export const NO_MODULES = Object.fromEntries(MODULE_KEYS.map((k) => [k, false])) as Modules;
/** Everything works during the free trial, except electronic invoicing, which needs its own setup. */
export const TRIAL_MODULES: Modules = { ...NO_MODULES, caja: true, cocina: true, mesero: true, domicilios: true, ar: true };
/** Modules of a new trial: «Medios de pago» joins once it is on sale. */
export const trialModules = (pr: Pricing): Modules => ({ ...TRIAL_MODULES, pagos: !pr.modules.pagos.soon });
export const TRIAL_DAYS = 14;
/** Kitchen, waiters, deliveries and invoices work on top of the till. */
export const NEEDS_CAJA: ModuleKey[] = ["cocina", "mesero", "domicilios", "facturacion"];
export const withNeeds = (m: Modules): Modules => (m.caja ? m : NEEDS_CAJA.some((k) => m[k]) ? { ...m, caja: true } : m);
/** Turning one module on or off, with what depends on it. */
export const toggleModule = (m: Modules, k: ModuleKey, on: boolean): Modules =>
  k === "caja" && !on ? { ...m, caja: false, ...Object.fromEntries(NEEDS_CAJA.map((x) => [x, false])) } : withNeeds({ ...m, [k]: on });
export type PlanChoice = { plan: PlanId; mode: SiteMode; modules: Modules; /** Branches besides the first one (Multi). */ extraBranches: number };
/** Modules that can be sold with this choice today. */
export const sellable = (c: PlanChoice, pr: Pricing = DEFAULT_PRICING): Modules =>
  withNeeds(Object.fromEntries(MODULE_KEYS.map((k) => [k, !!c.modules[k] && !pr.modules[k].soon && pr.modules[k].plans.includes(c.plan)])) as Modules);
export type PlanQuote = { yearly: number; monthly: number; arSetup: number; /** First payment: the year, the first month and the 3D setup. */ today: number; saving: number; lines: { label: string; amount: number; per: "año" | "mes" | "único" }[] };
export function planQuote(choice: PlanChoice, pr: Pricing = DEFAULT_PRICING): PlanQuote {
  const mode = normalizeMode(choice.plan, choice.mode), p = planById(choice.plan, pr), modules = sellable(choice, pr);
  const extra = choice.plan === "multi" ? Math.max(0, Math.min(200, choice.extraBranches)) : 0;
  const yearly = annualPrice(choice.plan, mode, false, pr, extra), fee = modulesMonthly(modules, pr), monthly = monthlyAmount(choice.plan, extra, fee, pr);
  const arSetup = modules.ar ? pr.arSetup : 0, pack = packApplies(modules, pr);
  const lines: PlanQuote["lines"] = [{ label: planLabel(choice.plan, mode, pr), amount: annualPrice(choice.plan, mode, false, pr), per: "año" }];
  if (extra) lines.push({ label: `${extra} ${extra === 1 ? "sede adicional" : "sedes adicionales"}`, amount: extra * pr.extraBranch.setup, per: "año" });
  if (p.monthly) lines.push({ label: "Servidor y mantenimiento", amount: p.monthly, per: "mes" });
  if (extra) lines.push({ label: "Mensualidad de las sedes adicionales", amount: extra * pr.extraBranch.monthly, per: "mes" });
  if (pack) lines.push({ label: pr.pack.name, amount: pr.pack.price, per: "mes" });
  for (const k of MODULE_KEYS) if (modules[k] && !(pack && pr.pack.modules.includes(k))) lines.push({ label: MODULE_NAME[k], amount: pr.modules[k].price, per: "mes" });
  if (arSetup) lines.push({ label: "Preparación de tus platos en 3D", amount: arSetup, per: "único" });
  const separate = pack ? pr.pack.modules.reduce((s, k) => s + pr.modules[k].price, 0) - pr.pack.price : 0;
  return { yearly, monthly, arSetup, today: yearly + monthly + arSetup, saving: separate, lines };
}
/** Adding modules in the middle of a paid month: only the days left are charged, rounded to $100. */
export function upgradeAmount(now: Modules, wanted: Modules, days: number, pr: Pricing = DEFAULT_PRICING, arPaid = false): number {
  const diff = modulesMonthly(wanted, pr) - modulesMonthly(now, pr);
  return Math.max(0, Math.round((diff * Math.max(0, Math.min(days, 366))) / 30 / 100) * 100) + (wanted.ar && !now.ar && !arPaid ? pr.arSetup : 0);
}
