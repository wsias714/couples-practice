import { uid, weekKey, type Cat, type Data } from "../lib/store.ts";
import type { Suggestion } from "../lib/feeds.ts";

export const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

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

export function Md({ text }: { text: string }) {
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

export function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="card" style={{ margin: "6px 0 12px" }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}><b>{done} of {total} {label}</b><span className="mut">{pct}%</span></div>
      <div className="bar" style={{ marginTop: 6 }}><div style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export function Chips<T extends string>({ options, value, pick }: { options: [T, string][]; value: T; pick: (v: T) => void }) {
  return <div className="chips">{options.map(([v, l]) => <button key={v} className={value === v ? "chip on" : "chip"} onClick={() => pick(v)}>{l}</button>)}</div>;
}

/** Add to this week's plans (no duplicates). */
export function addPlan(d: Data, text: string, cat?: Cat): Data {
  const week = weekKey(new Date());
  if (d.plans.some((p) => p.week === week && p.text === text)) return d;
  return { ...d, plans: [...d.plans, { id: uid(), week, text, cat }] };
}

/** Ideas from the laptop job. Each one can be planned, kept, or turned down (turned down never comes back). */
export function Suggested({ data, upd, items, title }: { data: Data; upd: (f: (d: Data) => Data) => void; items: Suggestion[]; title: string }) {
  const seen = new Set([...data.dismissed, ...data.plans.map((p) => p.text), ...data.ideas.map((i) => i.text)]);
  const left = items.filter((s) => !seen.has(s.text));
  if (!left.length) return null;
  const no = (d: Data, text: string) => ({ ...d, dismissed: [...d.dismissed, text].slice(-200) });
  return (
    <div className="card">
      <h3>{title}</h3>
      {left.map((s) => (
        <div className="plan" key={s.id}>
          <div>{s.text}</div>
          {s.why && <div className="mut">{s.why}</div>}
          <button className="sec" onClick={() => upd((d) => addPlan(d, s.text, s.cat))}>This week</button>
          <button className="sec" onClick={() => upd((d) => ({ ...d, ideas: [...d.ideas, { id: uid(), cat: s.cat, text: s.text }] }))}>Keep</button>
          <button className="sec" onClick={() => upd((d) => no(d, s.text))}>No thanks</button>
        </div>
      ))}
    </div>
  );
}
