import { useEffect, useState } from "react";
import { erase, type Data } from "../lib/store.ts";
import { say, voices } from "../lib/speech.ts";
import { openFeedback } from "../feedback.ts";
import * as dbx from "../lib/dropbox.ts";
import * as backup from "../lib/backup.ts";
import { describeError } from "../lib/dbxerr.ts";
import { clearAudio } from "../lib/audio.ts";
import { setPasscode } from "../lib/lock.ts";
import type { Upd } from "./massage.tsx";

/** Pull the newest app version (bypassing the phone's cached copy) and reload. */
export async function hardReload() {
  try { await fetch("./index.html", { cache: "reload" }); } catch { /* offline: just reload */ }
  location.replace(`${location.pathname}?r=${Date.now()}`);
}

export function eraseAll() {
  erase();
  Object.keys(localStorage).filter((k) => k.startsWith("practice.") || k.startsWith("app-feedback")).forEach((k) => localStorage.removeItem(k));
  void clearAudio();
}

export function Settings({ data, upd, sync, refresh, status, backupNow, restoreNow, close }: {
  data: Data; upd: Upd; sync: string; refresh: () => void; status: string; backupNow: () => void; restoreNow: () => void; close: () => void;
}) {
  const [key, setKey] = useState(dbx.appKey());
  const [vs, setVs] = useState(voices());
  const [pass, setPass] = useState(backup.passphrase());
  const [code, setCode] = useState("");
  const [codeMsg, setCodeMsg] = useState("");
  const [passMsg, setPassMsg] = useState("");
  const savePass = async () => {
    setPassMsg("Checking…");
    try {
      if (!(await backup.matchesLaptop(pass))) { setPassMsg("That doesn't match the passphrase on your laptop. Check it and try again."); return; }
    } catch (e) { setPassMsg(`Couldn't reach Dropbox: ${describeError(e)}`); return; }
    setPassMsg(""); backup.setPassphrase(pass); backupNow();
  };
  useEffect(() => { if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = () => setVs(voices()); }, []);
  function exportData() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
    a.download = "practice.export.json"; a.click();
  }
  const size = Math.round((localStorage.getItem("practice.v1")?.length ?? 0) / 1024);
  return (
    <>
      <button className="sec" onClick={close}>← Back</button>
      <h1>Settings</h1>
      <div className="card">
        <h3>Dropbox</h3>
        <p className="mut">{dbx.isConnected() ? "Connected." : "Not connected."} {sync}</p>
        {!dbx.appKey() || !dbx.isConnected() ? (
          <>
            <label>Dropbox app key<input value={key} onChange={(e) => setKey(e.target.value)} /></label>
            <button disabled={!key.trim()} onClick={async () => { dbx.setAppKey(key); location.href = await dbx.startAuth(); }}>Connect Dropbox</button>
          </>
        ) : (
          <>
            <button className="sec" onClick={refresh}>Sync now</button>
            <button className="sec" onClick={async () => { location.href = await dbx.startAuth(); }}>Reconnect</button>
            <button className="sec" onClick={() => { dbx.disconnect(); location.reload(); }}>Disconnect</button>
          </>
        )}
      </div>
      <div className="card">
        <h3>Locked backup</h3>
        <p className="mut">A passphrase-locked copy in Dropbox. It also lets the coach on your laptop read your notes. Lose the passphrase and the copy can't be opened.</p>
        <label>Passphrase<input value={pass} autoCapitalize="off" autoCorrect="off" spellCheck={false} type="password" onChange={(e) => setPass(e.target.value)} /></label>
        <button disabled={!pass.trim() || !dbx.isConnected()} onClick={savePass}>Save and back up</button>
        <button className="sec" disabled={!backup.ready()} onClick={restoreNow}>Restore from backup</button>
        <div className="mut">{passMsg || status}</div>
      </div>
      <div className="card">
        <h3>Passcode</h3>
        <label>New passcode<input type="password" inputMode="numeric" value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setCodeMsg(""); }} /></label>
        <button className="sec" disabled={code.length < 4} onClick={async () => { await setPasscode(code); setCode(""); setCodeMsg("Changed."); }}>Change</button>
        <span className="mut">{codeMsg}</span>
      </div>
      <div className="card">
        <h3>Session voice</h3>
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
        <label className="check"><input type="checkbox" checked={data.voiceCmds} onChange={(e) => upd((d) => ({ ...d, voiceCmds: e.target.checked }))} /> Voice commands during a session (stop, resume, skip). Uses the browser's speech service, which may send audio off this device.</label>
        <button className="sec" onClick={() => say("Match your hands to your partner's breathing.", data.voice.name, data.voice.rate)}>Test voice</button>
      </div>
      <div className="card">
        <p className="mut">On this device: {size} KB. No analytics.</p>
        <button className="sec" onClick={exportData}>Export my data</button>
        <button className="sec" onClick={openFeedback}>Feedback</button>
        <button className="sec" onClick={hardReload}>Reload app</button>
        <button className="stop" onClick={() => { if (confirm("Erase all data on this device?")) { eraseAll(); location.reload(); } }}>Erase everything</button>
        <div className="mut">App build: {new Date(__BUILD__).toLocaleString()}</div>
      </div>
    </>
  );
}
