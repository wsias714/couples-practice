import { useEffect, useMemo, useRef, useState } from "react";
import { WEEKS, READY, SAFETY } from "./content/curriculum.ts";
import { BUILTIN } from "./content/sessions.ts";
import { buildTimeline, mergeSessions, stepAt, totalSec, type Checkin, type Session } from "./lib/session.ts";
import { empty, erase, load, save, type Data } from "./lib/store.ts";
import { hush, say, voices } from "./lib/speech.ts";
import { openFeedback } from "./feedback.ts";
import * as dbx from "./lib/dropbox.ts";
import { playClip, prefetch, stopClip } from "./lib/audio.ts";

type Tab = "today" | "plan" | "session" | "learn" | "notes" | "settings";
type Guide = { id: string; week: number; topic: string; title: string; body: string };
type Video = { topic: string; title: string; url: string; vetted: boolean; note?: string };

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const uid = () => Math.random().toString(16).slice(2, 10);

async function priv<T>(name: string): Promise<T | null> {
  try { const r = await fetch(`./private/${name}`, { cache: "no-store" }); return r.ok ? await r.json() : null; }
  catch { return null; }
}

export default function App() {
  const [tab, setTab] = useState<Tab>("today");
  const [data, setData] = useState<Data>(load);
  const [sessions, setSessions] = useState<Session[]>(BUILTIN);
  const [videos, setVideos] = useState<Video[]>([]);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [openGuide, setOpenGuide] = useState<string | null>(null);
  useEffect(() => { save(data); }, [data]);
  const [sync, setSync] = useState("");
  const apply = (sj: unknown, vj: unknown, gj?: unknown) => {
    if (Array.isArray(gj)) setGuides(gj as Guide[]);
    if (sj) setSessions(mergeSessions(BUILTIN, sj));
    if (Array.isArray(vj)) setVideos(vj as Video[]);
  };
  async function refresh() {
    try {
      if (dbx.isConnected()) {
        setSync("Syncing…");
        const [a, b, c] = await Promise.all([dbx.readText("/sessions.json"), dbx.readText("/videos.json"), dbx.readText("/guides.json")]);
        const sj = a ? JSON.parse(a) : null, vj = b ? JSON.parse(b) : null, gj = c ? JSON.parse(c) : null;
        if (a || b || c) localStorage.setItem("practice.content.v1", JSON.stringify({ sj, vj, gj }));
        apply(sj, vj, gj);
        setSync(`Dropbox content updated ${new Date().toLocaleTimeString()}`);
        return;
      }
    } catch (e) { setSync(`Dropbox: ${(e as Error).message}`); }
    try {
      const c = JSON.parse(localStorage.getItem("practice.content.v1") ?? "null");
      if (c) { apply(c.sj, c.vj, c.gj); return; }
    } catch { /* ignore */ }
    apply(await priv("sessions.json"), await priv("videos.json"), await priv("guides.json"));
  }
  useEffect(() => {
    dbx.finishAuthFromUrl().catch((e) => setSync(String(e.message))).finally(refresh);
  }, []);
  const upd = (f: (d: Data) => Data) => setData((d) => f(d));

  return (
    <>
      <main>
        {tab === "today" && <Today data={data} go={setTab} />}
        {tab === "plan" && <Plan data={data} upd={upd} guides={guides} read={(id) => { setOpenGuide(id); setTab("learn"); }} />}
        {tab === "session" && <Runner sessions={sessions} data={data} upd={upd} />}
        {tab === "learn" && <Learn videos={videos} guides={guides} openId={openGuide} setOpenId={setOpenGuide} />}
        {tab === "notes" && <Notes data={data} upd={upd} sessions={sessions} />}
        {tab === "settings" && <Settings data={data} upd={upd} sync={sync} refresh={refresh} />}
      </main>
      <nav>
        {(["today", "plan", "session", "learn", "notes", "settings"] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>
        ))}
      </nav>
    </>
  );
}

function Today({ data, go }: { data: Data; go: (t: Tab) => void }) {
  const next = [...data.appts].filter((a) => new Date(a.whenISO) > new Date()).sort((a, b) => a.whenISO.localeCompare(b.whenISO))[0];
  const week = WEEKS.find((w) => !data.weeksDone[w.n]) ?? WEEKS[11];
  return (
    <>
      <h1>Practice</h1>
      <div className="card"><h3>This week: {week.n}. {week.theme}</h3><div className="mut">{week.focus}</div></div>
      <div className="card"><h3>Next session</h3>
        {next ? <div>{new Date(next.whenISO).toLocaleString()}</div> : <div className="mut">None scheduled (Notes tab).</div>}
      </div>
      <button onClick={() => go("session")}>Start a session</button>
      <p className="mut">{SAFETY}</p>
    </>
  );
}

function Plan({ data, upd, guides, read }: { data: Data; upd: (f: (d: Data) => Data) => void; guides: Guide[]; read: (id: string) => void }) {
  return (
    <>
      <h1>12-week plan</h1>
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

function Runner({ sessions, data, upd }: { sessions: Session[]; data: Data; upd: (f: (d: Data) => Data) => void }) {
  const [sid, setSid] = useState(sessions[0].id);
  const [tempo, setTempo] = useState(1);
  const [ci, setCi] = useState<Checkin>({ goodTime: false, offLimits: "", pressure: data.prefs.pressure, bothReady: false });
  const [phase, setPhase] = useState<"check" | "run" | "done">("check");
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hold, setHold] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const [voiceCmd, setVoiceCmd] = useState("");
  const [audioMsg, setAudioMsg] = useState("");
  const spoken = useRef(-2);
  const speak = (key: string, text: string) => {
    hush(); playClip(key).then((ok) => { if (!ok) say(text, data.voice.name, data.voice.rate); });
  };
  const quiet = () => { hush(); stopClip(); };
  const wake = useRef<{ release: () => void } | null>(null);
  const session = sessions.find((s) => s.id === sid) ?? sessions[0];
  const tl = useMemo(() => buildTimeline(session, tempo), [session, tempo]);
  const total = totalSec(tl);
  useEffect(() => {
    const keys = ["_common/intro", "_common/gate", "_common/adjust", "_common/stop", ...session.steps.map((x) => `${session.id}/${x.id}`)];
    prefetch(keys).then((r) => setAudioMsg(r.ready ? `Voice audio ready (${r.ready}/${r.total})` : "Using phone voice"));
  }, [session]);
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
      if (st.gate) {
        // Spoken consent window: the couple talks, then the step continues on its own.
        speak("_common/gate", "Pause and check in with your partner before this next part. Continue only if they want to. If not, say skip.");
        setHold(10); setPending(st.script);
      } else if (hold > 0) setPending(st.script);
      else { speak(`${session.id}/${st.id}`, st.script); if (st.checkIn) setHold(10); }
    }
  }, [phase, idx]);

  function start() {
    spoken.current = -2; setElapsed(0); setPaused(false); setHold(15); setPending(null); setVoiceCmd(""); setPhase("run");
    speak("_common/intro", "Put the phone down. You can say stop at any time, for any reason. Starting in a moment.");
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
        <h1>Quick check-in</h1>
        <p className="mut">Optional, a moment to agree on the plan.</p>
        <label>Session
          <select value={sid} onChange={(e) => setSid(e.target.value)}>{sessions.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>
        </label>
        <label>Length: {Math.round(total / 60)} min
          <input type="range" min={0.5} max={1.5} step={0.25} value={tempo} onChange={(e) => setTempo(+e.target.value)} />
        </label>
        <div className="card">
          <label><input type="checkbox" style={{ width: "auto" }} checked={ci.goodTime} onChange={(e) => setCi({ ...ci, goodTime: e.target.checked })} /> It is a good time for both of us, nothing is hurting.</label>
          <label>Off-limits tonight (areas or anything else)<input value={ci.offLimits} onChange={(e) => setCi({ ...ci, offLimits: e.target.value })} /></label>
          <label>Preferred pressure: {ci.pressure}/10<input type="range" min={1} max={10} value={ci.pressure} onChange={(e) => setCi({ ...ci, pressure: +e.target.value })} /></label>
          <label><input type="checkbox" style={{ width: "auto" }} checked={ci.bothReady} onChange={(e) => setCi({ ...ci, bothReady: e.target.checked })} /> We are both ready. Either of us can say stop or adjust at any time.</label>
        </div>
        <button onClick={start}>Begin</button>
        <p className="mut">{audioMsg}</p>
        <p className="mut">{SAFETY}</p>
      </>
    );

  if (phase === "done")
    return (
      <>
        <h1>Aftercare</h1>
        <p>Water, warmth, a few quiet minutes. Debrief later in Notes.</p>
        <button onClick={() => { setPhase("check"); setCi({ ...ci, goodTime: false, bothReady: false }); }}>Back</button>
      </>
    );

  const cur = tl[Math.max(idx, 0)];
  return (
    <>
      <div className="bar"><div style={{ width: `${Math.min(100, (elapsed / total) * 100)}%` }} /></div>
      <div className="big">{fmt(Math.max(0, cur.endSec - elapsed))}</div>
      <div className="card"><h2>{cur.step.region}</h2><div>{cur.step.stroke} · pressure ~{cur.step.pressure}/10</div><p className="mut">{cur.step.script}</p></div>
      {hold > 0 && <div className="banner">{pending ? "Pause to check in with your partner" : "Check in: pressure good, lighter, or deeper?"} ({hold})</div>}
      {voiceCmd && <div className="banner">{voiceCmd}</div>}
      {paused && <div className="banner">Paused. Nothing continues until you resume.</div>}
      {tl[idx + 1] && <div className="mut">Next: {tl[idx + 1].step.region}</div>}
      <p>
        <button className="stop" onClick={stop}>STOP</button>
        <button className="sec" onClick={() => { setPaused((p) => !p); quiet(); }}>{paused ? "Resume" : "Pause"}</button>
        <button className="sec" onClick={() => { setPaused(true); speak("_common/adjust", "Adjust: lighter, deeper, slower, skip this area, or change position?"); }}>Adjust</button>
        <button className="sec" onClick={() => { setElapsed(cur.endSec); }}>Skip step</button>
        <button className="sec" onClick={finish}>End</button>
      </p>
    </>
  );
}

function Md({ text }: { text: string }) {
  const bold = (t: string) => t.split(/\*\*(.+?)\*\*/g).map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));
  const out: JSX.Element[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) { const l = list; out.push(<ul key={out.length}>{l.map((x, i) => <li key={i}>{bold(x)}</li>)}</ul>); list = []; } };
  for (const line of text.split("\n")) {
    if (/^[-*] /.test(line)) { list.push(line.slice(2)); continue; }
    if (/^\d+\. /.test(line)) { list.push(line.replace(/^\d+\. /, "")); continue; }
    flush();
    if (line.startsWith("## ")) out.push(<h3 key={out.length}>{line.slice(3)}</h3>);
    else if (line.trim()) out.push(<p key={out.length}>{bold(line)}</p>);
  }
  flush();
  return <>{out}</>;
}

function Learn({ videos, guides, openId, setOpenId }: { videos: Video[]; guides: Guide[]; openId: string | null; setOpenId: (id: string | null) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const vetted = videos.filter((v) => v.vetted);
  const idOf = (u: string) => /[?&]v=([\w-]{11})/.exec(u)?.[1] ?? /youtu\.be\/([\w-]{11})/.exec(u)?.[1];
  const g = guides.find((x) => x.id === openId);
  if (g)
    return (
      <>
        <button className="sec" onClick={() => setOpenId(null)}>← Guides</button>
        <h1>{g.title}</h1>
        <div className="mut">{g.topic} · week {g.week}</div>
        <Md text={g.body} />
        <p className="mut">General information, not medical advice.</p>
      </>
    );
  const topics = [...new Set(guides.map((x) => x.topic))];
  return (
    <>
      <h1>Learn</h1>
      <h2>Guides</h2>
      {!guides.length && <p className="mut">No guides yet. Connect Dropbox in Settings to load them.</p>}
      {topics.map((t) => (
        <div key={t}>
          <h3>{t}</h3>
          {guides.filter((x) => x.topic === t).sort((a, b) => a.week - b.week).map((x) => (
            <div className="card" key={x.id} onClick={() => setOpenId(x.id)} style={{ cursor: "pointer" }}>
              <b>{x.title}</b> <span className="mut">· week {x.week}</span>
            </div>
          ))}
        </div>
      ))}
      <h2>Videos</h2>
      {!vetted.length && <p className="mut">No vetted videos yet.</p>}
      {vetted.map((v) => (
        <div className="card" key={v.url}>
          <b>{v.title}</b> <span className="mut">· {v.topic}</span>
          {v.note && <div className="mut">{v.note}</div>}
          {open === v.url && idOf(v.url) && <iframe allowFullScreen src={`https://www.youtube-nocookie.com/embed/${idOf(v.url)}`} />}
          <div><button className="sec" onClick={() => setOpen(open === v.url ? null : v.url)}>{open === v.url ? "Close" : "Play"}</button>
            <a href={v.url} target="_blank" rel="noreferrer" style={{ color: "var(--acc)" }}>Open on YouTube</a></div>
        </div>
      ))}
    </>
  );
}

function Notes({ data, upd, sessions }: { data: Data; upd: (f: (d: Data) => Data) => void; sessions: Session[] }) {
  const [f, setF] = useState({ good: "", change: "", next: "", comfort: 8, sessionId: sessions[0].id });
  const [when, setWhen] = useState("");
  const p = data.prefs;
  return (
    <>
      <h1>Notes</h1>
      <h2>Preferences card</h2>
      <div className="card">
        <label>Default pressure: {p.pressure}/10<input type="range" min={1} max={10} value={p.pressure} onChange={(e) => upd((d) => ({ ...d, prefs: { ...d.prefs, pressure: +e.target.value } }))} /></label>
        {(["favor", "avoid", "music", "temp"] as const).map((k) => (
          <label key={k}>{k}<input value={p[k]} onChange={(e) => upd((d) => ({ ...d, prefs: { ...d.prefs, [k]: e.target.value } }))} /></label>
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
      {data.debriefs.map((b) => (
        <div className="card" key={b.id}><div className="mut">{new Date(b.ts).toLocaleDateString()} · comfort {b.comfort}/10</div>
          <div>+ {b.good}</div><div>~ {b.change}</div><div>→ {b.next}</div></div>
      ))}
      <h2>Schedule</h2>
      <div className="card">
        <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        <button disabled={!when} onClick={() => { upd((d) => ({ ...d, appts: [...d.appts, { id: uid(), whenISO: new Date(when).toISOString(), sessionId: f.sessionId, note: "" }] })); setWhen(""); }}>Add</button>
        <div className="mut">Calendar reminders are only created when you approve them in a Claude thread.</div>
        {data.appts.map((a) => (
          <div key={a.id}>{new Date(a.whenISO).toLocaleString()} <button className="sec" onClick={() => upd((d) => ({ ...d, appts: d.appts.filter((x) => x.id !== a.id) }))}>remove</button></div>
        ))}
      </div>
    </>
  );
}

function Settings({ data, upd, sync, refresh }: { data: Data; upd: (f: (d: Data) => Data) => void; sync: string; refresh: () => void }) {
  const [key, setKey] = useState(dbx.appKey());
  const [vs, setVs] = useState(voices());
  useEffect(() => { if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = () => setVs(voices()); }, []);
  function exportData() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
    a.download = "practice.export.json"; a.click();
  }
  return (
    <>
      <h1>Settings</h1>
      <div className="card">
        <label>Voice
          <select value={data.voice.name} onChange={(e) => upd((d) => ({ ...d, voice: { ...d.voice, name: e.target.value } }))}>
            <option value="">Default</option>{vs.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
          </select>
        </label>
        <label>Speed: {data.voice.rate}<input type="range" min={0.6} max={1.2} step={0.05} value={data.voice.rate} onChange={(e) => upd((d) => ({ ...d, voice: { ...d.voice, rate: +e.target.value } }))} /></label>
        <label><input type="checkbox" style={{ width: "auto" }} checked={data.voiceCmds} onChange={(e) => upd((d) => ({ ...d, voiceCmds: e.target.checked }))} /> Voice commands during a session (say stop, resume, skip). Uses the browser's speech service, which may send audio off this device.</label>
        <button className="sec" onClick={() => say("Match your hands to your partner's breathing.", data.voice.name, data.voice.rate)}>Test voice</button>
      </div>
      <div className="card">
        <h3>Dropbox content</h3>
        <p className="mut">Sessions and videos load from your Dropbox app folder. {dbx.isConnected() ? "Connected." : "Not connected."} {sync}</p>
        {!dbx.appKey() || !dbx.isConnected() ? (
          <>
            <label>Dropbox app key<input value={key} onChange={(e) => setKey(e.target.value)} /></label>
            <button disabled={!key.trim()} onClick={async () => { dbx.setAppKey(key); location.href = await dbx.startAuth(); }}>Connect Dropbox</button>
          </>
        ) : (
          <>
            <button className="sec" onClick={refresh}>Refresh now</button>
            <button className="sec" onClick={() => { dbx.disconnect(); location.reload(); }}>Disconnect</button>
          </>
        )}
      </div>
      <div className="card">
        <p className="mut">Everything is stored on this device only. No analytics, no accounts.</p>
        <button className="sec" onClick={exportData}>Export my data</button>
        <button className="sec" onClick={openFeedback}>Feedback</button>
        <button className="stop" onClick={() => { if (confirm("Erase all data on this device?")) { erase(); upd(() => empty()); } }}>Erase everything</button>
      </div>
    </>
  );
}
