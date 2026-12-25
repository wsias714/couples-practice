import { useState } from "react";
import { remove, uid, type Data, type NoteKind } from "../lib/store.ts";
import type { Upd } from "./massage.tsx";
import { Chips } from "./ui.tsx";

const KINDS: [NoteKind, string][] = [["asked", "Asked for"], ["mentioned", "Mentioned"], ["guess", "My guess"], ["like", "Likes"], ["dislike", "Not so much"]];
const label = (k: NoteKind) => KINDS.find(([x]) => x === k)?.[1] ?? k;

export function Noticed({ data, upd }: { data: Data; upd: Upd }) {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<NoteKind>("mentioned");
  const [show, setShow] = useState<NoteKind | "all">("all");
  const add = () => {
    if (!text.trim()) return;
    upd((d) => ({ ...d, notes: [...d.notes, { id: uid(), ts: Date.now(), text: text.trim(), kind }] }));
    setText("");
  };
  const list = data.notes.filter((n) => show === "all" || n.kind === show).sort((a, b) => b.ts - a.ts);
  const stale = data.notes.find((n) => (n.kind === "like" || n.kind === "dislike") && Date.now() - (n.confirmed ?? n.ts) > 90 * 864e5);
  const week = (k: "heavy" | "good", v: string) => upd((d) => ({ ...d, week: { ...d.week, [k]: v } }));

  return (
    <>
      <h1>Noticed</h1>
      <div className="card">
        <textarea placeholder="What did you see or hear?" value={text} onChange={(e) => setText(e.target.value)} />
        <Chips options={KINDS} value={kind} pick={setKind} />
        <button onClick={add} disabled={!text.trim()}>Add</button>
      </div>
      <div className="card">
        <h3>This week for them</h3>
        <label>What's heavy<input value={data.week.heavy} onChange={(e) => week("heavy", e.target.value)} /></label>
        <label>Good news to ask about<input value={data.week.good} onChange={(e) => week("good", e.target.value)} /></label>
      </div>
      {stale && (
        <div className="card">
          <p>Still true? "{stale.text}"</p>
          <button className="sec" onClick={() => upd((d) => ({ ...d, notes: d.notes.map((n) => (n.id === stale.id ? { ...n, confirmed: Date.now() } : n)) }))}>Yes</button>
          <button className="sec" onClick={() => upd((d) => remove(d, "notes", stale.id))}>No, remove</button>
        </div>
      )}
      <Chips options={[["all", "All"], ...KINDS]} value={show} pick={setShow} />
      {!list.length && <p className="mut">Nothing here yet. Wishes said in passing are the good ones.</p>}
      {list.map((n) => (
        <div className="card" key={n.id}>
          <div className="row">
            <span><b>{n.text}</b><br /><span className="mut">{label(n.kind)} · {new Date(n.ts).toLocaleDateString()}</span></span>
            <button className="sec" aria-label="Remove" onClick={() => upd((d) => remove(d, "notes", n.id))}>✕</button>
          </div>
        </div>
      ))}
    </>
  );
}
