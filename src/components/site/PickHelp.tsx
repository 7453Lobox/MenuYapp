import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Sparkles } from "lucide-react";
import { ItemRow } from "@/components/site/Carta";
import { aiPick } from "@/lib/ai";
import type { Category, MenuItem } from "@/lib/menu";
import { useLang } from "@/i18n/site";

/** «¿No sabes qué pedir?»: the customer says what they feel like and sees up to three dishes of this menu. */
export function PickHelp({ menu, onOpen }: { menu: Category[]; onOpen: (c: Category, i: MenuItem) => void }) {
  const { t, lang } = useLang(), call = useServerFn(aiPick);
  const [open, setOpen] = useState(false), [wish, setWish] = useState(""), [busy, setBusy] = useState(false), [picks, setPicks] = useState<{ id: string; why: string }[] | null>(null), [bad, setBad] = useState(false);
  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (wish.trim().length < 3 || busy) return;
    setBusy(true); setBad(false); setPicks(null);
    try { setPicks((await call({ data: { wish: wish.trim(), lang } })).picks); } catch { setBad(true); } finally { setBusy(false); }
  };
  const found = (picks ?? []).flatMap((p) => { for (const c of menu) { const i = c.items.find((x) => x.id === p.id); if (i) return [{ ...p, c, i }]; } return []; });
  return (
    <div className="ai-pick">
      <button type="button" className="ai-pick-open" aria-expanded={open} onClick={() => setOpen(!open)}><Sparkles size={17} /> {t("pickOpen")}</button>
      {open && <form onSubmit={(e) => void ask(e)}>
        <input value={wish} onChange={(e) => setWish(e.target.value)} maxLength={200} placeholder={t("pickPh")} aria-label={t("pickOpen")} autoFocus />
        <button className="btn-fire" disabled={busy || wish.trim().length < 3}>{busy ? <Loader2 size={17} className="animate-spin" /> : t("pickGo")}</button>
      </form>}
      <div aria-live="polite">
        {bad && <p className="ai-pick-note">{t("pickBad")}</p>}
        {picks && !found.length && <p className="ai-pick-note">{t("pickNone")}</p>}
        {found.length > 0 && <><div className="items">{found.map((p) => <div key={p.id}><p className="ai-pick-why">{p.why}</p><ItemRow item={p.i} onClick={() => onOpen(p.c, p.i)} /></div>)}</div><p className="ai-pick-note">{t("pickAllergy")}</p></>}
      </div>
    </div>
  );
}
