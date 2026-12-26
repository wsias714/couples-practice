/* The laptop half: reads the app's locked backup, asks Claude for a few ideas, writes them back locked.
     node desktop/coach.ts              this week's ideas and answers, plus the coach note (once a week)
     node desktop/coach.ts --dry-run    show which sources were read (never their contents), call nothing
   Settings live outside the repo: ~/.config/practice/config.json and ~/.config/practice/key.
   Claude only, no saved transcript, and the log never holds content. */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { seal, unseal } from "../src/lib/crypto.ts";
import { cleanDaily, cleanWeekly, parseReply, type Daily, type Weekly } from "../src/lib/feeds.ts";
import { addDays, dayKey, entries, plansFor, quietWeeks, upcoming, upgrade, weekKey, type Data, type Idea, type Occasion } from "../src/lib/model.ts";

const home = os.homedir();
const expand = (p: string) => p.replace(/^~(?=\/|$)/, home);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const CONF = process.env.PRACTICE_CONFIG ?? path.join(home, ".config/practice");
const STATE = process.env.PRACTICE_STATE ?? path.join(home, ".local/state/practice");
const DRY = process.argv.includes("--dry-run");

type Config = {
  content: string;
  calendarCli?: string;
  events?: string;
  bench?: string;
  asanaProjects?: string[];
  reminders?: { calendarId: string; eventIds: string[] };
};

fs.mkdirSync(STATE, { recursive: true });
const log = (msg: string) => {
  const line = `${new Date().toISOString()} ${msg}`;
  console.log(line);
  fs.appendFileSync(path.join(STATE, "coach.log"), line + "\n");
};
const readJson = <T>(file: string, fallback: T): T => { try { return JSON.parse(fs.readFileSync(file, "utf8")) as T; } catch { return fallback; } };

const config = readJson<Config>(path.join(CONF, "config.json"), { content: "~/Dropbox/Apps/Practice-wsias" });
const content = expand(config.content);
const now = new Date();
const soon = new Date(now.getTime() + 21 * 864e5);

function mounted(dir: string): boolean {
  return spawnSync("python3", [path.join(home, "Projects/_shared/mount_guard.py"), dir]).status === 0;
}

function writeSealed(name: string, body: string) {
  const tmp = path.join(content, `.${name}.tmp`);
  fs.writeFileSync(tmp, body);
  fs.renameSync(tmp, path.join(content, name));
}

async function readSealed<T>(name: string, pass: string): Promise<T | null> {
  try { return await unseal<T>(fs.readFileSync(path.join(content, name), "utf8"), pass); } catch { return null; }
}

const gws = (args: string[]) => {
  const out = execFileSync(config.calendarCli ?? "gws", args, { encoding: "utf8", timeout: 60_000, stdio: ["ignore", "pipe", "ignore"] });
  return JSON.parse(out.slice(out.indexOf("{")));
};

/** Titles and days only, from the main calendar. */
function calendar(): string[] {
  try {
    const r = gws(["calendar", "events", "list", "--params", JSON.stringify({
      calendarId: "primary", singleEvents: true, orderBy: "startTime", maxResults: 80,
      timeMin: now.toISOString(), timeMax: soon.toISOString(),
    })]);
    return (r.items ?? []).map((e: { summary?: string; start?: { date?: string; dateTime?: string } }) =>
      `${(e.start?.date ?? e.start?.dateTime ?? "").slice(0, 10)} ${e.summary ?? ""}`.trim());
  } catch { log("calendar: unavailable"); return []; }
}

type Event = { title?: string; start?: string; city?: string; cost?: string };
function events(): string[] {
  if (!config.events) return [];
  const f = readJson<{ sections?: Record<string, Event[]> }>(expand(config.events), {});
  const pick = [...(f.sections?.date_night ?? []), ...(f.sections?.this_weekend ?? [])];
  const seen = new Set<string>();
  return pick.filter((e) => e.title && !seen.has(e.title) && seen.add(e.title) && (e.start ?? "") <= dayKey(soon))
    .slice(0, 30).map((e) => `${(e.start ?? "").slice(0, 10)} ${e.title} (${e.city ?? "?"}, ${e.cost ?? "cost unknown"})`);
}

/** Open task names from the shared household projects: jobs worth taking over, things they care about. */
function tasks(): string[] {
  if (!config.bench || !config.asanaProjects?.length) return [];
  const script = "import json,sys\nfrom src import asana_client as a\nout=[]\nfor g in sys.argv[1:]:\n    out+=[t['name'] for t in a.list_tasks_in_project(g) if not t.get('completed')][:25]\nprint(json.dumps(out))";
  try {
    const out = execFileSync(path.join(expand(config.bench), ".venv/bin/python"), ["-c", script, ...config.asanaProjects],
      { cwd: expand(config.bench), encoding: "utf8", timeout: 90_000, stdio: ["ignore", "pipe", "ignore"] });
    return JSON.parse(out.trim().split("\n").at(-1) ?? "[]");
  } catch { log("tasks: unavailable"); return []; }
}

function model(alias: "haiku" | "sonnet"): string {
  const env = readJson<{ env?: Record<string, string> }>(path.join(home, ".claude/settings.json"), {}).env ?? {};
  return env[`ANTHROPIC_DEFAULT_${alias.toUpperCase()}_MODEL`] ?? alias;
}

function ask(alias: "haiku" | "sonnet", prompt: string): Record<string, unknown> | null {
  // No settings, no tools, no saved session: the reply text is all that comes back.
  const r = spawnSync("claude", ["-p", "--model", model(alias), "--no-session-persistence", "--output-format", "text",
    "--max-budget-usd", "0.50", "--setting-sources", "", "--strict-mcp-config", "--tools", ""],
    { input: prompt, encoding: "utf8", timeout: 300_000, cwd: STATE, maxBuffer: 1 << 20 });
  if (r.status !== 0) { log(`${alias}: call failed (${r.status ?? r.signal})`); return null; }
  return parseReply(r.stdout);
}

const section = (title: string, lines: string[]) => (lines.length ? `\n## ${title}\n${lines.map((l) => `- ${l.replace(/\s+/g, " ")}`).join("\n")}\n` : "");

function material(data: Data, daily: Daily | null, shared: string): string {
  const starters = readJson<Idea[]>(path.join(content, "ideas.json"), []);
  // Unless the toggle is on, nothing from the private list goes out, including once it is a plan.
  const hide = new Set(data.coachPrivate ? [] : [...data.ideas, ...starters].filter((i) => i.cat === "private").map((i) => i.text));
  const ideas = data.ideas.filter((i) => !hide.has(i.text));
  const gone = new Set([...data.hidden, ...data.gone]);
  const occasions = [...data.occasions, ...readJson<Occasion[]>(path.join(content, "occasions.json"), []).filter((o) => !gone.has(o.id))];
  const today = dayKey(now);
  return `Today: ${now.toDateString()}\n` +
    section("Coming up", upcoming(data, occasions, today, 45).map((u) => `${u.day} (in ${u.inDays} days): ${u.title}`)) +
    section("Done in the last two weeks", entries(data, today).filter((e) => e.from !== "note" && e.from !== "checkin" && e.lane && e.day >= addDays(today, -14) && !hide.has(e.text))
      .map((e) => `${e.day} (${e.lane}) ${e.text}`.trim())) +
    section("Noted about the partner", data.notes.slice().sort((a, b) => b.ts - a.ts).slice(0, 60)
      .map((n) => `[${n.kind}, ${dayKey(new Date(n.ts))}] ${n.text}`)) +
    section("Their week", [data.week.heavy && `heavy: ${data.week.heavy}`, data.week.good && `good news: ${data.week.good}`].filter(Boolean) as string[]) +
    section("Massage preferences", [data.prefs.favor && `likes: ${data.prefs.favor}`, data.prefs.avoid && `avoid: ${data.prefs.avoid}`].filter(Boolean) as string[]) +
    section("Recent check-ins", data.checkins.slice().sort((a, b) => b.week.localeCompare(a.week)).slice(0, 4)
      .map((c) => `week of ${c.week}: landed: ${c.landed || "-"}; to make right: ${c.repair || "-"}`)) +
    section("Dates planned or done", data.dates.slice().sort((a, b) => b.day.localeCompare(a.day)).slice(0, 8)
      .map((d) => `${d.day} ${d.title}${d.after ? `: ${d.after}` : ""}`)) +
    section("Their own ideas", ideas.slice(-30).map((i) => `(${i.cat}) ${i.text}`)) +
    section("Already offered or planned", [...plansFor(data, now).map((p) => p.text), ...data.dismissed.slice(-60),
      ...(daily?.ideas ?? []).map((i) => i.text)].filter((t) => !hide.has(t))) +
    shared;
}

/** Four quiet weeks: the calendar reminders stop popping up. Any activity brings them back. */
function reminders(data: Data) {
  if (!config.reminders) return;
  const quiet = quietWeeks(data, now) >= 4;
  const flag = path.join(STATE, "reminders-quiet");
  if (quiet === fs.existsSync(flag)) return;
  try {
    for (const eventId of config.reminders.eventIds)
      gws(["calendar", "events", "patch", "--params", JSON.stringify({ calendarId: config.reminders.calendarId, eventId, sendUpdates: "none" }),
        "--json", JSON.stringify({ reminders: { useDefault: false, overrides: quiet ? [] : [{ method: "popup", minutes: 0 }] } })]);
    quiet ? fs.writeFileSync(flag, "") : fs.rmSync(flag, { force: true });
    log(quiet ? "reminders: paused" : "reminders: back on");
  } catch { log("reminders: could not change"); }
}

async function main() {
  if (!mounted(content)) { log("content folder not mounted; retrying later"); process.exitCode = 1; return; }
  const keyFile = path.join(CONF, "key");
  if (!fs.existsSync(keyFile)) { log("no key file; skipped"); return; }
  const pass = fs.readFileSync(keyFile, "utf8").trim();

  let data: Data | null = null;
  if (fs.existsSync(path.join(content, "state.enc"))) {
    const raw = await readSealed<unknown>("state.enc", pass);
    if (!raw) { log("backup does not open with this key; skipped"); return; }
    data = upgrade(raw);
  }
  const cal = calendar(), ev = events(), jobs = tasks();
  log(`sources: backup=${data ? "yes" : "not yet"} calendar=${cal.length} events=${ev.length} tasks=${jobs.length}`);
  if (DRY) return;
  const d = data ?? upgrade({});
  if (data) reminders(data);
  const shared = section("Calendar, next 3 weeks", cal) + section("Local events", ev) + section("Open household tasks", jobs);
  const oldDaily = await readSealed<Daily>("daily.enc", pass);
  const oldWeekly = await readSealed<Weekly>("coach.enc", pass);
  const prompt = (name: string) => fs.readFileSync(path.join(HERE, "prompts", `${name}.md`), "utf8");

  const answered = new Set((oldDaily?.answers ?? []).map((a) => a.id));
  const questions = d.questions.filter((q) => !answered.has(q.id)).slice(-5);
  const dailyReply = ask("haiku", `${prompt("daily")}\n---\n${material(d, oldDaily, shared)}${section("Questions", questions.map((q) => `id ${q.id}: ${q.q}`))}`);
  const daily = dailyReply && cleanDaily(dailyReply, dayKey(now), questions, oldDaily?.answers ?? [], now.toISOString());
  if (daily) { writeSealed("daily.enc", await seal(daily, pass)); log(`ideas: ${daily.ideas.length}`); }
  else { log("ideas: nothing usable"); process.exitCode = 1; }

  if (oldWeekly?.week !== weekKey(now)) {
    const reply = ask("sonnet", `${prompt("weekly")}\n---\n${material(d, daily || oldDaily, shared)}`);
    const weekly = reply && cleanWeekly(reply, weekKey(now));
    if (weekly) { writeSealed("coach.enc", await seal(weekly, pass)); log("weekly: written"); }
    else { log("weekly: nothing usable; retrying later"); process.exitCode = 1; }
  }
}

await main();
