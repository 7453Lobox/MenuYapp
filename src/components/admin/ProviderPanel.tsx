import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { MessageCircle, ImageUp, RotateCcw, Scale, WalletCards } from "lucide-react";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { readPhoto } from "@/components/admin/readImage";
import { phoneLabel, waDigits } from "@/lib/brand";
import { ACCOUNT_KEYS, ACCOUNT_LABEL, accountText, DEFAULT_PROVIDER, LEGAL_KEYS, LEGAL_LABEL, providerDiff, providerWarnings, type AccountKey, type Provider, type ProviderAccount } from "@/lib/provider";
import { providerAdmin } from "@/lib/provider.functions";

const KEY = ["provider-admin"] as const;
const HINT: Record<AccountKey, string> = { breb: "Tu llave: número, @alias, celular o correo", nequi: "300 000 0000", bancolombia: "Ahorros 000-000000-00", daviplata: "300 000 0000" };

/** SuperAdmin: who charges the subscription, the WhatsApp for clients and the accounts shown in Pagos. */
export function ProviderPanel() {
  const qc = useQueryClient();
  const call = useServerFn(providerAdmin);
  const q = useQuery({ queryKey: KEY, queryFn: () => call({ data: { action: "get" } }) });
  const [p, setP] = useState<Provider>(DEFAULT_PROVIDER);
  const [ask, setAsk] = useState<"save" | "reset" | null>(null);
  useEffect(() => { if (q.data) setP(q.data.provider); }, [q.data]);
  const done = (r: Awaited<ReturnType<typeof call>>, msg: string) => {
    qc.setQueryData(KEY, r); setP(r.provider);
    qc.invalidateQueries({ queryKey: ["billing"] });
    toast.success(msg);
  };
  const fail = (e: unknown) => { toast.error(e instanceof Error ? e.message : "No se pudo guardar"); };
  const save = useMutation({ mutationFn: () => call({ data: { action: "save", provider: p } }), onSuccess: (r) => done(r, "Cobros y contacto guardados"), onError: fail });
  const reset = useMutation({ mutationFn: () => call({ data: { action: "reset" } }), onSuccess: (r) => done(r, "Se restauraron los valores de fábrica"), onError: fail });
  if (!q.data) return <article className="sa-card"><h3><WalletCards size={19} /> Cobros y contacto</h3><p>{q.error ? (q.error as Error).message : "Cargando…"}</p></article>;

  const busy = save.isPending || reset.isPending;
  const wa = waDigits(p.whatsapp);
  const changes = providerDiff(q.data.provider, { ...p, whatsapp: wa });
  const setAcc = (k: AccountKey, patch: Partial<ProviderAccount>) => setP((x) => ({ ...x, accounts: { ...x.accounts, [k]: { ...x.accounts[k], ...patch } } }));
  return (
    <>
      <article className="sa-card">
        <h3><MessageCircle size={19} /> Tu contacto</h3>
        <p>Son tus datos como proveedor, no los del restaurante. El restaurante los ve en Suscripción y Pagos.</p>
        <div className="sa-grid">
          <label className="sa-field"><span>Nombre o empresa</span>
            <input className="adm-field" maxLength={40} value={p.name} onChange={(e) => setP((x) => ({ ...x, name: e.target.value }))} />
            <small>Aparece como proveedor en los comprobantes de pago.</small>
          </label>
          <label className="sa-field"><span>Tu WhatsApp</span>
            <input className="adm-field" inputMode="tel" maxLength={20} value={p.whatsapp} onChange={(e) => setP((x) => ({ ...x, whatsapp: e.target.value }))} onBlur={() => setP((x) => ({ ...x, whatsapp: waDigits(x.whatsapp) }))} />
            <small>Aquí llegan los avisos de pago y los cambios de plan. {wa && `Se lee como ${phoneLabel(wa)}.`}</small>
          </label>
        </div>
      </article>

      <article className="sa-card">
        <h3><Scale size={19} /> Tus datos legales</h3>
        <p>Salen en las páginas legales de tu web (términos, garantías, datos y cookies). Lo que dejes vacío no se muestra.</p>
        <div className="sa-grid">{LEGAL_KEYS.map((k) => <label key={k} className="sa-field"><span>{LEGAL_LABEL[k]}</span><input className="adm-field" maxLength={120} autoComplete="off" value={p.legal[k]} onChange={(e) => setP((x) => ({ ...x, legal: { ...x.legal, [k]: e.target.value } }))} /></label>)}</div>
      </article>

      <article className="sa-card">
        <h3><WalletCards size={19} /> Cuentas para recibir la mensualidad</h3>
        <p>Lo que escribas es lo que el restaurante ve en Pagos al elegir cada método. No escribas claves ni contraseñas.</p>
        {ACCOUNT_KEYS.map((k) => {
          const a = p.accounts[k];
          return (
            <fieldset key={k} className="grid min-w-0 gap-3 rounded-xl border p-3">
              <legend className="px-1 text-sm font-semibold">{ACCOUNT_LABEL[k]}</legend>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={a.on} onChange={(e) => setAcc(k, { on: e.target.checked })} /> Ofrecer {ACCOUNT_LABEL[k]} en Pagos</label>
              {a.on && <>
                <div className="sa-grid">
                  <label className="sa-field"><span>{k === "breb" ? "Llave" : "Número o cuenta"}</span><input className="adm-field" maxLength={80} placeholder={HINT[k]} autoComplete="off" value={a.number} onChange={(e) => setAcc(k, { number: e.target.value, ...(k === "breb" ? { qr: "" } : {}) })} /></label>
                  <label className="sa-field"><span>Titular</span><input className="adm-field" maxLength={80} autoComplete="off" value={a.holder} onChange={(e) => setAcc(k, { holder: e.target.value })} /></label>
                </div>
                {k === "breb" && <div className="flex flex-wrap items-center gap-3">{a.qr && <img src={a.qr} alt="QR de tu llave" width={120} height={120} className="rounded-lg border bg-white object-contain p-1" />}
                  <label className="btn-ghost sm cursor-pointer"><ImageUp size={15} /> {a.qr ? "Cambiar QR" : "Subir el QR de esta llave"}<input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) readPhoto(f, 900).then((qr) => setAcc(k, { qr })).catch(fail); }} /></label>
                  {a.qr && <button type="button" className="btn-ghost sm" onClick={() => setAcc(k, { qr: "" })}>Quitar</button>}<small className="text-muted-foreground">Al cambiar la llave se quita el QR, para que nadie pague a la anterior.</small></div>}
                <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">El cliente ve: <b>{ACCOUNT_LABEL[k]}</b> · {accountText(a) || "Solicita los datos por WhatsApp"}</p>
              </>}
            </fieldset>
          );
        })}
      </article>

      <div className="sa-save">
        {providerWarnings(p).map((w) => <p key={w} className="text-sm text-muted-foreground">{w}</p>)}
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-fire sm" disabled={!changes.length || busy} onClick={() => setAsk("save")}>{save.isPending ? "Guardando…" : "Guardar cobros y contacto"}</button>
          {changes.length > 0 && <button className="btn-ghost sm" disabled={busy} onClick={() => setP(q.data.provider)}>Descartar cambios</button>}
          {q.data.custom && <button className="btn-ghost sm" disabled={busy} onClick={() => setAsk("reset")}><RotateCcw size={14} /> Restaurar valores de fábrica</button>}
        </div>
      </div>
      <ConfirmDialog open={ask === "save"} title="¿Guardar cobros y contacto?" text={`Revisa bien los números: ahí te pagarán. ${changes.join(" · ")}`} confirmLabel="Guardar"
        onConfirm={() => { setAsk(null); save.mutate(); }} onCancel={() => setAsk(null)} />
      <ConfirmDialog open={ask === "reset"} title="¿Restaurar los valores de fábrica?" text="Se borran las cuentas y el contacto guardados aquí." confirmLabel="Restaurar"
        onConfirm={() => { setAsk(null); reset.mutate(); }} onCancel={() => setAsk(null)} />
    </>
  );
}
