#!/usr/bin/env python3
"""Render this app's session scripts to mp3 clips in the private Dropbox folder, via the shared voice tool.
  make_audio.py --name river [--provider kokoro|elevenlabs|openai] [--voice V] [--speed S] [--style "..."]
  make_audio.py --samples --provider elevenlabs --voices id1,id2     (one test line, several voices)
Only changed lines are re-rendered. See ~/Projects/_shared/tts/clips.py and the voice-clips skill."""
import json, os, subprocess, sys, tempfile
from pathlib import Path
D = Path(os.environ.get("COUPLES_CONTENT_DIR", Path.home() / "Dropbox/Apps/Practice-wsias"))
CLIPS = Path.home() / "Projects/_shared/tts/clips.py"
PY = Path.home() / ".local/share/kokoro/venv/bin/python"   # has soundfile/kokoro; stdlib-only for the cloud providers
COMMON = {
    "intro": "Put the phone down. We'll begin in a moment.",
    "adjust": "Adjust: lighter, deeper, slower, skip this area, or change position?",
    "stop": "Stopping. Take a moment.",
}
args = sys.argv[1:]
SUB = ""
if "--name" in args:   # folder under audio/ for this voice, e.g. river, nicole
    i = args.index("--name"); SUB = args[i + 1]; del args[i:i + 2]
OUT = D / "audio" / SUB
if "--samples" in args:
    args.remove("--samples")
    text = "Settle. Rest your hands and take three slow breaths together. Match your hands to your partner's breathing."
    cmd = [str(PY), str(CLIPS), "sample", "--text", text, "--out", str(OUT)] + args
else:
    lines = {f"_common/{k}": v for k, v in COMMON.items()}
    for s in json.load(open(D / "sessions.json")):
        for st in s["steps"]:
            lines[f"{s['id']}/{st['id']}"] = st["script"]
    f = Path(tempfile.mkdtemp()) / "lines.json"
    f.write_text(json.dumps(lines))
    cmd = [str(PY), str(CLIPS), "render", "--lines", str(f), "--out", str(OUT)] + args
sys.exit(subprocess.call(cmd))
