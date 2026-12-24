import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Instagram } from "lucide-react";
import { DEFAULT_BRAND, handle, instagramError, setCurrentBrand } from "@/lib/brand";
import { brandQuery, useBrand } from "@/lib/brand-context";
import { saveInstagram } from "@/lib/site.functions";
import { instagramQrSvg } from "@/lib/tickets";

/** «Menú Digital QR»: Instagram QR at the end of the receipts. */
export function InstagramQrCard() {
  const b = useBrand(), qc = useQueryClient();
  const call = useServerFn(saveInstagram);
  const [on, setOn] = useState(b.igQr), [link, setLink] = useState(b.info.instagram), [text, setText] = useState(b.igText);
  useEffect(() => { setOn(b.igQr); setLink(b.info.instagram); setText(b.igText); }, [b.igQr, b.info.instagram, b.igText]);
  const user = handle(link), bad = instagramError(link) || (on && !user ? "Escribe el Instagram del restaurante" : "");
  const save = useMutation({
    mutationFn: () => call({ data: { on, link, text } }),
    onSuccess: (r) => { qc.setQueryData(brandQuery.queryKey, r); setCurrentBrand(r); toast.success("Instagram guardado"); },
    onError: (e) => { toast.error(e instanceof Error ? e.message : "No se pudo guardar"); },
  });
  const changed = on !== b.igQr || user !== b.instagram || (text.trim() || DEFAULT_BRAND.igText) !== b.igText;
  return (
    <div className="rounded-2xl border bg-[var(--card2)] p-5 space-y-3">
      <h3 className="flex items-center gap-2 text-base"><Instagram size={18} /> QR de Instagram en la factura</h3>
      <div className="flex items-start gap-3">
        <button type="button" role="switch" aria-checked={on} aria-label="Imprimir el QR de Instagram" onClick={() => setOn(!on)} className="mt-0.5 inline-flex shrink-0"><span className={`adm-switch ${on ? "on" : ""}`} /></button>
        <p className="text-xs text-muted-foreground">Se imprime al final de cada comprobante de caja, para invitar a tus clientes a seguirte.</p>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1 basis-56 space-y-3">
          <label className="block text-sm">Enlace de Instagram
            <input className="adm-field mt-1" maxLength={200} inputMode="url" autoCapitalize="off" spellCheck={false} placeholder="https://www.instagram.com/usuario" value={link} onChange={(e) => setLink(e.target.value)} />
            <span className="mt-1 block text-xs text-muted-foreground">También cambia el Instagram que aparece en la web.</span>
          </label>
          <label className="block text-sm">Invitación
            <input className="adm-field mt-1" maxLength={60} placeholder={DEFAULT_BRAND.igText} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
        </div>
        {user && !instagramError(link) && (
          <div className={`w-40 rounded-xl bg-white p-3 text-center text-black ${on ? "" : "opacity-40"}`} aria-label="Vista previa en la factura">
            <p className="text-xs font-bold">{text.trim() || DEFAULT_BRAND.igText}</p>
            <div role="img" aria-label={`Código QR de @${user}`} dangerouslySetInnerHTML={{ __html: instagramQrSvg(`https://www.instagram.com/${user}/`) }} />
            <p className="truncate text-xs">@{user}</p>
          </div>
        )}
      </div>
      {bad && <p className="text-xs text-destructive">{bad}</p>}
      <button className="btn-fire" disabled={!changed || !!bad || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Guardando…" : "Guardar Instagram"}</button>
    </div>
  );
}
