import { useState } from "react";
import { moments, nextDate, plansFor, uid, weekKey, type Data, type Idea } from "../lib/store.ts";
import type { Feeds } from "../lib/backup.ts";
import type { Upd } from "./massage.tsx";
import { addPlan } from "./ui.tsx";

export function CheckIn({ data, upd, ideas, feeds, done, plan }: { data: Data; upd: Upd; ideas: Idea[]; feeds: Feeds; done: () => void; plan: () => void }) {
  const now = new Date();
  const week = weekKey(now);
  const had = data.checkins.find((c) => c.week === week);
  const [f, setF] = useState({ landed: had?.landed ?? "", theirWeek: had?.theirWeek ?? data.week.heavy, repair: had?.repair ?? "" });
  const [picked, setPicked] = useState<string[]>([]);
  const [own, setOwn] = useState("");
  const [q, setQ] = useState("");
  const already = plansFor(data, now);
  const room = Math.max(0, 2 - already.length);
  const coach = feeds.weekly && feeds.weekly.week === week ? feeds.weekly : null;
  const pool = ideas.filter((i) => i.cat === "do" || i.cat === "say");
  const seed = Math.floor(now.getTime() / (7 * 864e5));
  const options = [...new Set([...(coach?.plans ?? []), ...[0, 1, 2].map((n) => pool[(seed * 3 + n) % (pool.length || 1)]?.text)])]
    .filter((t): t is string => !!t && !already.some((p) => p.text === t));
  const toggle = (t: string) => setPicked((p) => (p.includes(t) ? p.filter((x) => x !== t) : p.length < room ? [...p, t] : p));
  const next = nextDate(data, now);
  const answers = feeds.daily?.answers ?? [];
  const waiting = data.questions.filter((x) => !answers.some((a) => a.id === x.id));
  const back = moments(data, now);

  function save() {
    upd((d) => {
      let out: Data = {
        ...d, week: { ...d.week, heavy: f.theirWeek },
        checkins: [...d.checkins.filter((c) => c.week !== week), { week, ts: Date.now(), ...f }],
      };
      for (const t of [...picked, own.trim()].filter(Boolean).slice(0, room)) out = addPlan(out, t, ideas.find((i) => i.text === t)?.cat);
      return out;
    });
    done();
  }

  return (
    <>
      <h1>5 minutes</h1>
      {coach && (
        <div className="card accent">
          <h3>{coach.headline}</h3>
          {coach.points.map((p) => <p key={p}>{p}</p>)}
          {coach.date && <p><b>Date idea:</b> {coach.date.title}. <span className="mut">{coach.date.why}</span></p>}
        </div>
      )}
      <div className="card">
        <label>What seemed to land?<input value={f.landed} onChange={(e) => setF({ ...f, landed: e.target.value })} /></label>
        <label>What's their week like?<input value={f.theirWeek} onChange={(e) => setF({ ...f, theirWeek: e.target.value })} /></label>
        <label>Anything to make right? (your part only)<input value={f.repair} onChange={(e) => setF({ ...f, repair: e.target.value })} /></label>
      </div>
      <div className="card">
        <h3>{room ? `Pick ${room === 2 ? "one or two plans" : "one more plan, if you like"}` : "This week's plans are set"}</h3>
        {already.map((p) => <div key={p.id}>✓ {p.text}</div>)}
        {room > 0 && options.map((t) => (
          <label key={t} className="check"><input type="checkbox" checked={picked.includes(t)} onChange={() => toggle(t)} /> {t}</label>
        ))}
        {room > picked.length && <input placeholder='Or your own: "When X happens, I will..."' value={own} onChange={(e) => setOwn(e.target.value)} />}
      </div>
      <div className="card">
        <div className="row"><span>Next date: {next ? "set" : "not yet"}</span><button className="sec" onClick={plan}>{next ? "Open" : "Plan one"}</button></div>
      </div>
      <button style={{ width: "100%" }} onClick={save}>Done for the week</button>
      <p className="mut">No score. Unfinished plans from last week are gone.</p>

      <h2>Ask the coach</h2>
      <div className="card">
        <textarea placeholder="Ask anything. Answered on Sunday morning." value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="sec" disabled={!q.trim()} onClick={() => { upd((d) => ({ ...d, questions: [...d.questions, { id: uid(), q: q.trim(), ts: Date.now() }] })); setQ(""); }}>Ask</button>
        {waiting.map((x) => <div className="mut" key={x.id}>Waiting: {x.q}</div>)}
        {answers.map((a) => <div key={a.id} className="plan"><b>{a.q}</b><p>{a.a}</p></div>)}
      </div>

      {back.length > 0 && (
        <>
          <h2>Moments from this month</h2>
          <div className="card">{back.map((m, i) => <div key={i} className="plan"><span className="mut">{new Date(m.ts).toLocaleDateString()}</span><br />{m.text}</div>)}</div>
        </>
      )}
    </>
  );
}
