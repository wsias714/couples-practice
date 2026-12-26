import { useState } from "react";
import { checkPasscode, hasPasscode, setPasscode } from "../lib/lock.ts";
import { openFeedback } from "../feedback.ts";

export function Lock({ open, massage, reset }: { open: () => void; massage: () => void; reset: () => void }) {
  const [code, setCode] = useState("");
  const [first, setFirst] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const fresh = !hasPasscode();

  async function submit() {
    if (code.length < 4 || busy) return;
    setBusy(true);
    try {
      if (!fresh) {
        if (await checkPasscode(code)) open(); else { setMsg("Not that one."); setCode(""); }
      } else if (!first) { setFirst(code); setCode(""); setMsg(""); }
      else if (first === code) { await setPasscode(code); open(); }
      else { setFirst(""); setCode(""); setMsg("Those didn't match. Start again."); }
    } finally { setBusy(false); }
  }

  return (
    <div className="lock">
      <h1>Practice</h1>
      <p className="mut">{fresh ? (first ? "Type it once more" : "Choose a passcode (4 digits or more)") : "Passcode"}</p>
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <input type="password" inputMode="numeric" autoComplete="off" value={code} maxLength={12}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
        <button disabled={code.length < 4 || busy}>{fresh ? "Set" : "Open"}</button>
      </form>
      {msg && <p>{msg}</p>}
      <button className="sec massage" onClick={massage}>Massage session (no passcode)</button>
      {!fresh && <button className="link" onClick={reset}>Forgot the passcode?</button>}
      <button className="link" onClick={openFeedback}>Feedback</button>
    </div>
  );
}
