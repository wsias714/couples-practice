import { useState } from "react";
import { remove, uid, type Cat, type Data, type Idea } from "../lib/store.ts";
import type { Upd } from "./massage.tsx";
import { addPlan, Chips } from "./ui.tsx";

const CATS: [Cat, string][] = [["say", "Words"], ["do", "Acts"], ["touch", "Touch"], ["private", "Just us"]];

export function Ideas({ data, upd, ideas }: { data: Data; upd: Upd; ideas: Idea[] }) {
  const [cat, setCat] = useState<Cat>("say");
  const [text, setText] = useState("");
  const list = ideas.filter((i) => i.cat === cat);
  const mine = new Set(data.ideas.map((i) => i.id));
  const planned = new Set(data.plans.filter((p) => !p.done).map((p) => p.text));
  const add = () => {
    if (!text.trim()) return;
    upd((d) => ({ ...d, ideas: [...d.ideas, { id: uid(), cat, text: text.trim() }] }));
    setText("");
  };
  return (
    <>
      <h1>Ideas</h1>
      <Chips options={CATS} value={cat} pick={setCat} />
      {cat === "say" && <div className="card mut">"I noticed you ______. It shows how ______ you are. It made me ______."</div>}
      {cat === "touch" && <div className="card mut">Complete in itself. No lead-up, and "not now" is a fine answer.</div>}
      {cat === "private" && (
        <div className="card">
          <p className="mut">Intimacy notes and ideas, for the two of you. Never counted.</p>
          <label><input type="checkbox" style={{ width: "auto" }} checked={data.coachPrivate}
            onChange={(e) => upd((d) => ({ ...d, coachPrivate: e.target.checked }))} /> Let the coach read this list</label>
        </div>
      )}
      <div className="card">
        <input placeholder="Add your own" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="sec" onClick={add} disabled={!text.trim()}>Add</button>
      </div>
      {!list.length && <p className="mut">Nothing here yet.</p>}
      {list.map((i) => (
        <div className="card" key={i.id}>
          <p>{i.text} {i.tag && <span className="tag">{i.tag}</span>}</p>
          <button className="sec" disabled={planned.has(i.text)} onClick={() => upd((d) => addPlan(d, i.text, i.cat))}>{planned.has(i.text) ? "In this week ✓" : "Add to this week"}</button>
          <button className="sec" onClick={() => upd((d) => (mine.has(i.id) ? remove(d, "ideas", i.id) : { ...d, hidden: [...d.hidden, i.id] }))}>Remove</button>
        </div>
      ))}
      <p className="mut">The app never writes or sends anything for you.</p>
    </>
  );
}
