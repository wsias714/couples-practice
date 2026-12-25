import { useState } from "react";
import { dayKey, remove, uid, type Data, type DateNight, type Idea } from "../lib/store.ts";
import type { Upd } from "./massage.tsx";

const STEPS = ["Sitter asked", "Sitter confirmed", "Booked or bought"];

/** A plain calendar file. Only offered for a date that is not a surprise. */
function ics(x: DateNight) {
  const day = x.day.replace(/-/g, "");
  const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`);
  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//practice//EN", "BEGIN:VEVENT", `UID:${x.id}@practice`,
    `DTSTAMP:${day}T000000Z`, `DTSTART:${day}T183000`, `DTEND:${day}T213000`, `SUMMARY:${esc(x.title || "Date night")}`,
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type: "text/calendar" }));
  a.download = "date.ics"; a.click();
}

export function Dates({ data, upd, ideas }: { data: Data; upd: Upd; ideas: Idea[] }) {
  const today = dayKey(new Date());
  const [title, setTitle] = useState("");
  const [day, setDay] = useState("");
  const [surprise, setSurprise] = useState(true);
  const coming = data.dates.filter((x) => x.day >= today).sort((a, b) => a.day.localeCompare(b.day));
  const past = data.dates.filter((x) => x.day < today).sort((a, b) => b.day.localeCompare(a.day));
  const set = (id: string, f: (x: DateNight) => DateNight) => upd((d) => ({ ...d, dates: d.dates.map((x) => (x.id === id ? f(x) : x)) }));
  const add = () => {
    if (!day) return;
    upd((d) => ({ ...d, dates: [...d.dates, { id: uid(), day, title: title.trim(), surprise, steps: STEPS.map((text) => ({ id: uid(), text, done: false })) }] }));
    setTitle(""); setDay("");
  };
  const nice = (s: string) => new Date(`${s}T12:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

  return (
    <>
      <h1>Dates</h1>
      <p className="mut">About twice a month is a good pace. Some new, some favorites.</p>
      {coming.map((x) => (
        <div className="card" key={x.id}>
          <div className="row"><b>{x.title || "Date night"}</b><span className="tag">{x.surprise ? "surprise" : "they know"}</span></div>
          <div className="mut">{nice(x.day)}</div>
          {x.steps.map((s) => (
            <label key={s.id} className="check"><input type="checkbox" checked={s.done}
              onChange={() => set(x.id, (v) => ({ ...v, steps: v.steps.map((t) => (t.id === s.id ? { ...t, done: !t.done } : t)) }))} /> {s.text}</label>
          ))}
          {!x.surprise && <button className="sec" onClick={() => ics(x)}>Add to calendar</button>}
          <button className="sec" onClick={() => set(x.id, (v) => ({ ...v, surprise: !v.surprise }))}>{x.surprise ? "No longer a surprise" : "Make it a surprise"}</button>
          <button className="sec" onClick={() => upd((d) => remove(d, "dates", x.id))}>Remove</button>
        </div>
      ))}
      <div className="card">
        <h3>Plan one</h3>
        <label>Day<input type="date" value={day} min={today} onChange={(e) => setDay(e.target.value)} /></label>
        <label>What<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="check"><input type="checkbox" checked={surprise} onChange={(e) => setSurprise(e.target.checked)} /> It's a surprise</label>
        <button onClick={add} disabled={!day}>Save</button>
      </div>
      <h2>Ideas</h2>
      {ideas.filter((i) => i.cat === "date").map((i) => (
        <div className="card" key={i.id}>
          <div className="row"><span>{i.text} {i.tag && <span className="tag">{i.tag}</span>}</span><button className="sec" onClick={() => { setTitle(i.text); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Use</button></div>
        </div>
      ))}
      <h2>Two daily rituals</h2>
      <div className="card">
        {(["goodbye", "hello"] as const).map((k) => (
          <label key={k}>{k === "goodbye" ? "At goodbye" : "At hello"}
            <input value={data.rituals[k]} onChange={(e) => upd((d) => ({ ...d, rituals: { ...d.rituals, [k]: e.target.value } }))} /></label>
        ))}
      </div>
      {past.length > 0 && <h2>Past</h2>}
      {past.map((x) => (
        <div className="card" key={x.id}>
          <b>{x.title || "Date night"}</b> <span className="mut">{nice(x.day)}</span>
          <input placeholder="What landed? What didn't?" value={x.after ?? ""} onChange={(e) => set(x.id, (v) => ({ ...v, after: e.target.value }))} />
        </div>
      ))}
    </>
  );
}
