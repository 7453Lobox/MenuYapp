/**
 * Design of a menu: a style (each of the ten categories has several) plus what the restaurant changed on top of it.
 * An empty value means "as the style brings it". Pure, shared by the page, the editor, the server and the tests.
 */
import { lum, onColor, ratio, template, templateCss, TEMPLATES, type HeroLayout, type ListLayout, type Template, type TemplateId, type Vars } from "./registry";

export const LISTS: Record<ListLayout, string> = { rows: "Filas", grid: "Tarjetas", duo: "Dos por fila", mosaic: "Mosaico", poster: "Foto grande", zigzag: "Foto y texto", vitrine: "Vitrina", medal: "Foto redonda", reel: "Carrusel", columns: "Columnas", dots: "Carta clásica", index: "Numerada", bold: "Letras gigantes" };
export const CATS = { banner: "Foto con botón", title: "Título centrado", number: "Número grande", band: "Franja de color", photo: "Foto ancha", tag: "Etiqueta" } as const;
export const HEADS = { center: "Centrado", cover: "Foto de fondo", band: "Franja de color", side: "A un lado", giant: "Nombre gigante", frame: "Con marco" } as const;
export const DECOS = { points: "Puntos", none: "Liso", lines: "Renglones", checks: "Mantel", rays: "Rayos", waves: "Ondas", grid: "Cuadrícula", stripes: "Toldo", tiles: "Azulejo" } as const;
export const SHAPES = { soft: "Suave", square: "Recta", round: "Redonda", arch: "Arco", leaf: "Hoja" } as const;
export const BTNS = { pill: "Redondos", soft: "Suaves", square: "Rectos" } as const;
export const LOGOS = { none: "Sin logo", natural: "Como es", round: "Círculo", square: "Cuadro" } as const;
export const MODES = { light: "Claro", dark: "Oscuro" } as const;
export type Cats = keyof typeof CATS; export type Head = keyof typeof HEADS; export type Deco = keyof typeof DECOS;
export type Shape = keyof typeof SHAPES; export type Btn = keyof typeof BTNS; export type Logo = keyof typeof LOGOS; export type Mode = keyof typeof MODES;

/** What the customer sees in the menu. */
export const SHOWS = {
  search: ["Buscador", "Para encontrar un plato escribiendo."],
  index: ["Barra de categorías", "Se queda arriba al bajar."],
  sort: ["Ordenar por precio", "El cliente elige de menor a mayor o al revés."],
  photos: ["Fotos de los platos", "Apágalas para una carta solo de texto."],
  desc: ["Descripciones", "El texto debajo de cada plato."],
  tags: ["Etiquetas", "«La favorita», «Para compartir»…"],
  add: ["Botón +", "El círculo para agregar cada plato."],
  facts: ["Horario, dirección y teléfono", "Debajo del nombre."],
} as const;
/** Help to sell more. All of it uses real data of the restaurant. */
export const HELPS = {
  best: ["Platos estrella arriba", "Un carrusel con los platos estrella del restaurante, o los primeros con foto."],
  wa: ["Botón de WhatsApp", "Flota abajo para resolver dudas."],
  closing: ["Aviso de cierre", "«Cerramos en 40 min»: aparece en la última hora."],
} as const;
export type Toggle = keyof typeof SHOWS | keyof typeof HELPS;
export const TOGGLES = [...Object.keys(SHOWS), ...Object.keys(HELPS)] as Toggle[];

type Font = { name: string; head: string; body: string; upper?: boolean };
export const FONTS = {
  slab: { name: "Roboto Slab", head: "Roboto Slab", body: "Onest" }, jost: { name: "Jost", head: "Jost", body: "Jost" }, playfair: { name: "Playfair", head: "Playfair Display", body: "Onest" },
  anton: { name: "Anton", head: "Anton", body: "Onest", upper: true }, nunito: { name: "Nunito", head: "Nunito", body: "Nunito" }, bodoni: { name: "Bodoni", head: "Bodoni Moda", body: "Onest" },
  barlow: { name: "Barlow", head: "Barlow Condensed", body: "Onest" }, oswald: { name: "Oswald", head: "Oswald", body: "Onest" }, outfit: { name: "Outfit", head: "Outfit", body: "Outfit" },
  cormorant: { name: "Cormorant", head: "Cormorant Garamond", body: "Onest" }, sora: { name: "Sora", head: "Sora", body: "Onest" }, fraunces: { name: "Fraunces", head: "Fraunces", body: "Onest" },
  bricolage: { name: "Bricolage", head: "Bricolage Grotesque", body: "Onest" }, space: { name: "Space", head: "Space Grotesk", body: "Space Grotesk" }, rubik: { name: "Rubik", head: "Rubik", body: "Rubik" },
  montserrat: { name: "Montserrat", head: "Montserrat", body: "Montserrat" }, lora: { name: "Lora", head: "Lora", body: "Onest" }, archivo: { name: "Archivo", head: "Archivo", body: "Archivo" },
  bebas: { name: "Bebas", head: "Bebas Neue", body: "Onest", upper: true }, abril: { name: "Abril", head: "Abril Fatface", body: "Lora" }, dmserif: { name: "DM Serif", head: "DM Serif Display", body: "Onest" },
  caveat: { name: "Manuscrita", head: "Caveat", body: "Onest" }, pacifico: { name: "Pacífico", head: "Pacifico", body: "Nunito" },
} satisfies Record<string, Font> as Record<string, Font>;

type Pal = [bg: string, fg: string, primary: string, accent: string];
export const PALETTES: { id: string; name: string; c: Pal }[] = [
  { id: "crema", name: "Crema y teja", c: ["#FBF4E8", "#33201A", "#B5432A", "#8A6A2F"] }, { id: "blanco", name: "Blanco y negro", c: ["#FFFFFF", "#141414", "#141414", "#6B6B68"] },
  { id: "carbon", name: "Carbón y naranja", c: ["#121211", "#F6F1E9", "#FF6A24", "#FFB65C"] }, { id: "oliva", name: "Oliva", c: ["#F3F3E6", "#262B1A", "#566B1F", "#A6602A"] },
  { id: "mar", name: "Mar", c: ["#EEF6F8", "#0F2F3B", "#0D6E8C", "#C8642B"] }, { id: "noche", name: "Noche y oro", c: ["#0F1624", "#F2EDE2", "#D9B25F", "#8FB0D4"] },
  { id: "tomate", name: "Tomate", c: ["#B5261C", "#FFF6EA", "#FFD166", "#FFE5AE"] }, { id: "mostaza", name: "Mostaza", c: ["#F7BE2C", "#1C1408", "#1C1408", "#9C2418"] },
  { id: "bosque", name: "Bosque", c: ["#11281F", "#F0F3E6", "#A9D65C", "#EFC15A"] }, { id: "durazno", name: "Durazno", c: ["#FFEDE0", "#3B1E1A", "#CC4A2E", "#A8662A"] },
  { id: "vino", name: "Vino", c: ["#330D19", "#FBEDE6", "#EDB45C", "#F2CE97"] }, { id: "menta", name: "Menta", c: ["#E6F3EC", "#143527", "#17734E", "#C25A35"] },
];

export type Variant = { id: string; tpl: TemplateId; name: string; tagline: string; pal?: Pal; font?: string; list?: ListLayout; cats?: Cats; head?: Head; deco?: Deco; shape?: Shape; btn?: Btn; hero?: HeroLayout; radius?: number };
type Row = [id: string, name: string, tagline: string, bg: string, fg: string, primary: string, accent: string, font: string, list: ListLayout, cats: Cats, head: Head, deco: Deco, shape: Shape, btn: Btn, hero: HeroLayout];
const R: Record<Btn, number> = { pill: 22, soft: 12, square: 2 };
const STYLES: Record<TemplateId, Row[]> = {
  brasa: [
    ["carbon", "Carbón", "Foto grande y letras altas", "#0F0F10", "#F4F1EC", "#FF7A1A", "#FFC24B", "bebas", "poster", "number", "giant", "none", "square", "square", "cover"],
    ["parrillero", "Parrillero", "Carta de asadero, solo texto", "#F4E9D8", "#2A1A10", "#A83C16", "#7E5122", "slab", "dots", "title", "frame", "lines", "soft", "soft", "split"],
    ["diner", "Diner", "Hamburguesería de los 50", "#FFF4E3", "#1E2440", "#CF2229", "#1F4E9E", "abril", "duo", "band", "band", "stripes", "soft", "pill", "plate"],
    ["ahumado", "Ahumado", "Foto al lado del texto", "#1C1F1B", "#EFE9DA", "#D0AA54", "#9DB478", "oswald", "zigzag", "photo", "cover", "none", "soft", "soft", "cover"],
    ["mostaza", "Mostaza", "Amarilla y con fuerza", "#F8B81C", "#1B1206", "#1B1206", "#8E1D15", "anton", "mosaic", "tag", "giant", "rays", "square", "square", "stack"],
  ],
  minimal: [
    ["tinta", "Tinta", "Blanco, negro y números", "#FFFFFF", "#111111", "#111111", "#B51C18", "jost", "index", "number", "side", "none", "square", "square", "type"],
    ["bambu", "Bambú", "Natural, con arcos", "#F1F2EA", "#23301F", "#456435", "#8F5F2B", "fraunces", "zigzag", "title", "center", "lines", "arch", "pill", "split"],
    ["nori", "Nori", "Oscura, para sushi", "#101714", "#EEF3EE", "#EE634B", "#8CC4A6", "space", "medal", "title", "side", "grid", "round", "soft", "cover"],
    ["arroz", "Papel de arroz", "Fina, solo texto", "#F7F3EC", "#2B2622", "#8E3427", "#6E5E49", "cormorant", "dots", "title", "frame", "none", "soft", "square", "type"],
    ["niebla", "Niebla", "Fría y ordenada", "#E9EDF1", "#1B2530", "#2B5783", "#4F6072", "outfit", "duo", "tag", "center", "none", "soft", "soft", "stack"],
  ],
  bistro: [
    ["pizarra", "Pizarra", "Tiza sobre verde oscuro", "#1F2A28", "#F4F1E6", "#E9C46A", "#F09A72", "caveat", "dots", "title", "frame", "none", "soft", "soft", "cover"],
    ["provenza", "Provenza", "Campo y hierbas", "#EEF2EA", "#2C3A2E", "#4F6C31", "#8A6420", "lora", "columns", "band", "cover", "lines", "arch", "pill", "split"],
    ["borgona", "Borgoña", "Vino tinto y dorado", "#3A0E1B", "#FBEDE4", "#E8B25A", "#F3CF95", "playfair", "vitrine", "photo", "cover", "none", "soft", "soft", "cover"],
    ["gaceta", "La Gaceta", "Como un periódico", "#FAF8F2", "#151515", "#151515", "#A3231A", "abril", "index", "title", "giant", "lines", "square", "square", "type"],
    ["azulejo", "Azulejo", "Azul de patio", "#F5FAFC", "#123047", "#1A5E8A", "#9A5E14", "dmserif", "medal", "title", "band", "tiles", "round", "pill", "plate"],
  ],
  street: [
    ["neon", "Neón", "De noche, con luces", "#0C0B12", "#FFFFFF", "#19E3B1", "#FF6FB5", "rubik", "poster", "tag", "giant", "grid", "soft", "soft", "cover"],
    ["kiosco", "Kiosco", "Toldo de colores", "#FFE34D", "#17130A", "#C81E14", "#1A48A8", "anton", "grid", "band", "band", "stripes", "square", "square", "split"],
    ["mural", "Mural", "Mosaico de pared", "#FFFFFF", "#111111", "#FF5A1F", "#0B7F48", "bricolage", "mosaic", "number", "giant", "points", "leaf", "pill", "stack"],
    ["carrito", "Carrito", "Roja de principio a fin", "#C42A1E", "#FFFFFF", "#FFD23F", "#FFE9A8", "bebas", "duo", "title", "side", "rays", "soft", "pill", "plate"],
    ["farola", "Farola", "Para pasar con el dedo", "#1B1F33", "#F5F3EC", "#FFB020", "#FF9080", "archivo", "reel", "title", "cover", "none", "soft", "soft", "cover"],
  ],
  cafe: [
    ["vapor", "Vapor", "Café oscuro y foto redonda", "#2A1B14", "#F8ECDD", "#E0A25A", "#DDA27E", "fraunces", "medal", "title", "center", "waves", "round", "pill", "stack"],
    ["menta", "Menta", "Fresca y de dos en dos", "#E4F1EA", "#173A2D", "#1B6F4E", "#A84A28", "nunito", "duo", "tag", "center", "points", "soft", "pill", "plate"],
    ["libreta", "Libreta", "Escrita a mano", "#FFFDF6", "#25324A", "#BB3E29", "#2F6494", "caveat", "dots", "tag", "frame", "lines", "soft", "soft", "type"],
    ["tostado", "Tostado", "Foto y texto, con calma", "#E9D5BC", "#3A2114", "#7A3B1D", "#7F4218", "dmserif", "zigzag", "photo", "cover", "none", "arch", "soft", "split"],
    ["vitrina-rosa", "Vitrina rosa", "Repostería y dulces", "#FCE9EA", "#4A1F2B", "#B8325A", "#824226", "pacifico", "grid", "title", "band", "waves", "round", "pill", "plate"],
  ],
  nocturno: [
    ["terciopelo", "Terciopelo", "Rojo profundo", "#240A14", "#FBE9E4", "#FF7566", "#E8B25A", "bodoni", "zigzag", "photo", "cover", "none", "soft", "square", "cover"],
    ["club", "Club de jazz", "Carta de coctelería", "#10182B", "#F1EEE3", "#D9A441", "#86B4E0", "abril", "dots", "title", "frame", "rays", "soft", "square", "split"],
    ["hielo", "Hielo", "Limpia y brillante", "#0B1B1E", "#E9F7F5", "#3CC8B4", "#9AD8CF", "montserrat", "duo", "tag", "center", "none", "soft", "soft", "stack"],
    ["barril", "Barril", "Cervecería", "#1E1710", "#FBF0DC", "#F2B01E", "#E39355", "oswald", "index", "number", "giant", "none", "square", "square", "cover"],
    ["terraza", "Terraza", "Atardecer, tonos claros", "#FFF1E6", "#33202A", "#C4401F", "#925A0A", "fraunces", "reel", "title", "cover", "none", "arch", "pill", "split"],
  ],
  mercado: [
    ["cesta", "Cesta", "Rústica, de cuadros", "#F6EFDF", "#2D2A1E", "#56671C", "#A24612", "slab", "duo", "tag", "side", "checks", "soft", "soft", "stack"],
    ["puesto", "Puesto", "Toldo verde", "#FFFFFF", "#16261C", "#0C6E41", "#A9550A", "archivo", "grid", "band", "band", "stripes", "soft", "soft", "split"],
    ["conserva", "Conserva", "Etiqueta de lata", "#FBE3C8", "#1F2E4A", "#B72E22", "#1F4E79", "abril", "index", "title", "frame", "none", "square", "square", "plate"],
    ["huerta", "Huerta", "Verde oscuro", "#1C2E22", "#F2F0E2", "#E9B44C", "#A9CC8A", "lora", "zigzag", "photo", "cover", "none", "leaf", "pill", "cover"],
    ["hogaza", "Hogaza", "Panadería cálida", "#FFF8EC", "#3B2415", "#9A5212", "#7B3F00", "bricolage", "mosaic", "title", "center", "points", "soft", "pill", "stack"],
  ],
  pizzeria: [
    ["mantel", "Mantel", "Cuadros rojos y foto redonda", "#FFFDF8", "#26140F", "#C3201A", "#2F6B45", "dmserif", "medal", "band", "frame", "checks", "round", "pill", "plate"],
    ["puerto", "Puerto", "Azul con foto grande", "#12324A", "#FFF6E6", "#F2B33D", "#F59A84", "oswald", "poster", "title", "cover", "none", "soft", "soft", "cover"],
    ["trattoria", "Trattoria", "Carta de siempre", "#F2E6D0", "#3A2318", "#2A6140", "#A3221B", "playfair", "dots", "title", "frame", "lines", "soft", "soft", "split"],
    ["pomodoro", "Pomodoro", "Tomate en todo", "#B9251B", "#FFF5E9", "#FFD166", "#FFE3A3", "abril", "duo", "number", "giant", "none", "soft", "pill", "stack"],
    ["horno", "Horno negro", "Fuego sobre negro", "#161311", "#F7EDE0", "#FF6A3C", "#9CC98A", "bebas", "zigzag", "photo", "cover", "none", "square", "square", "cover"],
  ],
  saludable: [
    ["citrico", "Cítrico", "Amarilla y alegre", "#FFF6C9", "#23320F", "#37701A", "#A5570A", "rubik", "duo", "tag", "giant", "points", "soft", "pill", "stack"],
    ["brote", "Brote", "Blanca y ligera", "#FFFFFF", "#1B2F22", "#22784A", "#86610A", "montserrat", "medal", "title", "center", "none", "round", "pill", "plate"],
    ["selva", "Selva", "Verde profundo", "#0F2A20", "#EFF7EE", "#B7E04B", "#F2C14E", "bricolage", "poster", "number", "cover", "none", "leaf", "pill", "cover"],
    ["agua", "Agua fresca", "Para pasar con el dedo", "#E3F4F6", "#10343B", "#0B6B79", "#B1482A", "outfit", "reel", "band", "band", "waves", "soft", "pill", "stack"],
    ["granola", "Granola", "Tierra y arcos", "#F3EADB", "#3B2E1F", "#7D4F18", "#46702F", "fraunces", "zigzag", "title", "side", "none", "arch", "soft", "split"],
  ],
  gourmet: [
    ["marfil", "Marfil", "Clara, solo texto", "#FAF7F1", "#1E1B16", "#1E1B16", "#80622A", "cormorant", "dots", "title", "frame", "none", "square", "square", "type"],
    ["marino", "Azul marino", "Numerada, como un relato", "#0C1524", "#EFEAE0", "#C9A75C", "#8FB0D6", "playfair", "index", "number", "center", "none", "square", "square", "cover"],
    ["museo", "Museo", "Cada plato, una obra", "#FFFFFF", "#141414", "#141414", "#9C3D29", "jost", "zigzag", "title", "giant", "none", "square", "square", "type"],
    ["esmeralda", "Esmeralda", "Joya y arcos", "#0B2A24", "#F2EDE0", "#D6B25E", "#8CCDB1", "bodoni", "vitrine", "photo", "cover", "none", "arch", "soft", "split"],
    ["piedra", "Piedra", "Gris cálido", "#D9D4CB", "#23211E", "#3A3530", "#66391B", "lora", "medal", "title", "side", "none", "round", "soft", "stack"],
  ],
};
export const VARIANTS: Variant[] = TEMPLATES.flatMap((t) => [
  { id: t.id, tpl: t.id, name: `${t.name} original`, tagline: t.tagline },
  ...STYLES[t.id].map(([id, name, tagline, bg, fg, primary, accent, font, list, cats, head, deco, shape, btn, hero]): Variant => ({ id: `${t.id}-${id}`, tpl: t.id, name, tagline, pal: [bg, fg, primary, accent], font, list, cats, head, deco, shape, btn, hero, radius: R[btn] })),
]);
const BY_ID = new Map(VARIANTS.map((v) => [v.id, v]));
export const variant = (id: unknown): Variant | undefined => (typeof id === "string" ? BY_ID.get(id) : undefined);
export const variantsOf = (tpl: string) => VARIANTS.filter((v) => v.tpl === tpl);

export type Design = {
  v: string; mode: Mode | ""; pal: string; bg: string; fg: string; title: string; primary: string; accent: string; own: boolean;
  font: string; list: ListLayout | ""; cats: Cats | ""; head: Head | ""; deco: Deco | ""; shape: Shape | ""; btn: Btn | ""; logo: Logo | ""; open: "one" | "all" | ""; show: Partial<Record<Toggle, boolean>>;
};
export const newDesign = (v: string): Design => ({ v, mode: "", pal: "", bg: "", fg: "", title: "", primary: "", accent: "", own: true, font: "", list: "", cats: "", head: "", deco: "", shape: "", btn: "", logo: "", open: "", show: {} });
const HEX = /^#[0-9a-f]{6}$/i;
/** Anything unknown falls back to the style, so nothing invalid ever reaches the stylesheet. `null` when there is no design. */
export function normalizeDesign(x: unknown): Design | null {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>, v = variant(o["v"]);
  if (!v) return null;
  const hex = (k: string) => (typeof o[k] === "string" && HEX.test(o[k]) ? o[k].toUpperCase() : ""), one = <T extends string>(k: string, ok: object) => (typeof o[k] === "string" && Object.hasOwn(ok, o[k]) ? (o[k] as T) : "") as T | "";
  const show = (o["show"] && typeof o["show"] === "object" ? o["show"] : {}) as Record<string, unknown>;
  return {
    v: v.id, mode: one<Mode>("mode", MODES), pal: PALETTES.some((p) => p.id === o["pal"]) ? (o["pal"] as string) : "", bg: hex("bg"), fg: hex("fg"), title: hex("title"), primary: hex("primary"), accent: hex("accent"), own: o["own"] !== false,
    font: one<string>("font", FONTS), list: one<ListLayout>("list", LISTS), cats: one<Cats>("cats", CATS), head: one<Head>("head", HEADS), deco: one<Deco>("deco", DECOS), shape: one<Shape>("shape", SHAPES), btn: one<Btn>("btn", BTNS), logo: one<Logo>("logo", LOGOS),
    open: o["open"] === "one" || o["open"] === "all" ? o["open"] : "", show: Object.fromEntries(TOGGLES.flatMap((k) => (typeof show[k] === "boolean" ? [[k, show[k]]] : []))),
  };
}

/* ---------- colours ---------- */
export function mixHex(a: string, b: string, k: number): string {
  const c = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(c(a, i) * (1 - k) + c(b, i) * k).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}
const isDark = (h: string) => lum(h) < 0.2;
/** Moves a colour towards white or black until it can be read on every one of these backgrounds. */
export function readable(color: string, on: string[], min = 4.5): string {
  const worst = (c: string) => Math.min(...on.map((b) => ratio(c, b)));
  if (worst(color) >= min) return color;
  const end = worst("#FFFFFF") > worst("#101010") ? "#FFFFFF" : "#101010";
  for (let k = 0.1; k < 1; k += 0.1) { const c = mixHex(color, end, k); if (worst(c) >= min) return c; }
  return end;
}
/** Full set of colours from the four that people choose. */
export function varsFrom([bg, fg0, primary, accent]: Pal): { vars: Vars; scheme: "light" | "dark" } {
  const dark = isDark(bg), card = dark ? mixHex(bg, "#FFFFFF", 0.06) : mixHex(bg, "#FFFFFF", 0.62), fg = readable(fg0, [bg, card]), card2 = dark ? mixHex(bg, "#FFFFFF", 0.11) : mixHex(bg, fg, 0.06);
  const ink = dark ? mixHex(bg, "#000000", 0.42) : lum(fg) < 0.1 ? fg : "#171412";
  return { scheme: dark ? "dark" : "light", vars: { bg, fg, card, card2, border: mixHex(bg, fg, 0.18), muted: readable(mixHex(fg, bg, 0.3), [bg, card, card2]), primary, accent, ink, inkFg: dark ? fg : mixHex(bg, "#FFFFFF", 0.4) } };
}

export type Look = { design: Design | null; v: Variant; t: Template; plain: boolean; title: string; accentText: string; list: ListLayout; cats: Cats; head: Head; deco: Deco; shape: Shape; btn: Btn; logo: Logo; all: boolean; show: Record<Toggle, boolean> };
type Own = { primary?: string; accent?: string };
/** Everything the page needs to draw itself. Without a design it is exactly the template of always. */
export function resolveLook(tpl: string, raw: unknown = null, brand: Own = {}): Look {
  const d = normalizeDesign(raw), v = variant(d?.v) ?? variant(template(tpl).id)!, base = template(v.tpl);
  const plain = !d || JSON.stringify({ ...d, show: {} }) === JSON.stringify(newDesign(base.id));
  const pal = PALETTES.find((p) => p.id === d?.pal)?.c ?? v.pal, own = !d || d.own;
  let vars = base.vars, scheme = base.scheme;
  if (pal || d?.bg || d?.fg || d?.mode) {
    let [bg, fg, primary, accent]: Pal = pal ?? [base.vars.bg, base.vars.fg, base.vars.primary, base.vars.accent];
    if (d?.bg) bg = d.bg;
    if (d?.fg) fg = d.fg;
    if (d?.mode && (d.mode === "dark") !== isDark(bg)) { bg = d.mode === "dark" ? mixHex("#0F0F0F", primary, 0.07) : mixHex("#FFFFFF", primary, 0.05); fg = d.mode === "dark" ? "#F6F2EA" : "#1A1714"; }
    ({ vars, scheme } = varsFrom([bg, fg, primary, accent]));
  }
  let primary = d?.primary || (own && !d?.pal && brand.primary) || vars.primary;
  // A brand colour equal to the background would hide the buttons.
  if (d && ratio(primary, vars.bg) < 1.7) primary = ratio(vars.primary, vars.bg) >= 1.7 ? vars.primary : vars.fg;
  const accent = d?.accent || (own && !d?.pal && brand.accent) || vars.accent, f = FONTS[d?.font || v.font || ""];
  const btn = d?.btn || v.btn || "pill", t: Template = { ...base, vars: { ...vars, primary, accent }, scheme, ...(f ? { head: f.head, body: f.body, upper: !!f.upper } : {}), hero: v.hero ?? base.hero, list: d?.list || v.list || base.list, radius: d?.btn ? R[d.btn] : v.radius ?? base.radius };
  const cats = d?.cats || v.cats || "banner";
  const show = Object.fromEntries(TOGGLES.map((k) => [k, d?.show[k] ?? (k in SHOWS && k !== "sort")])) as Record<Toggle, boolean>;
  return { design: d, v, t, plain, title: d?.title ? readable(d.title, [vars.bg], 3) : "", accentText: readable(accent, [vars.bg, vars.card]), list: t.list, cats, head: d?.head || v.head || "center", deco: d?.deco || v.deco || "points", shape: d?.shape || v.shape || "soft", btn, logo: d?.logo || (v.head ? "natural" : "none"), all: cats !== "banner" || d?.open === "all", show };
}
const BTN_R: Record<Btn, string> = { pill: "999px", soft: "14px", square: "3px" };
export function lookCss(l: Look, scope?: string): string {
  const css = templateCss(l.t, {}, scope), here = scope ?? '[data-theme="marca"]';
  if (l.plain) return css;
  const both = scope ? here : ":root", solid = l.t.vars.primary;
  return `${css}${both}{--btn-r:${BTN_R[l.btn]};--on-band:${onColor(solid)}}${here}{--amber:${l.accentText};--link:${readable(solid, [l.t.vars.bg, l.t.vars.card])};${l.title ? `--title:${l.title};` : ""}}`;
}
/** The restaurant's colours for its own panel. Letters and shapes stay those of the panel, so everything can be read. */
export function panelCss(l: Look): string {
  const v = l.t.vars, on = [v.bg, v.card, v.card2], dark = isDark(v.bg), primary = ratio(v.primary, v.bg) < 1.7 ? readable(v.primary, [v.bg, v.card], 3) : v.primary, text = readable(v.fg, on), say = (c: string) => readable(c, on);
  const vars: Record<string, string> = {
    background: v.bg, "page-bg": v.bg, foreground: text, card: v.card, card2: v.card2, glass: v.card, border: v.border, "muted-foreground": say(v.muted), primary, "primary-hover": mixHex(primary, dark ? "#FFFFFF" : "#000000", 0.14), "primary-foreground": onColor(primary),
    link: say(v.primary), amber: say(v.primary), gold: v.accent, up: say(dark ? "#4CD295" : "#0B7F48"), "brand-red": say(dark ? "#FF6B5E" : "#C22A1F"), green: say(dark ? "#35C684" : "#0B7F48"), ink: v.ink, "ink-fg": v.inkFg, "ink-2": mixHex(v.ink, v.inkFg, 0.08), "ink-muted": readable(mixHex(v.inkFg, v.ink, 0.3), [v.ink]),
  };
  return `html[data-theme="marca"]{color-scheme:${dark ? "dark" : "light"};${Object.entries(vars).map(([k, x]) => `--${k}:${x}`).join(";")}}`;
}
/** «Sorpréndeme»: a sensible combination, never colours nobody could read. */
export function surprise(rnd: () => number = Math.random): Design {
  const any = <T,>(x: T[]) => x[Math.floor(rnd() * x.length)]!, v = any(VARIANTS.filter((x) => x.pal)), k = <T extends string>(o: Record<T, string>) => any(Object.keys(o) as T[]);
  return { ...newDesign(v.id), own: false, pal: any(PALETTES).id, font: any(Object.keys(FONTS)), list: k(LISTS), cats: k(CATS), head: k(HEADS), deco: k(DECOS), shape: k(SHAPES), btn: k(BTNS) };
}

/* ---------- schedule ---------- */
export type Saved = { id: string; name: string; d: Design };
/** A saved design that takes over on some days and hours, or between two dates. */
export type Plan = { id: string; saved: string; on: boolean; days: number[]; from: string; to: string; start: string; end: string };
export const inPlan = (p: Plan, day: string, weekday: number, time: string): boolean => {
  if (!p.on || (p.start && day < p.start) || (p.end && day > p.end)) return false;
  // 18:00 → 02:00 crosses midnight: the small hours belong to the day before.
  if (p.from < p.to) return p.days.includes(weekday) && time >= p.from && time < p.to;
  if (p.from === p.to) return p.days.includes(weekday);
  return time >= p.from ? p.days.includes(weekday) : time < p.to && p.days.includes((weekday + 6) % 7);
};
