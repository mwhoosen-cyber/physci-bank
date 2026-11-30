// data.js - loads and decodes the slim index; shared helpers.
export const V = "74b7a27c";
export const CONTACT = "errors@example.co.za";

// flag bits (see build_site.py)
export const F = { IMG: 1, MEMO: 2, GEN: 4, EXPL: 8, GRAPH: 16, PAGES: 32, OFFICIAL: 64, HIRES: 128 };

let _p = null;
export function loadIndex() {
  if (!_p) _p = fetch(`data/index.json?v=${V}`).then((r) => {
    if (!r.ok) throw new Error(`index.json ${r.status}`);
    return r.json();
  }).then(decode);
  return _p;
}

let _s = null;
export function loadSearch() {
  if (!_s) _s = fetch(`data/search.json?v=${V}`).then((r) => r.json());
  return _s;
}

let _t = null;
export function loadTaxonomy() {
  if (!_t) _t = fetch(`data/taxonomy.json?v=${V}`).then((r) => r.json());
  return _t;
}

function decode(raw) {
  const L = raw.L;
  const papers = raw.P.map((p, i) => ({
    i, id: p[0], grade: p[1], year: p[2], month: p[3], sess: p[4], body: p[5], paper: p[6], memoPages: p[7],
    sessG: L.sessMap[p[4]], bodyG: L.bodyMap[p[5]], qs: [],
  }));
  const typeIndex = new Map(L.type.map((t, i) => [t[0], i]));
  const qs = raw.Q.map((q, i) => {
    const p = papers[q[0]];
    const m = /(?:S(\d)_)?Q0*(\d+)$/.exec(q[1]);
    const o = {
      i, p, id: `${p.id}_${q[1]}`, suffix: q[1],
      num: m ? +m[2] : 0, sec: m && m[1] ? +m[1] : 0,
      topic: q[2], marks: q[3], flags: q[4], dmax: q[5], l34: q[6], w: q[7], h: q[8],
      // tp: the sub-question's own topic (only differs inside mixed multiple-choice questions); qt: the question topic
      subs: q[9].map((s) => ({ no: s[0], marks: s[1], fmt: s[2], type: s[3], lvl: s[4], tech: s[5], graph: s[6], gtask: s[7], tp: s.length > 8 && s[8] >= 0 ? s[8] : q[2], qt: q[2], crop: s.length > 9 ? s[9] : 0, auto: s.length > 10 && s[10] === 1 })),
    };
    // questions with no indexed sub-questions get one hidden placeholder so question-level filters still reach them
    if (!o.subs.length) o.subs.push({ no: "", marks: q[3], fmt: -1, type: -1, lvl: 0, tech: 0, graph: 0, gtask: 0, tp: q[2], qt: q[2], ph: true });
    p.qs.push(o);
    return o;
  });
  const byId = new Map(qs.map((q) => [q.id, q]));
  const paperById = new Map(papers.map((p) => [p.id, p]));
  return { L, papers, qs, byId, paperById, typeIndex, v: raw.v, built: raw.built };
}

// ---------------------------------------------------------------- formatting
const SESS_LONG = { "Feb-March": "Feb/March", "May-June": "May/June", "Mock": "Prelim (Mock)", "Trial": "Trial", "Pre-Trial": "Pre-Trial" };
export function qLabel(q) { return q.sec ? `S${q.sec} Q${q.num}` : `Q${q.num}`; }
export function cite(ix, q, sub) {
  const p = q.p, L = ix.L;
  const parts = [p.year, L.bodyShort[p.body], L.sessShort[p.sess]];
  if (p.paper) parts.push(p.paper);
  parts.push(sub ? `${q.sec ? `S${q.sec} ` : ""}Q${sub.no}` : qLabel(q));
  return parts.join(" · ");
}
export function sittingName(ix, p) {
  const L = ix.L;
  const body = L.bodyLong[p.body];
  const sess = SESS_LONG[L.sess[p.sess]] || L.sess[p.sess];
  return `${body ? body + " " : ""}${sess} ${p.year}`.trim();
}
export function paperName(ix, p) {
  const s = sittingName(ix, p);
  return `Grade ${p.grade} · ${s}${p.paper ? " · Paper " + p.paper.slice(1) : ""}`;
}
export function fullTitle(ix, q, sub) {
  const p = q.p;
  return `${sittingName(ix, p)}${p.paper ? " · Paper " + p.paper.slice(1) : ""} · ${q.sec ? "Section " + q.sec + " · " : ""}Question ${sub ? sub.no : q.num}`;
}
export const nf = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const imgPath = (q) => `bank/Grade ${q.p.grade}/${q.p.id}/${q.id}.webp`;
export const memoPath = (q) => `bank/Grade ${q.p.grade}/${q.p.id}/${q.id}_memo.webp`;
export const thumbPath = (q) => `thumbs/Grade ${q.p.grade}/${q.p.id}/${q.id}.webp`;
// single multiple-choice items (cropped by the build): <question>__<item no>.webp
export const itemPath = (q, no) => `bank/Grade ${q.p.grade}/${q.p.id}/${q.id}__${no}.webp`;
export const itemThumbPath = (q, no) => `thumbs/Grade ${q.p.grade}/${q.p.id}/${q.id}__${no}.webp`;
// result keys: a whole question "QID", or one MCQ item "QID~1.4"
export const itemKey = (q, no) => (no ? `${q.id}~${no}` : q.id);
export function parseKey(ix, key) {
  const [id, no] = String(key || "").split("~");
  const q = ix.byId.get(id);
  if (!q) return null;
  const sub = no ? q.subs.find((s) => s.no === no && !s.ph) : null;
  return { q, sub: sub || null, key: sub ? `${id}~${no}` : id };
}
export const keyHref = (key) => { const [id, no] = key.split("~"); return `q.html?id=${encodeURIComponent(id)}${no ? "&sub=" + encodeURIComponent(no) : ""}`; };
export const hiresPath = (q) => `hires/Grade ${q.p.grade}/${q.p.id}/${q.id}.webp`;
export const memoPagePaths = (p) => Array.from({ length: p.memoPages }, (_, k) => `bank/Grade ${p.grade}/${p.id}/${p.id}_memo_p${String(k + 1).padStart(2, "0")}.webp`);
export const enc = (p) => p.split("/").map(encodeURIComponent).join("/");
export function topicName(ix, code) { return ix.L.topic[code]?.[1] ?? ""; }
export function typeOf(ix, code) { const t = ix.L.type[code]; return t ? { id: t[0], name: t[1], topic: t[2] } : null; }
export function qTypes(q) { const seen = []; for (const s of q.subs) if (s.type >= 0 && !seen.includes(s.type)) seen.push(s.type); return seen; }

export function diffHTML(level) {
  const names = ["", "Level 1 · remembering", "Level 2 · understanding", "Level 3 · applying & analysing", "Level 4 · evaluating"];
  return `<span class="diff l${level}" title="Highest cognitive level: ${names[level] || "not set"}" role="img" aria-label="Highest cognitive level ${level || "not set"} of 4"><i></i><i></i><i></i><i></i></span>`;
}
export const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.5l6.1-.7z"/></svg>';
export const STAR_O = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.5l6.1-.7z"/></svg>';

// ---------------------------------------------------------------- bookmarks
const SK = "qb:saved";
export function saved() { try { return new Set(JSON.parse(localStorage.getItem(SK) || "[]")); } catch { return new Set(); } }
export function toggleSaved(id) {
  const s = saved();
  s.has(id) ? s.delete(id) : s.add(id);
  try { localStorage.setItem(SK, JSON.stringify([...s])); } catch {}
  return s.has(id);
}
export function starButton(id, isSaved) {
  return `<button class="star" type="button" data-star="${esc(id)}" aria-pressed="${isSaved}" aria-label="${isSaved ? "Remove from saved" : "Save question"}" title="${isSaved ? "Saved" : "Save"}">${isSaved ? STAR : STAR_O}</button>`;
}
export function wireStars(root, onChange) {
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-star]");
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const on = toggleSaved(b.dataset.star);
    b.setAttribute("aria-pressed", on);
    b.setAttribute("aria-label", on ? "Remove from saved" : "Save question");
    b.title = on ? "Saved" : "Save";
    b.innerHTML = on ? STAR : STAR_O;
    onChange && onChange(b.dataset.star, on);
  });
}

// ---------------------------------------------------------------- result list for prev/next
export function storeList(ids, matches, qs) {
  try { sessionStorage.setItem("qb:list", JSON.stringify({ ids, matches, qs })); } catch {}
}
export function readList() {
  try { return JSON.parse(sessionStorage.getItem("qb:list") || "null"); } catch { return null; }
}

export function setCurrentNav(name) {
  document.querySelectorAll(".site-head nav a").forEach((a) => { if (a.dataset.nav === name) a.setAttribute("aria-current", "page"); });
}
