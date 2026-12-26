import { useState } from "react";
import { dayKey, remove, uid, upcoming, type Data, type Occasion, type Upcoming } from "../lib/store.ts";
import type { Upd } from "./massage.tsx";
import { nice } from "./Calendar.tsx";

const PREP = ["Decide what to do", "Gift or note", "Sitter asked", "Booked or bought"];
const when = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

export function ComingUp({ data, upd, occasions, open }: { data: Data; upd: Upd; occasions: Occasion[]; open: () => void }) {
  const today = dayKey(new Date());
  const list = upcoming(data, occasions, today, 120).slice(0, 4);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [day, setDay] = useState("");
  const [yearly, setYearly] = useState(true);
  const planned = (u: Upcoming) => data.dates.some((x) => x.day === u.day);
  const start = (u: Upcoming) => upd((d) => ({ ...d, dates: [...d.dates, { id: uid(), day: u.day, title: u.title, surprise: true, steps: PREP.map((text) => ({ id: uid(), text, done: false })) }] }));
  const drop = (id: string) => upd((d) => (d.occasions.some((o) => o.id === id) ? remove(d, "occasions", id) : { ...d, hidden: [...d.hidden, id] }));
  const add = () => {
    if (!title.trim() || !day) return;
    upd((d) => ({ ...d, occasions: [...d.occasions, { id: uid(), day, title: title.trim(), yearly }] }));
    setTitle(""); setDay(""); setAdding(false);
  };

  return (
    <div className={list.some((u) => u.inDays <= 14) ? "card accent" : "card"}>
      <h3>Coming up</h3>
      {!list.length && <p className="mut">Nothing on the horizon. Add the days that matter.</p>}
      {list.map((u) => (
        <div className="plan" key={u.id}>
          <div className="row">
            <span>{u.kind === "occasion" ? "★ " : <i className="dot date" />} <b>{u.title}</b><div className="mut">{nice(u.day)} · {when(u.inDays)}</div></span>
            {u.kind === "date" || planned(u)
              ? <button className="sec" onClick={open}>Open</button>
              : u.inDays <= 30 && <button onClick={() => start(u)}>Start a plan</button>}
          </div>
          {adding && u.kind === "occasion" && <button className="link" onClick={() => drop(u.id)}>Remove {u.title}</button>}
        </div>
      ))}
      {adding ? (
        <>
          <label>What<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Anniversary, a big day for them" /></label>
          <label>Day<input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>
          <label className="check"><input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.target.checked)} /> Every year</label>
          <button onClick={add} disabled={!title.trim() || !day}>Save</button>
          <button className="sec" onClick={() => setAdding(false)}>Done</button>
        </>
      ) : <button className="link" onClick={() => setAdding(true)}>Add or remove dates</button>}
    </div>
  );
}
