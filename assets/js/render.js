// render.js - step-by-step explanations (KaTeX loaded on demand)
import { esc, V } from "./data.js?v=c803ef71";

let katexP = null;
export function loadKatex() {
  if (window.katex) return Promise.resolve(window.katex);
  if (!katexP) katexP = new Promise((res, rej) => {
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = `assets/katex/katex.min.css?v=${V}`;
    document.head.appendChild(l);
    const s = document.createElement("script");
    s.src = `assets/katex/katex.min.js?v=${V}`; s.async = true;
    s.onload = () => res(window.katex); s.onerror = () => rej(new Error("KaTeX failed to load"));
    document.head.appendChild(s);
  });
  return katexP;
}

const expCache = new Map();
export function loadExplanation(paperId) {
  if (!expCache.has(paperId)) expCache.set(paperId, fetch(`data/explanations/${encodeURIComponent(paperId)}.json?v=${V}`).then((r) => {
    if (!r.ok) throw new Error(`explanation ${r.status}`);
    return r.json();
  }));
  return expCache.get(paperId);
}

/** Text with $…$ maths -> HTML. */
export function tex(s, katex) {
  if (s == null) return "";
  s = String(s);
  const parts = s.split(/(\$[^$]+\$)/g);
  return parts.map((p) => {
    if (p.length > 2 && p.startsWith("$") && p.endsWith("$")) {
      const src = p.slice(1, -1);
      if (!katex) return `<code>${esc(src)}</code>`;
      try { return katex.renderToString(src, { throwOnError: false, output: "html", strict: "ignore" }); }
      catch { return `<code>${esc(src)}</code>`; }
    }
    return esc(p).replace(/\n/g, "<br>");
  }).join("");
}

const LETTERS = ["A", "B", "C", "D"];
function isMCQ(s) { return s.why_not && typeof s.why_not === "object" && Object.keys(s.why_not).length; }

export function renderExplanation(entry, katex, matchedSubs = []) {
  const hit = new Set(matchedSubs.map(String));
  const subs = entry.subquestions || [];
  const parts = [];
  if (entry.overview) parts.push(`<p class="overview">${tex(entry.overview, katex)}</p>`);
  for (const s of subs) {
    const isHit = hit.has(String(s.sub));
    const mcq = isMCQ(s);
    const ansPlain = String(s.answer || "").replace(/\$[^$]*\$/g, "…");
    const steps = (s.steps || []).map((st) => `<li><div>
        ${st.do ? `<div class="do">${tex(st.do, katex)}</div>` : ""}
        ${st.work ? `<div class="work">${tex(st.work, katex)}</div>` : ""}
        ${st.why ? `<div class="why">${tex(st.why, katex)}</div>` : ""}
      </div></li>`).join("");
    const answer = s.answer ? `<div class="answer"><div><b>${mcq ? "Answer:" : "Answer:"}</b> ${tex(s.answer, katex)}</div></div>` : "";
    let whynot = "";
    if (mcq) {
      const keys = LETTERS.filter((k) => s.why_not[k]).concat(Object.keys(s.why_not).filter((k) => !LETTERS.includes(k)));
      whynot = `<dl class="whynot">${keys.map((k) => `<dt>Why not ${esc(k)}</dt><dd>${tex(s.why_not[k], katex)}</dd>`).join("")}</dl>`;
    }
    const watch = s.watch_out ? `<p class="watch"><b>Watch out:</b> ${tex(s.watch_out, katex)}</p>` : "";
    const body = mcq ? `${answer}<ol class="steps" style="margin-top:8px">${steps}</ol>${whynot}${watch}` : `<ol class="steps">${steps}</ol>${answer}${watch}`;
    parts.push(`<details class="subx${isHit ? " hit" : ""}" data-sub="${esc(s.sub)}"${isHit ? " open" : ""}>
      <summary><span class="no">${esc(s.sub)}</span><span class="ans">${isHit ? '<em class="hitlbl">Matches your filters</em> ' : ""}<span class="a">${esc(ansPlain)}</span></span><span class="mk">(${esc(s.marks ?? "")})</span></summary>
      <div class="body">${body}</div></details>`);
  }
  if (!subs.length) parts.push(`<p class="muted">No sub-question explanations in this file.</p>`);
  return parts.join("");
}
