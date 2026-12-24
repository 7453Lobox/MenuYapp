import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Clock3, ImageUp, MapPin, MessageCircle, Palette, Globe, Scale, Store } from "lucide-react";
import { brandInfo, brandWarnings, contrast, DAY_SHORT, DEFAULT_BRAND, handle, HEX, phoneLabel, waDigits, type Brand } from "@/lib/brand";
import { brandAdmin } from "@/lib/brand.functions";
import { brandQuery, useBrand } from "@/lib/brand-context";
import { COUNTRIES, country as countryOf } from "@/lib/country";
import { LANGS, LANG_NAME } from "@/i18n/langs";
import { siteQuery, useTenant } from "@/lib/site-context";
import { template } from "@/templates/registry";
import { POS_SETTINGS_KEY } from "@/components/admin/pos/shared";

const KEYS = Object.keys(DEFAULT_BRAND) as (keyof Brand)[];
const pick = (b: Brand): Brand => Object.fromEntries(KEYS.map((k) => [k, b[k]])) as Brand;

/** Shrinks the logo to 600 px so it loads fast on phones and prints well on tickets. */
async function readLogo(file: File): Promise<string> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = src; await img.decode();
    const k = Math.min(1, 600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/png");
  } catch { throw new Error("No se pudo leer la imagen"); } finally { URL.revokeObjectURL(src); }
}

/** «Mi página»: name, logo, colors, contact and hours. Applies to the site, the panel, the QR and the tickets. */
export function BrandPanel() {
  const qc = useQueryClient(), router = useRouter();
  const call = useServerFn(brandAdmin);
  const current = pick(useBrand());
  const t = useTenant(), tpl = template(t.template);
  const place = { country: t.country, currency: t.currency, lang: t.lang };
  const [where, setWhere] = useState(place);
  const saved = JSON.stringify(current), savedWhere = JSON.stringify(place);
  const [b, setB] = useState<Brand>(current);
  /** undefined = unchanged, null = no logo, text = new image. */
  const [logo, setLogo] = useState<string | null | undefined>(undefined);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { setB(JSON.parse(saved) as Brand); setLogo(undefined); }, [saved]);
  useEffect(() => { setWhere(JSON.parse(savedWhere) as typeof place); }, [savedWhere]);
  const set = <K extends keyof Brand>(k: K, v: Brand[K]) => setB((x) => ({ ...x, [k]: v }));
  const done = async (r: Brand, msg: string) => {
    qc.setQueryData(brandQuery.queryKey, r);
    await qc.invalidateQueries({ queryKey: siteQuery.queryKey });
    qc.invalidateQueries({ queryKey: POS_SETTINGS_KEY });
    toast.success(msg);
    await router.invalidate();
  };
  const fail = (e: unknown) => { toast.error(e instanceof Error ? e.message : "No se pudo guardar"); };
  const save = useMutation({
    mutationFn: () => { const { logo: _version, ...brand } = b; return call({ data: { brand, ...where, ...(logo === undefined ? {} : { logo }) } }); },
    onSuccess: (r) => done(r, "Marca guardada"), onError: fail,
  });
  const busy = save.isPending;
  const changed = JSON.stringify(b) !== saved || logo !== undefined || JSON.stringify(where) !== savedWhere;
  const info = brandInfo(b);
  const shownLogo = logo === undefined ? b.logo : logo ?? "";
  const primary = HEX.test(b.primary) ? b.primary : tpl.vars.primary, accent = HEX.test(b.accent) ? b.accent : tpl.vars.accent;
  const onPrimary = contrast(primary, "#FFFFFF") >= contrast(primary, "#141110") ? "#FFFFFF" : "#141110";

  const onFile = async (f?: File) => {
    if (file.current) file.current.value = "";
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { toast.error("Usa una imagen PNG, JPG o WebP"); return; }
    try { setLogo(await readLogo(f)); } catch (e) { fail(e); }
  };
  const text = (k: "name" | "tagline" | "specialty" | "slogan" | "legalName" | "nit" | "email" | "notify" | "address" | "city" | "region" | "mapUrl", label: string, max: number, help?: string, placeholder?: string) => (
    <label className="sa-field"><span>{label}</span>
      <input className="adm-field" maxLength={max} placeholder={placeholder} value={b[k]} onChange={(e) => set(k, e.target.value)} />{help && <small>{help}</small>}
    </label>
  );
  const color = (k: "primary" | "accent", label: string, help: string) => (
    <div className="sa-field"><span id={`c-${k}`}>{label}</span>
      <div className="flex gap-2">
        <input type="color" className="sa-color" aria-labelledby={`c-${k}`} value={HEX.test(b[k]) ? b[k] : tpl.vars[k]} onChange={(e) => set(k, e.target.value.toUpperCase())} />
        <input className="adm-field" aria-label={`${label} en código`} maxLength={7} placeholder="De la plantilla" value={b[k]} onChange={(e) => set(k, e.target.value.toUpperCase())} />
        {b[k] && <button type="button" className="btn-ghost sm" onClick={() => set(k, "")}>Plantilla</button>}
      </div><small>{help}</small>
    </div>
  );
  const social = (k: "instagram" | "facebook" | "tiktok", label: string) => (
    <label className="sa-field"><span>{label}</span>
      <input className="adm-field" maxLength={200} placeholder="usuario o enlace" value={b[k]} onChange={(e) => set(k, e.target.value)} onBlur={() => set(k, handle(b[k]))} />
    </label>
  );

  return (
    <>
      <article className="sa-card">
        <h3><Store size={19} /> Identidad</h3>
        <p>Nombre, logo y colores del restaurante. Se usan en la web, el panel, los QR y los tickets.</p>
        <div className="sa-brand">
          <div className="grid content-start gap-3">
            {text("name", "Nombre", 40)}
            {text("slogan", "Eslogan", 60, "Es el título grande de tu página.")}
            {text("tagline", "Frase bajo el nombre", 60, "Aparece en el pie de página.")}
            {text("specialty", "Especialidad", 60, "Va en el título para Google: " + info.title)}
          </div>
          <div className="grid content-start gap-3">
            <div className="sa-field"><span>Logo</span>
              <div className="flex flex-wrap items-center gap-3">
                {shownLogo ? <img src={shownLogo} alt="Logo actual" className="sa-logo" /> : <span className="sa-logo grid place-items-center text-center text-xs text-muted-foreground">Sin logo</span>}
                <div className="flex flex-wrap gap-2">
                  <input ref={file} type="file" className="hidden" accept="image/png,image/jpeg,image/webp" aria-label="Archivo del logo" onChange={(e) => void onFile(e.target.files?.[0])} />
                  <button type="button" className="btn-ghost sm" onClick={() => file.current?.click()}><ImageUp size={15} /> Cambiar logo</button>
                  {(logo || (logo === undefined && b.logo)) && <button type="button" className="btn-ghost sm" onClick={() => setLogo(b.logo ? null : undefined)}>Quitar</button>}
                </div>
              </div>
              <small>PNG, JPG o WebP; mejor cuadrado y con fondo transparente.</small>
            </div>
            <p className="sa-label !mb-0 flex items-center gap-2"><Palette size={14} /> Colores</p>
            {color("primary", "Color principal", "Botones, enlaces y títulos.")}
            {color("accent", "Color de acento", "Detalles y textos destacados.")}
          </div>
          <div className="sa-prev" aria-label="Vista previa">
            <div className="sa-prev-top">{shownLogo && <img src={shownLogo} alt="" />}<b>{info.upper}</b></div>
            <div className="sa-prev-body">
              <small style={{ color: accent }}>{b.tagline}</small>
              <strong style={{ color: primary }}>{b.slogan}</strong>
              <span className="sa-prev-btn" style={{ background: primary, color: onPrimary }}>Ver la carta</span>
              <p>{info.hours}</p><p>{b.address}, {b.city}</p><p>{phoneLabel(waDigits(b.whatsapp, where.country))}</p>
            </div>
          </div>
        </div>
        <p className="sa-label !mb-0 flex items-center gap-2"><Scale size={14} /> Datos legales de la empresa</p>
        <p>Los de tu empresa, como aparecen en tu registro tributario. De aquí los toman las páginas legales.</p>
        <div className="sa-grid">
          {text("legalName", "Razón social", 100, "Nombre de la empresa o del dueño.", b.name)}
          {text("nit", "Identificación tributaria", 20, undefined, "900123456-7")}
          {text("email", "Correo de contacto", 120, "Para reclamos y solicitudes de datos.", "contacto@mirestaurante.com")}
          {text("notify", "Dirección de notificaciones", 140, "La de tu registro mercantil o tributario.")}
        </div>
      </article>

      <article className="sa-card">
        <h3><MapPin size={19} /> Ubicación</h3>
        <div className="sa-grid">
          {text("address", "Dirección", 80)}{text("city", "Ciudad", 40)}{text("region", "Departamento, estado o provincia", 40)}
          {text("mapUrl", "Enlace de Google Maps (opcional)", 400, "Vacío = se busca la dirección.")}
        </div>
      </article>

      <article className="sa-card">
        <h3><MessageCircle size={19} /> Contacto y redes</h3>
        <div className="sa-grid">
          <label className="sa-field"><span>WhatsApp de pedidos</span>
            <input className="adm-field" inputMode="tel" maxLength={20} value={b.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} onBlur={() => set("whatsapp", waDigits(b.whatsapp, where.country))} />
            <small>Aquí llegan los pedidos de la web. Se muestra como {phoneLabel(waDigits(b.whatsapp, where.country))}.</small>
          </label>
          {social("instagram", "Instagram")}{social("facebook", "Facebook")}{social("tiktok", "TikTok")}
        </div>
        <p className="text-xs text-muted-foreground">Las redes vacías no se muestran.</p>
      </article>

      <article className="sa-card">
        <h3><Globe size={19} /> País, moneda e idioma</h3>
        <div className="sa-grid">
          <label className="sa-field"><span>País</span><select className="adm-field" value={where.country} onChange={(e) => setWhere((x) => ({ ...x, country: e.target.value, currency: countryOf(e.target.value).currency }))}>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
          <label className="sa-field"><span>Moneda</span><select className="adm-field" value={where.currency} onChange={(e) => setWhere((x) => ({ ...x, currency: e.target.value }))}>{["COP", "MXN", "EUR", "USD", "BRL"].map((c) => <option key={c}>{c}</option>)}</select><small>Con ventas registradas ya no se puede cambiar.</small></label>
          <label className="sa-field"><span>Idioma principal de la carta</span><select className="adm-field" value={where.lang} onChange={(e) => setWhere((x) => ({ ...x, lang: e.target.value }))}>{LANGS.map((l) => <option key={l} value={l}>{LANG_NAME[l]}</option>)}</select><small>Tu cliente puede ver la página en los seis idiomas.</small></label>
        </div>
      </article>

      <article className="sa-card">
        <h3><Clock3 size={19} /> Horario</h3>
        <div className="sa-seg" role="group" aria-label="Días de atención">
          {DAY_SHORT.map((d, i) => { const on = b.days.includes(i); return <button key={d} type="button" className={on ? "on" : ""} aria-pressed={on} onClick={() => set("days", on ? b.days.filter((x) => x !== i) : [...b.days, i].sort((x, y) => x - y))}>{d}</button>; })}
        </div>
        <div className="sa-grid">
          <label className="sa-field"><span>Abre</span><input type="time" className="adm-field" value={b.open} onChange={(e) => set("open", e.target.value)} /></label>
          <label className="sa-field"><span>Cierra</span><input type="time" className="adm-field" value={b.close} onChange={(e) => set("close", e.target.value)} /></label>
        </div>
        <p className="text-sm text-muted-foreground">{b.days.length ? `Se muestra: ${info.hours}` : "Elige al menos un día."} · Es informativo: no bloquea pedidos fuera de horario.</p>
      </article>

      <div className="sa-save">
        {brandWarnings(b).map((w) => <p key={w} className="text-sm text-destructive">{w}</p>)}
        <p className="text-xs text-muted-foreground">Los textos del ticket que ya se guardaron en «Ajustes de caja» no cambian solos.</p>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-fire sm" disabled={!changed || busy || !b.days.length} onClick={() => save.mutate()}>{save.isPending ? "Guardando…" : "Guardar marca"}</button>
          {changed && <button className="btn-ghost sm" disabled={busy} onClick={() => { setB(current); setWhere(place); setLogo(undefined); }}>Descartar cambios</button>}
        </div>
      </div>
    </>
  );
}
