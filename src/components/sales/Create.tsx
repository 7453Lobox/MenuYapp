import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, Check, ImagePlus, Loader2, ScanText, X } from "lucide-react";
import { SocialButtons } from "@/components/admin/LoginForm";
import { Robot } from "@/components/app/Robot";
import { PasswordField } from "@/components/admin/PasswordField";
import { readPhoto } from "@/components/admin/readImage";
import { fill } from "@/i18n/sales";
import { aiTry, MAX_TRY, type ScanDish, type ScanFile } from "@/lib/ai";
import { money } from "@/lib/money";
import { appClient } from "@/lib/app-client";
import { COUNTRIES, country } from "@/lib/country";
import { createRestaurant } from "@/lib/platform.functions";
import { TEMPLATES, template, type TemplateId } from "@/templates/registry";
import { useSales } from "./context";
import { countryName } from "./LeadForm";
import { MiniMenu } from "./MiniMenu";
import { Styles } from "./Styles";
import { newDesign, resolveLook, variant } from "@/templates/design";

type Draft = { step: number; template: TemplateId; style: string; name: string; whatsapp: string; city: string; country: string; primary: string; logo: string; sample: boolean; dishes?: ScanDish[] | undefined };
const KEY = "my:app:draft", COLORS = ["#FF5A1F", "#C8201D", "#E0A100", "#0E9F5B", "#1466D8", "#7A3FD1", "#D6336C", "#161616"];
/** See the menu first; the account comes at the end, only to save it. The draft stays in this tab while signing in with Google. */
export function Create({ template: asked, style }: { template?: string | undefined; style?: string | undefined }) {
  const { t, lang, data, to } = useSales(), c = t.crear, make = useServerFn(createRestaurant);
  const chosen = variant(style), start = chosen?.tpl ?? asked, wanted = { template: template(start).id, style: chosen?.id ?? template(start).id };
  const [d, setD] = useState<Draft>({ step: start ? 2 : 1, ...wanted, name: "", whatsapp: "", city: "", country: COUNTRIES.some((x) => x.code === data.country) ? data.country : "CO", primary: "", logo: "", sample: true });
  const [me, setMe] = useState<{ name: string } | null>(null), [person, setPerson] = useState({ name: "", email: "", password: "" }), [site, setSite] = useState(""), [robot, setRobot] = useState(""), [round, setRound] = useState(0);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), title = useRef<HTMLHeadingElement>(null), first = useRef(true);
  const set = (p: Partial<Draft>) => { setError(""); setD((x) => ({ ...x, ...p })); };
  useEffect(() => {
    try { const v = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Draft | null; if (v?.name !== undefined) setD({ ...v, style: variant(v.style)?.id ?? template(v.template).id, ...(start ? wanted : {}) }); } catch { /* no draft */ }
    appClient.auth.getUser().then(({ data: u }) => setMe(u.user ? { name: u.user.name || u.user.email } : null)).catch(() => undefined);
  }, [start, style]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    try { sessionStorage.setItem(KEY, JSON.stringify(d)); } catch { /* full or private */ }
  }, [d]);
  const go = (step: number) => { set({ step }); window.scrollTo({ top: 0, behavior: "instant" }); setTimeout(() => title.current?.focus(), 30); };
  const k = country(d.country), tpl = template(d.template), vars = resolveLook(d.template, newDesign(d.style)).t.vars;
  const okPhone = (() => { const x = d.whatsapp.replace(/\D/g, ""); return k.phone.test(x) || (x.startsWith(k.dial) && k.phone.test(x.slice(k.dial.length))); })();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const { slug } = await make({ data: { restaurant: { name: d.name, country: d.country, lang, template: d.template, style: d.style, whatsapp: d.whatsapp, city: d.city, sample: d.sample && !d.dishes?.length, ...(d.primary ? { primary: d.primary } : {}), ...(d.logo ? { logo: d.logo } : {}) }, account: me ? null : person, ...(d.dishes?.length ? { dishes: d.dishes } : {}), site, robot } });
      try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
      window.location.href = `/panel/${slug}`;
    } catch (x) { setError(x instanceof Error ? x.message : "Error"); setBusy(false); setRound((n) => n + 1); }
  };
  const steps = [c.s1, c.s2, c.s3];
  return (
    <section className="cr"><div className="sl-wrap">
      <ol className="cr-steps">{steps.map((s, i) => <li key={s} className={d.step === i + 1 ? "on" : d.step > i + 1 ? "ok" : ""} aria-current={d.step === i + 1 ? "step" : undefined}><button type="button" disabled={d.step <= i + 1} onClick={() => go(i + 1)}><b>{d.step > i + 1 ? <Check size={15} strokeWidth={3} /> : i + 1}</b>{s}</button></li>)}</ol>
      {d.step === 1 && <>
        <h1 ref={title} tabIndex={-1}>{c.s1}</h1>
        <div className="cr-tpls" role="radiogroup" aria-label={c.s1}>{TEMPLATES.map((x) => <button key={x.id} type="button" role="radio" aria-checked={d.template === x.id} className={d.template === x.id ? "on" : ""} onClick={() => { set({ template: x.id, style: x.id }); go(2); }}><MiniMenu t={x} currency={k.currency} /><b>{x.name}</b><small>{t.tpl.items[x.id]}</small></button>)}</div>
      </>}
      {d.step > 1 && <div className="cr-two"><div>
        {d.step === 2 ? <form onSubmit={(e) => { e.preventDefault(); if (!okPhone) { setError(`${c.wa}: ${k.phoneHint}`); return; } go(3); }}>
          <h1 ref={title} tabIndex={-1}>{c.s2}</h1>
          <label>{c.name}<input className="adm-field" required minLength={2} maxLength={60} autoComplete="organization" value={d.name} onChange={(e) => set({ name: e.target.value })} /></label>
          <div className="cr-pair"><label>{c.country}<select className="adm-field" value={d.country} onChange={(e) => set({ country: e.target.value, dishes: undefined })}>{COUNTRIES.map((x) => <option key={x.code} value={x.code}>{countryName(x.code, lang)} · {x.currency}</option>)}</select></label>
            <label>{c.city}<input className="adm-field" maxLength={60} autoComplete="address-level2" value={d.city} onChange={(e) => set({ city: e.target.value })} /></label></div>
          <label>{c.wa}<span className="cr-tel"><i>+{k.dial}</i><input className="adm-field" type="tel" inputMode="tel" required maxLength={24} autoComplete="tel-national" placeholder={k.phoneHint} value={d.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} /></span></label>
          <fieldset><legend>{c.color}</legend><div className="cr-colors"><button type="button" className={d.primary ? "" : "on"} aria-pressed={!d.primary} aria-label={tpl.name} style={{ background: vars.primary }} onClick={() => set({ primary: "" })} />{COLORS.filter((x) => x !== vars.primary).map((x) => <button key={x} type="button" className={d.primary === x ? "on" : ""} aria-pressed={d.primary === x} aria-label={x} style={{ background: x }} onClick={() => set({ primary: x })} />)}<input type="color" aria-label={c.color} value={d.primary || vars.primary} onChange={(e) => set({ primary: e.target.value })} /></div></fieldset>
          <fieldset><legend>{c.logo}</legend><div className="cr-logo">{d.logo && <><img src={d.logo} alt="" /><button type="button" className="icon-btn" aria-label={t.nav.close} onClick={() => set({ logo: "" })}><X size={17} /></button></>}<label className="btn-ghost sm"><ImagePlus size={17} /> {c.addLogo}<input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) readPhoto(f, 400).then((logo) => set({ logo })).catch((x: unknown) => setError(x instanceof Error ? x.message : "Error")); }} /></label></div></fieldset>
          {data.ai && <Scan country={d.country} currency={k.currency} dishes={d.dishes} onDishes={(dishes) => set({ dishes })} />}
          {!d.dishes?.length && <label className="cr-check"><input type="checkbox" checked={d.sample} onChange={(e) => set({ sample: e.target.checked })} /><span>{c.sample}<small>{c.sampleHelp}</small></span></label>}
          {error && <p className="sl-err" role="alert">{error}</p>}
          <div className="cr-end"><button type="button" className="btn-ghost" onClick={() => go(1)}><ArrowLeft size={17} /> {c.back}</button><button className="btn-fire">{c.next} <ArrowRight size={17} /></button></div>
        </form> : <form onSubmit={submit}>
          <h1 ref={title} tabIndex={-1}>{me ? c.s3 : c.account}</h1><p className="muted">{c.trial}</p>
          {me ? <p className="cr-me"><Check size={18} /> {fill(c.signed, { x: me.name })}</p> : <>
            <SocialButtons next={to("/crear")} />
            <label>{c.yourName}<input className="adm-field" required minLength={2} maxLength={60} autoComplete="name" value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} /></label>
            <label>{c.email}<input className="adm-field" type="email" required maxLength={255} autoComplete="email" value={person.email} onChange={(e) => setPerson({ ...person, email: e.target.value })} /></label>
            <label>{c.pass}<PasswordField value={person.password} onChange={(password) => setPerson({ ...person, password })} placeholder={c.pass} autoComplete="new-password" /><small>{c.passHelp}</small></label>
            <p className="muted">{c.have} <a className="underline" href="/ingresar">{c.enter}</a></p></>}
          <input className="sl-hp" tabIndex={-1} autoComplete="off" aria-hidden value={site} onChange={(e) => setSite(e.target.value)} />
          {!me && <Robot onToken={setRobot} round={round} lang={lang} blocked={c.robot} />}
          {error && <p className="sl-err" role="alert">{error}</p>}
          <div className="cr-end"><button type="button" className="btn-ghost" disabled={busy} onClick={() => go(2)}><ArrowLeft size={17} /> {c.back}</button><button className="btn-fire" disabled={busy}>{busy ? c.making : c.make}</button></div>
          <small className="muted">{c.terms.split(/(\{t\}|\{p\})/).map((x, i) => (x === "{t}" ? <a key={i} className="underline" href={to("/terminos")} target="_blank" rel="noopener">{t.foot.terms}</a> : x === "{p}" ? <a key={i} className="underline" href={to("/privacidad")} target="_blank" rel="noopener">{t.foot.privacy}</a> : x))}</small>
        </form>}
      </div>
        <aside><p>{c.preview}</p><div className="sl-phone"><MiniMenu t={tpl} style={d.style} name={d.name || c.your} primary={d.primary || undefined} logo={d.logo || undefined} currency={k.currency} tall /></div><p className="cr-more">{t.tpl.styles}</p><Styles tpl={d.template} now={d.style} onPick={(s) => set({ style: s })} /></aside>
      </div>}
      <p className="cr-help"><a className="sl-link" href={to("/llave-en-mano")}>{c.help} <ArrowRight size={16} /></a></p>
    </div></section>
  );
}

const base64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] ?? ""); r.onerror = () => no(new Error("File")); r.readAsDataURL(f); });
/** Reads a photo or PDF of the current menu before there is an account. The person can go on filling the form meanwhile. */
function Scan({ country: code, currency, dishes, onDishes }: { country: string; currency: Parameters<typeof money>[1]; dishes: ScanDish[] | undefined; onDishes: (d: ScanDish[] | undefined) => void }) {
  const { t, lang } = useSales(), c = t.crear, call = useServerFn(aiTry), run = useRef(0), [busy, setBusy] = useState(false), [error, setError] = useState("");
  // Another country means another currency: what was being read no longer applies.
  useEffect(() => { run.current++; setBusy(false); return () => { run.current++; }; }, [code]);
  const read = async (list: File[]) => {
    const mine = ++run.current; setBusy(true); setError("");
    try {
      const files: ScanFile[] = [];
      for (const f of list.slice(0, MAX_TRY)) {
        if (f.type === "application/pdf") { if (f.size > 5 * 1024 * 1024) throw new Error("PDF: 5 MB"); files.push({ type: "application/pdf", data: await base64(f) }); continue; }
        const [head, body] = (await readPhoto(f, 2000)).split(",") as [string, string];
        files.push({ type: head.includes("webp") ? "image/webp" : "image/jpeg", data: body });
      }
      const r = await call({ data: { action: "scan", country: code, lang, files } });
      for (let n = 0; "id" in r && r.id && n < 180; n++) {
        await new Promise((ok) => setTimeout(ok, 2000));
        if (mine !== run.current) return;
        const s = await call({ data: { action: "job", id: r.id } });
        if (!("job" in s) || !s.job || s.job.state === "failed") throw new Error((lang === "es" && "job" in s && s.job?.error) || c.scanFail);
        if (s.job.state === "done") { if (mine === run.current) { onDishes(s.job.dishes ?? undefined); setBusy(false); } return; }
      }
      throw new Error(c.scanFail);
    } catch (e) { if (mine === run.current) { setError(lang === "es" && e instanceof Error ? e.message : c.scanFail); setBusy(false); } }
  };
  return <fieldset className="cr-scan"><legend>{c.scan}</legend>
    {busy ? <p role="status"><Loader2 size={20} className="animate-spin" /> {c.scanning}</p> : dishes?.length ? <>
      <div className="cr-found"><b><Check size={18} strokeWidth={3} /> {fill(c.scanFound, { n: dishes.length })}</b><button type="button" className="sl-link" onClick={() => onDishes(undefined)}>{c.scanNo}</button></div>
      <ul tabIndex={0} aria-label={c.scan}>{dishes.map((x, i) => { const p = x.sizes.length ? Math.min(...x.sizes.map((s) => s.price)) : x.price; return <li key={i}><span>{x.name}</span><b>{p ? money(p, currency) : "—"}</b></li>; })}</ul><small>{c.scanCheck}</small></>
      : <label className="ai-drop"><ScanText size={26} /><b>{c.scanPick}</b><small>{c.scanHelp}</small><input type="file" multiple className="sr-only" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ""; if (list.length) void read(list); }} /></label>}
    {error && <p className="sl-err" role="alert">{error}</p>}
  </fieldset>;
}
