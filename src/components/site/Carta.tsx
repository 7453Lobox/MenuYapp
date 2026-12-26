import { useEffect, useMemo, useState } from "react";
import { Box, Plus, Search } from "lucide-react";
import { fmt } from "@/lib/money";
import { fromPrice, sizeGroup, tr, variablePrice, type Category, type MenuItem } from "@/lib/menu";
import { useLang } from "@/i18n/site";
import { useLook } from "@/lib/look-context";
import { useSiteContent } from "@/lib/site-context";
import { PickHelp } from "@/components/site/PickHelp";
import { Reveal } from "@/components/site/Reveal";

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/* ---------------- CARTA ---------------- */
export function ItemRow({ item, onClick }: { item: MenuItem; onClick: () => void }) {
  const { lang, t } = useLang(), text = tr(item, lang), sizes = sizeGroup(item);
  return (
    <button className={`item ${item.soldOut ? "sold" : ""} ${item.img ? "has-img" : ""}`} disabled={item.soldOut} onClick={onClick}>
      {item.img && <span className="item-pic"><img className="item-thumb" src={item.img} alt="" loading="lazy" />{item.model && <i className="item-3d"><Box size={12} /> 3D</i>}</span>}
      <div className="item-main">
        <div className="item-head">
          <span className="item-name">{text.name}</span>
          {item.soldOut ? <span className="item-tag sold-tag">{t("soldOut")}</span> : item.tag && <span className="item-tag">{item.tag}</span>}
          {item.model && !item.img && <i className="item-3d in"><Box size={12} /> 3D</i>}
        </div>
        {text.desc && <p className="item-desc">{text.desc}</p>}
        {sizes && sizes.choices.length > 1 && <p className="item-sizes">{sizes.choices.map((c) => `${c.name} ${fmt(c.price)}`).join(" · ")}</p>}
      </div>
      <div className="item-side">
        <span className="item-price">{variablePrice(item) && <small>{t("from")} </small>}{fmt(fromPrice(item))}</span>
        {!item.soldOut && <span className="item-add" aria-hidden><Plus size={16} /></span>}
      </div>
    </button>
  );
}

/** Category titles of the other styles; there the dishes are always in view. */
function CatHead({ kind, name, desc, img, n }: { kind: string; name: string; desc?: string | undefined; img?: string | undefined; n: number }) {
  const photo = kind === "photo" && img;
  return <header className={`cat-h cat-h-${kind === "photo" && !img ? "band" : kind}`}>{photo && <img src={img} alt="" loading="lazy" />}{kind === "number" && <i aria-hidden>{String(n).padStart(2, "0")}</i>}<div><h3>{name}</h3>{desc && <p>{desc}</p>}</div></header>;
}

export function Carta({ menu, ai = false, onOpen }: { menu: Category[]; ai?: boolean; onOpen: (c: Category, i: MenuItem) => void }) {
  const { lang, t } = useLang(), look = useLook(), { cats, show } = look, { content, t: site } = useSiteContent();
  const [q, setQ] = useState(""), [sort, setSort] = useState<"" | "low" | "high">("");
  // The first category is already open, so the visitor sees dishes at once.
  const [openCat, setOpenCat] = useState<string | null>(menu[0]?.id ?? null);
  const [active, setActive] = useState(menu[0]?.id ?? "");
  const [tick, setTick] = useState(0);
  const searching = q.trim() !== "";
  const isOpen = (id: string) => look.all || searching || openCat === id;
  const toggle = (id: string) => (openCat === id ? setOpenCat(null) : openAndShow(id));
  const openAndShow = (id: string) => { setOpenCat(id); setActive(id); setTick((n) => n + 1); };

  // A link such as /carta#cat-arroces opens that category directly.
  useEffect(() => {
    const id = location.hash.startsWith("#cat-") ? location.hash.slice(5) : "";
    if (id && menu.some((c) => c.id === id)) openAndShow(id);
    // "Tu pedido" sends here the category of its suggestion.
    const show = (e: Event) => { setQ(""); openAndShow((e as CustomEvent<string>).detail); };
    addEventListener("my-open-cat", show);
    return () => removeEventListener("my-open-cat", show);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const w = norm(q.trim());
    const withItems = menu.filter((c) => c.items.length);
    if (!w) return withItems;
    return withItems.map((c) => ({ ...c, items: c.items.filter((i) => norm(`${i.name} ${i.desc ?? ""} ${tr(i, lang).name} ${tr(i, lang).desc} ${c.name}`).includes(w)) })).filter((c) => c.items.length);
  }, [q, menu, lang]);
  const ordered = useMemo(() => (show.sort && sort ? filtered.map((c) => ({ ...c, items: [...c.items].sort((a, b) => (fromPrice(a) - fromPrice(b)) * (sort === "low" ? 1 : -1)) })) : filtered), [filtered, sort, show.sort]);
  const stars = useMemo(() => (show.best ? (content.featured.length ? content.featured : menu.flatMap((c) => c.items).filter((i) => i.img && !i.soldOut).slice(0, 8).map((i) => i.id)).flatMap((id) => { for (const c of menu) { const i = c.items.find((x) => x.id === id); if (i) return [{ c, i }]; } return []; }) : []), [show.best, content.featured, menu]);

  // Bring an opened category to the top of the screen, below the sticky bars.
  useEffect(() => {
    if (!openCat || searching || !tick) return;
    const go = () => {
      const el = document.getElementById(`cat-${openCat}`);
      if (!el) return;
      const top = (document.querySelector<HTMLElement>(".topbar")?.offsetHeight ?? 60) + 14;
      const tools = document.querySelector<HTMLElement>(".sticky-tools")?.offsetHeight ?? 0;
      scrollTo({ top: el.getBoundingClientRect().top + scrollY - top - tools - 4, behavior: "smooth" });
    };
    const w = [setTimeout(go, 520), setTimeout(go, 1300)];
    return () => w.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCat, tick]);

  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id.replace("cat-", ""))), { rootMargin: "-45% 0px -50% 0px" });
    filtered.forEach((c) => { const el = document.getElementById(`cat-${c.id}`); if (el) io.observe(el); });
    return () => io.disconnect();
  }, [filtered, cats]);

  useEffect(() => {
    const nav = document.querySelector<HTMLElement>(".catnav");
    const a = nav?.querySelector<HTMLElement>(`button[data-id="${active}"]`);
    if (nav && a) nav.scrollTo({ left: a.offsetLeft - nav.clientWidth / 2 + a.clientWidth / 2, behavior: "smooth" });
  }, [active]);

  return (
    <section id="carta" className="carta">
      {(show.search || show.index || show.sort) && <div className="sticky-tools">
        {(show.search || show.sort) && <div className="tools-row">{show.search && <label className="searchbox">
          <Search size={16} />
          <input type="search" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("search")} />
        </label>}
        {show.sort && <select className="sortbox" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label={t("sort")}><option value="">{t("sortNone")}</option><option value="low">{t("sortLow")}</option><option value="high">{t("sortHigh")}</option></select>}</div>}
        {show.index && <nav className="catnav" aria-label={t("categories")}>
          {filtered.map((c) => <button key={c.id} data-id={c.id} onClick={() => openAndShow(c.id)} className={active === c.id ? "active" : ""}>{tr(c, lang).name}</button>)}
        </nav>}
      </div>}

      {ai && <PickHelp menu={menu} onOpen={onOpen} />}
      {!searching && stars.length > 0 && <section className="stars"><h2>{site("featTitle")}</h2><div className="stars-row">{stars.map(({ c, i }) => <button key={i.id} type="button" className={`star ${i.soldOut ? "sold" : ""}`} disabled={i.soldOut} onClick={() => onOpen(c, i)}>{i.img && <img src={i.img} alt="" loading="lazy" />}<b>{tr(i, lang).name}</b><span>{variablePrice(i) && <small>{t("from")} </small>}{fmt(fromPrice(i))}</span></button>)}</div></section>}
      {filtered.length === 0 && <p className="empty">{t("noResults")}</p>}

      {ordered.map((c, n) => { const ct = tr(c, lang), img = c.img ?? c.items.find((i) => i.img)?.img; return (
        <section key={c.id} id={`cat-${c.id}`} className="cat">
          {cats !== "banner" ? <CatHead kind={cats} name={ct.name} desc={ct.desc} img={img} n={n + 1} /> : <Reveal kind="photo" className={`cat-banner ${img ? "" : "flat"}`}>
            <div className="cat-banner-hit" role="button" tabIndex={look.all ? -1 : 0} aria-label={c.name} onClick={() => toggle(c.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(c.id); } }} />
            {img && <img src={img} alt="" loading="lazy" />}
            <div className="cat-banner-txt">
              <h3>{ct.name}</h3>
              {ct.desc && <p>{ct.desc}</p>}
            </div>
            <div className="cat-pills">
              <span className="pill">{c.items.length === 1 ? t("dish") : t("dishes", { n: c.items.length })}</span>
              <button type="button" className="pill pill-btn" hidden={look.all} aria-expanded={isOpen(c.id)} aria-controls={`items-${c.id}`} onClick={() => toggle(c.id)}>{isOpen(c.id) ? `${t("close")} ↑` : t("open")}</button>
            </div>
          </Reveal>}
          <div className={`items-wrap ${isOpen(c.id) ? "open" : ""}`} id={`items-${c.id}`}>
            <div className="items-inner">
              <div className={`items items-${look.list}`}>
                {c.items.map((it) => <ItemRow key={it.id} item={it} onClick={() => onOpen(c, it)} />)}
              </div>
            </div>
          </div>
        </section>
      ); })}
    </section>
  );
}

