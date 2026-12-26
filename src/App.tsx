import { useCallback, useEffect, useRef, useState } from "react";
import { BUILTIN } from "./content/sessions.ts";
import { mergeSessions, type Session } from "./lib/session.ts";
import { hasContent, load, merge, save, type Data, type Idea, type Occasion } from "./lib/store.ts";
import * as dbx from "./lib/dropbox.ts";
import * as backup from "./lib/backup.ts";
import { describeError, isAuthError } from "./lib/dbxerr.ts";
import { openFeedback } from "./feedback.ts";
import { Runner, type Guide, type Video } from "./screens/massage.tsx";
import { LevelUp, type Lesson } from "./screens/LevelUp.tsx";
import { Today } from "./screens/Today.tsx";
import { Noticed } from "./screens/Noticed.tsx";
import { Ideas } from "./screens/Ideas.tsx";
import { Dates } from "./screens/Dates.tsx";
import { CheckIn } from "./screens/CheckIn.tsx";
import { Lock } from "./screens/Lock.tsx";
import { Settings, eraseAll } from "./screens/Settings.tsx";

type Tab = "today" | "noticed" | "ideas" | "dates" | "level";
type Over = null | "checkin" | "settings";
const NAV: [Tab, string, JSX.Element][] = [
  ["today", "Home", <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />],
  ["noticed", "Noticed", <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>],
  ["ideas", "Ideas", <path d="M9 18h6M10 21h4M12 3a6 6 0 0 1 4 10.5c-.7.7-1 1.5-1 2.500H9c0-1-.3-1.800-1-2.500A6 6 0 0 1 12 3z" />],
  ["dates", "Dates", <><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M8 3v4M16 3v4M4 10h16" /></>],
  ["level", "Level up", <path d="M4 20h4v-6H4zM10 20h4V9h-4zM16 20h4V4h-4z" />],
];
const RELOCK_MS = 60_000;

async function priv<T>(name: string): Promise<T | null> {
  try { const r = await fetch(`./private/${name}`, { cache: "no-store" }); return r.ok ? await r.json() : null; }
  catch { return null; }
}

type Content = { sj?: unknown; vj?: unknown; gj?: unknown; ij?: unknown; lj?: unknown; oj?: unknown };
const FILES: [keyof Content, string][] = [["sj", "sessions.json"], ["vj", "videos.json"], ["gj", "guides.json"], ["ij", "ideas.json"], ["lj", "lessons.json"], ["oj", "occasions.json"]];
const CACHE = "practice.content.v1";
const cached = (): Content => { try { return JSON.parse(localStorage.getItem(CACHE) ?? "{}") ?? {}; } catch { return {}; } };

export default function App() {
  const [view, setView] = useState<"lock" | "app" | "massage">("lock");
  const [tab, setTab] = useState<Tab>("today");
  const [over, setOver] = useState<Over>(null);
  const [data, setData] = useState<Data>(load);
  const [content, setContent] = useState<Content>(cached);
  const [feeds, setFeeds] = useState(backup.cachedFeeds);
  const [sync, setSync] = useState("");
  const [status, setStatus] = useState("");
  const [expired, setExpired] = useState(false);
  const running = useRef(false);
  const hiddenAt = useRef(0);
  const latest = useRef(data);
  latest.current = data;

  useEffect(() => { save(data); }, [data]);
  /** Every change the owner makes is stamped, so two copies can be merged. */
  const upd = useCallback((f: (d: Data) => Data) => setData((d) => { const n = f(d); return n === d ? d : { ...n, updatedAt: Date.now() }; }), []);
  const onRunning = useCallback((on: boolean) => { running.current = on; }, []);

  const failed = (what: string, e: unknown) => {
    if (isAuthError(e)) setExpired(true);
    setStatus(`${what}: ${e instanceof backup.WrongPassphrase ? e.message : describeError(e)}`);
  };
  const backupNow = async () => {
    if (!backup.ready()) return;
    try {
      const merged = await backup.push(latest.current);
      if (merged) setData((now) => merge(now, merged));
      setStatus(merged || hasContent(latest.current) ? `Backed up ${new Date().toLocaleTimeString()}` : "Nothing to back up yet.");
    } catch (e) { failed("Backup not saved", e); }
  };
  const restoreNow = async () => {
    try {
      const merged = await backup.restore(latest.current);
      if (merged) setData((now) => merge(now, merged));
      setStatus(merged ? "Restored and merged." : "No backup found yet.");
    } catch (e) { failed("Restore failed", e); }
  };

  async function refresh() {
    let got: Content = {};
    try {
      if (dbx.isConnected()) {
        setSync("Syncing…");
        for (const [k, name] of FILES) { const t = await dbx.readText(`/${name}`); if (t) got[k] = JSON.parse(t); }
        setExpired(false);
        setSync(`Updated ${new Date().toLocaleTimeString()}`);
      } else {
        for (const [k, name] of FILES) { const j = await priv(name); if (j) got[k] = j; }
      }
    } catch (e) {
      if (isAuthError(e)) setExpired(true);
      setSync(isAuthError(e) ? "Dropbox sign-in expired." : `Dropbox: ${describeError(e)}`);
    }
    const all = { ...cached(), ...got };
    try { localStorage.setItem(CACHE, JSON.stringify(all)); } catch { /* quota */ }
    setContent(all);
    setFeeds(await backup.pullFeeds());
  }

  useEffect(() => {
    dbx.finishAuthFromUrl().catch((e) => setSync(String(e.message))).finally(refresh);
  }, []);

  // Save the locked copy a few seconds after a change.
  useEffect(() => {
    if (view !== "app" || !data.updatedAt) return;
    const t = setTimeout(backupNow, 4000);
    return () => clearTimeout(t);
  }, [data.updatedAt, view]);

  // Lock again after a minute away (never in the middle of a session).
  useEffect(() => {
    const on = () => {
      if (document.visibilityState === "hidden") { hiddenAt.current = Date.now(); return; }
      if (hiddenAt.current && Date.now() - hiddenAt.current > RELOCK_MS && !running.current) { setView("lock"); setOver(null); }
      else void backup.pullFeeds().then(setFeeds);
    };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);

  const sessions: Session[] = mergeSessions(BUILTIN, content.sj);
  const videos = (Array.isArray(content.vj) ? content.vj : []) as Video[];
  const guides = (Array.isArray(content.gj) ? content.gj : []) as Guide[];
  const lessons = (Array.isArray(content.lj) ? content.lj : []) as Lesson[];
  const starters = (Array.isArray(content.ij) ? content.ij : []) as Idea[];
  const hidden = new Set([...data.hidden, ...data.gone]);
  const ideas = [...data.ideas, ...starters.filter((i) => !hidden.has(i.id))];
  const onFile = (Array.isArray(content.oj) ? content.oj : []) as Occasion[];
  const occasions = [...data.occasions, ...onFile.filter((o) => !hidden.has(o.id))];

  if (view === "lock")
    return (
      <main>
        <Lock open={() => { setView("app"); void backup.pullFeeds().then(setFeeds); }} massage={() => setView("massage")}
          reset={() => { if (confirm("This erases the app's data on this phone. You can then restore your locked backup. Continue?")) { eraseAll(); location.reload(); } }} />
      </main>
    );
  if (view === "massage")
    return (
      <main>
        <Runner sessions={sessions} data={data} onRunning={onRunning} />
        <button className="sec" onClick={() => setView("lock")}>Close</button>
      </main>
    );

  const go = (v: "noticed" | "ideas" | "dates" | "checkin") => { if (v === "checkin") setOver("checkin"); else setTab(v); window.scrollTo(0, 0); };
  return (
    <>
      <div className="top">
        <button className="pill" onClick={openFeedback}>Feedback</button>
        <button aria-label="Lock" onClick={() => { setView("lock"); setOver(null); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
        </button>
        <button className="pill" onClick={() => setOver("settings")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" /></svg> Settings
        </button>
      </div>
      <main>
        {expired && (
          <div className="banner" role="alert">
            Dropbox needs you to sign in again. Your notes are safe on this phone.
            <button onClick={async () => { location.href = await dbx.startAuth(); }}>Reconnect</button>
          </div>
        )}
        {over === "settings" ? <Settings data={data} upd={upd} sync={sync} refresh={refresh} status={status} backupNow={backupNow} restoreNow={restoreNow} close={() => setOver(null)} />
          : over === "checkin" ? <CheckIn data={data} upd={upd} ideas={ideas} feeds={feeds} done={() => { setOver(null); setTab("today"); window.scrollTo(0, 0); }} plan={() => { setOver(null); setTab("dates"); }} />
            : tab === "today" ? <Today data={data} upd={upd} ideas={ideas} occasions={occasions} feeds={feeds} go={go} />
              : tab === "noticed" ? <Noticed data={data} upd={upd} />
                : tab === "ideas" ? <Ideas data={data} upd={upd} ideas={ideas} />
                  : tab === "dates" ? <Dates data={data} upd={upd} ideas={ideas} />
                    : <LevelUp data={data} upd={upd} sessions={sessions} videos={videos} guides={guides} lessons={lessons} onRunning={onRunning} />}
      </main>
      <nav>
        {NAV.map(([t, label, icon]) => (
          <button key={t} className={tab === t && !over ? "on" : ""} onClick={() => { setTab(t); setOver(null); window.scrollTo(0, 0); }}>
            <svg viewBox="0 0 24 24" aria-hidden="true">{icon}</svg>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
