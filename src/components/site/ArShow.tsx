import { useState } from "react";
import { Plus } from "lucide-react";
import { ModelStage, useArTexts } from "./ArViewer";
import { Reveal } from "./Reveal";
import { useLang } from "@/i18n/site";
import { fromPrice, tr, variablePrice, type Category, type MenuItem } from "@/lib/menu";
import { fmt } from "@/lib/money";

/** «Platos en 3D» of a restaurant's page: one stage and the dishes to choose from. */
export default function ArShow({ list, onOpen, ordering }: { list: { cat: Category; item: MenuItem }[]; onOpen: (c: Category, i: MenuItem) => void; ordering: boolean }) {
  const { lang, t } = useLang(), texts = useArTexts();
  const [id, setId] = useState(list[0]!.item.id);
  const now = list.find((x) => x.item.id === id) ?? list[0]!, text = tr(now.item, lang);
  return (
    <section className="hw-sec ar-sec" id="platos-3d" aria-labelledby="ar-title">
      <div className="hw-wrap">
        <Reveal><span className="eyebrow">{t("arEyebrow")}</span></Reveal>
        <Reveal delay={80}><h2 className="hw-h2" id="ar-title">{t("arTitle")}</h2></Reveal>
        <div className="ar-grid">
          <ModelStage key={now.item.id} model={now.item.model!} name={text.name} texts={texts} />
          <div className="ar-side">
            {list.length > 1 && <div className="chips">{list.map(({ item }) => <button key={item.id} type="button" className={`chip ${item.id === now.item.id ? "on" : ""}`} aria-pressed={item.id === now.item.id} onClick={() => setId(item.id)}>{tr(item, lang).name}</button>)}</div>}
            <h3>{text.name}</h3>
            {text.desc && <p>{text.desc}</p>}
            <b className="ar-price">{variablePrice(now.item) && <small>{t("from")} </small>}{fmt(fromPrice(now.item))}</b>
            {ordering && <button type="button" className="btn-fire" disabled={now.item.soldOut} onClick={() => onOpen(now.cat, now.item)}><Plus size={17} /> {now.item.soldOut ? t("soldOut") : t("add")}</button>}
          </div>
        </div>
      </div>
    </section>
  );
}
