import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { UtensilsCrossed, ArrowLeft, ArrowRightLeft, BellRing, ChefHat, Info, Link2, Minus, Plus, Receipt, Search, Send, Trash2, Users, X } from "lucide-react";
import { playAddToCartSound } from "@/lib/sfx";
import { KitchenAlerts } from "./CajaExtras";
import { uid } from "@/lib/uid";
import { basePrice, choiceLines, fromPrice, needsChoice, pickOptions, variablePrice, type MenuItem, type Picked } from "@/lib/menu";
import { fmt } from "@/lib/money";
import { lsKey } from "@/lib/tenant";
import { chosenList, Options, startChoice, type Chosen } from "@/components/site/Options";
import { priceNow } from "@/components/site/ItemSheet";
import { menuRowsQuery } from "@/lib/menu-query";
import { lineKey, lineName, unitPrice } from "@/lib/order";
import { TABLE_STATE_LABEL, roundReady, tableList, tableState, type TableState } from "@/lib/mesas";
import type { PosTab } from "@/lib/mesas.server";
import type { TeamRole } from "@/lib/team-rules";
import { BACKUP, Pill, ago, beep, clock, kitchenLabel, useNewIds, usePosCall, useStaffLive, useTick } from "./shared";

const TABLES_KEY = ["pos-tables"] as const;

type DLine = { key: string; itemId: string; name: string; basePrice: number; qty: number; options: Picked[]; note: string };
type Draft = { token: string; lines: DLine[]; notes: string };
const draftKey = (tabId: string) => lsKey(`ronda-${tabId}`);
const newDraft = (): Draft => ({ token: uid(), lines: [], notes: "" });
function loadDraft(tabId: string): Draft {
  try { const s = localStorage.getItem(draftKey(tabId)); if (s) { const d = JSON.parse(s) as Draft; if (d && Array.isArray(d.lines) && d.token && d.lines.every((l) => Array.isArray(l.options))) return d; } } catch { /* ignore */ }
  return newDraft();
}
const saveDraft = (tabId: string, d: Draft) => { try { if (d.lines.length || d.notes) localStorage.setItem(draftKey(tabId), JSON.stringify(d)); else localStorage.removeItem(draftKey(tabId)); } catch { /* ignore */ } };

/** Waiter app: table map, the account of each table, new rounds to the kitchen and "plato listo" alerts. */
export type ViewMode = "tarjetas" | "clasico";
const tabLabel = (t: Pick<PosTab, "table" | "extras">) => `Mesa ${[t.table, ...t.extras].join(" + ")}`;

export function MeseroPanel({ role, me, view = "tarjetas" }: { role: TeamRole; me: string; view?: ViewMode | undefined }) {
  useTick(15_000);
  const call = usePosCall();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: TABLES_KEY,
    queryFn: async () => { const r = await call({ action: "tables" }); if (r?.kind !== "tables") throw new Error("Sin datos"); return r; },
    refetchInterval: BACKUP,
    refetchIntervalInBackground: true,
  });
  useStaffLive({ orders: [TABLES_KEY], tables: [TABLES_KEY], alerts: [TABLES_KEY] });
  const [zone, setZone] = useState("Todas");
  const [onlyMine, setOnlyMine] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const data = q.data;
  const myId = data?.me ?? me;
  const tabs = useMemo(() => data?.tabs ?? [], [data]);
  // A joined table shows (and opens) the account of its group.
  const byTable = useMemo(() => new Map(tabs.flatMap((t) => [[t.table, t] as const, ...t.extras.map((x) => [x, t] as const)])), [tabs]);
  const tables = useMemo(() => tableList(data?.zones ?? []), [data?.zones]);
  const zones = useMemo(() => ["Todas", ...new Set(tables.map((t) => t.zone))], [tables]);

  // "Plato listo": a round of my tables (any table for the till) finished in the kitchen.
  const watched = tabs.filter((t) => role !== "mesero" || t.waiterId === myId);
  const readyRounds = watched.flatMap((t) => t.rounds.filter(roundReady).map((r) => ({ id: r.id, table: t.table, round: r.round })));
  useNewIds(readyRounds.map((r) => r.id), (fresh) => {
    beep(3);
    for (const id of fresh) { const r = readyRounds.find((x) => x.id === id); if (r) toast.success(`Mesa ${r.table}: ronda ${r.round ?? ""} lista para llevar`, { duration: 8000 }); }
  });

  const shown = tables.filter((t) => (zone === "Todas" || t.zone === zone) && (!onlyMine || byTable.get(t.n)?.waiterId === myId));
  const counts = tables.reduce((acc, t) => { acc[tableState(byTable.get(t.n))]++; return acc; }, { free: 0, open: 0, bill: 0, ready: 0 } as Record<TableState, number>);
  const refresh = () => qc.invalidateQueries({ queryKey: TABLES_KEY });

  if (q.isLoading) return <section className="pos-wrap"><p className="py-10 text-center text-muted-foreground">Cargando las mesas…</p></section>;
  if (q.isError || !data) return <section className="pos-wrap"><p className="py-10 text-center text-destructive">{q.error instanceof Error ? q.error.message : "No se pudieron cargar las mesas."}</p></section>;

  return (
    <section className="pos-wrap space-y-4">
      <KitchenAlerts alerts={data.alerts} />
      <div className="mesa-legend">
        <span className="free">{counts.free} libres</span>
        <span className="open">{counts.open} ocupadas</span>
        <span className="bill">{counts.bill} cuenta</span>
        <span className="ready">{counts.ready} listas</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {zones.length > 2 && zones.map((z) => <button key={z} type="button" className={`qr-seg ${zone === z ? "on" : ""}`} onClick={() => setZone(z)}>{z}</button>)}
        {role === "mesero" && <button type="button" className={`qr-seg ${onlyMine ? "on" : ""}`} onClick={() => setOnlyMine(!onlyMine)}>Mis mesas</button>}
      </div>
      {readyRounds.length > 0 && (
        <div className="mesa-ready" role="status"><BellRing size={18} /> Listo para llevar: {readyRounds.map((r) => `Mesa ${r.table}`).filter((v, i, a) => a.indexOf(v) === i).join(", ")}</div>
      )}
      <div className={`mesa-grid ${view === "clasico" ? "list" : ""}`}>
        {shown.map((t) => {
          const tab = byTable.get(t.n);
          const st = tableState(tab);
          const joined = !!tab && tab.table !== t.n;
          return (
            <button key={t.n} type="button" className={`mesa ${st}`} onClick={() => setSelected(tab?.table ?? t.n)} aria-label={`Mesa ${t.n}: ${TABLE_STATE_LABEL[st]}${joined ? `, unida a la Mesa ${tab!.table}` : ""}`}>
              <b>{t.n}</b>
              {tab ? (joined ? <small><Link2 size={11} className="inline" /> Unida a {tab.table}</small> : <>
                <span>{fmt(tab.subtotal)}{tab.extras.length ? <small> · +{tab.extras.join("+")}</small> : null}</span>
                <small>{tab.waiter || "—"} · {ago(tab.openedAt).replace("hace ", "")}</small>
              </>) : <small>Libre</small>}
              {st === "ready" && <i aria-hidden><ChefHat size={14} /></i>}
              {st === "bill" && <i aria-hidden><Receipt size={14} /></i>}
            </button>
          );
        })}
      </div>
      {shown.length === 0 && <p className="pos-empty">{onlyMine ? "No tienes mesas abiertas." : "No hay mesas en el mapa. Configúralas en Ajustes de caja → Mesas."}</p>}

      {selected && (
        <TableView key={selected} table={selected} zone={tables.find((t) => t.n === selected)?.zone ?? ""} tab={byTable.get(selected) ?? null}
          tables={tables.map((t) => t.n)} busyTables={new Set(byTable.keys())} onClose={() => setSelected(null)} onChanged={refresh}
          onMoved={(n) => setSelected(n)} view={view} />
      )}
    </section>
  );
}

function TableView({ table, zone, tab, tables, busyTables, onClose, onChanged, onMoved, view }: {
  table: string; zone: string; tab: PosTab | null; tables: string[]; busyTables: Set<string>;
  onClose: () => void; onChanged: () => void; onMoved: (n: string) => void; view: ViewMode;
}) {
  const call = usePosCall();
  const [guests, setGuests] = useState(2);
  const [draft, setDraft] = useState<Draft>(() => (tab ? loadDraft(tab.id) : newDraft()));
  const [picking, setPicking] = useState(false);
  const [moving, setMoving] = useState(false);
  // Big groups: extra free tables joined to this account (chosen when opening, or later).
  const [joining, setJoining] = useState(false);
  const [extras, setExtras] = useState<string[]>(tab?.extras ?? []);
  useEffect(() => { setExtras(tab?.extras ?? []); }, [tab?.extras.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const freeOthers = tables.filter((n) => n !== table && (!busyTables.has(n) || tab?.extras.includes(n)));
  const toggleExtra = (n: string) => setExtras((x) => (x.includes(n) ? x.filter((y) => y !== n) : [...x, n].sort((a, b) => Number(a) - Number(b))));
  useEffect(() => { if (tab) saveDraft(tab.id, draft); }, [draft, tab?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (tab) setDraft(loadDraft(tab.id)); }, [tab?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !picking) onClose(); };
    addEventListener("keydown", k);
    return () => { document.body.style.overflow = ""; removeEventListener("keydown", k); };
  }, [picking, onClose]);

  const mut = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => fn(),
    onSettled: onChanged,
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo completar"),
  });
  const run = (fn: () => Promise<unknown>) => mut.mutate(fn);
  const draftTotal = draft.lines.reduce((s, l) => s + unitPrice(l) * l.qty, 0);
  const draftCount = draft.lines.reduce((s, l) => s + l.qty, 0);
  const st = tableState(tab);

  const addLine = (l: Omit<DLine, "key">) => setDraft((d) => {
    const key = lineKey(l.itemId, l.options, l.note);
    const found = d.lines.find((x) => x.key === key);
    return { ...d, lines: found ? d.lines.map((x) => (x.key === key ? { ...x, qty: Math.min(30, x.qty + l.qty) } : x)) : [...d.lines, { ...l, key }] };
  });
  const setQty = (key: string, qty: number) => setDraft((d) => ({ ...d, lines: qty < 1 ? d.lines.filter((x) => x.key !== key) : d.lines.map((x) => (x.key === key ? { ...x, qty: Math.min(30, qty) } : x)) }));
  const setNote = (key: string, note: string) => setDraft((d) => ({ ...d, lines: d.lines.map((x) => (x.key === key ? { ...x, note: note.slice(0, 120) } : x)) }));

  const send = () => tab && run(async () => {
    const lines = draft.lines.map((l) => ({ itemId: l.itemId, name: l.name, basePrice: l.basePrice, qty: l.qty, options: l.options, note: l.note.trim() }));
    const r = await call({ action: "sendRound", tabId: tab.id, token: draft.token, lines, notes: draft.notes });
    if (r?.kind === "tab") { setDraft(newDraft()); try { localStorage.removeItem(draftKey(tab.id)); } catch { /* ignore */ } toast.success(`Ronda enviada a cocina · Mesa ${table}`); }
  });

  return (
    <div className="mesa-sheet" role="dialog" aria-modal="true" aria-label={`Mesa ${table}`}>
      <header className="mesa-sheet-head">
        <button type="button" className="icon-btn ghost" onClick={onClose} aria-label="Volver al mapa"><ArrowLeft size={20} /></button>
        <div className="min-w-0 flex-1">
          <h3>{tab ? tabLabel(tab) : `Mesa ${table}`} {zone && <small>· {zone}</small>}</h3>
          <p>{tab ? `${tab.waiter || "—"} · abierta ${ago(tab.openedAt)}${tab.guests ? ` · ${tab.guests} personas` : ""}` : "Libre"}</p>
        </div>
        <Pill tone={st === "free" ? "muted" : st === "ready" ? "green" : st === "bill" ? "red" : "amber"}>{TABLE_STATE_LABEL[st]}</Pill>
      </header>

      <div className="mesa-sheet-body">
        {!tab ? (
          <div className="pos-card space-y-4 text-center">
            <p className="text-sm text-muted-foreground">¿Cuántas personas se sientan? (opcional)</p>
            <div className="mesa-stepper mx-auto">
              <button type="button" aria-label="Menos personas" onClick={() => setGuests((g) => Math.max(1, g - 1))}><Minus size={18} /></button>
              <b><Users size={16} /> {guests}</b>
              <button type="button" aria-label="Más personas" onClick={() => setGuests((g) => Math.min(50, g + 1))}><Plus size={18} /></button>
            </div>
            <div className="text-left">
              <button type="button" className={`qr-seg ${joining ? "on" : ""}`} onClick={() => setJoining(!joining)}><Link2 size={14} className="mr-1 inline" /> Unir con otras mesas (grupo grande)</button>
              {joining && <div className="mesa-pick mt-2">
                {freeOthers.map((n) => <button key={n} type="button" className={extras.includes(n) ? "on" : ""} aria-pressed={extras.includes(n)} onClick={() => toggleExtra(n)}>{n}</button>)}
                {freeOthers.length === 0 && <p className="text-sm text-muted-foreground">No hay otras mesas libres.</p>}
              </div>}
            </div>
            <button className="btn-fire w-full !py-3" disabled={mut.isPending} onClick={() => run(async () => { await call({ action: "openTab", table, guests, extras: joining ? extras : [] }); toast.success(joining && extras.length ? `Mesas ${[table, ...extras].join(" + ")} abiertas como una sola cuenta` : `Mesa ${table} abierta`); setPicking(true); })}>
              {joining && extras.length ? `Abrir mesas ${[table, ...extras].join(" + ")}` : `Abrir mesa ${table}`}
            </button>
          </div>
        ) : (
          <>
            {/* New round */}
            <div className="pos-card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="pos-h !mb-0">Nueva ronda {draftCount > 0 && <span>{draftCount}</span>}</h4>
                <button type="button" className="btn-fire !px-4 !py-2" onClick={() => setPicking(true)}><Plus size={16} /> Agregar platos</button>
              </div>
              {draft.lines.length === 0 ? <p className="text-sm text-muted-foreground">Toca «Agregar platos» para armar la ronda.</p> : (
                <ul className="mesa-draft">
                  {draft.lines.map((l) => (
                    <li key={l.key}>
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <b>{lineName(l)}</b>
                          {choiceLines(l.options, fmt).map((x) => <small key={x}>{x}</small>)}
                        </div>
                        <span className="font-bold">{fmt(unitPrice(l) * l.qty)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="mesa-stepper sm">
                          <button type="button" aria-label="Quitar uno" onClick={() => setQty(l.key, l.qty - 1)}>{l.qty === 1 ? <Trash2 size={14} /> : <Minus size={14} />}</button>
                          <b>{l.qty}</b>
                          <button type="button" aria-label="Agregar uno" onClick={() => setQty(l.key, l.qty + 1)}><Plus size={14} /></button>
                        </div>
                        <input className="adm-field !py-1.5 text-sm" placeholder="Nota (sin cebolla…)" maxLength={120} value={l.note} onChange={(e) => setNote(l.key, e.target.value)} aria-label={`Nota para ${l.name}`} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {draft.lines.length > 0 && <>
                <input className="adm-field text-sm" placeholder="Nota para cocina de toda la ronda (opcional)" maxLength={200} value={draft.notes} onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))} />
                <button className="btn-fire w-full !py-3" disabled={mut.isPending} onClick={send}><Send size={16} /> Enviar a cocina · {fmt(draftTotal)}</button>
              </>}
            </div>

            {/* Rounds already sent */}
            {tab.rounds.length > 0 && (
              <div className="space-y-2">
                <h4 className="pos-sub">Rondas enviadas</h4>
                {tab.rounds.map((r) => (
                  <article key={r.id} className={`mesa-round ${r.status === "cancelled" ? "cancelled" : ""} ${roundReady(r) ? "ready" : ""}`}>
                    <header>
                      <b>Ronda {r.round}</b><span>{clock(r.kitchenSentAt ?? r.createdAt)}{r.source === "web" ? " · pedido web" : r.waiter ? ` · ${r.waiter}` : ""}</span>
                      {r.status === "cancelled" ? <Pill tone="red">Cancelada</Pill> : r.servedAt ? <Pill tone="green">Entregada</Pill> : <Pill tone={r.kitchen === "done" ? "green" : r.kitchen === "none" ? "muted" : "amber"}><ChefHat size={12} /> {kitchenLabel(r.kitchen)}</Pill>}
                    </header>
                    <ul>{r.items.map((i) => <li key={i.id}><b>{i.qty}×</b> {i.name}{choiceLines(i.options).map((x) => <small key={x}> · {x}</small>)}{i.note && <small className="note"> · {i.note}</small>}</li>)}</ul>
                    {roundReady(r) && <button className="btn-fire w-full !py-2.5" disabled={mut.isPending} onClick={() => run(async () => { await call({ action: "served", id: r.id }); toast.success("Ronda entregada"); })}>Ya la llevé a la mesa</button>}
                  </article>
                ))}
              </div>
            )}

            <div className="pos-card space-y-1 text-sm">
              <div className="flex justify-between"><span>Consumo de la mesa</span><b>{fmt(tab.subtotal)}</b></div>
              {tab.paid > 0 && <div className="flex justify-between"><span>Pagado</span><b>{fmt(tab.paid)}</b></div>}
              {tab.paid > 0 && <div className="flex justify-between text-base"><span className="font-bold">Saldo</span><b>{fmt(tab.remaining)}</b></div>}
            </div>

            <div className="mesa-actions">
              {tab.status === "open" && tab.subtotal > 0 && <button className="pos-btn" disabled={mut.isPending} onClick={() => run(async () => { await call({ action: "requestBill", tabId: tab.id }); toast.success("La caja ya sabe que la mesa pidió la cuenta"); })}><Receipt size={15} /> Pidió la cuenta</button>}
              <button className="pos-btn" onClick={() => { setJoining(!joining); setMoving(false); }}><Link2 size={15} /> Unir mesas libres</button>
              <button className="pos-btn" onClick={() => { setMoving(!moving); setJoining(false); }}><ArrowRightLeft size={15} /> Cambiar o unir cuentas</button>
              {tab.subtotal === 0 && !tab.receipts.some((r) => !r.voided) && <button className="pos-btn danger" disabled={mut.isPending} onClick={() => run(async () => { await call({ action: "releaseTab", tabId: tab.id }); toast.success(`Mesa ${table} libre`); onClose(); })}><X size={15} /> Liberar mesa</button>}
            </div>
            {joining && (
              <div className="pos-card space-y-2">
                <p className="text-sm">Elige las mesas libres que se juntan a esta cuenta (toca de nuevo para separarlas).</p>
                <div className="mesa-pick">
                  {freeOthers.map((n) => <button key={n} type="button" className={extras.includes(n) ? "on" : ""} aria-pressed={extras.includes(n)} onClick={() => toggleExtra(n)}>{n}</button>)}
                </div>
                <button className="btn-fire w-full" disabled={mut.isPending} onClick={() => run(async () => { await call({ action: "setExtras", tabId: tab.id, extras }); toast.success(extras.length ? `Mesas unidas: ${[table, ...extras].join(" + ")}` : "Mesas separadas"); setJoining(false); })}>Guardar</button>
              </div>
            )}
            {moving && (
              <div className="pos-card space-y-2">
                <p className="text-sm">Elige la mesa de destino. Si está ocupada, las dos cuentas se unen en esa mesa.</p>
                <div className="mesa-pick">
                  {tables.filter((n) => n !== table).map((n) => (
                    <button key={n} type="button" className={busyTables.has(n) ? "busy" : ""} disabled={mut.isPending}
                      onClick={() => run(async () => { const r = await call({ action: "moveTab", tabId: tab.id, table: n }); if (r?.kind === "moved") { toast.success(r.merged ? `Cuenta unida a la Mesa ${n}` : `Cuenta pasada a la Mesa ${n}`); setMoving(false); onMoved(n); } })}>{n}</button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
      {picking && tab && <Picker onClose={() => setPicking(false)} onAdd={addLine} count={draftCount} total={draftTotal} view={view} />}
    </div>
  );
}

/** Menu picker: photos and details of each dish (read only), search and categories; dishes with sizes or choices ask before adding. */
function Picker({ onClose, onAdd, count, total, view }: { onClose: () => void; onAdd: (l: Omit<DLine, "key">) => void; count: number; total: number; view: ViewMode }) {
  const { data } = useQuery(menuRowsQuery);
  const menu = data?.menu ?? [];
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [choosing, setChoosing] = useState<MenuItem | null>(null);
  const [details, setDetails] = useState<(MenuItem & { photo: string | undefined }) | null>(null);
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const list = menu.flatMap((c) => c.items.map((i) => ({ ...i, cat: c.id, photo: i.img || c.img }))).filter((i) => (cat === "all" || i.cat === cat) && (!q.trim() || norm(i.name).includes(norm(q.trim()))));
  // Clear feedback for the waiter: sound plus "Pedido agregado" (one message at a time, it does not pile up).
  const added = (l: Omit<DLine, "key">) => {
    onAdd(l);
    playAddToCartSound();
    toast.success(`Pedido agregado: ${l.qty > 1 ? `${l.qty}× ` : ""}${l.name}`, { id: "mesa-added", duration: 1600 });
  };
  const quickAdd = (i: MenuItem) => {
    if (i.options.length) { setChoosing(i); return; }
    added({ itemId: i.id, name: i.name, basePrice: i.price, qty: 1, options: [], note: "" });
  };
  const price = (i: MenuItem) => <>{variablePrice(i) && <small>desde </small>}{fmt(fromPrice(i))}</>;
  return (
    <div className="mesa-picker" role="dialog" aria-modal="true" aria-label="Agregar platos">
      <header className="mesa-sheet-head">
        <button type="button" className="icon-btn ghost" onClick={onClose} aria-label="Volver a la mesa"><ArrowLeft size={20} /></button>
        <label className="relative min-w-0 flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input className="adm-field !pl-9" placeholder="Buscar plato…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar plato" />
        </label>
      </header>
      <nav className="mesa-cats" aria-label="Categorías">
        <button type="button" className={cat === "all" ? "on" : ""} onClick={() => setCat("all")}>Todo</button>
        {menu.map((c) => <button key={c.id} type="button" className={cat === c.id ? "on" : ""} onClick={() => setCat(c.id)}>{c.name}</button>)}
      </nav>
      {view === "tarjetas" ? (
        <ul className="mesa-cards">
          {list.map((i) => (
            <li key={i.id} className={i.soldOut ? "out" : ""}>
              <button type="button" className={`mesa-card-img ${i.photo ? "" : "none"}`} onClick={() => setDetails(i)} aria-label={`Ver detalles de ${i.name}`}>
                {i.photo ? <img src={i.photo} alt="" loading="lazy" /> : <UtensilsCrossed size={26} strokeWidth={1.5} aria-hidden />}
                {i.soldOut && <span className="mesa-card-out">Agotado</span>}
              </button>
              <div className="mesa-card-body">
                <b>{i.name}</b>
                <span className="font-bold">{price(i)}</span>
                {needsChoice(i) && !i.soldOut && <small>{i.options.filter((g) => g.kind === "size" || g.min > 0).map((g) => g.name).join(" · ")}</small>}
              </div>
              <div className="mesa-card-acts">
                <button type="button" className="pos-btn" onClick={() => setDetails(i)}><Info size={14} /> Detalles</button>
                <button type="button" className="btn-fire !px-3 !py-2" disabled={i.soldOut} onClick={() => quickAdd(i)} aria-label={`Agregar ${i.name}`}><Plus size={16} /> Agregar</button>
              </div>
            </li>
          ))}
          {list.length === 0 && <li className="pos-empty">No hay platos con ese nombre.</li>}
        </ul>
      ) : (
        <ul className="mesa-items">
          {list.map((i) => (
            <li key={i.id} className="flex items-stretch">
              <button type="button" disabled={i.soldOut} onClick={() => quickAdd(i)} className="min-w-0 flex-1">
                <span className="min-w-0 flex-1"><b>{i.name}</b>{i.soldOut ? <small className="text-destructive">Agotado</small> : needsChoice(i) && <small>{i.options.filter((g) => g.kind === "size" || g.min > 0).map((g) => g.name).join(" · ")}</small>}</span>
                <span className="text-right font-bold">{price(i)}</span>
                {!i.soldOut && <Plus size={18} className="shrink-0 text-primary" />}
              </button>
              <button type="button" className="mesa-info" onClick={() => setDetails(i)} aria-label={`Ver detalles de ${i.name}`}><Info size={17} /></button>
            </li>
          ))}
          {list.length === 0 && <li className="pos-empty">No hay platos con ese nombre.</li>}
        </ul>
      )}
      <footer className="mesa-picker-foot">
        <span key={count} className="mesa-count" aria-live="polite">{count} {count === 1 ? "plato" : "platos"} · <b>{fmt(total)}</b></span>
        <button className="btn-fire !px-5 !py-2.5" onClick={onClose}>Listo</button>
      </footer>
      {details && (
        <div className="mesa-choice-wrap" role="dialog" aria-modal="true" aria-label={details.name} onClick={() => setDetails(null)}>
          <div className="mesa-choice" onClick={(e) => e.stopPropagation()}>
            {details.photo && <img src={details.photo} alt="" className="mesa-detail-img" />}
            <div className="flex items-start justify-between gap-2"><h4>{details.name}</h4><button type="button" className="icon-btn ghost" onClick={() => setDetails(null)} aria-label="Cerrar"><X size={18} /></button></div>
            <p className="text-lg font-bold">{price(details)}</p>
            {details.desc && <p className="text-sm">{details.desc}</p>}
            {details.serves && <p className="text-sm text-muted-foreground">Porción: {details.serves}</p>}
            {details.tag && <p className="text-sm text-muted-foreground">{details.tag}</p>}
            {details.soldOut ? <p className="text-sm font-bold text-destructive">Agotado</p>
              : <button className="btn-fire w-full !py-3" onClick={() => { const d = details; setDetails(null); quickAdd(d); }}><Plus size={16} /> Agregar</button>}
          </div>
        </div>
      )}
      {choosing && <Choice item={choosing} onClose={() => setChoosing(null)} onAdd={(l) => { added(l); setChoosing(null); }} />}
    </div>
  );
}

function Choice({ item, onClose, onAdd }: { item: MenuItem; onClose: () => void; onAdd: (l: Omit<DLine, "key">) => void }) {
  const [chosen, setChosen] = useState<Chosen>(() => startChoice(item));
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const r = pickOptions(item, chosenList(chosen)), price = priceNow(item, chosen);
  return (
    <div className="mesa-choice-wrap" role="dialog" aria-modal="true" aria-label={item.name} onClick={onClose}>
      <div className="mesa-choice" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2"><h4>{item.name}</h4><button type="button" className="icon-btn ghost" onClick={onClose} aria-label="Cerrar"><X size={18} /></button></div>
        <Options item={item} value={chosen} onChange={setChosen} />
        <input className="adm-field text-sm" placeholder="Nota (opcional)" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="flex items-center gap-3">
          <div className="mesa-stepper">
            <button type="button" aria-label="Menos" onClick={() => setQty((x) => Math.max(1, x - 1))}><Minus size={16} /></button>
            <b>{qty}</b>
            <button type="button" aria-label="Más" onClick={() => setQty((x) => Math.min(30, x + 1))}><Plus size={16} /></button>
          </div>
          <button className="btn-fire flex-1 !py-3" disabled={!r.ok}
            onClick={() => { if (r.ok) onAdd({ itemId: item.id, name: item.name, basePrice: basePrice(item, r.picked), qty, options: r.picked, note: note.trim() }); }}>
            {r.ok ? `Agregar · ${fmt(price * qty)}` : `Elige: ${item.options.find((g) => g.id === r.group)?.name ?? "una opción"}`}
          </button>
        </div>
      </div>
    </div>
  );
}
