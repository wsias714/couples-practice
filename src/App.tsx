import { useEffect, useMemo, useRef, useState } from "react";
import { WEEKS, READY, SAFETY } from "./content/curriculum.ts";
import { BUILTIN } from "./content/sessions.ts";
import { buildTimeline, mergeSessions, stepAt, totalSec, type Session } from "./lib/session.ts";
import { empty, erase, load, save, type Data } from "./lib/store.ts";
import { hush, say, voices } from "./lib/speech.ts";
import { openFeedback } from "./feedback.ts";
import * as dbx from "./lib/dropbox.ts";
import { isAuthError } from "./lib/dbxerr.ts";
import { clearAudio, playClip, prefetch, stopClip, unlockAudio } from "./lib/audio.ts";

type Tab = "today" | "plan" | "session" | "learn" | "notes" | "settings";
const ICONS: Record<Tab, JSX.Element> = {
  today: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  plan: <><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M8 3v4M16 3v4M4 10h16" /></>,
  session: <><circle cx="12" cy="12" r="9" /><path d="M10 8.5l5 3.5-5 3.5z" /></>,
  learn: <><path d="M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13C17 4 14 4.5 12 6z" /><path d="M12 6v13" /></>,
  notes: <><path d="M5 3h10l4 4v14H5z" /><path d="M9 12h6M9 16h6" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" /></>,
};
type Guide = { id: string; week: number; topic: string; title: string; body: string };
type Video = { topic: string; title: string; url: string; vetted: boolean; note?: string };

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const uid = () => Math.random().toString(16).slice(2, 10);

/** Pull the newest app version (bypassing the phone's cached copy) and reload. */
async function hardReload() {
  try { await fetch("./index.html", { cache: "reload" }); } catch { /* offline: just reload */ }
  location.replace(`${location.pathname}?r=${Date.now()}`);
}

function jlist(k: string): string[] { try { const v = JSON.parse(localStorage.getItem(k) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } }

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
  const [expired, setExpired] = useState(false);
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
        if (a || b || c) {
          let old: { sj?: unknown; vj?: unknown; gj?: unknown } = {};
          try { old = JSON.parse(localStorage.getItem("practice.content.v1") ?? "{}") ?? {}; } catch { /* ignore */ }
          try { localStorage.setItem("practice.content.v1", JSON.stringify({ sj: sj ?? old.sj ?? null, vj: vj ?? old.vj ?? null, gj: gj ?? old.gj ?? null })); } catch { /* quota */ }
        }
        apply(sj, vj, gj);
        setExpired(false);
        setSync(`Dropbox content updated ${new Date().toLocaleTimeString()}`);
        return;
      }
    } catch (e) {
      if (isAuthError(e)) setExpired(true);
      setSync(isAuthError(e) ? "Dropbox sign-in expired." : `Dropbox: ${(e as Error).message}`);
    }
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
      <button className="reload" aria-label="Reload app" title="Reload latest version and content" onClick={hardReload}>↻</button>
      <main>
        {expired && (
          <div className="banner" role="alert" style={{ paddingRight: 56 }}>
            Dropbox sign-in expired. Your notes are saved on this phone. New sessions and guides load after you reconnect.
            <button onClick={async () => { location.href = await dbx.startAuth(); }}>Reconnect</button>
          </div>
        )}
        {tab === "today" && <Today data={data} go={setTab} />}
        {tab === "plan" && <Plan data={data} upd={upd} guides={guides} read={(id) => { setOpenGuide(id); setTab("learn"); }} />}
        {tab === "session" && <Runner sessions={sessions} data={data} upd={upd} />}
        {tab === "learn" && <Learn data={data} upd={upd} videos={videos} guides={guides} openId={openGuide} setOpenId={setOpenGuide} />}
        {tab === "notes" && <Notes data={data} upd={upd} sessions={sessions} />}
        {tab === "settings" && <Settings data={data} upd={upd} sync={sync} refresh={refresh} />}
      </main>
      <nav>
        {(["today", "plan", "session", "learn", "notes", "settings"] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)} aria-label={t}>
            <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[t]}</svg>
            <span>{t}</span>
          </button>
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
        <p>Water, warmth, a few quiet minutes. Debrief later in Notes.</p>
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

/** Inline SVG diagram from guide content. Parsed and rebuilt from an allow-list; anything else is dropped. */
const SVG_OK = new Set(["svg","g","path","circle","ellipse","rect","line","polyline","polygon","text","tspan","defs","marker"]);
const ATTR_OK = new Set(["viewBox","d","cx","cy","r","rx","ry","x","y","x1","y1","x2","y2","width","height","points","transform","fill","stroke","stroke-width","stroke-linecap","stroke-linejoin","stroke-dasharray","fill-opacity","opacity","text-anchor","class","font-size","marker-end","marker-start","id","refX","refY","markerWidth","markerHeight","orient","xmlns"]);
function cleanSvg(src: string): string {
  const doc = new DOMParser().parseFromString(src, "image/svg+xml");
  if (doc.querySelector("parsererror")) return "";
  const walk = (n: Element): string => {
    const tag = n.localName;
    if (!SVG_OK.has(tag)) return "";
    const attrs = [...n.attributes].filter((a) => ATTR_OK.has(a.name) && !/url\(|javascript:|data:/i.test(a.value.replace(/^url\(#\w+\)$/i, ""))).map((a) => ` ${a.name}="${a.value.replace(/"/g, "&quot;")}"`).join("");
    const inner = [...n.childNodes].map((c) => c.nodeType === 3 ? (c.textContent ?? "").replace(/[<>&]/g, (ch) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[ch] as string)) : c.nodeType === 1 ? walk(c as Element) : "").join("");
    return `<${tag}${attrs}>${inner}</${tag}>`;
  };
  return doc.documentElement.localName === "svg" ? walk(doc.documentElement) : "";
}
function Diagram({ svg }: { svg: string }) {
  const clean = cleanSvg(svg);
  return clean ? <div className="diagram" role="img" dangerouslySetInnerHTML={{ __html: clean }} /> : null;
}

function Md({ text }: { text: string }) {
  const bold = (t: string) => t.split(/\*\*(.+?)\*\*/g).map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));
  const out: JSX.Element[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) { const l = list; out.push(<ul key={out.length}>{l.map((x, i) => <li key={i}>{bold(x)}</li>)}</ul>); list = []; } };
  let svg: string[] | null = null;
  for (const line of text.split("\n")) {
    if (svg) {
      if (line.startsWith("```")) { out.push(<Diagram key={out.length} svg={svg.join("\n")} />); svg = null; } else svg.push(line);
      continue;
    }
    if (line.startsWith("```svg")) { flush(); svg = []; continue; }
    if (/^[-*] /.test(line)) { list.push(line.slice(2)); continue; }
    if (/^\d+\. /.test(line)) { list.push(line.replace(/^\d+\. /, "")); continue; }
    flush();
    if (line.startsWith("## ")) out.push(<h3 key={out.length}>{line.slice(3)}</h3>);
    else if (line.trim()) out.push(<p key={out.length}>{bold(line)}</p>);
  }
  flush();
  return <>{out}</>;
}

function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="card" style={{ margin: "6px 0 12px" }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}><b>{done} of {total} {label}</b><span className="mut">{pct}%</span></div>
      <div className="bar" style={{ marginTop: 6 }}><div style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

function Learn({ data, upd, videos, guides, openId, setOpenId }: { data: Data; upd: (f: (d: Data) => Data) => void; videos: Video[]; guides: Guide[]; openId: string | null; setOpenId: (id: string | null) => void }) {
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
      <h1>Learn</h1>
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
        <label>Guide voice
          <select value={data.voice.clip ?? "nicole"} onChange={(e) => upd((d) => ({ ...d, voice: { ...d.voice, clip: e.target.value } }))}>
            <option value="river">River (short cues only)</option>
            <option value="nicole">Nicole (soft)</option>
            <option value="">Phone voice</option>
          </select>
        </label>
        <label>Phone voice (fallback)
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
            <button className="sec" onClick={hardReload}>Reload app</button>
            <div className="mut">App build: {new Date(__BUILD__).toLocaleString()}</div>
            <button className="sec" onClick={() => { dbx.disconnect(); location.reload(); }}>Disconnect</button>
          </>
        )}
      </div>
      <div className="card">
        <p className="mut">Everything is stored on this device only. No analytics, no accounts.</p>
        <button className="sec" onClick={exportData}>Export my data</button>
        <button className="sec" onClick={openFeedback}>Feedback</button>
        <button className="stop" onClick={() => { if (confirm("Erase all data on this device?")) { erase(); Object.keys(localStorage).filter((k) => k.startsWith("practice.") || k.startsWith("app-feedback")).forEach((k) => localStorage.removeItem(k)); clearAudio(); upd(() => empty()); } }}>Erase everything</button>
      </div>
    </>
  );
}
