import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { BellRing, Box, ChefHat, Plus, Wallet } from "lucide-react";
import { fill } from "@/i18n/sales";
import { money } from "@/lib/money";
import { samplePrice } from "@/templates/registry";
import { useSales } from "./context";

const Stage = lazy(() => import("@/components/site/ArViewer").then((m) => ({ default: m.ModelStage })));
const MODEL = { glb: "/t/3d/hamburguesa.glb", usdz: "/t/3d/hamburguesa.usdz", poster: "/t/3d/hamburguesa.webp" };
/**
 * The dish in 3D inside a phone (proportions of a 163.4 x 78 mm one), with what happens in the restaurant around it.
 * Adding the burger changes the order and the till, as in the real product. The model is downloaded when the
 * section is close, or on tap when the visitor saves data.
 */
export function ArPhone() {
  const { t, currency } = useSales(), a = t.ar, d = a.demo, box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false), [n, setN] = useState(2);
  useEffect(() => {
    const c = (navigator as { connection?: { saveData?: boolean } }).connection;
    if (c?.saveData || !box.current) return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setOn(true); io.disconnect(); } }, { rootMargin: "200px" });
    io.observe(box.current); return () => io.disconnect();
  }, []);
  const name = t.hero.dishes[0]![0]!, price = samplePrice(38000, currency), m = (x: number) => money(x, currency);
  const add = () => setN((x) => (x > 8 ? 1 : x + 1));
  return (
    <div className="ap" ref={box}>
      <i className="ap-ring" aria-hidden />
      <div className="ap-phone"><i className="ap-btn l1" aria-hidden /><i className="ap-btn l2" aria-hidden /><i className="ap-btn l3" aria-hidden /><i className="ap-btn r1" aria-hidden />
        <div className="ap-screen">
          <div className="ap-bar" aria-hidden><span>9:41</span><i /><span>{d.table} 7</span></div>
          <div className="ap-stage">{on ? <Suspense fallback={null}><Stage model={MODEL} name={name} orbit="25deg 74deg 105%" texts={{ loading: a.loading, failed: a.failed, ar: a.view, hint: a.hint, phone: a.hint }} /></Suspense>
            : <button type="button" onClick={() => setOn(true)}><img src={MODEL.poster} alt="" loading="lazy" /><span className="btn-fire sm"><Box size={17} /> {a.start}</span></button>}</div>
          <div className="ap-info"><small><Box size={13} aria-hidden /> 3D · {d.real}</small><b>{name}</b>
            <div><strong>{m(price)}</strong><button type="button" onClick={add}><Plus size={16} strokeWidth={3} aria-hidden /> {d.add}</button></div></div>
        </div>
      </div>
      <div className="ap-card a" aria-live="polite"><small><BellRing size={15} aria-hidden /> {d.table} 7</small><span>{d.order}</span><b key={n}>{m(price * n)}</b><em>{n} {n === 1 ? d.one : d.many}</em></div>
      <div className="ap-card b"><small><ChefHat size={15} aria-hidden /> {d.kitchen}</small><span>{d.table} 4</span><b>{d.cooking}</b><em>{d.ago}</em></div>
      <div className="ap-card c"><small><Wallet size={15} aria-hidden /> {d.till}</small><b>{m(price * 13 + price * n)}</b><em>{fill(d.paid, { n: 12 })}</em></div>
    </div>
  );
}
