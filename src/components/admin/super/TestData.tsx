import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FlaskConical, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { ZERO_PHRASE, type ControlInput } from "@/lib/control";
import { Card, date, fail, Loading, num, PLATFORM, useAsk, useControl, useFilter, when, type Of } from "./shared";

type Test = Of<"test">;
const KEY = { action: "testStatus" } as const;
const Now = ({ s }: { s: Test["test"] }) => <p className="ts-now">{([["restaurantes", s.restaurants], ["pedidos", s.orders], ["pagos", s.payments], ["visitas", s.visits], ["interesados", s.leads]] as const).map(([l, n]) => <span key={l}><b>{num(n)}</b>{l}</span>)}</p>;

/** Sample data to try the Super Admin, and leaving everything at zero before the first real client. */
export function TestData() {
  const q = useAsk("test", KEY), call = useControl(), qc = useQueryClient(), { go } = useFilter(), [sure, setSure] = useState(false), [, setN] = useState(0), d = q.data;
  const m = useMutation({ mutationFn: async (input: ControlInput) => { const r = await call({ data: input }); if (r.kind !== "test") throw new Error("No se pudo completar"); return r; },
    onSuccess: (r, input) => { void qc.invalidateQueries({ queryKey: ["control"] }); qc.setQueryData(["control", KEY], r); void qc.invalidateQueries({ queryKey: PLATFORM }); setSure(false); setN((n) => n + 1); toast.success(input.action === "testSeed" ? "Datos de prueba listos." : input.action === "testClear" ? "Borramos todos los datos de prueba." : "Listo: tu plataforma está en cero."); }, onError: fail });
  if (!d) return <Loading error={q.isError} />;
  const has = d.test.restaurants + d.test.visits + d.test.leads > 0;
  return <>
    <Card title="Datos de prueba" note="Llena el Súper Admin con restaurantes, pedidos, pagos, visitas e interesados inventados para ver cómo funciona todo. Llevan la marca «prueba» y se borran sin tocar nada real.">
      {has ? <><p>Ahora mismo tienes cargados:</p><Now s={d.test} /></> : <p className="su-none">No hay datos de prueba cargados.</p>}
      <div className="su-end"><button type="button" className="btn-fire sm" disabled={m.isPending} onClick={() => m.mutate({ action: "testSeed" })}><FlaskConical size={17} /> {m.isPending && m.variables?.action === "testSeed" ? "Cargando ejemplos…" : has ? "Cargar otros nuevos" : "Cargar datos de prueba"}</button>
        {has && <button type="button" className="btn-ghost sm" onClick={() => go({ tab: "dashboard" })}>Ver el resumen</button>}{has && (sure ? <><button type="button" className="btn-ghost sm pd-no" disabled={m.isPending} onClick={() => m.mutate({ action: "testClear" })}><Trash2 size={16} /> Sí, borrar los datos de prueba</button><button type="button" className="btn-ghost sm" onClick={() => setSure(false)}>No</button></> : <button type="button" className="btn-ghost sm pd-no" onClick={() => setSure(true)}><Trash2 size={16} /> Borrar datos de prueba</button>)}</div>
      <p className="su-fine">Mientras estén cargados, los totales suman lo inventado y lo real. Los restaurantes de prueba no salen en Google y no le escriben a nadie.</p>
    </Card>
    <Zero key={d.zeroAt} d={d} busy={m.isPending} run={(x) => m.mutate({ action: "testZero", ...x })} />
  </>;
}
type Ask = Omit<Extract<ControlInput, { action: "testZero" }>, "action">;
function Zero({ d, busy, run }: { d: Test; busy: boolean; run: (x: Ask) => void }) {
  const [what, setWhat] = useState({ orders: true, payments: true, visits: true }), [slugs, setSlugs] = useState<string[]>([]), [password, setPassword] = useState(""), [code, setCode] = useState(""), [phrase, setPhrase] = useState("");
  const none = !what.orders && !what.payments && !what.visits && !slugs.length, r = d.real;
  const tick = (k: keyof typeof what, label: string, note: string) => <label className="su-tick wide"><input type="checkbox" checked={what[k]} onChange={(e) => setWhat({ ...what, [k]: e.target.checked })} /><span>{label}<small className="su-fine block">{note}</small></span></label>;
  return <Card className="ts-danger" title="Empezar en cero" note="Úsalo una sola vez, cuando termines de probar y antes de tu primer cliente real. Borra lo que se hizo probando y también los datos de prueba.">
    {d.zeroAt && <p className="su-hint">Ya empezaste en cero: {when(d.zeroAt)}</p>}
    <div>{tick("orders", "Pedidos, cobros y caja de todos los restaurantes", `${num(r.orders)} pedidos. La numeración vuelve a empezar.`)}{tick("payments", "Pagos que te hicieron los restaurantes y comisiones", `${num(r.payments)} pagos. Los planes y las fechas quedan como están.`)}{tick("visits", "Visitas e interesados", `${num(r.visits)} visitas y ${num(r.leads)} ${r.leads === 1 ? "interesado" : "interesados"}.`)}</div>
    {d.list.length > 0 && <div className="grid gap-2"><b>¿Hay restaurantes que creaste solo para probar?</b><p className="su-fine">Marca los que quieras borrar por completo, con su menú y las cuentas que no usen otro restaurante. Los que no marques se quedan.</p>
      <div className="ts-list">{d.list.map((x) => <label key={x.slug} className="su-tick"><input type="checkbox" checked={slugs.includes(x.slug)} onChange={(e) => setSlugs(e.target.checked ? [...slugs, x.slug] : slugs.filter((s) => s !== x.slug))} /><span>{x.name}<small>Creado el {date(x.created)} · {num(x.orders)} pedidos · {num(x.payments)} pagos</small></span></label>)}</div></div>}
    <p className="su-hint"><TriangleAlert size={18} /> Se conservan los menús, diseños, marcas, planes, módulos, precios, promociones, tus datos de cobro, las cuentas y la Bitácora.</p>
    {!d.copyOk ? <div className="grid gap-2"><p><b>Primero guarda una copia de seguridad.</b> {d.copy ? `La última es del ${when(d.copy)} y necesitas una de las últimas 24 horas.` : "Todavía no hay ninguna."} Entra a tu VPS como root y ejecuta:</p><code className="ts-code">bash /usr/local/lib/menuyapp/respaldo.sh</code><p className="su-fine">Cuando diga «Copia guardada», vuelve aquí y actualiza la página.</p></div>
      : <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); run({ password, code, phrase: phrase as typeof ZERO_PHRASE, what: { ...what, slugs } }); }}><p className="su-fine">Última copia de seguridad: {when(d.copy)}</p>
        <div className="ts-ask"><label className="su-f"><span>Tu contraseña</span><input className="adm-field" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>{d.twoStep && <label className="su-f"><span>Código de tu celular</span><input className="adm-field" inputMode="numeric" autoComplete="one-time-code" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} /></label>}<label className="su-f"><span>Escribe {ZERO_PHRASE}</span><input className="adm-field" autoComplete="off" value={phrase} onChange={(e) => setPhrase(e.target.value)} /></label></div>
        <button className="btn-ghost sm pd-no w-fit" disabled={busy || none || !password || phrase !== ZERO_PHRASE || (d.twoStep && !code.trim())}><Trash2 size={16} /> {busy ? "Un momento…" : `Borrar y empezar en cero${slugs.length ? ` (y ${slugs.length} ${slugs.length === 1 ? "restaurante" : "restaurantes"})` : ""}`}</button></form>}
  </Card>;
}
