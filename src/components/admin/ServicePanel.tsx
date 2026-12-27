import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, CalendarDays, CircleDollarSign, Gift, Hourglass, PauseCircle, PlayCircle, ReceiptText, ShieldAlert, Wrench } from "lucide-react";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { ClosedPage } from "@/components/site/ClosedPage";
import { cop as fmt } from "@/lib/money";
import { daysLeft } from "@/lib/billing";
import { serviceAdmin } from "@/lib/site.functions";
import { siteQuery } from "@/lib/site-context";
import { dayLabel, extendTrial, STATE_LABEL, SUSPEND_ACTION, SUSPEND_REASONS, today } from "@/lib/service";
import type { Manage } from "@/lib/service.server";
import { uid } from "@/lib/uid";

type Input = Manage;
const METHODS = { transferencia: "Transferencia", efectivo: "Efectivo", breb: "Bre-B", nequi: "Nequi", bancolombia: "Bancolombia", daviplata: "Daviplata" } as const;
type Method = keyof typeof METHODS;
type Kind = "month" | "semester" | "year" | "annual";
const PAY_STATUS: Record<string, string> = { paid: "Pagado", pending: "Pendiente", failed: "Rechazado", voided: "Anulado", refunded: "Devuelto" };

/** SuperAdmin: trial, dates, payments, suspension, maintenance and closing of this restaurant. */
export function ServicePanel({ onBack }: { onBack: () => void }) {
  const qc = useQueryClient();
  const call = useServerFn(serviceAdmin);
  const q = useQuery({ queryKey: ["service-admin"], queryFn: () => call({ data: { action: "get" } }) });
  const [dates, setDates] = useState({ startedAt: "", paidUntil: "", cycleEnd: "" });
  const [days, setDays] = useState("14");
  const [kind, setKind] = useState<Kind>("month");
  const [method, setMethod] = useState<Method>("transferencia");
  const [token, setToken] = useState(uid);
  const [withPromo, setWithPromo] = useState(true);
  const [reason, setReason] = useState(SUSPEND_REASONS[0]!), [todo, setTodo] = useState(SUSPEND_ACTION), [until, setUntil] = useState("");
  const [mt, setMt] = useState({ title: "", text: "" });
  const [password, setPassword] = useState(""), [phrase, setPhrase] = useState("");
  const [ask, setAsk] = useState<{ title: string; text: string; label: string; data: Input; ok: string } | null>(null);
  const d = q.data;
  useEffect(() => { if (d) setDates({ startedAt: d.sub.started_at, paidUntil: d.sub.paid_until, cycleEnd: d.sub.cycle_end }); }, [d?.sub.started_at, d?.sub.paid_until, d?.sub.cycle_end]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (d) setMt({ title: d.service.maintTitle, text: d.service.maintText }); }, [d?.service.maintTitle, d?.service.maintText]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (d?.service.state === "suspended") { setReason(d.service.reason); setTodo(d.service.action); setUntil(d.service.until); } }, [d?.service.state, d?.service.reason, d?.service.action, d?.service.until]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = useMutation({
    mutationFn: (v: { data: Input; ok: string }) => call({ data: v.data }),
    onSuccess: (r, v) => {
      qc.setQueryData(["service-admin"], r);
      for (const key of [siteQuery.queryKey, ["billing"], ["menu-rows"], ["promos-admin"]]) void qc.invalidateQueries({ queryKey: key });
      if (v.data.action === "pay" || v.data.action === "promo") setToken(uid());
      if (v.data.action === "close") { setPassword(""); setPhrase(""); }
      toast.success(v.ok);
    },
    onError: (e) => { toast.error(e instanceof Error ? e.message : "No se pudo guardar"); void q.refetch(); },
  });
  const busy = run.isPending;
  const back = <button type="button" className="btn-ghost sm" onClick={onBack}><ArrowLeft size={15} /> Volver a Plan y sitio</button>;
  if (!d) return <article className="sa-card"><div>{back}</div><p className={q.isError ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{q.isError ? "No se pudo leer el servicio. Inténtalo de nuevo." : "Cargando…"}</p></article>;

  const s = d.service, open = s.state === "active" || s.state === "trial";
  const quote = d.quotes.find((x) => x.kind === kind) ?? d.quotes[0];
  const promo = withPromo ? quote?.promo : undefined;
  const toPay = promo?.amount ?? quote?.amount ?? 0;
  const left = daysLeft(d.sub.paid_until, new Date(`${today()}T12:00:00Z`));
  const nDays = Number(days), daysOk = Number.isInteger(nDays) && nDays >= 1 && nDays <= 365;
  const datesChanged = dates.startedAt !== d.sub.started_at || dates.paidUntil !== d.sub.paid_until || dates.cycleEnd !== d.sub.cycle_end;
  const date = (k: keyof typeof dates, label: string, help: string) => (
    <label className="sa-field"><span>{label}</span><input type="date" className="adm-field" value={dates[k]} onChange={(e) => setDates((x) => ({ ...x, [k]: e.target.value }))} /><small>{help}</small></label>
  );

  return (
    <>
      <article className="sa-card">
        <div className="sv-top">{back}<span className={`sv-badge ${s.state}`}>{STATE_LABEL[s.state]}{s.maintenance ? " · En mantenimiento" : ""}</span></div>
        <div className="sa-summary">
          <div><small>Plan</small><b>{d.label}</b><span>{d.monthly > 0 ? `${fmt(d.monthly)} / mes con sus módulos` : "Sin mensualidad"}</span></div>
          <div><small>{s.state === "trial" ? "Fin de la prueba" : "Desactivación"}</small><b>{dayLabel(s.state === "trial" ? s.trialEnds : d.sub.paid_until)}</b>
            <span>{s.state === "trial" ? (s.trialEnds < today() ? "La prueba ya terminó" : "Período de prueba") : left < 0 ? `Venció hace ${-left} ${left === -1 ? "día" : "días"}` : left === 0 ? "Vence hoy" : `Faltan ${left} ${left === 1 ? "día" : "días"}`}</span></div>
        </div>
        {s.state === "suspended" && <p className="text-sm"><b>Suspendido desde el {dayLabel(s.since)}.</b> {s.reason}. La web funciona como Digital Esencial y nadie del equipo puede entrar al panel.</p>}
        {s.state === "closed" && <p className="text-sm"><b>Cerrado desde el {dayLabel(s.since)}.</b> La web muestra «Página cerrada». Los datos siguen guardados.</p>}
        {!open && <div><button className="btn-fire sm" disabled={busy} onClick={() => setAsk({ title: s.state === "closed" ? "¿Restaurar el sitio?" : "¿Reactivar los servicios?", text: `La web y el panel vuelven a funcionar con el plan ${d.label}, tal como estaban.`, label: s.state === "closed" ? "Restaurar" : "Reactivar", data: { action: "reactivate" }, ok: "Servicios reactivados" })}><PlayCircle size={16} /> {s.state === "closed" ? "Restaurar sitio" : "Reactivar servicios"}</button></div>}
        <p className="text-xs text-muted-foreground">Las fechas son informativas: el servicio no se suspende solo al vencer. Lo suspendes tú.</p>
      </article>

      <div className="sv-cols">
        <article className="sa-card">
          <h3><CircleDollarSign size={19} /> Registrar pago</h3>
          <div><p className="sa-label">Qué pagó</p>
            <div className="sa-seg">{d.quotes.map((x) => <button key={x.kind} type="button" className={quote?.kind === x.kind ? "on" : ""} aria-pressed={quote?.kind === x.kind} onClick={() => setKind(x.kind)}>{x.label}</button>)}</div>
          </div>
          <label className="sa-field"><span>Método</span><select className="adm-field" value={method} onChange={(e) => setMethod(e.target.value as Method)}>{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          {quote ? <>
            {quote.promo && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={withPromo} onChange={(e) => setWithPromo(e.target.checked)} /> Aplicar «{quote.promo.name}» ({quote.promo.percent} % de descuento)</label>}
            <p><b className="text-xl">{fmt(toPay)}</b>{promo && <s className="ml-2 text-sm text-muted-foreground">{fmt(quote.amount)}</s>}<br /><span className="text-sm text-muted-foreground">Cubre del {dayLabel(quote.from)} al {dayLabel(quote.to)}. El valor sale de «Planes y precios».</span></p>
            <div><button className="btn-fire sm" disabled={busy} onClick={() => setAsk({ title: "¿Registrar el pago y activar?", text: `${promo?.concept ?? quote.concept}: ${fmt(toPay)} por ${METHODS[method]}. ${quote.kind === "annual" ? "La renovación anual" : "La desactivación"} pasa al ${dayLabel(quote.to)}${open ? "" : " y los servicios se reactivan"}.`, label: "Registrar pago", data: { action: "pay", kind: quote.kind, method, amount: toPay, token, promo: promo?.id ?? "" }, ok: "Pago registrado y servicio activo" })}>Registrar pago y activar</button></div>
          </> : <p className="text-sm text-muted-foreground">El plan no tiene un valor para cobrar.</p>}
        </article>

        {s.state !== "closed" && d.free.length > 0 && <article className="sa-card">
          <h3><Gift size={19} /> Aplicar promoción</h3>
          {d.free.map((f) => <div key={f.id} className="grid gap-2">
            <p><b>{f.name}</b><br /><span className="text-sm">{f.benefit}. Cubre del <b>{dayLabel(f.from)}</b> al <b>{dayLabel(f.to)}</b>.</span></p>
            <p className="text-xs text-muted-foreground">Disponible hasta el {dayLabel(f.until)}. {f.from > today() ? "Empieza cuando terminan los días ya pagados: revisa que esa fecha sea correcta en «Fechas»." : "Empieza hoy."}</p>
            <div><button className="btn-fire sm" disabled={busy} onClick={() => setAsk({ title: `¿Aplicar «${f.name}»?`, text: `La desactivación pasa al ${dayLabel(f.to)}, el servicio queda Activo y en Pagos se registra un movimiento de $0. Solo se puede usar una vez.`, label: "Aplicar", data: { action: "promo", id: f.id, to: f.to, token }, ok: "Promoción aplicada" })}>Aplicar promoción</button></div>
          </div>)}
        </article>}

        <article className="sa-card">
          <h3><Hourglass size={19} /> Período de prueba</h3>
          <p className="text-sm text-muted-foreground">Da acceso completo durante unos días. Si ya está en prueba, los días se suman.</p>
          <label className="sa-field"><span>Días</span><input type="number" min={1} max={365} inputMode="numeric" className="adm-field !w-28" value={days} onChange={(e) => setDays(e.target.value)} /></label>
          {daysOk && <p className="text-sm">Terminaría el <b>{dayLabel(extendTrial(s, nDays))}</b>.</p>}
          <div className="flex flex-wrap gap-2">
            <button className="btn-fire sm" disabled={busy || !daysOk} onClick={() => setAsk({ title: s.state === "trial" ? "¿Extender la prueba?" : "¿Iniciar el período de prueba?", text: `El servicio queda en prueba hasta el ${dayLabel(extendTrial(s, nDays))}.`, label: "Confirmar", data: { action: "trial", days: nDays }, ok: "Período de prueba guardado" })}>{s.state === "trial" ? "Extender prueba" : "Iniciar prueba"}</button>
            {s.state === "trial" && <button className="btn-ghost sm" disabled={busy} onClick={() => setAsk({ title: "¿Terminar la prueba?", text: "El servicio queda como Activo, sin registrar ningún pago.", label: "Pasar a Activo", data: { action: "reactivate" }, ok: "Servicio activo" })}>Pasar a Activo</button>}
          </div>
        </article>

        <article className="sa-card">
          <h3><CalendarDays size={19} /> Fechas</h3>
          <div className="sa-grid">{date("startedAt", "Activación", "Inicio del contrato.")}{date("paidUntil", "Desactivación", "Hasta cuándo está pago.")}{date("cycleEnd", "Renovación anual", "Fin del año contratado.")}</div>
          <div><button className="btn-fire sm" disabled={busy || !datesChanged || !Object.values(dates).every(Boolean)} onClick={() => run.mutate({ data: { action: "dates", ...dates }, ok: "Fechas guardadas" })}>Guardar fechas</button></div>
        </article>

        <article className="sa-card">
          <h3><ReceiptText size={19} /> Últimos pagos</h3>
          {d.payments.length ? <ul className="sv-pays">{d.payments.map((p) => <li key={p.id}><div className="min-w-0">{p.concept}<small>{dayLabel(today(new Date(p.created_at)))}</small></div><div><b>{fmt(p.amount)}</b><small>{PAY_STATUS[p.status] ?? p.status}</small></div></li>)}</ul> : <p className="text-sm text-muted-foreground">Aún no hay pagos.</p>}
        </article>
      </div>

      {s.state !== "closed" && (
        <article className="sa-card">
          <h3><PauseCircle size={19} /> {s.state === "suspended" ? "Mensaje de la suspensión" : "Suspender servicios"}</h3>
          <p className="text-sm">Pausa todo lo de {d.label}: la web queda como Digital Esencial (carta y pedidos por WhatsApp) y nadie del equipo entra al panel. Al iniciar sesión verán este mensaje. No se borra nada.</p>
          <div className="sa-seg">{SUSPEND_REASONS.map((r) => <button key={r} type="button" className={reason === r ? "on" : ""} aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}</div>
          <div className="sa-grid">
            <label className="sa-field"><span>Motivo</span><input className="adm-field" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
            <label className="sa-field"><span>Reactivación prevista (opcional)</span><input type="date" className="adm-field" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
            <label className="sa-field" style={{ gridColumn: "1 / -1" }}><span>Qué debe hacer para reactivarlo</span><textarea className="adm-field" rows={2} maxLength={300} value={todo} onChange={(e) => setTodo(e.target.value)} /></label>
          </div>
          <div><button className={s.state === "suspended" ? "btn-fire sm" : "sa-danger-btn"} disabled={busy || reason.trim().length < 3 || todo.trim().length < 3}
            onClick={() => { const data = { action: "suspend" as const, reason, todo, until }; if (s.state === "suspended") run.mutate({ data, ok: "Mensaje actualizado" }); else setAsk({ title: "¿Suspender los servicios?", text: "El equipo pierde el acceso al panel de inmediato, incluidas Caja, Mesas y Cocina. La carta sigue recibiendo pedidos por WhatsApp.", label: "Suspender", data, ok: "Servicios suspendidos" }); }}>{s.state === "suspended" ? "Actualizar mensaje" : <><PauseCircle size={16} /> Suspender servicios</>}</button></div>
        </article>
      )}

      <article className="sa-card">
        <h3><Wrench size={19} /> Página en mantenimiento</h3>
        <p className="text-sm">Reemplaza la landing y la carta por un aviso con el WhatsApp del restaurante. No entran pedidos por la web, pero el panel sigue funcionando.</p>
        <div className="sv-cols">
          <div className="grid gap-3">
            <label className="sa-field"><span>Título</span><input className="adm-field" maxLength={80} value={mt.title} onChange={(e) => setMt((x) => ({ ...x, title: e.target.value }))} /></label>
            <label className="sa-field"><span>Mensaje</span><textarea className="adm-field" rows={4} maxLength={400} value={mt.text} onChange={(e) => setMt((x) => ({ ...x, text: e.target.value }))} /></label>
            <div className="flex flex-wrap gap-2">
              <button className={s.maintenance ? "btn-fire sm" : "sa-danger-btn"} disabled={busy || mt.title.trim().length < 3 || mt.text.trim().length < 3}
                onClick={() => (s.maintenance ? run.mutate({ data: { action: "maintenance", on: false, ...mt }, ok: "La web está abierta de nuevo" }) : setAsk({ title: "¿Activar la página de mantenimiento?", text: "Los visitantes verán el aviso y no podrán pedir por la web hasta que la desactives.", label: "Activar", data: { action: "maintenance", on: true, ...mt }, ok: "Página de mantenimiento activada" }))}>{s.maintenance ? "Desactivar mantenimiento" : "Activar mantenimiento"}</button>
              {(mt.title !== s.maintTitle || mt.text !== s.maintText) && <button className="btn-ghost sm" disabled={busy} onClick={() => run.mutate({ data: { action: "maintenance", on: s.maintenance, ...mt }, ok: "Textos guardados" })}>Guardar textos</button>}
            </div>
          </div>
          <ClosedPage preview state="maintenance" title={mt.title} text={mt.text} />
        </div>
      </article>

      {s.state !== "closed" && (
        <article className="sa-card danger">
          <h3><ShieldAlert size={19} /> Eliminar restaurante</h3>
          <p className="text-sm">Cierra todo: landing, carta y panel. Los visitantes verán «Página cerrada». Los datos no se borran, así que podrás restaurarlo desde aquí.</p>
          <div className="sa-grid">
            <label className="sa-field"><span>Tu contraseña de SuperAdmin</span><input className="adm-field" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            <label className="sa-field"><span>Escribe ELIMINAR</span><input className="adm-field" autoComplete="off" value={phrase} onChange={(e) => setPhrase(e.target.value)} /></label>
          </div>
          <button className="sa-danger-btn" disabled={busy || !password || phrase !== "ELIMINAR"} onClick={() => run.mutate({ data: { action: "close", password, phrase: "ELIMINAR" }, ok: "El sitio quedó cerrado" })}>Eliminar restaurante</button>
        </article>
      )}
      <ConfirmDialog open={!!ask} title={ask?.title ?? ""} text={ask?.text ?? ""} confirmLabel={ask?.label ?? "Confirmar"} onCancel={() => setAsk(null)} onConfirm={() => { if (ask) run.mutate({ data: ask.data, ok: ask.ok }); setAsk(null); }} />
    </>
  );
}
