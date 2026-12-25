// The massage course (guides, sessions, debriefs). Shown under Level up.
import { useEffect, useMemo, useRef, useState } from "react";
import { WEEKS, READY } from "../content/curriculum.ts";
import { buildTimeline, stepAt, totalSec, type Session } from "../lib/session.ts";
import { remove, uid, type Data } from "../lib/store.ts";
import { hush, say } from "../lib/speech.ts";
import { playClip, prefetch, stopClip, unlockAudio } from "../lib/audio.ts";
import { Md, Progress, fmt } from "./ui.tsx";

export type Guide = { id: string; week: number; topic: string; title: string; body: string };
export type Video = { topic: string; title: string; url: string; vetted: boolean; note?: string };
export type Upd = (f: (d: Data) => Data) => void;
const jlist = (k: string): string[] => { try { const v = JSON.parse(localStorage.getItem(k) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };

export function Plan({ data, upd, guides, read }: { data: Data; upd: Upd; guides: Guide[]; read: (id: string) => void }) {
  return (
    <>
      <h2>12-week course</h2>
      <p className="mut">Two sessions a week plus a 10-minute solo drill. Check weeks off as you finish.</p>
      {WEEKS.map((w) => (
        <div className="card" key={w.n}>
          <label style={{ color: "inherit" }}>
            <input type="checkbox" style={{ width: "auto" }} checked={!!data.weeksDone[w.n]}
              onChange={(e) => upd((d) => ({ ...d, weeksDone: { ...d.weeksDone, [w.n]: e.target.checked } }))} />
            {" "}<b>{w.n}. {w.theme}</b>
          </label>
          <div className="mut">{w.focus}</div>
          {guides.filter((x) => x.week === w.n).map((x) => (
            <button key={x.id} className="sec" onClick={() => read(x.id)}>Read: {x.title}</button>
          ))}
        </div>
      ))}
      <h2>Ready to give guided sessions</h2>
      <ul>{READY.map((r) => <li key={r}>{r}</li>)}</ul>
    </>
  );
}

export function Runner({ sessions, data, onRunning }: { sessions: Session[]; data: Data; onRunning: (on: boolean) => void }) {
  const [sid, setSid] = useState(sessions[0].id);
  const [tempo, setTempo] = useState(1);
  const [phase, setPhase] = useState<"check" | "run" | "done">("check");
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hold, setHold] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const [voiceCmd, setVoiceCmd] = useState("");
  const [audioMsg, setAudioMsg] = useState("");
  const spoken = useRef(-2);
  const clip = data.voice.clip ?? "nicole";
  const speak = (key: string, text: string) => {
    hush(); playClip(clip, key).then((ok) => { if (!ok) say(text, data.voice.name, data.voice.rate); });
  };
  const quiet = () => { hush(); stopClip(); };
  const wake = useRef<{ release: () => void } | null>(null);
  const session = sessions.find((s) => s.id === sid) ?? sessions[0];
  useEffect(() => { onRunning(phase === "run"); return () => onRunning(false); }, [phase]);
  const tl = useMemo(() => buildTimeline(session, tempo), [session, tempo]);
  const total = totalSec(tl);
  useEffect(() => {
    const keys = ["_common/intro", "_common/adjust", "_common/stop", ...session.steps.map((x) => `${session.id}/${x.id}`)];
    prefetch(clip, keys).then((r) => setAudioMsg(r.ready ? `Voice audio ready (${r.ready}/${r.total})` : "Using phone voice"));
  }, [session, clip]);
  const idx = stepAt(tl, elapsed);

  useEffect(() => {
    if (phase !== "run" || paused) return;
    const t = setInterval(() => {
      if (hold > 0) setHold((h) => h - 1);
      else setElapsed((e) => e + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [phase, paused, hold]);

  // Hands-free: speak the held line once a conversation window ends.
  useEffect(() => {
    if (phase === "run" && hold === 0 && pending) { speak(`${session.id}/${tl[Math.max(idx, 0)].step.id}`, pending); setPending(null); }
  }, [phase, hold, pending]);

  // Optional voice commands (opt-in; the browser's speech service may process audio off-device).
  useEffect(() => {
    if (phase !== "run" || !data.voiceCmds) return;
    const SR = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR(); rec.continuous = true; rec.interimResults = false;
    rec.onresult = (ev: any) => {
      const w = String(ev.results[ev.results.length - 1][0].transcript).toLowerCase();
      if (/\b(stop|pause|wait)\b/.test(w)) { quiet(); setPaused(true); setVoiceCmd("Paused: say resume to continue"); }
      else if (/\b(resume|continue|go on)\b/.test(w)) { setPaused(false); setVoiceCmd(""); }
      else if (/\bskip\b/.test(w)) { setHold(0); setPending(null); setElapsed((e) => { const i = stepAt(tl, e); return i >= 0 ? tl[i].endSec : e; }); }
    };
    rec.onend = () => { try { rec.start(); } catch { /* ignore */ } };
    try { rec.start(); } catch { /* ignore */ }
    return () => { rec.onend = null; try { rec.stop(); } catch { /* ignore */ } };
  }, [phase, data.voiceCmds, tl]);

  useEffect(() => {
    if (phase !== "run") return;
    if (idx === -1) { finish(); return; }
    if (spoken.current !== idx) {
      spoken.current = idx;
      const st = tl[idx].step;
      if (hold > 0) setPending(st.script);
      else speak(`${session.id}/${st.id}`, st.script);
    }
  }, [phase, idx]);

  function start() {
    unlockAudio();
    spoken.current = -2; setElapsed(0); setPaused(false); setHold(15); setPending(null); setVoiceCmd(""); setPhase("run");
    speak("_common/intro", "Put the phone down. We'll begin in a moment.");
    (navigator as any).wakeLock?.request("screen").then((l: any) => (wake.current = l)).catch(() => {});
  }
  function finish() { quiet(); wake.current?.release(); setPhase("done"); }
  function stop() {
    setPaused(true);
    speak("_common/stop", "Stopping. Take a moment.");
  }

  if (phase === "check")
    return (
      <>
        <h1>Session</h1>
        <label>Session
          <select value={sid} onChange={(e) => setSid(e.target.value)}>{sessions.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>
        </label>
        <label>Length: {Math.round(total / 60)} min
          <input type="range" min={0.5} max={1.5} step={0.25} value={tempo} onChange={(e) => setTempo(+e.target.value)} />
        </label>
        <button onClick={start}>Begin</button>
        <p className="mut">{audioMsg}</p>
        
      </>
    );

  if (phase === "done")
    return (
      <>
        <h1>Aftercare</h1>
        <p>Water, warmth, a few quiet minutes. Debrief later under Level up, Notes.</p>
        <button onClick={() => { setPhase("check");  }}>Back</button>
      </>
    );

  const cur = tl[Math.max(idx, 0)];
  return (
    <>
      <div className="bar"><div style={{ width: `${Math.min(100, (elapsed / total) * 100)}%` }} /></div>
      <div className="big">{fmt(Math.max(0, cur.endSec - elapsed))}</div>
      <div className="card"><h2>{cur.step.region}</h2><div>{cur.step.stroke} · pressure ~{cur.step.pressure}/10</div><p className="mut">{cur.step.script}</p></div>
      {hold > 0 && <div className="banner">Starting in {hold}…</div>}
      {voiceCmd && <div className="banner">{voiceCmd}</div>}
      {paused && <div className="banner">Paused.</div>}
      {tl[idx + 1] && <div className="mut">Next: {tl[idx + 1].step.region}</div>}
      <p>
        <button className="stop" onClick={stop}>STOP</button>
        <button className="sec" onClick={() => { setPaused((p) => !p); quiet(); }}>{paused ? "Resume" : "Pause"}</button>
        <button className="sec" onClick={() => { setPaused(true); speak("_common/adjust", "Adjust: lighter, deeper, slower, skip this area, or change position?"); }}>Adjust</button>
        <button className="sec" onClick={() => { setElapsed(cur.endSec); }}>Skip</button>
        <button className="sec" onClick={finish}>End</button>
      </p>
    </>
  );
}

export function Learn({ data, upd, videos, guides, openId, setOpenId }: { data: Data; upd: Upd; videos: Video[]; guides: Guide[]; openId: string | null; setOpenId: (id: string | null) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [hidden, setHidden] = useState<string[]>(() => jlist("practice.vhidden"));
  const [ok, setOk] = useState<string[]>(() => jlist("practice.vok"));
  const mark = (list: string[], set: (l: string[]) => void, key: string, url: string) => { const n = list.includes(url) ? list.filter((u) => u !== url) : [...list, url]; set(n); localStorage.setItem(key, JSON.stringify(n)); };
  const vetted = videos.filter((v) => !hidden.includes(v.url));
  const idOf = (u: string) => /[?&]v=([\w-]{11})/.exec(u)?.[1] ?? /youtu\.be\/([\w-]{11})/.exec(u)?.[1];
  const read = data.guidesRead ?? {};
  const nRead = guides.filter((x) => read[x.id]).length;
  const g = guides.find((x) => x.id === openId);
  if (g)
    return (
      <>
        <button className="sec" onClick={() => setOpenId(null)}>← Guides</button>
        <h1>{g.title}</h1>
        <div className="mut">{g.topic} · week {g.week}</div>
        <Md text={g.body} />
        <p className="mut">General information, not medical advice.</p>
        <button className={read[g.id] ? "sec" : ""} style={{ width: "100%" }}
          onClick={() => { upd((d) => ({ ...d, guidesRead: { ...d.guidesRead, [g.id]: !d.guidesRead[g.id] } })); if (!read[g.id]) setOpenId(null); }}>
          {read[g.id] ? "✓ Read (tap to undo)" : "Mark as read"}
        </button>
      </>
    );
  const topics = [...new Set(guides.map((x) => x.topic))];
  return (
    <>
      <h2>Guides</h2>
      {!guides.length && <p className="mut">No guides yet. Connect Dropbox in Settings to load them.</p>}
      {guides.length > 0 && <Progress done={nRead} total={guides.length} label="guides read" />}
      {topics.map((t) => (
        <div key={t}>
          <h3>{t} <span className="mut">{guides.filter((x) => x.topic === t && read[x.id]).length}/{guides.filter((x) => x.topic === t).length}</span></h3>
          {guides.filter((x) => x.topic === t).sort((a, b) => a.week - b.week).map((x) => (
            <div className="card" key={x.id} onClick={() => setOpenId(x.id)} style={{ cursor: "pointer" }}>
              <b>{read[x.id] ? "✓ " : ""}{x.title}</b> <span className="mut">· week {x.week}</span>
            </div>
          ))}
        </div>
      ))}
      <h2>Videos</h2>
      {!vetted.length && <p className="mut">No videos loaded yet.</p>}
      {!!vetted.length && <p className="mut">Suggestions found by search. Tap Keep on the good ones and Hide on the rest. I haven't watched these.</p>}
      {vetted.map((v) => (
        <div className="card" key={v.url}>
          <b>{v.title}</b> <span className="mut">· {v.topic}{ok.includes(v.url) ? " · kept ✓" : ""}</span>
          {v.note && <div className="mut">{v.note}</div>}
          {open === v.url && idOf(v.url) && <iframe allowFullScreen src={`https://www.youtube-nocookie.com/embed/${idOf(v.url)}`} />}
          <div><button className="sec" onClick={() => setOpen(open === v.url ? null : v.url)}>{open === v.url ? "Close" : "Play"}</button>
            <button className="sec" onClick={() => mark(ok, setOk, "practice.vok", v.url)}>{ok.includes(v.url) ? "Unkeep" : "Keep"}</button>
            <button className="sec" onClick={() => mark(hidden, setHidden, "practice.vhidden", v.url)}>Hide</button>
            <a href={v.url} target="_blank" rel="noreferrer" style={{ color: "var(--acc)" }}>Open on YouTube</a></div>
        </div>
      ))}
    </>
  );
}

export function Notes({ data, upd, sessions }: { data: Data; upd: Upd; sessions: Session[] }) {
  const [f, setF] = useState({ good: "", change: "", next: "", comfort: 8, sessionId: sessions[0].id });
  const [when, setWhen] = useState("");
  const p = data.prefs;
  return (
    <>
      <h2>Preferences card</h2>
      <div className="card">
        <label>Default pressure: {p.pressure}/10<input type="range" min={1} max={10} value={p.pressure} onChange={(e) => upd((d) => ({ ...d, prefs: { ...d.prefs, pressure: +e.target.value } }))} /></label>
        {(["favor", "avoid", "music", "temp"] as const).map((k) => (
          <label key={k}>{{ favor: "Loves", avoid: "Avoid", music: "Music", temp: "Warmth" }[k]}<input value={p[k]} onChange={(e) => upd((d) => ({ ...d, prefs: { ...d.prefs, [k]: e.target.value } }))} /></label>
        ))}
      </div>
      <h2>Debrief</h2>
      <div className="card">
        <label>What felt good<textarea value={f.good} onChange={(e) => setF({ ...f, good: e.target.value })} /></label>
        <label>What to change<textarea value={f.change} onChange={(e) => setF({ ...f, change: e.target.value })} /></label>
        <label>Next time<textarea value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></label>
        <label>Partner comfort: {f.comfort}/10<input type="range" min={1} max={10} value={f.comfort} onChange={(e) => setF({ ...f, comfort: +e.target.value })} /></label>
        <button onClick={() => { upd((d) => ({ ...d, debriefs: [{ id: uid(), ts: Date.now(), ...f }, ...d.debriefs] })); setF({ ...f, good: "", change: "", next: "" }); }}>Save</button>
      </div>
      {[...data.debriefs].sort((a, b) => b.ts - a.ts).map((b) => (
        <div className="card" key={b.id}><div className="mut">{new Date(b.ts).toLocaleDateString()} · comfort {b.comfort}/10</div>
          <div>+ {b.good}</div><div>~ {b.change}</div><div>→ {b.next}</div></div>
      ))}
      <h2>Schedule</h2>
      <div className="card">
        <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        <button disabled={!when} onClick={() => { upd((d) => ({ ...d, appts: [...d.appts, { id: uid(), whenISO: new Date(when).toISOString(), sessionId: f.sessionId, note: "" }] })); setWhen(""); }}>Add</button>
        {[...data.appts].sort((a, b) => a.whenISO.localeCompare(b.whenISO)).map((a) => (
          <div key={a.id}>{new Date(a.whenISO).toLocaleString()} <button className="sec" onClick={() => upd((d) => remove(d, "appts", a.id))}>remove</button></div>
        ))}
      </div>
    </>
  );
}
