import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2 } from "lucide-react";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";
import { Robot } from "@/components/app/Robot";
import { COUNTRIES } from "@/lib/country";
import { sendLead } from "@/lib/platform.functions";
import { useSales } from "./context";

const KINDS = ["llave", "multi", "ar", "duda"] as const;
type Kind = (typeof KINDS)[number];
export function LeadForm({ kind: start = "llave" }: { kind?: string | undefined }) {
  const { t, lang, wa, data } = useSales(), d = t.done, send = useServerFn(sendLead);
  const [f, setF] = useState({ kind: (KINDS as readonly string[]).includes(start) ? (start as Kind) : "llave" as Kind, name: "", contact: "", restaurant: "", country: COUNTRIES.some((c) => c.code === data.country) ? data.country : "CO", message: "", site: "" });
  const [state, setState] = useState<"idle" | "busy" | "ok">("idle"), [error, setError] = useState(""), [robot, setRobot] = useState(""), [round, setRound] = useState(0);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const link = wa([`${t.foot.hello}.`, `${d.kinds[f.kind]}`, `${d.name}: ${f.name}`, f.restaurant && `${d.rest}: ${f.restaurant}`, f.message].filter(Boolean).join("\n"));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setState("busy");
    // Opened on the click itself: browsers block windows opened later.
    const w = window.open("", "_blank");
    try { await send({ data: { ...f, lang, robot } }); setState("ok"); if (w) { w.opener = null; w.location.href = link; } }
    catch (x) { w?.close(); setError(x instanceof Error ? x.message : "Error"); setState("idle"); setRound((n) => n + 1); }
  };
  if (state === "ok") return <div className="sl-form done" role="status"><CheckCircle2 size={44} /><p>{d.ok}</p><a className="btn-wa" href={link} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={18} /> WhatsApp</a></div>;
  return (
    <form className="sl-form" onSubmit={submit} id="formulario"><h2>{d.form}</h2>
      <fieldset><legend>{d.need}</legend>{KINDS.map((k) => <label key={k} className={f.kind === k ? "on" : ""}><input type="radio" name="kind" value={k} checked={f.kind === k} onChange={set("kind")} />{d.kinds[k]}</label>)}</fieldset>
      <label>{d.name}<input className="adm-field" required minLength={2} maxLength={80} autoComplete="name" value={f.name} onChange={set("name")} /></label>
      <label>{d.contact}<input className="adm-field" required minLength={6} maxLength={120} value={f.contact} onChange={set("contact")} /></label>
      <label>{d.rest}<input className="adm-field" maxLength={80} autoComplete="organization" value={f.restaurant} onChange={set("restaurant")} /></label>
      <label>{d.country}<select className="adm-field" value={f.country} onChange={set("country")}>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{countryName(c.code, lang)}</option>)}</select></label>
      <label className="w">{d.message}<textarea className="adm-field" rows={3} maxLength={1000} value={f.message} onChange={set("message")} /></label>
      <input className="sl-hp" tabIndex={-1} autoComplete="off" aria-hidden value={f.site} onChange={set("site")} />
      <Robot onToken={setRobot} round={round} lang={lang} blocked={t.crear.robot} />
      {error && <p className="sl-err" role="alert">{error}</p>}
      <button className="btn-fire" disabled={state === "busy"}>{state === "busy" ? d.sending : d.send}</button><small>{d.privacy}</small>
    </form>
  );
}
export const countryName = (code: string, lang: string) => { try { return new Intl.DisplayNames([lang], { type: "region" }).of(code) ?? code; } catch { return COUNTRIES.find((c) => c.code === code)?.name ?? code; } };
