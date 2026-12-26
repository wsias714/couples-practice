import { useState } from "react";
import { checkedIn, dayKey, nextDate, plansFor, quietWeeks, uid, weekKey, type Data, type Idea, type NoteKind } from "../lib/store.ts";
import type { Feeds } from "../lib/backup.ts";
import type { Upd } from "./massage.tsx";
import { addPlan, Suggested } from "./ui.tsx";

export type Go = (v: "noticed" | "ideas" | "dates" | "checkin") => void;

export function Today({ data, upd, ideas, feeds, go }: { data: Data; upd: Upd; ideas: Idea[]; feeds: Feeds; go: Go }) {
  const now = new Date();
  const plans = plansFor(data, now);
  const says = ideas.filter((i) => i.cat === "say");
  const [skip, setSkip] = useState(0);
  const sayIt = says.length ? says[(Math.floor(now.getTime() / 864e5) + skip) % says.length] : null;
  const [heard, setHeard] = useState("");
  const [finishing, setFinishing] = useState<string | null>(null);
  const [line, setLine] = useState("");
  const next = nextDate(data, now);
  const quiet = quietWeeks(data, now);
  const month = dayKey(now).slice(0, 7);
  const askAbout = [data.week.heavy && `Heavy: ${data.week.heavy}`, data.week.good && `Good news: ${data.week.good}`,
    ...(feeds.daily?.askAbout ?? [])].filter(Boolean) as string[];
  const note = (kind: NoteKind) => {
    if (!heard.trim()) return;
    upd((d) => ({ ...d, notes: [...d.notes, { id: uid(), ts: Date.now(), text: heard.trim(), kind }] }));
    setHeard("");
  };
  const finish = (id: string) => {
    upd((d) => ({ ...d, plans: d.plans.map((p) => (p.id === id ? { ...p, done: Date.now(), note: line.trim() || undefined } : p)) }));
    setFinishing(null); setLine("");
  };

  return (
    <>
      <h1>Practice</h1>
      {!checkedIn(data, now) && (
        <div className="card accent">
          {quiet >= 4 ? <p>Good to see you. One small thing is plenty.</p>
            : quiet >= 2 ? <p>Busy stretch? Make it smaller, or tie it to an easier moment.</p>
              : <p className="mut">{now.getDay() === 0 ? "It's Sunday." : "No check-in yet this week."}</p>}
          <button onClick={() => go("checkin")}>5-minute check-in</button>
        </div>
      )}

      <div className="card">
        <h3>This week</h3>
        {!plans.length && <p className="mut">No plans yet. Pick one or two, no more.</p>}
        {plans.map((p) => (
          <div className="plan" key={p.id}>
            <div className="row">
              <span className={p.done ? "done" : ""}>{p.text}</span>
              {p.done ? <span className="tag">done</span> : <button onClick={() => setFinishing(p.id)}>Did it</button>}
            </div>
            {finishing === p.id && (
              <div className="row">
                <input placeholder="How did it go? (optional)" value={line} onChange={(e) => setLine(e.target.value)} />
                <button onClick={() => finish(p.id)}>Save</button>
              </div>
            )}
          </div>
        ))}
        {checkedIn(data, now) && <button className="sec" onClick={() => go("checkin")}>Open check-in</button>}
      </div>

      {sayIt && (
        <div className="card">
          <h3>Something to say today</h3>
          <p>{sayIt.text}</p>
          <button className="sec" onClick={() => setSkip((s) => s + 1)}>Another</button>
          <button className="sec" onClick={() => upd((d) => addPlan(d, sayIt.text))}>Add to this week</button>
        </div>
      )}

      <div className="card">
        <h3>Noticed something?</h3>
        <input placeholder="What did you see or hear?" value={heard} onChange={(e) => setHeard(e.target.value)} />
        <button className="sec" onClick={() => note("asked")}>They asked</button>
        <button className="sec" onClick={() => note("mentioned")}>They mentioned</button>
        <button className="sec" onClick={() => note("guess")}>My guess</button>
      </div>

      <div className="card">
        <h3>Next date</h3>
        <div className="row">
          <span>{next ? `${next.title || "Planned"}, ${new Date(`${next.day}T12:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}` : "Not set yet"}</span>
          <button className="sec" onClick={() => go("dates")}>{next ? "Open" : "Plan one"}</button>
        </div>
      </div>

      {askAbout.length > 0 && (
        <div className="card"><h3>Ask about</h3>{askAbout.map((a) => <div key={a}>{a}</div>)}</div>
      )}

      <Suggested data={data} upd={upd} items={feeds.daily?.ideas ?? []} title="This week's ideas" />

      {data.askedMonth !== month && (
        <div className="card">
          <h3>Once this month, just ask</h3>
          <p>"What would make next week easier?"</p>
          <button className="sec" onClick={() => upd((d) => ({ ...d, askedMonth: month }))}>Asked</button>
        </div>
      )}
      {!data.reviewSeen && data.startedAt > 0 && now.getTime() - data.startedAt > 56 * 864e5 && (
        <div className="card">
          <h3>Eight weeks in</h3>
          <p>Does this feel like you, or like homework? If homework, cut it back to Sundays.</p>
          <button className="sec" onClick={() => upd((d) => ({ ...d, reviewSeen: true }))}>Got it</button>
        </div>
      )}
      <p className="mut">Week of {new Date(`${weekKey(now)}T12:00`).toLocaleDateString(undefined, { month: "long", day: "numeric" })}</p>
    </>
  );
}
