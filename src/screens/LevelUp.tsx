import { useState } from "react";
import type { Session } from "../lib/session.ts";
import type { Data } from "../lib/store.ts";
import { Learn, Notes, Plan, Runner, type Guide, type Upd, type Video } from "./massage.tsx";
import { Chips, Md } from "./ui.tsx";

export type Lesson = { id: string; title: string; summary: string; body: string };
type Part = "lessons" | "course" | "session" | "learn" | "notes";

export function LevelUp({ data, upd, sessions, videos, guides, lessons, onRunning }: {
  data: Data; upd: Upd; sessions: Session[]; videos: Video[]; guides: Guide[]; lessons: Lesson[]; onRunning: (on: boolean) => void;
}) {
  const [part, setPart] = useState<Part>("course");
  const [openGuide, setOpenGuide] = useState<string | null>(null);
  const [lesson, setLesson] = useState<string | null>(null);
  const cur = lessons.find((l) => l.id === lesson);
  return (
    <>
      <h1>Level up</h1>
      <Chips options={[["course", "Massage"], ["session", "Session"], ["learn", "Guides"], ["notes", "Notes"], ["lessons", "Lessons"]]} value={part} pick={setPart} />
      {part === "course" && <Plan data={data} upd={upd} guides={guides} read={(id) => { setOpenGuide(id); setPart("learn"); }} />}
      {part === "session" && <Runner sessions={sessions} data={data} onRunning={onRunning} />}
      {part === "learn" && <Learn data={data} upd={upd} videos={videos} guides={guides} openId={openGuide} setOpenId={setOpenGuide} />}
      {part === "notes" && <Notes data={data} upd={upd} sessions={sessions} />}
      {part === "lessons" && (cur ? (
        <>
          <button className="sec" onClick={() => setLesson(null)}>← Lessons</button>
          <h2>{cur.title}</h2>
          <Md text={cur.body} />
          <p className="mut">General information, not therapy.</p>
        </>
      ) : (
        <>
          {!lessons.length && <p className="mut">Lessons load from Dropbox.</p>}
          {lessons.map((l) => (
            <div className="card" key={l.id} onClick={() => setLesson(l.id)} style={{ cursor: "pointer" }}>
              <b>{l.title}</b><div className="mut">{l.summary}</div>
            </div>
          ))}
          <div className="card">
            <h3>When to get help</h3>
            <p className="mut">A change that lasts months, pain, or a fight you can't talk about deserves a counselor or a doctor. This app is not therapy.</p>
          </div>
        </>
      ))}
    </>
  );
}
