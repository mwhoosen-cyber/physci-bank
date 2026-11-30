// app.js - browse page
import { loadIndex, loadSearch, cite, esc, nf, topicName, diffHTML, F, saved, starButton, wireStars, storeList, thumbPath, enc, V, itemThumbPath, itemKey, parseKey, keyHref } from "./data.js?v=c803ef71";
import { fromURL, toQuery, run, activeCount, buildHay, emptyState, YEAR_MIN, YEAR_MAX } from "./filters.js?v=c803ef71";

const PER = 50;
const GRADES = [8, 9, 10, 11, 12];
const $ = (s) => document.querySelector(s);
let ix, st = fromURL(), out = null, searchReady = false;
let view = localStorage.getItem("qb:view") || "list";

const FMT_LABEL = { MCQ: "MCQ", Long: "Written" };
const LV_LABEL = ["", "Level 1", "Level 2", "Level 3", "Level 4"];
const FLAG_LABEL = { ex: "Has step-by-step", off: "Official memo", gr: "Has a graph", sv: "Saved", all: "Show questions without an image" };

init().catch((e) => { $("#list").innerHTML = `<p class="noresults">The question index could not be loaded (${esc(e.message)}). Check your connection and reload the page.</p>`; $("#count").textContent = ""; });

async function init() {
  ix = await loadIndex();
  setupStatic();
  const years = ix.papers.map((p) => p.year);
  $("#stats").innerHTML = `<b>${nf(ix.qs.filter((q) => q.flags & F.IMG).length)}</b> questions · <b>${nf(ix.papers.length)}</b> papers · <b>${Math.min(...years)}–${Math.max(...years)}</b>`;
  update(false);
  const open0 = new URLSearchParams(location.search).get("open");
  if (open0 && parseKey(ix, open0)) openQ(open0, { push: false });
  window.addEventListener("popstate", () => {
    const open = new URLSearchParams(location.search).get("open");
    if (open && parseKey(ix, open)) { openQ(open, { push: false }); return; }
    if (panelOpen) { closeQ({ fromPop: true }); return; }
    st = fromURL(); syncInputs(); update(false);
  });
}

// ---------------------------------------------------------------- one-time wiring
function setupStatic() {
  // year slider
  for (const id of ["y0", "y1"]) { const r = $("#" + id); r.min = YEAR_MIN; r.max = YEAR_MAX; r.step = 1; }
  const onYear = () => {
    let a = +$("#y0").value, b = +$("#y1").value;
    if (a > b) [a, b] = [b, a];
    st.y = a === YEAR_MIN && b === YEAR_MAX ? null : [a, b];
    paintYear(); changed();
  };
  $("#y0").addEventListener("input", onYear); $("#y1").addEventListener("input", onYear);

  // list checkboxes (delegated)
  $("#fform").addEventListener("change", (e) => {
    const el = e.target;
    if (el.dataset.f) {
      const f = el.dataset.f, raw = el.dataset.v, v = f === "ty" || f === "p" ? raw : +raw;
      if (["ex", "off", "gr", "sv", "all"].includes(f)) st[f] = el.checked;
      else if (el.checked) { if (!st[f].includes(v)) st[f].push(v); }
      else st[f] = st[f].filter((x) => x !== v);
      if (f === "g") st.tp = st.tp.filter((t) => !st.g.length || st.g.includes(ix.L.topic[t][0]));
      changed();
    }
  });
  $("#l34").addEventListener("change", (e) => { st.l34 = +e.target.value; changed(); });
  const rangeInput = (k, a, b) => {
    const h = () => {
      const lo = $(a).value, hi = $(b).value;
      st[k] = lo === "" && hi === "" ? null : [lo === "" ? 0 : +lo, hi === "" ? 999 : +hi];
      if (st[k] && st[k][0] > st[k][1]) st[k] = [st[k][1], st[k][0]];
      changed();
    };
    $(a).addEventListener("change", h); $(b).addEventListener("change", h);
  };
  rangeInput("qm", "#qm0", "#qm1"); rangeInput("sm", "#sm0", "#sm1");

  // type search inside the list
  $("#tysearch").addEventListener("input", () => renderTypes(true));

  // main search box: lazy-load question text on first focus
  const q = $("#q");
  q.value = st.q;
  const ensureSearch = () => {
    if (searchReady) return;
    searchReady = true;
    loadSearch().then((texts) => { buildHay(ix, texts); if (st.q) update(false); }).catch(() => {});
  };
  q.addEventListener("focus", ensureSearch, { once: true });
  if (st.q) ensureSearch();
  let t;
  q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { st.q = q.value.trim(); changed(); }, 140); });

  // sort, view
  $("#sort").addEventListener("change", (e) => { st.sort = e.target.value; st.pg = 1; syncInputs(); commit(); renderResults(); });
  document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => {
    view = b.dataset.view; localStorage.setItem("qb:view", view); renderResults();
  }));

  // chips
  $("#chips").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-chip]");
    if (!b) return;
    const [k, v] = b.dataset.chip.split("|");
    if (k === "clear") { st = Object.assign(emptyState(), { sort: st.sort }); $("#q").value = ""; }
    else if (k === "q") { st.q = ""; $("#q").value = ""; }
    else if (["y", "qm", "sm"].includes(k)) st[k] = null;
    else if (k === "l34") st.l34 = 0;
    else if (["ex", "off", "gr", "sv", "all"].includes(k)) st[k] = false;
    else st[k] = st[k].filter((x) => String(x) !== v);
    syncInputs(); changed();
  });

  // pager
  $("#pager").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-pg]");
    if (!b || b.disabled) return;
    st.pg = +b.dataset.pg; history.pushState(null, "", "?" + toQuery(st)); renderResults();
    $("#results").focus({ preventScroll: true }); $("#results").scrollIntoView({ block: "start" });
  });

  // remember the result list when a question is opened (for prev/next)
  $("#list").addEventListener("click", (e) => {
    const a = e.target.closest("a.cite");
    if (!a) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) { rememberList(); return; }
    e.preventDefault();
    openQ(hrefKey(a.href));
  });
  $("#list").addEventListener("auxclick", (e) => { if (e.target.closest("a.cite")) rememberList(); });
  wireStars($("#list"), () => { if (st.sv) changed(); });

  // ---- toolstrip popovers
  document.querySelectorAll(".pill").forEach((btn) => btn.addEventListener("click", () => {
    const pop = document.getElementById(btn.dataset.pop);
    const was = openPop && openPop.pop === pop;
    closePop();
    if (was) return;
    pop.hidden = false; btn.setAttribute("aria-expanded", "true");
    openPop = { btn, pop };
    placePop();
    if (matchMedia("(min-width: 700px)").matches) { const f = pop.querySelector("input, select"); if (f) f.focus({ preventScroll: true }); }
  }));
  document.addEventListener("pointerdown", (e) => {
    if (openPop && !openPop.pop.contains(e.target) && !openPop.btn.contains(e.target)) closePop();
  });
  window.addEventListener("resize", placePop);
  window.addEventListener("scroll", placePop, { passive: true });
  $("#fform").addEventListener("click", (e) => {
    if (e.target.closest("[data-done]")) { const b = openPop && openPop.btn; closePop(); b && b.focus(); return; }
    const c = e.target.closest("[data-clear]");
    if (!c) return;
    const k = c.dataset.clear;
    if (k === "tp") st.tp = [];
    else if (k === "ty") st.ty = [];
    else if (k === "lv") { st.lv = []; st.l34 = 0; }
    else if (k === "y") st.y = null;
    else if (k === "more") { st.s = []; st.b = []; st.tc = []; st.gt = []; st.qm = null; st.sm = null; for (const f of ["ex", "off", "gr", "sv", "all"]) st[f] = false; }
    syncInputs(); changed();
  });
  $("#clearAll").addEventListener("click", () => { st = Object.assign(emptyState(), { sort: st.sort }); $("#q").value = ""; syncInputs(); changed(); });

  // ---- question panel
  const qp = $("#qpanel");
  qp.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) { closeQ(); return; }
    const a = e.target.closest('#qpBody a[href^="q.html?id="]');
    if (a && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); openQ(hrefKey(a.href)); }
  });
  $("#qpPrev").addEventListener("click", () => stepQ(-1));
  $("#qpNext").addEventListener("click", () => stepQ(1));

  document.addEventListener("keydown", (e) => {
    if (document.querySelector(".viewer") || document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") {
      if (openPop) { const b = openPop.btn; closePop(); b.focus(); return; }
      if (panelOpen) { closeQ(); return; }
    }
    if (panelOpen && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) {
      if (e.key === "ArrowLeft") stepQ(-1);
      else if (e.key === "ArrowRight") stepQ(1);
    }
  });

  syncInputs();
}

function syncInputs() {
  const y = st.y || [YEAR_MIN, YEAR_MAX];
  $("#y0").value = y[0]; $("#y1").value = y[1]; paintYear();
  $("#l34").value = String(st.l34 || 0);
  $("#qm0").value = st.qm ? st.qm[0] : ""; $("#qm1").value = st.qm && st.qm[1] < 999 ? st.qm[1] : "";
  $("#sm0").value = st.sm ? st.sm[0] : ""; $("#sm1").value = st.sm && st.sm[1] < 999 ? st.sm[1] : "";
  $("#sort").value = st.sort;
  $("#q").value = st.q;
}

function paintYear() {
  let a = +$("#y0").value, b = +$("#y1").value;
  if (a > b) [a, b] = [b, a];
  $("#ylo").textContent = a; $("#yhi").textContent = b;
  const span = YEAR_MAX - YEAR_MIN;
  const f = $("#yfill");
  f.style.left = ((a - YEAR_MIN) / span) * 100 + "%";
  f.style.width = ((b - a) / span) * 100 + "%";
}

function changed() { st.pg = 1; commit(); update(true); }
function commit() { const q = toQuery(st); history.replaceState(null, "", q ? "?" + q : location.pathname); }

// ---------------------------------------------------------------- run + render
/** Results to show: whole questions, except that matched multiple-choice items with their own
 *  image are listed one by one (nobody works through a whole Question 1 at once). */
function buildEntries() {
  const ents = [];
  const split = hasSubFilters();
  const sv = st.sv ? saved() : null;
  for (const q of out.res) {
    const m = out.match.get(q.i);
    const matched = split && m ? m.map((si) => q.subs[si]) : [];
    const items = matched.filter((s) => s.crop || (ix.L.fmt[s.fmt] === "MCQ" && !s.ph));
    if (items.length) {
      for (const sub of items) {
        const key = itemKey(q, sub.no);
        if (sv && !sv.has(key) && !sv.has(q.id)) continue;
        ents.push({ q, sub, key });
      }
      // matched written sub-questions in the same question still need the whole question
      if (items.length < matched.length && !(sv && !sv.has(q.id))) ents.push({ q, sub: null, key: q.id });
    } else if (!sv || sv.has(q.id) || [...sv].some((k) => k.startsWith(q.id + "~"))) {
      ents.push({ q, sub: null, key: q.id });
    }
  }
  out.entries = ents;
  out.entryMarks = ents.reduce((t, e) => t + (e.sub ? e.sub.marks : e.q.marks), 0);
}

function update() {
  out = run(ix, st);
  buildEntries();
  renderFacets();
  renderChips();
  pillSummaries();
  $("#clearAll").hidden = activeCount(st) === 0;
  const landing = isLanding();
  $("#start").hidden = !landing;
  document.body.classList.toggle("landing", landing && !st.g.length);   // full hero only on the first screen
  $("#results").hidden = landing;
  if (landing) renderStart(); else renderResults();
}

// ---------------------------------------------------------------- start screen
/** Nothing chosen yet (at most a grade): show grade / topic cards instead of thousands of results. */
function isLanding() {
  if (st.q || st.ls) return false;
  const n = activeCount(st) - st.g.length;
  return n === 0 && st.g.length <= 1;
}

const topicStats = new Map();   // grade -> [{code, name, paper, n, mcq}]
function statsFor(g) {
  if (topicStats.has(g)) return topicStats.get(g);
  const L = ix.L, m = new Map();
  const get = (code) => { if (!m.has(code)) m.set(code, { code, name: L.topic[code][1], n: 0, mcq: 0, p1: 0, p2: 0 }); return m.get(code); };
  for (const q of ix.qs) {
    if (q.p.grade !== g || !(q.flags & F.IMG)) continue;
    const mixed = /^(Multiple choice|Mixed topics)/.test(L.topic[q.topic][1]);
    if (!mixed) { const t = get(q.topic); t.n++; q.p.paper === "P2" ? t.p2++ : t.p1++; }
    for (const s of q.subs) if (L.fmt[s.fmt] === "MCQ" && !s.ph) { const t = get(s.tp); if (!L.topic[s.tp][1].startsWith("Multiple choice")) { t.mcq++; q.p.paper === "P2" ? t.p2++ : t.p1++; } }
  }
  const list = [...m.values()].filter((t) => !t.name.startsWith("Multiple choice") && t.name !== "Mixed topics" && (t.n + t.mcq) >= 3)
    .map((t) => ({ ...t, paper: t.p2 > t.p1 ? "P2" : "P1" }))
    .sort((a, b) => a.code - b.code);
  topicStats.set(g, list);
  return list;
}

function go(mut) {
  // a choice on the start screen is a real navigation step, so Back returns to it
  mut(st); st.pg = 1;
  const q = toQuery(st);
  history.pushState(null, "", q ? "?" + q : location.pathname);
  syncInputs(); update();
  window.scrollTo({ top: $("#toolbar").offsetTop, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

function renderStart() {
  const el = $("#start"), L = ix.L, fmtMCQ = L.fmt.indexOf("MCQ");
  if (!st.g.length) {
    const cards = GRADES.slice().reverse().map((g) => {
      const qn = ix.qs.filter((q) => q.p.grade === g && q.flags & F.IMG).length;
      const tn = statsFor(g).length;
      return `<button type="button" class="gcard" data-grade="${g}"><span class="gnum">${g}</span><span class="gtxt"><b>Grade ${g}</b><small>${nf(qn)} questions · ${tn} topics</small></span><span class="arrow" aria-hidden="true">→</span></button>`;
    }).join("");
    el.innerHTML = `<h2 id="startH" class="start-h">Choose a grade</h2><div class="gcards">${cards}</div>
      <p class="start-more"><button type="button" class="linkbtn" data-browse>Or browse all ${nf(ix.qs.filter((q) => q.flags & F.IMG).length)} questions</button></p>
      <div class="why">
        <div><span class="ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h10M4 18h6" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg></span>
          <span><b>One type at a time</b><p>Filter by question type and level, down to single multiple-choice questions.</p></span></div>
        <div><span class="ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg></span>
          <span><b>Memos and steps</b><p>Check your answer against the memo, then follow the method step by step.</p></span></div>
        <div><span class="ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V8l8-4 8 4v11M9 19v-6h6v6" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none"/></svg></span>
          <span><b>Real papers</b><p>${nf(ix.papers.length)} papers: NSC, provincial and Al-Falaah tests, Grade 8 to 12.</p></span></div>
      </div>`;
  } else {
    const g = st.g[0], ts = statsFor(g);
    const tile = (t) => `<button type="button" class="tcard2" data-topic="${t.code}"><b>${esc(t.name)}</b><small>${nf(t.n)} question${t.n === 1 ? "" : "s"}${t.mcq ? ` · ${nf(t.mcq)} MCQs` : ""}</small></button>`;
    const sec = (paper, title) => {
      const list = ts.filter((t) => t.paper === paper);
      return list.length ? `<h3 class="start-sub">${title}</h3><div class="tcards">${list.map(tile).join("")}</div>` : "";
    };
    const mcqTotal = ix.qs.reduce((n, q) => n + (q.p.grade === g ? q.subs.filter((s) => s.crop).length : 0), 0);
    el.innerHTML = `<div class="start-top"><h2 id="startH" class="start-h">Grade ${g} topics</h2>
        <button type="button" class="linkbtn" data-back>← All grades</button></div>
      <div class="tcards quick">
        <button type="button" class="tcard2 accent" data-mcq><b>MCQ practice</b><small>${nf(mcqTotal)} single multiple-choice questions</small></button>
        <button type="button" class="tcard2" data-browse><b>All Grade ${g} questions</b><small>Browse and filter everything</small></button>
      </div>
      ${g >= 10 ? sec("P1", "Physics · Paper 1") + sec("P2", "Chemistry · Paper 2") : `<h3 class="start-sub">Topics</h3><div class="tcards">${ts.map(tile).join("")}</div>`}`;
  }
  el.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.grade) go((s) => { s.g = [+b.dataset.grade]; });
    else if (b.dataset.topic) go((s) => { s.tp = [+b.dataset.topic]; });
    else if ("mcq" in b.dataset) go((s) => { s.fm = [fmtMCQ]; });
    else if ("browse" in b.dataset) go((s) => { s.ls = true; });
    else if ("back" in b.dataset) go((s) => { s.g = []; });
  };
}

function pillSummaries() {
  const L = ix.L;
  const set = (id, txt) => {
    const b = document.querySelector(`[data-pop="${id}"]`);
    b.querySelector(".pv").textContent = txt ? String(txt) : "";
    b.classList.toggle("on", !!txt);
  };
  set("pop-tp", st.tp.length === 1 ? (L.topic[st.tp[0]] || [0, ""])[1] : st.tp.length || "");
  set("pop-ty", st.ty.length === 1 ? st.ty[0] : st.ty.length || "");
  set("pop-lv", [st.lv.length ? "L" + [...st.lv].sort().join(", ") : "", st.l34 ? `${st.l34}+ at L3–4` : ""].filter(Boolean).join(" · "));
  set("pop-y", st.y ? (st.y[0] === st.y[1] ? st.y[0] : `${st.y[0]}–${st.y[1]}`) : "");
  const more = st.s.length + st.b.length + st.tc.length + st.gt.length + (st.qm ? 1 : 0) + (st.sm ? 1 : 0) + ["ex", "off", "gr", "sv", "all"].filter((k) => st[k]).length;
  set("pop-more", more || "");
}

// ---------------------------------------------------------------- popovers
let openPop = null;
function closePop() {
  if (!openPop) return;
  openPop.pop.hidden = true;
  openPop.btn.setAttribute("aria-expanded", "false");
  openPop = null;
  if (!panelOpen) document.documentElement.classList.remove("noscroll");
}
function placePop() {
  if (!openPop) return;
  const { btn, pop } = openPop;
  if (!matchMedia("(min-width: 700px)").matches) { pop.classList.add("as-sheet"); pop.style.left = pop.style.top = pop.style.maxHeight = ""; document.documentElement.classList.add("noscroll"); return; }
  pop.classList.remove("as-sheet");
  if (!panelOpen) document.documentElement.classList.remove("noscroll");
  const r = btn.getBoundingClientRect();
  const w = pop.offsetWidth;
  pop.style.left = Math.max(12, Math.min(r.left, innerWidth - w - 12)) + "px";
  pop.style.top = r.bottom + 6 + "px";
  pop.style.maxHeight = Math.max(240, innerHeight - r.bottom - 18) + "px";
}

// ---------------------------------------------------------------- question panel
let panelOpen = false, pushed = false, curId = null, lastFocus = null, prevTitle = "";
async function openQ(id, { push = true } = {}) {
  const pk = parseKey(ix, id);
  if (!pk) return;
  id = pk.key;
  closePop();
  const first = !panelOpen;
  if (first) {
    lastFocus = document.activeElement; prevTitle = document.title;
    $("#qpanel").hidden = false; document.documentElement.classList.add("noscroll"); panelOpen = true;
  }
  curId = id;
  if (push) {
    const u = new URLSearchParams(location.search); u.set("open", id);
    history[pushed ? "replaceState" : "pushState"]({ qp: 1 }, "", "?" + u.toString().replace(/%2C/g, ","));
    pushed = true;
  }
  const ids = out.entries.map((e) => e.key), i = ids.indexOf(id);
  $("#qpPos").textContent = i >= 0 ? `${nf(i + 1)} of ${nf(ids.length)}` : "";
  $("#qpPosTop").textContent = $("#qpPos").textContent;
  $("#qpFilter").textContent = filterSummary();
  $("#qpPrev").disabled = !(i > 0);
  $("#qpNext").disabled = !(i >= 0 && i < ids.length - 1);
  $("#qpFull").href = keyHref(id);
  const matches = {};
  if (hasSubFilters() && !pk.sub) {
    const q = pk.q, m = out.match.get(q.i);
    if (m && m.length < q.subs.length) matches[q.id] = m.map((si) => q.subs[si].no);
  }
  const body = $("#qpBody");
  const d = document.createElement("div");
  body.replaceChildren(d); body.scrollTop = 0;
  rememberList();
  const { renderQuestion } = await import(`./question-view.js?v=${V}`);
  await renderQuestion(d, ix, pk.q.id, { list: { ids, matches, qs: toQuery(st) }, panel: true, sub: pk.sub ? pk.sub.no : null });
  if (first) $("#qpClose").focus({ preventScroll: true });
}
function stepQ(dir) {
  if (!panelOpen) return;
  const ids = out.entries.map((e) => e.key), i = ids.indexOf(curId);
  const to = ids[i + dir];
  if (i >= 0 && to) openQ(to);
}
function closeQ({ fromPop = false } = {}) {
  if (!panelOpen) return;
  if (!fromPop && pushed) { history.back(); return; }   // popstate comes back here with fromPop
  $("#qpanel").hidden = true; document.documentElement.classList.remove("noscroll"); panelOpen = false;
  $("#qpBody").replaceChildren();
  document.title = prevTitle;
  if (!pushed) { const q = toQuery(st); history.replaceState(null, "", q ? "?" + q : location.pathname); }
  pushed = false;
  renderResults();
  // put focus back on the card that was opened
  const card = curId && document.querySelector(`#list a.cite[href="${CSS.escape(keyHref(curId))}"]`);
  (card || lastFocus)?.focus?.({ preventScroll: !card });
  if (card) card.scrollIntoView({ block: "nearest" });
}

/** Render a list of checkbox options into el; rebuilds only when the option set changes. */
function opts(el, f, items, selected, counts, { seg = false, noCount = false } = {}) {
  const sig = items.map((i) => (i.group ? "#" + i.group : "") + i.v).join("|");
  if (el.dataset.sig !== sig) {
    el.dataset.sig = sig;
    let h = "", lastG = null;
    for (const it of items) {
      if (it.group && it.group !== lastG) { h += `<div class="tgroup">${esc(it.group)}</div>`; lastG = it.group; }
      if (seg) h += `<label data-k="${esc(it.v)}"><input type="checkbox" data-f="${f}" data-v="${esc(it.v)}"><span>${it.html || esc(it.label)}</span> <span class="n"></span></label>`;
      else h += `<label class="opt" data-k="${esc(it.v)}"><input type="checkbox" data-f="${f}" data-v="${esc(it.v)}"><span class="lbl">${it.html || esc(it.label)}</span><span class="n"></span></label>`;
    }
    el.innerHTML = h || `<p class="empty">No options for the current choice.</p>`;
  }
  for (const lab of el.querySelectorAll("label[data-k]")) {
    const k = lab.dataset.k, inp = lab.firstElementChild;
    const v = f === "ty" || f === "p" ? k : +k;
    const c = counts.get(v) || 0;
    inp.checked = selected.includes(v);
    lab.classList.toggle("zero", c === 0 && !inp.checked);
    lab.querySelector(".n").textContent = noCount ? "" : seg ? c : nf(c);
    if (noCount) lab.title = `${nf(c)} question${c === 1 ? "" : "s"}`;
  }
}

function renderFacets() {
  const L = ix.L, fc = out.facets;
  opts($("#f-g"), "g", GRADES.map((g) => ({ v: g, label: "Gr " + g })), st.g, fc.g, { seg: true, noCount: true });
  // topics: those in selected grades
  const grades = st.g.length ? st.g : GRADES;
  const tps = [];
  L.topic.forEach((t, i) => { if (grades.includes(t[0]) && (fc.tp.get(i) || st.tp.includes(i) || topicHasQ(i))) tps.push({ v: i, label: t[1], group: grades.length > 1 ? "Grade " + t[0] : null }); });
  opts($("#f-tp"), "tp", tps, st.tp, fc.tp);
  renderTypes(false);
  opts($("#f-lv"), "lv", [1, 2, 3, 4].map((l) => ({ v: l, html: `<span class="lvbox" style="background:var(--lv${l})"></span> ${LV_LABEL[l]}` })), st.lv, fc.lv);
  opts($("#f-p"), "p", ["P1", "P2"].map((p) => ({ v: p, label: p })), st.p, fc.p, { seg: true, noCount: true });
  opts($("#f-s"), "s", L.sessG.map((s, i) => ({ v: i, label: s })), st.s, fc.s);
  opts($("#f-b"), "b", L.bodyG.map((b, i) => ({ v: i, label: b })).filter((x) => L.bodyMap.includes(x.v)), st.b, fc.b);
  opts($("#f-fm"), "fm", L.fmt.map((f, i) => ({ v: i, label: FMT_LABEL[f] || f })), st.fm, fc.fm, { seg: true, noCount: true });
  opts($("#f-tc"), "tc", L.tech.map((t, i) => ({ v: i, label: t })), st.tc, fc.tc);
  opts($("#f-gt"), "gt", L.gtask.map((t, i) => ({ v: i, label: t })).filter((x) => x.label), st.gt, fc.gt);
  // flag toggles
  const fl = $("#f-flags");
  if (!fl.dataset.sig) {
    fl.dataset.sig = "1";
    fl.innerHTML = ["ex", "off", "gr", "sv", "all"].map((k) => `<label class="toggle"><input type="checkbox" data-f="${k}" data-v="1"><span class="lbl">${FLAG_LABEL[k]}</span> <span class="n muted"></span></label>`).join("");
  }
  for (const inp of fl.querySelectorAll("input")) {
    const k = inp.dataset.f; inp.checked = !!st[k];
    const n = inp.parentElement.querySelector(".n");
    n.textContent = k === "all" ? "" : `(${nf(fc[k]?.get(1) || 0)})`;
  }
}
const topicQ = new Map();
function topicHasQ(i) {
  if (!topicQ.size) for (const q of ix.qs) topicQ.set(q.topic, true);
  return topicQ.has(i);
}

function renderTypes() {
  const L = ix.L, fc = out.facets;
  const needle = $("#tysearch").value.trim().toLowerCase();
  const grades = st.g.length ? st.g : GRADES;
  const topicNames = st.tp.length ? new Set(st.tp.map((t) => L.topic[t][1] + "|" + L.topic[t][0])) : null;
  const items = [];
  L.type.forEach((t, i) => {
    const [tg, tn] = L.topic[t[2]];
    const sel = st.ty.includes(t[0]);
    if (!sel) {
      if (!grades.includes(tg) && !(fc.ty.get(i))) return;
      if (topicNames && !topicNames.has(tn + "|" + tg) && !fc.ty.get(i)) return;
      if (topicNames && !topicNames.has(tn + "|" + tg)) return;
      if (needle && !(t[0] + " " + t[1] + " " + tn).toLowerCase().includes(needle)) return;
    }
    items.push({ v: t[0], html: `<span class="tid">${esc(t[0])}</span> · ${esc(t[1])}`, group: (grades.length > 1 ? `Gr ${tg} · ` : "") + tn, sortKey: tg * 1000 + t[2], ti: i });
  });
  items.sort((a, b) => a.sortKey - b.sortKey || (a.v < b.v ? -1 : 1));
  // counts keyed by type id for the option renderer
  const counts = new Map(items.map((it) => [it.v, fc.ty.get(it.ti) || 0]));
  opts($("#f-ty"), "ty", items, st.ty, counts);
}

function renderChips() {
  const L = ix.L, c = [];
  const chip = (k, v, label) => c.push(`<span class="chip"><span>${esc(label)}</span><button type="button" data-chip="${esc(k)}|${esc(v)}" aria-label="Remove filter: ${esc(label)}">×</button></span>`);
  if (st.q) chip("q", "", `“${st.q}”`);
  st.g.forEach((g) => chip("g", g, "Grade " + g));
  st.tp.forEach((t) => chip("tp", t, L.topic[t] ? L.topic[t][1] : t));
  st.ty.forEach((t) => { const i = ix.typeIndex.get(t); chip("ty", t, i !== undefined ? `${t} · ${L.type[i][1]}` : t); });
  st.lv.forEach((l) => chip("lv", l, "Level " + l));
  if (st.l34) chip("l34", "", `≥ ${st.l34} marks at level 3–4`);
  if (st.y) chip("y", "", st.y[0] === st.y[1] ? String(st.y[0]) : `${st.y[0]}–${st.y[1]}`);
  st.p.forEach((p) => chip("p", p, p === "P1" ? "Paper 1" : "Paper 2"));
  st.s.forEach((s) => chip("s", s, L.sessG[s]));
  st.b.forEach((b) => chip("b", b, L.bodyG[b]));
  st.fm.forEach((f) => chip("fm", f, L.fmt[f] === "MCQ" ? "Multiple choice" : "Written"));
  st.tc.forEach((t) => chip("tc", t, L.tech[t]));
  st.gt.forEach((t) => chip("gt", t, "Graph: " + L.gtask[t]));
  if (st.qm) chip("qm", "", `Question ${st.qm[0]}–${st.qm[1] >= 999 ? "any" : st.qm[1]} marks`);
  if (st.sm) chip("sm", "", `Sub-question ${st.sm[0]}–${st.sm[1] >= 999 ? "any" : st.sm[1]} marks`);
  ["ex", "off", "gr", "sv", "all"].forEach((k) => { if (st[k]) chip(k, "", FLAG_LABEL[k]); });
  if (c.length) c.push(`<button type="button" class="linkbtn" data-chip="clear|">Clear all</button>`);
  $("#chips").innerHTML = c.join("");
}

function hasSubFilters() { return st.tp.length || st.ty.length || st.lv.length || st.fm.length || st.tc.length || st.gt.length || st.sm; }

function renderResults() {
  const ents = out.entries;
  document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === view));
  const nItems = ents.filter((e) => e.sub).length;
  $("#count").innerHTML = `${nf(ents.length)} question${ents.length === 1 ? "" : "s"} <small>· ${nf(out.entryMarks)} marks${nItems ? ` · ${nf(nItems)} single MCQ${nItems === 1 ? "" : "s"}` : ""}</small>`;
  const pages = Math.max(1, Math.ceil(ents.length / PER));
  if (st.pg > pages) st.pg = pages;
  const slice = ents.slice((st.pg - 1) * PER, st.pg * PER);
  const sv = saved();
  const L = ix.L, showMatch = hasSubFilters();
  if (!ents.length) {
    $("#list").innerHTML = `<div class="noresults"><p><strong>No questions match all of these filters.</strong></p>${showMatch
      ? `<p>Sub-question filters (topic, type, level, format, technique, graph, sub-question marks) must all be true for the <em>same</em> sub-question. Remove one of the filters above to widen the search.</p>`
      : `<p>Remove one of the filters above to widen the search.</p>`}</div>`;
    $("#pager").innerHTML = ""; return;
  }
  if (view === "thumbs") {
    $("#list").innerHTML = `<ul class="tgrid">${slice.map(({ q, sub, key }) => `<li class="tcard">
        <span class="marks">${sub ? sub.marks : q.marks}</span>
        ${q.flags & F.IMG ? `<span class="thumb"><img src="${enc(sub && sub.crop ? itemThumbPath(q, sub.no) : thumbPath(q))}" width="320" height="240" loading="lazy" decoding="async" alt=""></span>` : `<span class="thumb"></span>`}
        <div class="tc-body"><a class="cite" href="${keyHref(key)}">${esc(cite(ix, q, sub))}</a>
        <div class="topic">${esc(topicName(ix, sub ? sub.tp : q.topic))}</div></div>
        ${starButton(key, sv.has(key))}</li>`).join("")}</ul>`;
  } else {
    $("#list").innerHTML = `<ol class="rlist">${slice.map(({ q, sub, key }) => {
      const badges = [];
      let types = "";
      if (sub) {
        if (sub.type >= 0) types = `<span class="tid">${esc(L.type[sub.type][0])}</span> ${esc(L.type[sub.type][1])}`;
        badges.push(`<span class="badge mcq">MCQ</span>`);
        if (sub.auto) badges.push(`<span class="badge auto" title="Topic and type were matched automatically and may be wrong">Auto-tagged</span>`);
      } else {
        const m = out.match.get(q.i);
        const typeOrder = [];
        const push = (s) => { if (s.type >= 0 && !typeOrder.includes(s.type)) typeOrder.push(s.type); };
        if (m) m.forEach((si) => push(q.subs[si]));
        q.subs.forEach(push);
        const t0 = typeOrder[0];
        types = t0 === undefined ? "" : `<span class="tid">${esc(L.type[t0][0])}</span> ${esc(L.type[t0][1])}${typeOrder.length > 1 ? ` <span class="muted">+${typeOrder.length - 1}</span>` : ""}`;
        if (showMatch && m && m.length && m.length < q.subs.length && !q.subs[m[0]].ph) badges.push(`<span class="matches">Matches ${m.slice(0, 4).map((si) => esc(q.subs[si].no)).join(", ")}${m.length > 4 ? " …" : ""}</span>`);
      }
      if (q.flags & F.EXPL) badges.push(`<span class="badge steps">Steps</span>`);
      if (q.flags & F.GEN) badges.push(`<span class="badge gen">Generated memo</span>`);
      if (!(q.flags & (F.MEMO | F.PAGES))) badges.push(`<span class="badge nomemo">No memo</span>`);
      const mk = sub ? sub.marks : q.marks;
      return `<li class="row${sub ? " item" : ""}">
        <div>
          <a class="cite" href="${keyHref(key)}">${esc(cite(ix, q, sub))}</a>
          <div class="topic">Gr ${q.p.grade} · ${esc(topicName(ix, sub ? sub.tp : q.topic))}</div>
          ${types ? `<div class="types">${types}</div>` : ""}
          <div class="meta-line">${badges.join("")}</div>
        </div>
        <div class="side"><span class="marks" title="${mk} marks">${mk}</span>${diffHTML(sub ? sub.lvl : q.dmax)}${starButton(key, sv.has(key))}</div>
      </li>`;
    }).join("")}</ol>`;
  }
  renderPager(pages);
}

function renderPager(pages) {
  if (pages <= 1) { $("#pager").innerHTML = ""; return; }
  const p = st.pg, out = [];
  const btn = (n, label = n, extra = "") => `<button type="button" data-pg="${n}" ${n === p ? 'aria-current="page"' : ""} ${extra}>${label}</button>`;
  out.push(btn(Math.max(1, p - 1), "‹", `aria-label="Previous page" ${p === 1 ? "disabled" : ""}`));
  const set = new Set([1, pages, p - 1, p, p + 1, p - 2, p + 2].filter((n) => n >= 1 && n <= pages));
  let last = 0;
  for (const n of [...set].sort((a, b) => a - b)) { if (n - last > 1) out.push(`<span class="gap">…</span>`); out.push(btn(n)); last = n; }
  out.push(btn(Math.min(pages, p + 1), "›", `aria-label="Next page" ${p === pages ? "disabled" : ""}`));
  out.push(`<span class="muted" style="margin-left:8px;font-size:14px">Page ${p} of ${pages}</span>`);
  $("#pager").innerHTML = out.join("");
}

function rememberList() {
  const ids = out.entries.map((e) => e.key);
  const m = {};
  if (hasSubFilters()) for (const [qi, subs] of out.match) m[ix.qs[qi].id] = subs.map((si) => ix.qs[qi].subs[si].no);
  storeList(ids, m, toQuery(st));
}

/** Short description of the active filters, e.g. "Grade 10 · Electric circuits · Multiple choice". */
function filterSummary() {
  const L = ix.L, parts = [];
  if (st.q) parts.push(`"${st.q}"`);
  st.g.forEach((g) => parts.push("Grade " + g));
  st.tp.forEach((t) => parts.push(L.topic[t] ? L.topic[t][1] : ""));
  st.ty.forEach((t) => parts.push(t));
  st.fm.forEach((f) => parts.push(L.fmt[f] === "MCQ" ? "Multiple choice" : "Written"));
  st.lv.forEach((l) => parts.push("Level " + l));
  if (st.y) parts.push(st.y[0] === st.y[1] ? String(st.y[0]) : `${st.y[0]}–${st.y[1]}`);
  st.p.forEach((p) => parts.push(p));
  const more = st.s.length + st.b.length + st.tc.length + st.gt.length + (st.qm ? 1 : 0) + (st.sm ? 1 : 0) + ["ex", "off", "gr", "sv"].filter((k) => st[k]).length;
  if (more) parts.push(`+${more} more`);
  return parts.length ? parts.join(" · ") : "All questions";
}

function hrefKey(href) {
  const u = new URL(href, location.href);
  const id = u.searchParams.get("id"), sub = u.searchParams.get("sub");
  return sub ? `${id}~${sub}` : id;
}
