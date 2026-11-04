export function voices(): SpeechSynthesisVoice[] {
  return "speechSynthesis" in window ? speechSynthesis.getVoices() : [];
}
export function say(text: string, voiceName: string, rate: number) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = rate;
  const v = voices().find((x) => x.name === voiceName);
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}
export function hush() { if ("speechSynthesis" in window) speechSynthesis.cancel(); }
