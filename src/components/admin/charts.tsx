import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { across, flat, HUE, hueAt, type Hue } from "@/lib/hues";

/** Every chart of the restaurant panel and of the Super Admin. Hand-made SVG, drawn at its real size. */
const plain = (n: number) => n.toLocaleString("es-CO"), ALL = Object.keys(HUE) as Hue[];
export const paint = (h: Hue) => `url(#ch-${h})`;
/** Gradients shared by the whole page: put it once, above the charts. */
export const Defs = () => <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden><defs>{ALL.map((h) => <linearGradient key={h} id={`ch-${h}`} x2="0" y2="1"><stop stopColor={HUE[h][0]} /><stop offset="1" stopColor={HUE[h][1]} /></linearGradient>)}
  {ALL.map((h) => <linearGradient key={h} id={`ch-a-${h}`} x2="0" y2="1"><stop stopColor={flat(h)} stopOpacity=".58" /><stop offset="1" stopColor={flat(h)} stopOpacity=".03" /></linearGradient>)}</defs></svg>;
/** Letters are never shrunk on a phone: the drawing follows the width of its box. */
export function useWidth(first: number) {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(first);
  useEffect(() => { const el = ref.current; if (!el) return; const o = new ResizeObserver(([e]) => { const n = Math.round(e!.contentRect.width); if (n) setW(n); }); o.observe(el); return () => o.disconnect(); }, []);
  return [ref, w] as const;
}

/** A solid column with two lit sides. */
export function Prism({ w = 92, h, hue, text }: { w?: number; h: number; hue: Hue; text?: string }) {
  const c = w / 2, d = Math.round(w * 0.2), g = paint(hue), side = `M${w} ${d}L${c} ${2 * d}V${2 * d + h}L${w} ${d + h}Z`;
  return <svg className="ch-prism" width={w} height={h + 2 * d} viewBox={`0 0 ${w} ${h + 2 * d}`} aria-hidden><path d={`M0 ${d}L${c} ${2 * d}V${2 * d + h}L0 ${d + h}Z`} fill={g} /><path d={side} fill={g} /><path d={side} opacity=".3" /><path d={`M0 ${d}L${c} 0L${w} ${d}L${c} ${2 * d}Z`} fill={g} /><path d={`M0 ${d}L${c} 0L${w} ${d}L${c} ${2 * d}Z`} fill="#fff" opacity=".32" />{text && <text x={w * 0.25} y={h + d - 4} textAnchor="middle">{text}</text>}</svg>;
}
/** One solid column per month or day, with its value on top. */
export function Prisms({ list, show = plain, height = 170 }: { list: { key: string; label: string; n: number; hue?: Hue; tip?: string }[]; show?: (n: number) => string; height?: number }) {
  const [box, W] = useWidth(600), max = Math.max(1, ...list.map((x) => x.n)), w = Math.max(24, Math.min(62, (W / list.length) * 0.62));
  // The newest is at the end: on a phone it starts there.
  useEffect(() => { const el = box.current; if (el) el.scrollLeft = el.scrollWidth; }, [W, list.length, box]);
  return <div className={`ch-prs ${list.length > 8 ? "many" : ""}`} ref={box}>{list.map((x) => <div key={x.key} title={x.tip ?? `${x.label}: ${show(x.n)}`}><b>{x.n ? show(x.n) : ""}</b>{x.n > 0 ? <Prism key={x.n} w={w} h={Math.max(4, (x.n / max) * height)} hue={x.hue ?? "vio"} /> : <hr style={{ width: w }} />}<small>{x.label}</small></div>)}</div>;
}
/** Pointed hills, for few and very different amounts. */
export function Peaks({ list, height = 168 }: { list: { key: string; label: string; n: number; hue: Hue }[]; height?: number }) {
  const [box, W] = useWidth(454), max = Math.max(1, ...list.map((x) => x.n)), s = W / Math.max(1, list.length), r = Math.min(40, s * 0.62), B = height + 38, every = Math.max(1, Math.ceil(38 / s));
  return <div ref={box} className="ch"><svg width={W} height={B + 30} viewBox={`0 0 ${W} ${B + 30}`} role="img" aria-label={list.map((x) => `${x.label}: ${x.n}`).join(", ")}><line x1="0" x2={W} y1={B} y2={B} className="gr" />{list.map((x, i) => { const c = s * (i + 0.5), h = (x.n / max) * height, y = B - h, m = B - Math.min(20, h * 0.4); return <g key={x.key}>{x.n > 0 && <><path d={`M${c - r} ${B}Q${c - r / 4} ${m} ${c} ${y}Q${c + r / 4} ${m} ${c + r} ${B}Z`} fill={paint(x.hue)} /><path d={`M${c} ${y}Q${c + r / 4} ${m} ${c + r} ${B}H${c}Z`} opacity=".22" /></>}{(x.n > 0 || list.length < 8) && <text x={c} y={y - 9} textAnchor="middle" className={s > 40 ? "big" : "mid"}>{plain(x.n)}</text>}{i % every === 0 && <text x={c} y={B + 22} textAnchor="middle">{x.label}</text>}</g>; })}</svg></div>;
}
/** Part of a whole. */
export function Ring({ part, hue, size = 118, label }: { part: number | null; hue: Hue; size?: number; label?: string }) {
  const c = size / 2, t = Math.round(size * 0.11), o = size > 90, r = c - t / 2 - (o ? 8.5 : 1), L = 2 * Math.PI * r, p = Math.min(1, Math.max(0, part ?? 0));
  return <svg className="ch-ring" style={{ fontSize: Math.round(size * (p === 1 ? 0.17 : 0.2)) }} width={size} height={size} viewBox={`0 0 ${size} ${size}`} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>{o && <circle cx={c} cy={c} r={c - 3} className="o" />}<circle cx={c} cy={c} r={r} className="t" strokeWidth={t} />{p > 0 && <circle cx={c} cy={c} r={r} stroke={paint(hue)} strokeWidth={t} strokeDasharray={`${L * p} ${L}`} transform={`rotate(-90 ${c} ${c})`} />}<text x={c} y={c} dy=".36em" textAnchor="middle">{part == null ? "—" : `${Math.round(p * 100)}%`}</text></svg>;
}
export const Key = ({ list }: { list: [string, Hue][] }) => <div className="ch-key">{list.map(([name, h]) => <span key={name}><i style={{ background: flat(h) }} />{name}</span>)}</div>;

export type Line = { name: string; hue: Hue; values: number[]; /** What it is compared with: dotted and without filling. */ was?: boolean };
/** Amounts over time. The first line gives the tone; pointing at a day shows its exact numbers. */
export function Area({ labels, long = labels, lines, height = 314, show = plain, short = show, what, head = "Día", bare }: { labels: string[]; long?: string[]; lines: Line[]; height?: number; show?: (n: number) => string; /** For the axis, when the full amount is too long. */ short?: (n: number) => string; what: string; head?: string; /** Without the table under it. */ bare?: boolean }) {
  const [box, W] = useWidth(700), [on, setOn] = useState<number | null>(null), n = labels.length;
  const max = Math.max(1, ...lines.flatMap((l) => l.values)), raw = max / 4, unit = 10 ** Math.floor(Math.log10(Math.max(1, raw))), step = Math.max(1, ([1, 2, 2.5, 5, 10].find((k) => k * unit >= raw && Number.isInteger(k * unit)) ?? 10) * unit), top = Math.ceil(max / step) * step, marks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const L = 18 + Math.max(...marks.map((m) => short(m).length)) * 7.6, R = W - 16, B = height - 34, T = 48, X = (i: number) => (n === 1 ? (L + R) / 2 : L + (i * (R - L)) / (n - 1)), Y = (v: number) => B - (v / top) * (B - T), dx = n > 1 ? ((R - L) / (n - 1)) * 0.45 : 0;
  const path = (v: number[]) => v.map((y, i) => (i ? `C${X(i - 1) + dx} ${Y(v[i - 1]!)} ${X(i) - dx} ${Y(y)} ${X(i)} ${Y(y)}` : `M${X(0)} ${Y(y)}`)).join(""), close = `L${X(n - 1)} ${B}L${X(0)} ${B}Z`, total = lines.filter((l) => !l.was).reduce((s, l) => s + l.values.reduce((a, b) => a + b, 0), 0), wide = Math.max(...labels.map((l) => l.length)) * 7.4 + 12, every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((R - L) / wide))));
  const flags: { x: number; y: number; hue: Hue; t: string }[] = [];
  for (const l of lines) { if (l.was) continue; const i = l.values.reduce((b, v, k) => (v > l.values[b]! ? k : b), 0), v = l.values[i] ?? 0; if (v && flags.every((f) => Math.abs(f.x - X(i)) > 70 || Math.abs(f.y - Y(v)) > 46)) flags.push({ x: X(i), y: Y(v), hue: l.hue, t: short(v) }); }
  const at = on == null ? null : Math.min(on, n - 1);
  if (!n) return null;
  return <div className="ch"><div className="ch-area" ref={box} onPointerLeave={() => setOn(null)} onPointerDown={(e) => move(e)} onPointerMove={(e) => move(e)}>
    <svg width={W} height={height} viewBox={`0 0 ${W} ${height}`} role="img" aria-label={`${what}: ${show(total)}`}>{marks.map((m) => <g key={m}><line x1={L} x2={R} y1={Y(m)} y2={Y(m)} className="gr" /><text x={L - 9} y={Y(m) + 4} textAnchor="end">{short(m)}</text></g>)}
      {[...lines].reverse().map((l) => <g key={l.name}>{n > 1 ? <>{!l.was && <path d={path(l.values) + close} fill={`url(#ch-a-${l.hue})`} />}<path d={path(l.values)} fill="none" stroke={flat(l.hue)} strokeWidth={l.was ? 2.5 : 3} strokeLinecap="round" {...(l.was ? { strokeDasharray: "2 7" } : {})} /></> : <circle cx={X(0)} cy={Y(l.values[0]!)} r="6" fill={flat(l.hue)} />}</g>)}
      {at == null && flags.map((f) => { const w = 17 + f.t.length * 8.4, m = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, f.x)); return <g key={f.hue}><line x1={f.x} x2={f.x} y1={f.y} y2={B} stroke={flat(f.hue)} strokeDasharray="3 4" /><circle cx={f.x} cy={f.y} r="6" fill={flat(f.hue)} className="dot" /><rect x={m - w / 2} y={f.y - 40} width={w} height="24" rx="4" className="flag" /><path d={`M${f.x - 6} ${f.y - 17}h12l-6 7Z`} className="flag" /><text x={m} y={f.y - 23} textAnchor="middle" className="ft">{f.t}</text></g>; })}
      {at != null && <g><line x1={X(at)} x2={X(at)} y1={T - 10} y2={B} className="now" />{lines.map((l) => <circle key={l.name} cx={X(at)} cy={Y(l.values[at]!)} r="6" fill={flat(l.hue)} className="dot" />)}</g>}
      {labels.map((l, i) => i % every === 0 && (n < 2 || i === n - 1 || X(n - 1) - X(i) > wide * 0.6) && <text key={i} x={X(i)} y={height - 10} textAnchor={n > 1 && i === n - 1 ? "end" : "middle"}>{l}</text>)}</svg>
    {at != null && <div className="ch-tip" style={X(at) > W / 2 ? { right: W - X(at) + 12 } : { left: X(at) + 12 }}><b>{long[at]}</b>{lines.map((l) => <span key={l.name}><i style={{ background: flat(l.hue) }} />{show(l.values[at]!)} {l.name}</span>)}</div>}</div>
    {!bare && <details><summary>Ver los números · {show(total)} {what}</summary><div><table><thead><tr><th>{head}</th>{lines.map((l) => <th key={l.name}>{l.name[0]!.toUpperCase() + l.name.slice(1)}</th>)}</tr></thead><tbody>{long.map((l, i) => <tr key={i}><td>{l}</td>{lines.map((x) => <td key={x.name}>{show(x.values[i]!)}</td>)}</tr>)}</tbody></table></div></details>}</div>;
  function move(e: React.PointerEvent<HTMLDivElement>) { const x = e.clientX - e.currentTarget.getBoundingClientRect().left; setOn(Math.max(0, Math.min(n - 1, n === 1 ? 0 : Math.round(((x - L) / (R - L)) * (n - 1))))); }
}
/** Small line without axes, next to a big number. */
export function Spark({ values, hue, height = 64 }: { values: number[]; hue: Hue; height?: number }) {
  const [box, W] = useWidth(260), max = Math.max(1, ...values), n = values.length, X = (i: number) => 3 + (i * (W - 6)) / Math.max(1, n - 1), Y = (v: number) => height - 3 - (v / max) * (height - 10), dx = ((W - 6) / Math.max(1, n - 1)) * 0.45;
  const d = values.map((y, i) => (i ? `C${X(i - 1) + dx} ${Y(values[i - 1]!)} ${X(i) - dx} ${Y(y)} ${X(i)} ${Y(y)}` : `M${X(0)} ${Y(y)}`)).join("");
  return <div ref={box}><svg width={W} height={height} viewBox={`0 0 ${W} ${height}`} aria-hidden style={{ display: "block" }}><path d={`${d}L${X(n - 1)} ${height}L${X(0)} ${height}Z`} fill={`url(#ch-a-${hue})`} /><path d={d} fill="none" stroke={flat(hue)} strokeWidth="2.5" strokeLinecap="round" /></svg></div>;
}
/** Numbered list with a thick bar per row. */
export function Bars({ list, show = plain, share, onPick }: { list: { key: string; name: ReactNode; n: number; hue?: Hue; img?: ReactNode; end?: ReactNode; note?: ReactNode }[]; show?: (n: number) => string; /** Also the part of the total. */ share?: boolean; onPick?: ((key: string) => void) | undefined }) {
  const max = Math.max(1, ...list.map((x) => x.n)), all = Math.max(1, list.reduce((s, x) => s + x.n, 0));
  return <ul className="ch-bars">{list.map((x, i) => { const body = <><b>{x.img ?? String(i + 1).padStart(2, "0")}</b><span><em>{x.name}{x.note && <small>{x.note}</small>}</em><strong>{x.end ?? show(x.n)}{share && <small>{Math.round((x.n / all) * 100)} %</small>}</strong><u><i style={{ width: `${(x.n / max) * 100}%`, "--g": across(x.hue ?? hueAt(i)) } as CSSProperties} /></u></span></>; return <li key={x.key}>{onPick ? <button type="button" onClick={() => onPick(x.key)}>{body}</button> : <div>{body}</div>}</li>; })}</ul>;
}
const PIN = "M0 0C-7 -13 -21 -20 -21 -36A21 21 0 1 1 21 -36C21 -20 7 -13 0 0Z";
export const Pin = ({ hue, n }: { hue: Hue; n: string }) => <><path d={PIN} style={{ fill: paint(hue) }} /><circle cy="-36" r="14.5" /><text y="-31" textAnchor="middle" className="pn" {...(n.length > 3 ? { fontSize: 10.5, style: { fontSize: 10.5 } } : {})}>{n}</text></>;
