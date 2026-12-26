/* The home calendar: what happened and what is coming. Marks show that something happened,
   never how many. No totals, no streaks. */
import { useState } from "react";
import { addDays, dayKey, entries, nextOccurrence, remove, uid, weekKey, type Data, type Entry, type Lane, type Occasion } from "../lib/store.ts";
import type { Upd } from "./massage.tsx";

export const LANES: [Lane, string][] = [["say", "Words"], ["do", "Acts"], ["date", "Dates"], ["touch", "Touch"]];
type Zoom = "2w" | "3m" | "1y";
const ZOOMS: [Zoom, string][] = [["2w", "2 weeks"], ["3m", "3 months"], ["1y", "Year"]];
const SPAN: Record<Zoom, number> = { "2w": 14, "3m": 91, "1y": 364 };
const WEEKS: Record<Exclude<Zoom, "2w">, [number, number]> = { "3m": [12, 3], "1y": [51, 4] };
const FROM: Record<Entry["from"], string> = { log: "", plan: "Plan done", date: "Date", massage: "", checkin: "Check-in", note: "Noticed" };

const at = (key: string) => new Date(`${key}T12:00:00`);
export const nice = (key: string) => at(key).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const month = (key: string, style: "short" | "narrow") => at(key).toLocaleDateString(undefined, { month: style });
const weekOf = (key: string) => weekKey(at(key));
const marks = (list: Entry[]) => LANES.filter(([l]) => list.some((e) => e.lane === l));

export function Calendar({ data, upd, occasions }: { data: Data; upd: Upd; occasions: Occasion[] }) {
  const today = dayKey(new Date());
  const [zoom, setZoom] = useState<Zoom>("2w");
  const [anchor, setAnchor] = useState(today);
  const [picked, setPicked] = useState<string | null>(null);
  const [line, setLine] = useState("");
  const [logged, setLogged] = useState("");
  const all = entries(data, today);
  const onDay = (day: string) => all.filter((e) => e.day === day);
  const specialOn = (day: string) => occasions.filter((o) => nextOccurrence(o, day) === day);
  const datesOn = (day: string) => data.dates.filter((x) => x.day === day);
  const move = (dir: number) => { setAnchor(addDays(anchor, dir * SPAN[zoom])); setPicked(null); };

  const log = (kind: Lane, day: string) => {
    upd((d) => ({ ...d, logs: [...d.logs, { id: uid(), day, kind, text: line.trim() || undefined, ts: Date.now() }] }));
    setLine("");
    setLogged(`${LANES.find(([l]) => l === kind)![1]} marked for ${day === today ? "today" : nice(day)}.`);
  };

  const row = (e: Entry, withDay: boolean) => (
    <div className="plan row" key={`${e.from}-${e.id}`}>
      <span>
        <i className={`dot ${e.lane ?? "none"}`} /> {e.text || LANES.find(([l]) => l === e.lane)?.[1]}
        <div className="mut">{[withDay && nice(e.day), FROM[e.from]].filter(Boolean).join(" · ")}</div>
      </span>
      {e.from === "log" && <button className="sec" aria-label="Remove" onClick={() => upd((d) => remove(d, "logs", e.id))}>✕</button>}
    </div>
  );

  const logBar = (day: string) => (
    <>
      <input placeholder={day === today ? "What did you do today? (optional)" : "What was it? (optional)"} value={line} onChange={(e) => { setLine(e.target.value); setLogged(""); }} />
      <div className="logbar">
        {LANES.map(([l, label]) => <button key={l} className="chip" onClick={() => log(l, day)}><i className={`dot ${l}`} /> {label}</button>)}
      </div>
      {logged && <div className="mut" role="status">{logged}</div>}
    </>
  );

  function grid() {
    const start = weekOf(addDays(anchor, -13));
    const end = addDays(weekOf(addDays(anchor, 14)), 6);
    const days: string[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
    return (
      <div className="cal">
        {["S", "M", "T", "W", "T", "F", "S"].map((w, i) => <span className="dow" key={i}>{w}</span>)}
        {days.map((day, i) => {
          const special = specialOn(day);
          const planned = day > today && datesOn(day).length > 0;
          const dots = marks(onDay(day));
          const label = [nice(day), ...special.map((o) => o.title), planned && "date planned", ...dots.map(([, n]) => n)].filter(Boolean).join(", ");
          return (
            <button key={day} aria-label={label} aria-pressed={picked === day}
              className={["day", day > today ? "future" : "", day === today ? "today" : "", picked === day ? "on" : "", planned ? "planned" : ""].join(" ")}
              onClick={() => { setPicked(picked === day ? null : day); setLogged(""); }}>
              <span>{i === 0 || day.endsWith("-01") ? <small>{month(day, "short")} </small> : null}{Number(day.slice(8))}</span>
              <span className="marks">
                {special.length > 0 && <b>★</b>}
                {dots.map(([l]) => <i key={l} className={`dot ${l}`} />)}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  function lanes(z: "3m" | "1y") {
    const [back, ahead] = WEEKS[z];
    const first = addDays(weekOf(anchor), -7 * back);
    const weeks = Array.from({ length: back + ahead + 1 }, (_, i) => addDays(first, 7 * i));
    const byWeek = new Map<string, Entry[]>();
    for (const e of all) byWeek.set(weekOf(e.day), [...(byWeek.get(weekOf(e.day)) ?? []), e]);
    const special = (w: string) => occasions.some((o) => { const n = nextOccurrence(o, w); return !!n && n <= addDays(w, 6); });
    // The first column is labelled only if its month lasts long enough not to collide with the next.
    const tick = (w: string, i: number) =>
      (i === 0 ? w.slice(5, 7) === weeks[3].slice(5, 7) : w.slice(5, 7) !== weeks[i - 1].slice(5, 7)) ? month(w, z === "1y" ? "narrow" : "short") : "";
    const pick = (e: React.MouseEvent<HTMLDivElement>) => {
      const box = e.currentTarget.getBoundingClientRect();
      const i = Math.min(weeks.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * weeks.length)));
      setPicked(weeks[i]);
    };
    const cls = (w: string) => [w > weekOf(today) ? "future" : "", w === weekOf(today) ? "today" : "", picked === w ? "on" : ""].join(" ");
    const cols = { gridTemplateColumns: `repeat(${weeks.length}, 1fr)` };
    return (
      <div className={`lanes z${z}`}>
        <div className="names">{LANES.map(([l, n]) => <span key={l}><i className={`dot ${l}`} /> {n}</span>)}<span>★ Days</span></div>
        <div className="plot" onClick={pick}>
          {LANES.map(([l, n]) => (
            <div className="lane" style={cols} key={l} aria-label={`${n}, by week`}>
              {weeks.map((w) => <span key={w} className={`${cls(w)} ${byWeek.get(w)?.some((e) => e.lane === l) ? l : ""}`} />)}
            </div>
          ))}
          <div className="lane stars" style={cols}>{weeks.map((w) => <span key={w} className={cls(w)}>{special(w) ? "★" : ""}</span>)}</div>
          <div className="lane ticks" style={cols}>{weeks.map((w, i) => <span key={w}>{tick(w, i)}</span>)}</div>
        </div>
      </div>
    );
  }

  function detail() {
    if (zoom !== "2w") {
      if (!picked) return <p className="mut">Tap a week to see what was in it. A filled square means at least one that week.</p>;
      const list = all.filter((e) => weekOf(e.day) === picked);
      const coming = occasions.map((o) => [o, nextOccurrence(o, picked)] as const).filter(([, n]) => n && n <= addDays(picked, 6));
      return (
        <>
          <div className="row"><h3>Week of {nice(picked)}</h3><button className="sec" onClick={() => { setZoom("2w"); setAnchor(picked); setPicked(null); }}>Zoom in</button></div>
          {coming.map(([o, n]) => <div key={o.id} className="plan">★ {o.title} <span className="mut">{nice(n as string)}</span></div>)}
          {!list.length && !coming.length && <p className="mut">Nothing marked.</p>}
          {list.map((e) => row(e, true))}
        </>
      );
    }
    if (picked) {
      return (
        <>
          <h3>{nice(picked)}</h3>
          {specialOn(picked).map((o) => <div key={o.id} className="plan">★ {o.title}</div>)}
          {picked > today && datesOn(picked).map((x) => <div key={x.id} className="plan"><i className="dot date" /> {x.title || "Date night"} <span className="mut">planned</span></div>)}
          {onDay(picked).map((e) => row(e, false))}
          {picked <= today ? logBar(picked) : !specialOn(picked).length && !datesOn(picked).length && <p className="mut">Nothing planned.</p>}
        </>
      );
    }
    const recent = all.filter((e) => e.day >= addDays(today, -13));
    return (
      <>
        <h3>Mark today</h3>
        {logBar(today)}
        <h3>Last 14 days</h3>
        {!recent.length && <p className="mut">Nothing marked yet. Tap a day to add one after the fact.</p>}
        {recent.map((e) => row(e, true))}
      </>
    );
  }

  return (
    <div className="card">
      <div className="chips">
        {ZOOMS.map(([z, label]) => <button key={z} className={zoom === z ? "chip on" : "chip"} onClick={() => { setZoom(z); setPicked(null); }}>{label}</button>)}
      </div>
      <div className="row">
        <button className="sec" aria-label="Earlier" onClick={() => move(-1)}>‹</button>
        <button className="link" onClick={() => { setAnchor(today); setPicked(null); }}>{anchor === today ? "Around today" : "Back to today"}</button>
        <button className="sec" aria-label="Later" onClick={() => move(1)}>›</button>
      </div>
      {zoom === "2w" ? grid() : lanes(zoom)}
      {detail()}
    </div>
  );
}
