import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Fragment, lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ArrowRight, Box, Clock3, Instagram, MapPin, MessageCircle, Plus, UtensilsCrossed } from "lucide-react";
import { brandFrom, sloganLines } from "@/lib/brand";
import { useBrand } from "@/lib/brand-context";
import { CartProvider, useCart } from "@/lib/cart";
import { fillText, listText, type SectionId } from "@/lib/content";
import { basePrice, fromPrice, needsChoice, pickOptions, sizeGroup, tr, variablePrice, type Category, type MenuItem } from "@/lib/menu";
import { EMPTY_MENU, menuRowsQuery } from "@/lib/menu-query";
import { fmt } from "@/lib/money";
import { homeLd, siteAddress } from "@/lib/seo";
import { siteFrom, useSiteContent, useTenant } from "@/lib/site-context";
import { useScrollFx } from "@/lib/scroll-fx";
import { playAddToCartSound, playClickSound } from "@/lib/sfx";
import { hoursText, useLang } from "@/i18n/site";
import { useLook } from "@/lib/look-context";
import { CartDrawer } from "@/components/site/CartDrawer";
import { ItemRow } from "@/components/site/Carta";
import { ItemSheet, priceNow } from "@/components/site/ItemSheet";
import { chosenList, Options, startChoice, type Chosen } from "@/components/site/Options";
import { Reveal } from "@/components/site/Reveal";
import { FloatCart, SiteFooter, Topbar } from "@/components/site/SiteChrome";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";

const ArShow = lazy(() => import("@/components/site/ArShow"));

export const Route = createFileRoute("/r/$slug/")({
  loader: async ({ context, params }) => {
    const d = await context.queryClient.ensureQueryData(menuRowsQuery).catch(() => EMPTY_MENU);
    // "Solo menú": the home page is the menu itself.
    if (d.siteMode === "menu") throw redirect({ to: "/r/$slug/carta", params });
    return d;
  },
  head: ({ matches }) => {
    const b = brandFrom(matches), site = siteFrom(matches), c = site.content, url = siteAddress(site.tenant.slug), title = fillText(c.texts.seoTitle, b), text = fillText(c.texts.seoText, b);
    return {
      meta: [
        { title }, { name: "description", content: text },
        { property: "og:title", content: title }, { property: "og:description", content: text }, { property: "og:type", content: "website" },
        { property: "og:url", content: url }, { property: "og:image", content: siteAddress("").replace(/\/r\/$/, "") + c.photos.hero },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [{ type: "application/ld+json", children: homeLd(b, site) }],
    };
  },
  component: () => <CartProvider><Site /></CartProvider>,
});

type Sel = { item: MenuItem; cat: Category; start?: Chosen | undefined } | null;
type Open = (c: Category, i: MenuItem, start?: Chosen) => void;

function Site() {
  const initial = Route.useLoaderData();
  const { data } = useQuery({ ...menuRowsQuery, initialData: initial });
  const { content } = useSiteContent(), { editing } = useLook();
  const [sel, setSel] = useState<Sel>(null);
  useScrollFx();
  useEffect(() => {
    try { history.scrollRestoration = "manual"; } catch { /* ignore */ }
    if (!location.hash) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    else setTimeout(() => document.getElementById(location.hash.slice(1))?.scrollIntoView(), 300);
  }, []);
  // "Solo landing": the page presents the restaurant; orders go through WhatsApp, with no cart or menu page.
  const ordering = data.siteMode !== "landing";
  const openItem: Open = (cat, item, start) => { if (ordering && !item.soldOut) { playClickSound(); setSel({ item, cat, start }); } };
  const all = useMemo(() => data.menu.flatMap((cat) => cat.items.map((item) => ({ cat, item }))), [data.menu]);
  const featured = useMemo(() => {
    const own = content.featured.flatMap((id) => all.find((x) => x.item.id === id) ?? []);
    return own.length ? own : [...all].sort((a, b) => Number(!!b.item.img) - Number(!!a.item.img)).slice(0, 8);
  }, [all, content.featured]);
  const combos = data.menu.find((c) => c.id === content.combos);
  const models = all.filter((x) => x.item.model);
  const blocks: Record<SectionId, ReactNode> = {
    marquee: <Marquee />,
    // Pinned sections sit in a wrapper so the scroll library's extra pin container never confuses React when leaving the page.
    steps: <div className="pin-host"><Steps /></div>,
    expand: <Expand ordering={ordering} />,
    featured: featured.length ? <div className="pin-host"><Rail list={featured} onOpen={openItem} ordering={ordering} /></div> : null,
    combos: combos ? <Combos cat={combos} onOpen={openItem} ordering={ordering} /> : null,
    ar: models.length ? <Suspense fallback={null}><ArShow list={models} onOpen={openItem} ordering={ordering} /></Suspense> : null,
    visit: <Visit />,
  };
  return (
    <>
      <Topbar page="home" ordering={ordering} />
      <main><Hero ordering={ordering} />{content.sections.map((s) => (s.on ? <Fragment key={s.id}>{blocks[s.id]}</Fragment> : null))}</main>
      <SiteFooter />
      {ordering && !editing && <><FloatCart /><ItemSheet item={sel?.item ?? null} cat={sel?.cat ?? null} start={sel?.start} onClose={() => setSel(null)} /><CartDrawer /></>}
    </>
  );
}

/* ---------------- HERO · parallax, five layouts ---------------- */
function Hero({ ordering }: { ordering: boolean }) {
  const { name, slogan, address, city, info, days, open, close, whatsapp } = useBrand();
  const { slug } = useTenant(), look = useLook(), { content, rich, t: text } = useSiteContent(), { lang, t } = useLang();
  const layout = look.t.hero, lines = sloganLines(slogan), h = hoursText({ days, open, close }, lang), { hero, hero2 } = content.photos;
  return (
    <header className={`hw-hero hero-${layout}`} id="top" data-parallax>
      {layout === "cover" && <div className="hero-bg" data-speed="-0.12"><img src={hero} alt="" fetchPriority="high" /></div>}
      <div className="hw-wrap hw-hero-grid">
        <div className="hw-hero-copy">
          {(address || city) && <a className="pill-loc" href={info.map} target="_blank" rel="noopener noreferrer"><MapPin size={13} /> {[address, city].filter(Boolean).join(" · ")}</a>}
          <h1 className="hw-h1" aria-label={slogan}>{lines.map((l, i) => <span key={i} className="ln" aria-hidden><span className={i === lines.length - 1 ? "red" : ""}>{l}</span></span>)}</h1>
          <p className="hw-lead">{rich("heroLead")}</p>
          <div className="hw-ctas">
            {ordering
              ? <Link to="/r/$slug/carta" params={{ slug }} className="btn-fire">{t("seeMenu")} <ArrowRight size={17} /></Link>
              : <a href={info.wa()} target="_blank" rel="noopener noreferrer" className="btn-fire">{t("orderWa")} <ArrowRight size={17} /></a>}
            {whatsapp && <a href={info.wa()} target="_blank" rel="noopener noreferrer" className="btn-ghost"><MessageCircle size={17} /> {info.phone}</a>}
          </div>
          <p className="hero-hours"><Clock3 size={15} /> <b>{h.time}</b> {h.days}</p>
        </div>
        {layout !== "cover" && (
          <div className="hero-art" data-speed="-0.08">
            {layout === "plate" ? (
              <div className="hw-plate">
                <svg className="hw-plate-text" viewBox="0 0 652 652" aria-hidden>
                  <defs><path id="my-circle" d="M326,326 m-300,0 a300,300 0 1,1 600,0 a300,300 0 1,1 -600,0" /></defs>
                  <text><textPath href="#my-circle">{listText(text("marquee")).map((w) => `${w} ✦ `).join("")}</textPath></text>
                </svg>
                <div className="ring r1" /><div className="ring r2" />
                <div className="hw-plate-photo"><img src={hero} alt={`${name}: ${slogan}`} fetchPriority="high" /></div>
              </div>
            ) : (
              <>
                <figure className="hero-a"><img src={hero} alt={`${name}: ${slogan}`} fetchPriority="high" /></figure>
                {layout !== "split" && hero2 && <figure className="hero-b" data-speed="0.12"><img src={hero2} alt="" /></figure>}
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

function Marquee() {
  const { t } = useSiteContent();
  const words = listText(t("marquee"));
  return (
    // The clip keeps the tilted strip from making the page wider than the phone screen.
    <div className="hw-marq-clip" aria-hidden>
      <div className="hw-marq">
        <div data-marquee>
          <div className="hw-marq-run">
            {[0, 1, 2].map((k) => words.map((w) => <span key={`${k}-${w}`}>{w}<i>✦</i></span>))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- PINNED · steps ---------------- */
const STEPS = (["step1", "step2", "step3"] as const);

function Steps() {
  const { content, t, rich } = useSiteContent();
  const steps = STEPS.map((k, i) => ({ n: `0${i + 1}`, t: t(`${k}Title`), d: t(`${k}Text`), img: content.photos[k] }));
  return (
    <section className="hw-steps" data-steps data-count={steps.length} data-step="0" aria-labelledby="steps-title">
      <div className="hw-wrap hw-steps-grid">
        <div>
          <Reveal><span className="eyebrow">{t("stepsEyebrow")}</span></Reveal>
          <Reveal delay={80}><h2 className="hw-h2" id="steps-title">{rich("stepsTitle")}</h2></Reveal>
          <ol className="hw-step-list">
            {steps.map((s, i) => (
              <li key={s.n} className="hw-step" data-i={i}>
                <b>{s.n}</b>
                <div>
                  <h3>{s.t}</h3>
                  <p>{s.d}</p>
                  <div className="hw-step-photo-m"><img src={s.img} alt="" loading="lazy" /></div>
                </div>
              </li>
            ))}
          </ol>
          <div className="hw-step-progress" aria-hidden><i /></div>
        </div>
        <div className="hw-stage" aria-hidden>
          {steps.map((s, i) => (
            <div key={s.n} className="hw-stage-slide" data-i={i}>
              <img src={s.img} alt="" loading="lazy" />
              <div className="hw-stage-cap"><span>{s.n}</span><h3>{s.t}</h3></div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- EXPAND ---------------- */
function Expand({ ordering }: { ordering: boolean }) {
  const { content, t, rich } = useSiteContent(), { slug } = useTenant(), { info } = useBrand();
  return (
    <section className="hw-expand" aria-labelledby="expand-title">
      <div className="hw-expand-frame" data-expand>
        <img data-expand-img src={content.photos.expand} alt="" loading="lazy" />
        <div className="hw-expand-txt">
          <span className="eyebrow gold">{t("expandEyebrow")}</span>
          <h2 id="expand-title">{rich("expandTitle")}</h2>
          <p>{rich("expandText")}</p>
          {ordering ? <Link to="/r/$slug/carta" params={{ slug }} className="btn-fire">{t("expandButton")} <ArrowRight size={17} /></Link> : <a className="btn-fire" href={info.wa()} target="_blank" rel="noopener noreferrer">{t("expandButton")} <ArrowRight size={17} /></a>}
        </div>
      </div>
    </section>
  );
}

/* ---------------- HORIZONTAL · featured dishes ---------------- */
function Rail({ list, onOpen, ordering }: { list: { cat: Category; item: MenuItem }[]; onOpen: Open; ordering: boolean }) {
  const { t } = useSiteContent();
  return (
    <section className="hw-rail" id="destacados" data-rail aria-labelledby="rail-title">
      <div className="hw-wrap hw-rail-head">
        <div>
          <span className="eyebrow gold">{t("featEyebrow")}</span>
          <h2 className="hw-h2" id="rail-title">{t("featTitle")}</h2>
        </div>
        <div className="hw-rail-hint" aria-hidden><span data-rail-count>01</span> / {String(list.length).padStart(2, "0")}<i><b data-rail-bar /></i></div>
      </div>
      <div className="hw-track" data-track>
        {list.map(({ cat, item }, k) => <RailCard key={item.id} cat={cat} item={item} n={k + 1} ordering={ordering} onOpen={(s) => onOpen(cat, item, s)} />)}
      </div>
    </section>
  );
}

function RailCard({ item, cat, n, onOpen, ordering }: { item: MenuItem; cat: Category; n: number; onOpen: (s?: Chosen) => void; ordering: boolean }) {
  const { lang, t } = useLang(), sizes = sizeGroup(item), text = tr(item, lang), img = item.img ?? cat.img;
  const [size, setSize] = useState(sizes?.choices[0]?.id ?? "");
  const now = sizes?.choices.find((c) => c.id === size), go = () => onOpen(sizes && now ? { [sizes.id]: [now.id] } : undefined);
  return (
    <article className={`rcard ${item.soldOut ? "sold" : ""}`}>
      <button className={`rcard-top ${img ? "photo" : `art-${(["red", "gold", "ink"] as const)[n % 3]}`}`} onClick={go} disabled={item.soldOut || !ordering} aria-label={text.name}>
        {img ? <img src={img} alt="" loading="lazy" /> : <UtensilsCrossed size={64} className="wok-ico" aria-hidden />}
        <span className="rcard-n">{String(n).padStart(2, "0")}</span>
        {item.soldOut ? <span className="rcard-chip sold">{t("soldOut")}</span> : item.model ? <span className="rcard-chip"><Box size={12} /> 3D</span> : item.tag && <span className="rcard-chip">{item.tag}</span>}
      </button>
      <div className="rcard-body">
        <h3>{text.name}</h3>
        {text.desc && <p>{text.desc}</p>}
        {sizes && sizes.choices.length > 1 && (
          <div className="sz" role="group" aria-label={sizes.name}>
            {sizes.choices.map((c) => <button key={c.id} className={size === c.id ? "on" : ""} aria-pressed={size === c.id} disabled={!!c.soldOut} onClick={() => { playClickSound(); setSize(c.id); }}>{c.name}</button>)}
          </div>
        )}
        <div className="rcard-foot">
          <b>{now ? fmt(now.price) : <>{variablePrice(item) && <small>{t("from")} </small>}{fmt(fromPrice(item))}</>}</b>
          {ordering && <button className="add" onClick={go} disabled={item.soldOut} aria-label={`${t("add")} ${text.name}`}><Plus size={20} /></button>}
        </div>
      </div>
    </article>
  );
}

/* ---------------- COMBOS · reveal + choices in place ---------------- */
function Combos({ cat, onOpen, ordering }: { cat: Category; onOpen: Open; ordering: boolean }) {
  const { t, rich } = useSiteContent(), top = cat.items.slice(0, 2), others = cat.items.slice(2);
  return (
    <section className="hw-sec" id="combos" aria-labelledby="exec-title">
      <div className="hw-wrap">
        <Reveal><span className="eyebrow">{t("comboEyebrow")}</span></Reveal>
        <Reveal delay={80}><h2 className="hw-h2" id="exec-title">{rich("comboTitle")}</h2></Reveal>
        <div className={`hw-exec ${top.length === 1 ? "one" : ""}`}>
          {top.map((item, i) => <Reveal key={item.id} kind="card" delay={i * 120}><ComboCard item={item} tone={i ? "white" : "red"} ordering={ordering} /></Reveal>)}
        </div>
        {others.length > 0 && <div className="items mt-4">{others.map((it) => <ItemRow key={it.id} item={it} onClick={() => onOpen(cat, it)} />)}</div>}
      </div>
    </section>
  );
}

function ComboCard({ item, tone, ordering }: { item: MenuItem; tone: "red" | "white"; ordering: boolean }) {
  const { add } = useCart(), { name, info } = useBrand(), { lang, t } = useLang(), text = tr(item, lang);
  const [chosen, setChosen] = useState<Chosen>(() => startChoice(item));
  const [missing, setMissing] = useState("");
  const price = priceNow(item, chosen);
  const summary = item.options.flatMap((g) => g.choices.filter((c) => (chosen[g.id] ?? []).includes(c.id)).map((c) => c.name)).join(" + ");
  const submit = () => {
    if (item.soldOut) return;
    const r = pickOptions(item, chosenList(chosen));
    if (!r.ok) { setMissing(r.group ?? ""); toast.error(t("missing", { g: item.options.find((g) => g.id === r.group)?.name ?? "" })); return; }
    add({ itemId: item.id, name: item.name, basePrice: basePrice(item, r.picked), qty: 1, options: r.picked });
    playAddToCartSound();
    toast.success(t("added", { x: text.name }), { description: summary });
    setChosen(startChoice(item));
  };
  return (
    <div className={`exec-card ${tone} ${item.soldOut ? "sold" : ""}`}>
      <span className="exec-price">{fmt(price)}</span>
      <h3>{text.name}</h3>
      {text.desc && <p className="exec-sub">{text.desc}</p>}
      <Options kind="card" item={item} value={chosen} missing={missing} onChange={(c) => { setMissing(""); setChosen(c); }} />
      <div className="exec-cta">
        {needsChoice(item) && summary && <div className="exec-sum"><b>{summary}</b><span>{t("yourChoice")}</span></div>}
        {ordering
          ? <button className="exec-add" onClick={submit} disabled={item.soldOut}>{item.soldOut ? t("soldOut") : `${t("add")} · ${fmt(price)}`}</button>
          : <a className="exec-add" href={info.wa(`¡Hola ${name}! Quiero pedir ${item.name}${summary ? `: ${summary}` : ""}.`)} target="_blank" rel="noopener noreferrer">{t("orderWa")}</a>}
      </div>
    </div>
  );
}

/* ---------------- VISIT ---------------- */
function Visit() {
  const { name, address, city, region, instagram, info, days, open, close, whatsapp } = useBrand(), { lang, t: u } = useLang();
  const { content, t, rich } = useSiteContent();
  return (
    <section className="hw-sec hw-visit" id="visitanos" aria-labelledby="visit-title">
      <div className="hw-wrap">
        <Reveal><span className="eyebrow">{t("visitEyebrow")}</span></Reveal>
        <Reveal delay={80}><h2 className="hw-h2" id="visit-title">{rich("visitTitle")}</h2></Reveal>
        <div className="hw-visit-grid">
          <Reveal kind="photo" className="hw-facade">
            <img data-drift src={content.photos.facade} alt={name} loading="lazy" />
          </Reveal>
          <Reveal kind="card" delay={120} className="hw-info">
            <ul>
              {(address || city) && <li><i><MapPin size={20} /></i><div><small>{u("addressT")}</small><p>{[address, city, region].filter(Boolean).join(", ")}</p></div></li>}
              <li><i><Clock3 size={20} /></i><div><small>{u("hoursT")}</small><p>{hoursText({ days, open, close }, lang).all}</p></div></li>
              {whatsapp && <li><i><WhatsAppIcon size={20} /></i><div><small>WhatsApp</small><p>{info.phone}</p></div></li>}
              {instagram && <li><i><Instagram size={20} /></i><div><small>Instagram</small><p>@{instagram}</p></div></li>}
            </ul>
            <div className="hw-info-actions">
              {(address || city) && <a className="btn-fire" href={info.map} target="_blank" rel="noopener noreferrer"><MapPin size={17} /> {u("directions")}</a>}
              {whatsapp && <a className="btn-wa" href={info.wa()} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={17} /> {u("orderWa")}</a>}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
