// filters.js - filter state <-> URL, matching (sub-question level) and facet counts.
import { F, saved } from "./data.js?v=c803ef71";

export const YEAR_MIN = 2014, YEAR_MAX = 2026;

// list-valued params: name -> parser
const LISTS = { g: "int", tp: "int", ty: "str", lv: "int", fm: "int", tc: "int", gt: "int", s: "int", b: "int", p: "str" };
const RANGES = ["y", "qm", "sm"];
const FLAGS = ["ex", "off", "gr", "sv", "all", "ls"];

export function emptyState() {
  const st = { q: "", sort: "new", pg: 1, l34: 0 };
  for (const k in LISTS) st[k] = [];
  for (const k of RANGES) st[k] = null;
  for (const k of FLAGS) st[k] = false;
  return st;
}

export function fromURL(search = location.search) {
  const u = new URLSearchParams(search), st = emptyState();
  for (const [k, t] of Object.entries(LISTS)) {
    const v = u.get(k);
    if (v) st[k] = v.split(",").filter(Boolean).map((x) => (t === "int" ? +x : x)).filter((x) => t !== "int" || Number.isFinite(x));
  }
  for (const k of RANGES) {
    const v = u.get(k);
    if (v && /^\d+-\d+$/.test(v)) { const [a, b] = v.split("-").map(Number); st[k] = [Math.min(a, b), Math.max(a, b)]; }
  }
  for (const k of FLAGS) st[k] = u.get(k) === "1";
  st.q = u.get("q") || "";
  st.sort = u.get("sort") || "new";
  st.pg = Math.max(1, +u.get("pg") || 1);
  st.l34 = Math.max(0, +u.get("l34") || 0);
  return st;
}

export function toQuery(st) {
  const u = new URLSearchParams();
  if (st.q) u.set("q", st.q);
  for (const k in LISTS) if (st[k].length) u.set(k, st[k].join(","));
  for (const k of RANGES) if (st[k]) u.set(k, st[k].join("-"));
  for (const k of FLAGS) if (st[k]) u.set(k, "1");
  if (st.l34) u.set("l34", st.l34);
  if (st.sort && st.sort !== "new") u.set("sort", st.sort);
  if (st.pg > 1) u.set("pg", st.pg);
  return u.toString().replace(/%2C/g, ",");
}

export function activeCount(st) {
  let n = 0;
  for (const k in LISTS) n += st[k].length;
  for (const k of RANGES) if (st[k]) n++;
  for (const k of FLAGS) if (st[k]) n++;
  if (st.l34) n++;
  if (st.q) n++;
  return n;
}

// ---------------------------------------------------------------- search haystacks
let hay = null;
export function buildHay(ix, searchTexts) {
  const tn = ix.L.type.map((t) => (t[0] + " " + t[1]).toLowerCase());
  const top = ix.L.topic.map((t) => t[1].toLowerCase());
  hay = ix.qs.map((q, i) => {
    const types = [...new Set(q.subs.map((s) => s.type).filter((x) => x >= 0))].map((t) => tn[t]).join(" ");
    return top[q.topic] + " " + types + " " + (searchTexts ? searchTexts[i] || "" : "");
  });
  return !!searchTexts;
}
function norm(s) { return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, ""); }

// ---------------------------------------------------------------- engine
/** Returns { res: [q...], match: Map(q.i -> [sub indices]), facets: {key: Map(value->count)}, marks } */
export function run(ix, st) {
  const savedSet = st.sv ? saved() : null;
  const tySet = st.ty.length ? new Set(st.ty.map((id) => ix.typeIndex.get(id)).filter((x) => x !== undefined)) : null;
  const words = st.q ? norm(st.q).split(/\s+/).filter((w) => w.length > 1) : [];
  if (words.length && !hay) buildHay(ix, null);

  // question-level predicates: [key, test]
  const QP = [];
  if (!st.all) QP.push(["img", (q) => q.flags & F.IMG]);
  if (st.g.length) QP.push(["g", (q) => st.g.includes(q.p.grade)]);
  if (st.s.length) QP.push(["s", (q) => st.s.includes(q.p.sessG)]);
  if (st.b.length) QP.push(["b", (q) => st.b.includes(q.p.bodyG)]);
  if (st.p.length) QP.push(["p", (q) => st.p.includes(q.p.paper)]);
  if (st.y) QP.push(["y", (q) => q.p.year >= st.y[0] && q.p.year <= st.y[1]]);
  if (st.qm) QP.push(["qm", (q) => q.marks >= st.qm[0] && q.marks <= st.qm[1]]);
  if (st.l34) QP.push(["l34", (q) => q.l34 >= st.l34]);
  if (st.ex) QP.push(["ex", (q) => q.flags & F.EXPL]);
  if (st.off) QP.push(["off", (q) => q.flags & F.OFFICIAL]);
  if (st.gr) QP.push(["gr", (q) => q.flags & F.GRAPH]);
  const savedQ = (set) => { const ids = new Set(); for (const k of set) ids.add(k.split("~")[0]); return ids; };
  const savedIds = savedSet ? savedQ(savedSet) : null;
  if (savedIds) QP.push(["sv", (q) => savedIds.has(q.id)]);
  if (words.length) QP.push(["q", (q) => { const h = hay[q.i]; for (const w of words) if (!h.includes(w)) return false; return true; }]);

  // sub-level predicates
  const SP = [];
  // Topic: the question topic, or for mixed multiple-choice questions the sub-question's own topic
  if (st.tp.length) SP.push(["tp", (s) => st.tp.includes(s.tp) || st.tp.includes(s.qt)]);
  if (tySet) SP.push(["ty", (s) => tySet.has(s.type)]);
  if (st.lv.length) SP.push(["lv", (s) => st.lv.includes(s.lvl)]);
  if (st.fm.length) SP.push(["fm", (s) => st.fm.includes(s.fmt)]);
  if (st.tc.length) { const mask = st.tc.reduce((m, b) => m | (1 << b), 0); SP.push(["tc", (s) => s.tech & mask]); }
  if (st.gt.length) SP.push(["gt", (s) => st.gt.includes(s.gtask)]);
  if (st.sm) SP.push(["sm", (s) => s.marks >= st.sm[0] && s.marks <= st.sm[1]]);
  const nSP = SP.length;

  // facet accumulators
  const fac = {};
  for (const k of ["g", "tp", "s", "b", "p", "ty", "lv", "fm", "tc", "gt", "ex", "off", "gr", "sv"]) fac[k] = new Map();
  const inc = (k, v) => { const m = fac[k]; m.set(v, (m.get(v) || 0) + 1); };
  const qFacet = (k, q) => {
    switch (k) {
      case "g": inc("g", q.p.grade); break;
      case "s": inc("s", q.p.sessG); break;
      case "b": inc("b", q.p.bodyG); break;
      case "p": inc("p", q.p.paper); break;
      case "ex": if (q.flags & F.EXPL) inc("ex", 1); break;
      case "off": if (q.flags & F.OFFICIAL) inc("off", 1); break;
      case "gr": if (q.flags & F.GRAPH) inc("gr", 1); break;
      case "sv": if (savedAllIds.has(q.id)) inc("sv", 1); break;
    }
  };
  const savedAll = savedSet || saved();
  const savedAllIds = savedIds || savedQ(savedAll);
  const Q_FACETS = ["g", "s", "b", "p", "ex", "off", "gr", "sv"];
  const subVals = (k, s, set) => {
    switch (k) {
      case "tp": set.add(s.tp); set.add(s.qt); break;
      case "ty": if (s.type >= 0) set.add(s.type); break;
      case "lv": if (s.lvl) set.add(s.lvl); break;
      case "fm": if (s.fmt >= 0) set.add(s.fmt); break;
      case "gt": if (s.gtask) set.add(s.gtask); break;
      case "tc": { let b = s.tech, i = 0; while (b) { if (b & 1) set.add(i); b >>>= 1; i++; } break; }
    }
  };
  const S_FACETS = ["tp", "ty", "lv", "fm", "tc", "gt"];

  const res = [], match = new Map();
  let marks = 0;
  const failSub = new Array(64);
  for (const q of ix.qs) {
    let qFail = null, nq = 0;
    for (const [k, t] of QP) { if (!t(q)) { nq++; qFail = k; if (nq > 1) break; } }
    if (nq > 1) continue;

    // evaluate subs
    let fullIdx = null, anyFull = nSP === 0;
    const subs = q.subs;
    if (nSP) {
      fullIdx = [];
      for (let si = 0; si < subs.length; si++) {
        const s = subs[si]; let nf = 0, fk = null;
        for (let j = 0; j < nSP; j++) { if (!SP[j][1](s)) { nf++; fk = SP[j][0]; if (nf > 1) break; } }
        failSub[si] = nf === 0 ? 0 : nf === 1 ? fk : 2;
        if (nf === 0) fullIdx.push(si);
      }
      anyFull = fullIdx.length > 0;
    }

    if (nq === 1) {
      if (anyFull && fac[qFail]) qFacet(qFail, q);
      continue;
    }
    // question passes all question-level predicates
    if (anyFull) {
      res.push(q); marks += q.marks;
      if (fullIdx) match.set(q.i, fullIdx);
      for (const k of Q_FACETS) qFacet(k, q);
    }
    // sub-level facets: subs whose failures are a subset of {k}
    for (const k of S_FACETS) {
      const set = new Set();
      for (let si = 0; si < subs.length; si++) {
        const f = nSP ? failSub[si] : 0;
        if (f === 0 || f === k) subVals(k, subs[si], set);
      }
      for (const v of set) inc(k, v);
    }
  }
  sortRes(res, st.sort);
  return { res, match, facets: fac, marks };
}

export function sortRes(res, how) {
  const byNew = (a, b) => b.p.year - a.p.year || b.p.month - a.p.month || (a.p.id < b.p.id ? -1 : a.p.id > b.p.id ? 1 : 0) || a.sec - b.sec || a.num - b.num;
  const cmp = {
    new: byNew,
    old: (a, b) => -byNew(a, b) || 0,
    diff: (a, b) => b.dmax - a.dmax || b.l34 - a.l34 || byNew(a, b),
    marks: (a, b) => b.marks - a.marks || byNew(a, b),
  }[how] || byNew;
  if (how === "old") res.sort((a, b) => a.p.year - b.p.year || a.p.month - b.p.month || (a.p.id < b.p.id ? -1 : a.p.id > b.p.id ? 1 : 0) || a.sec - b.sec || a.num - b.num);
  else res.sort(cmp);
}
