import { useEffect, useState } from "react";
import { Box, Minus, Plus, X } from "lucide-react";
import { fmt } from "@/lib/money";
import { basePrice, pickOptions, tr, type Category, type MenuItem } from "@/lib/menu";
import { extrasTotal } from "@/lib/order";
import { useCart } from "@/lib/cart";
import { useLang } from "@/i18n/site";
import { playAddToCartSound, playClickSound } from "@/lib/sfx";
import { ArViewer } from "./ArViewer";
import { chosenList, Options, startChoice, type Chosen } from "./Options";

/** Price of what is chosen so far, even when something is still missing. */
export function priceNow(item: MenuItem, chosen: Chosen): number {
  const picked = item.options.flatMap((g) => g.choices.filter((c) => (chosen[g.id] ?? []).includes(c.id)).map((c) => ({ g: g.id, id: c.id, group: g.name, name: c.name, price: c.price, ...(g.kind === "size" ? { size: true } : {}) })));
  return basePrice(item, picked) + extrasTotal(picked);
}

export function ItemSheet({ item, cat, start, onClose }: { item: MenuItem | null; cat: Category | null; start?: Chosen | undefined; onClose: () => void }) {
  const { add } = useCart();
  const { lang, t } = useLang();
  const [qty, setQty] = useState(1);
  const [chosen, setChosen] = useState<Chosen>({});
  const [note, setNote] = useState("");
  const [missing, setMissing] = useState("");
  const [threeD, setThreeD] = useState(false);

  useEffect(() => {
    if (!item) return;
    setQty(1); setChosen(startChoice(item, start)); setNote(""); setMissing(""); setThreeD(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.body.style.overflow = "hidden";
    addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = ""; removeEventListener("keydown", onKey); };
    // The live menu gives a new object with every change; only another dish starts over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  if (!item || !cat) return null;
  const text = tr(item, lang), unit = priceNow(item, chosen), img = item.img ?? cat.img;
  const confirm = () => {
    if (item.soldOut) return;
    const r = pickOptions(item, chosenList(chosen));
    if (!r.ok) { setMissing(r.group ?? "?"); document.querySelector(`[data-group="${r.group}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    add({ itemId: item.id, name: item.name, basePrice: basePrice(item, r.picked), qty, options: r.picked, note: note.slice(0, 120) });
    playAddToCartSound();
    onClose();
  };
  const group = item.options.find((g) => g.id === missing);

  return (
    <div className="overlay" onClick={onClose} role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-label={text.name} onClick={(e) => e.stopPropagation()}>
        <button className="sheet-x" onClick={onClose} aria-label={t("close")}><X size={18} /></button>
        {(img || item.model) && <div className="sheet-img">{img && <img src={img} alt={text.name} />}
          {item.model && <button type="button" className="ar-open" onClick={() => { playClickSound(); setThreeD(true); }}><Box size={17} /> {t("view3d")}</button>}
        </div>}
        <div className="sheet-body">
          <div className="sheet-cat">{tr(cat, lang).name}{item.serves ? ` · ${item.serves}` : ""}</div>
          <h3 className="sheet-title">{text.name}</h3>
          {text.desc && <p className="sheet-desc">{text.desc}</p>}
          <Options item={item} value={chosen} onChange={(c) => { setMissing(""); setChosen(c); }} missing={missing} />
          <fieldset className="opt">
            <legend>{t("kitchenNote")} <span>{t("optional")}</span></legend>
            <textarea className="field" rows={2} maxLength={120} placeholder={t("notePh")} value={note} onChange={(e) => setNote(e.target.value)} />
          </fieldset>
          {missing && <p className="sheet-error" role="alert">{t("missing", { g: group?.name ?? "" })}</p>}
        </div>
        <div className="sheet-foot">
          <div className="qty">
            <button onClick={() => { playClickSound(); setQty((q) => Math.max(1, q - 1)); }} aria-label={t("less")}><Minus size={16} /></button>
            <span>{qty}</span>
            <button onClick={() => { playClickSound(); setQty((q) => Math.min(30, q + 1)); }} aria-label={t("more")}><Plus size={16} /></button>
          </div>
          <button className="btn-fire grow" onClick={confirm} disabled={item.soldOut}>{item.soldOut ? t("soldOut") : `${t("add")} · ${fmt(unit * qty)}`}</button>
        </div>
      </div>
      {threeD && item.model && <div onClick={(e) => e.stopPropagation()}><ArViewer model={item.model} name={text.name} onClose={() => setThreeD(false)} /></div>}
    </div>
  );
}
