#!/usr/bin/env python3
"""Render session scripts to mp3 with Kokoro (free, offline, runs on this machine).
Reads/writes the private Dropbox app folder; nothing is sent anywhere.
  make_audio.py [--voice af_heart] [--speed 0.9] [--samples]
Setup: ~/.local/share/kokoro/{venv,kokoro-v1.0.onnx,voices-v1.0.bin}"""
import argparse, hashlib, json, os, subprocess, sys, tempfile
from pathlib import Path
K = Path.home() / ".local/share/kokoro"
D = Path(os.environ.get("COUPLES_CONTENT_DIR", Path.home() / "Dropbox/Apps/Practice-wsias"))
sys.path.insert(0, str(next((K / "venv/lib").glob("python*/site-packages"))))
import soundfile as sf
from kokoro_onnx import Kokoro

COMMON = {
    "intro": "Put the phone down. You can say stop at any time, for any reason. We'll begin in a moment.",
    "gate": "Pause and check in with your partner before this next part. Continue only if they want to. If not, say skip.",
    "adjust": "Adjust: lighter, deeper, slower, skip this area, or change position?",
    "stop": "Stopping. Take a moment.",
}

def mp3(k, text, voice, speed, out):
    samples, sr = k.create(text, voice=voice, speed=speed, lang="en-us")
    with tempfile.NamedTemporaryFile(suffix=".wav") as t:
        sf.write(t.name, samples, sr)
        out.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", t.name, "-ac", "1", "-b:a", "56k", str(out)], check=True)

ap = argparse.ArgumentParser()
ap.add_argument("--voice", default="af_heart"); ap.add_argument("--speed", type=float, default=0.9)
ap.add_argument("--samples", action="store_true")
a = ap.parse_args()
k = Kokoro(str(K / "kokoro-v1.0.onnx"), str(K / "voices-v1.0.bin"))
line = "Settle. Rest your hands and take three slow breaths together. Match your hands to your partner's breathing."
if a.samples:
    for v in ["af_heart", "af_nicole", "af_sky", "bf_emma", "am_michael", "bm_george"]:
        mp3(k, line, v, a.speed, D / "audio/_samples" / f"{v}.mp3"); print("sample", v)
    sys.exit()
sessions = json.load(open(D / "sessions.json"))
man = {}
todo = [(f"_common/{n}", t) for n, t in COMMON.items()]
for s in sessions:
    for st in s["steps"]:
        todo.append((f"{s['id']}/{st['id']}", st["script"]))
old = {}
try: old = json.load(open(D / "audio/manifest.json"))
except Exception: pass
for key, text in todo:
    h = hashlib.sha1(f"{a.voice}|{a.speed}|{text}".encode()).hexdigest()[:10]
    f = D / "audio" / f"{key}.mp3"
    if old.get(key) != h or not f.exists():
        mp3(k, text, a.voice, a.speed, f); print("made", key)
    man[key] = h
json.dump(man, open(D / "audio/manifest.json", "w"), indent=1)
print(len(man), "clips")
