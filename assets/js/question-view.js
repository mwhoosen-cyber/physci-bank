// question-view.js - renders one question (used by q.html and by the browse page panel)
import { loadIndex, loadTaxonomy, fullTitle, cite, paperName, esc, nf, topicName, diffHTML, F, saved, starButton, wireStars, readList,
  imgPath, memoPath, memoPagePaths, hiresPath, enc, qTypes, qLabel, CONTACT, V, itemPath, itemKey, keyHref } from "./data.js?v=74b7a27c";
import { YEAR_MIN, YEAR_MAX } from "./filters.js?v=74b7a27c";

export async function renderQuestion(root, ix, id, opts = {}) {
  const $ = (s) => root.querySelector(s);
  const q = ix.byId.get(id);
  if (!q) {
    root.innerHTML = `<div class="noresults"><h1>Question not found</h1><p>There is no question with the reference <code>${esc(id)}</code>. It may have been renamed after a rebuild. <a href="index.html">Browse all questions</a>.</p></div>`;
    return;
  }
  const L = ix.L, p = q.p;
  // a single multiple-choice item (cropped by the build), or the whole question
  const sub = opts.sub ? q.subs.find((s) => s.no === opts.sub && !s.ph) || null : null;
  const key = itemKey(q, sub && sub.no);
  const topicCode = sub ? sub.tp : q.topic;
  const title = fullTitle(ix, q, sub);
  document.title = `${title} · Grade ${p.grade} · ${topicName(ix, topicCode)}`;
  const list = opts.list || readList();
  const matched = list && list.matches && list.matches[q.id] ? list.matches[q.id] : [];
  const types = sub ? (sub.type >= 0 ? [sub.type] : []) : qTypes(q);
  const isSaved = saved().has(key);
  const memoBadge = (q.flags & F.GEN) ? `<span class="badge gen">Generated memo</span>` : (q.flags & (F.MEMO | F.PAGES)) ? "" : `<span class="badge">No memo</span>`;

  root.innerHTML = `
  <div class="qhead"><div class="wrap">
    <p class="crumbs">${opts.panel ? "" : list && Array.isArray(list.ids) && list.ids.includes(key) ? `<a href="index.html${list.qs ? "?" + esc(list.qs) : ""}">← Back to results</a> · ` : `<a href="index.html">Browse</a> › `}<a href="index.html?g=${p.grade}&tp=${topicCode}">${esc(topicName(ix, topicCode))}</a> › <a href="paper.html?id=${encodeURIComponent(p.id)}">Full paper</a></p>
    <h1>${esc(title)}</h1>
    <div class="sub">
      <span>Gr ${p.grade} · ${esc(topicName(ix, topicCode))}</span>
      <span class="marks" title="${sub ? sub.marks : q.marks} marks">${sub ? sub.marks : q.marks} marks</span>
      ${diffHTML(sub ? sub.lvl : q.dmax)}${sub ? `<span class="badge">Multiple choice</span>` : ""}
      ${memoBadge}
      ${starButton(key, isSaved)}
    </div>
    <div class="typechips" id="qchips">${types.map((t) => `<button type="button" class="tchip" data-t="${t}" aria-expanded="false" aria-controls="typeinfo" title="${esc(L.type[t][1])}"><b>${esc(L.type[t][0])}</b><span>${esc(L.type[t][1])}</span></button>`).join("")}</div>
    ${sub && sub.auto ? `<p class="autonote">Topic${sub.type >= 0 ? " and type" : ""} matched automatically: may be wrong.</p>` : ""}
    <div id="typeinfo" class="typeinfo" hidden></div>
  </div></div>
  <div class="wrap qlayout">
    <div class="qmain">
      <div class="qtools">
        <button class="btn primary" type="button" id="bMemo" aria-expanded="false" aria-controls="memoPanel" ${q.flags & (F.MEMO | F.PAGES) ? "" : "disabled"}>${q.flags & (F.MEMO | F.PAGES) ? "Show memo" : "No memo"}</button>
        <button class="btn" type="button" id="bSteps" aria-expanded="false" aria-controls="stepsPanel" ${q.flags & F.EXPL ? "" : "disabled"}>${q.flags & F.EXPL ? "Step-by-step" : "Steps coming soon"}</button>
        ${p.paper ? `<button class="btn" type="button" id="bData">Data sheet</button>` : ""}
        <button class="btn" type="button" id="bPrint">Print</button>
      </div>
      ${sub && !sub.crop && q.flags & F.IMG ? `<p class="note focus">This question is printed inside Question ${q.num}: look for <b>${esc(sub.no)}</b> below.</p>
        <figure class="q-figure"><button type="button" id="zoomQ" aria-label="Open the question full screen to zoom"><img src="${enc(imgPath(q))}" width="${q.w || 924}" height="${q.h || 1200}" fetchpriority="high" decoding="async" alt="${esc(title)}: question paper scan"></button></figure>`
      : sub ? `<figure class="q-figure"><button type="button" id="zoomQ" aria-label="Open the question full screen to zoom"><img src="${enc(itemPath(q, sub.no))}" width="${q.w || 924}" height="${sub.crop}" fetchpriority="high" decoding="async" alt="${esc(title)}: question paper scan"></button></figure>
        <p class="itemnote"><a href="${keyHref(q.id)}">See all of Question ${q.num}</a></p>`
      : q.flags & F.IMG ? `<figure class="q-figure"><button type="button" id="zoomQ" aria-label="Open the question full screen to zoom"><img src="${enc(imgPath(q))}" width="${q.w || 924}" height="${q.h || 1200}" fetchpriority="high" decoding="async" alt="${esc(title)}: question paper scan"></button></figure>`
      : `<p class="noimg">No image for this question. <a href="paper.html?id=${encodeURIComponent(p.id)}">Open the paper</a>.</p>`}

      <section class="panel memo-panel" id="memoPanel" hidden aria-labelledby="memoH">
        <div class="panel-head"><h2 id="memoH">Memo</h2><button class="btn small" type="button" id="hideMemo">Hide</button></div>
        <div class="memo" id="memoBody"></div>
      </section>

      <section class="panel steps-panel" id="stepsPanel" hidden aria-labelledby="stepsH">
        <div class="panel-head"><h2 id="stepsH">Step-by-step</h2>
          <span><button class="btn small" type="button" id="openAll">Open all</button> <button class="btn small" type="button" id="hideSteps">Hide</button></span></div>
        <p class="note">These step-by-step explanations are AI-generated. If you are still confused, reach out to your teacher.</p>
        <div class="steps-wrap" id="stepsBody"><p class="loading">Loading…</p></div>
      </section>

      <nav class="prevnext" id="prevnext" aria-label="Previous and next question"></nav>
      <p class="report noprint">Found a problem? Take a screenshot and show it to Mr Waheed Hoosen.</p>
    </div>
    <aside class="qaside">
      <div class="aside-block"><h2>Sub-questions</h2><ul>${(sub ? [sub] : q.subs.filter((s) => !s.ph)).map((s) => `<li class="subrow${matched.includes(s.no) ? " hit" : ""}"><span><b>${esc(s.no)}</b> <span class="muted" style="display:inline">(${s.marks}) · L${s.lvl || "–"}</span></span>${s.type >= 0 ? `<span class="tid" title="${esc(L.type[s.type][1])}">${esc(L.type[s.type][0])}</span>` : ""}</li>`).join("") || "<li class='muted'>Not indexed</li>"}</ul></div>
      <div class="aside-block" id="similar"></div>
    </aside>
  </div>`;

  wireStars(root);

  // ---- zoom
  const zq = $("#zoomQ");
  if (zq) zq.addEventListener("click", async () => {
    const { openViewer } = await import(`./viewer.js?v=${V}`);
    if (sub && sub.crop) openViewer([{ src: enc(itemPath(q, sub.no)), alt: title }], 0, cite(ix, q, sub));
    else openViewer([{ src: enc(q.flags & F.HIRES ? hiresPath(q) : imgPath(q)), fallback: enc(imgPath(q)), alt: title }], 0, cite(ix, q));
  });

  // ---- memo (fetched only on click)
  const memoPanel = $("#memoPanel"), bMemo = $("#bMemo");
  let memoBuilt = false, memoItems = [];
  const showMemo = (on) => {
    memoPanel.hidden = !on; memoPanel.classList.toggle("shown", on);
    bMemo.setAttribute("aria-expanded", on); bMemo.textContent = on ? "Hide memo" : "Show memo";
    if (on && !memoBuilt) {
      memoBuilt = true;
      let h = "";
      if (q.flags & F.GEN) h += `<p class="note gen">This memo is AI-generated because no official memo is available. If you are still unsure, ask your teacher.</p>`;
      if (sub) h += `<p class="note">The memo covers all of Question ${q.num}: look for <b>${esc(sub.no)}</b>.</p>`;
      if (q.flags & F.MEMO) memoItems = [{ src: enc(memoPath(q)), alt: `Memo for ${title}` }];
      else if (q.flags & F.PAGES) {
        h += `<p class="note">Full memo — find Question ${q.num}${q.sec ? ` (section ${q.sec})` : ""}.</p>`;
        memoItems = memoPagePaths(p).map((s, k) => ({ src: enc(s), alt: `Memo page ${k + 1}` }));
      }
      h += memoItems.map((m, k) => `<figure><button type="button" data-m="${k}" aria-label="Open memo${memoItems.length > 1 ? " page " + (k + 1) : ""} full screen"><img src="${m.src}" alt="${esc(m.alt)}" ${k > 0 ? 'loading="lazy"' : ""} decoding="async"></button></figure>`).join("");
      $("#memoBody").innerHTML = h;
    }
    if (on) memoPanel.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };
  bMemo.addEventListener("click", () => showMemo(memoPanel.hidden));
  $("#hideMemo").addEventListener("click", () => { showMemo(false); bMemo.focus(); });
  $("#memoBody").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-m]"); if (!b) return;
    const { openViewer } = await import(`./viewer.js?v=${V}`);
    openViewer(memoItems, +b.dataset.m, "Memo · " + cite(ix, q));
  });

  // ---- step-by-step (fetched only on click)
  const sp = $("#stepsPanel"), bSteps = $("#bSteps");
  let stepsBuilt = false;
  const showSteps = async (on) => {
    sp.hidden = !on; bSteps.setAttribute("aria-expanded", on); bSteps.textContent = on ? "Hide step-by-step" : "Step-by-step";
    if (on) sp.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    if (!on || stepsBuilt) return;
    stepsBuilt = true;
    try {
      const R = await import(`./render.js?v=${V}`);
      const [katex, file] = await Promise.all([R.loadKatex().catch(() => null), R.loadExplanation(p.id)]);
      const entry = (file.questions || []).find((x) => x.question_id === q.id);
      if (!entry) { $("#stepsBody").innerHTML = `<p class="muted">This paper has explanations, but not yet for this question.</p>`; return; }
      let show = entry, hits = matched;
      if (sub) {
        const only = (entry.subquestions || []).filter((x) => String(x.sub) === sub.no);
        if (only.length) { show = { ...entry, overview: "", subquestions: only }; hits = [sub.no]; }
      }
      $("#stepsBody").innerHTML = R.renderExplanation(show, katex, hits);
      const first = $("#stepsBody .subx.hit");
      if (first) first.scrollIntoView({ block: "nearest" });
    } catch (e) {
      stepsBuilt = false;
      $("#stepsBody").innerHTML = `<p class="muted">The explanation could not be loaded (${esc(e.message)}). Try again.</p>`;
    }
  };
  bSteps.addEventListener("click", () => showSteps(sp.hidden));
  $("#hideSteps").addEventListener("click", () => { showSteps(false); bSteps.focus(); });
  $("#openAll").addEventListener("click", (e) => {
    const all = [...root.querySelectorAll("#stepsBody details")];
    const open = !all.every((d) => d.open);
    all.forEach((d) => (d.open = open));
    e.target.textContent = open ? "Close all" : "Open all";
  });

  // ---- data sheet
  const bData = $("#bData");
  if (bData) bData.addEventListener("click", () => openDataSheet(p));

  $("#bPrint").addEventListener("click", () => window.print());


  // ---- type info panel
  const info = $("#typeinfo");
  $("#qchips").addEventListener("click", async (e) => {
    const b = e.target.closest(".tchip"); if (!b) return;
    const t = +b.dataset.t;
    const wasOpen = b.getAttribute("aria-expanded") === "true";
    root.querySelectorAll(".tchip").forEach((x) => x.setAttribute("aria-expanded", "false"));
    if (wasOpen) { info.hidden = true; return; }
    b.setAttribute("aria-expanded", "true");
    info.hidden = false;
    info.innerHTML = `<p class="loading">Loading…</p>`;
    const tax = await loadTaxonomy().catch(() => ({ types: {} }));
    info.innerHTML = typeInfoHTML(ix, t, tax.types[L.type[t][0]] || {});
  });

  // ---- similar + prev/next
  $("#similar").innerHTML = similarHTML(ix, q, types);
  $("#prevnext").innerHTML = prevNextHTML(ix, q, list, opts.panel, key);
  return q;
}

function levelMarks(q) {
  const m = [0, 0, 0, 0, 0];
  for (const s of q.subs) m[s.lvl] = (m[s.lvl] || 0) + s.marks;
  const parts = [1, 2, 3, 4].filter((l) => m[l]).map((l) => `L${l}: ${m[l]}`);
  return parts.length ? parts.join(" · ") : "";
}

function typeInfoHTML(ix, t, tx) {
  const L = ix.L, [tid, name] = L.type[t];
  const years = new Map(); let n = 0;
  for (const q of ix.qs) if (q.subs.some((s) => s.type === t)) { n++; years.set(q.p.year, (years.get(q.p.year) || 0) + 1); }
  const max = Math.max(1, ...years.values());
  const bars = [];
  for (let y = YEAR_MIN; y <= YEAR_MAX; y++) { const c = years.get(y) || 0; bars.push(`<span class="${c ? "" : "z"}" style="height:${c ? Math.max(8, (c / max) * 100) : 4}%" title="${y}: ${c}"></span>`); }
  const yrs = [...years.keys()].sort();
  return `<h3><span class="tid">${esc(tid)}</span> ${esc(name)}</h3>
    <dl>
      <dt>Appears in</dt><dd>${nf(n)} question${n === 1 ? "" : "s"}${yrs.length ? `, ${yrs[0]}–${yrs[yrs.length - 1]}` : ""}</dd>
      ${tx.m ? `<dt>Method</dt><dd>${esc(tx.m)}</dd>` : ""}
      ${tx.lv ? `<dt>Usual level</dt><dd>Level ${esc(tx.lv)}${tx.tm ? ` · usually ${esc(tx.tm)} marks` : ""}</dd>` : ""}
      ${tx.p ? `<dt>Memo wants</dt><dd>${esc(tx.p)}</dd>` : ""}
      ${tx.s && tx.s.length ? `<dt>Skills</dt><dd><ul>${tx.s.map((s) => `<li>${esc(s[0])}</li>`).join("")}</ul></dd>` : ""}
      ${tx.e && tx.e.length ? `<dt>Common error</dt><dd>${esc(tx.e[0])}</dd>` : ""}
    </dl>
    <div aria-label="Questions per year, ${YEAR_MIN} to ${YEAR_MAX}" role="img"><div class="yearbars">${bars.join("")}</div><div class="yearaxis"><span>${YEAR_MIN}</span><span>${YEAR_MAX}</span></div></div>
    <p style="margin:10px 0 0"><a href="index.html?ty=${encodeURIComponent(tid)}">Browse all ${nf(n)} questions of this type</a></p>`;
}

function similarHTML(ix, q, types) {
  if (!types.length) return "";
  const tset = new Set(types);
  const scored = [];
  for (const o of ix.qs) {
    if (o === q || o.p.year === q.p.year || !(o.flags & F.IMG)) continue;
    let k = 0;
    for (const t of new Set(o.subs.map((s) => s.type))) if (tset.has(t)) k++;
    if (k) scored.push([k, o]);
  }
  scored.sort((a, b) => b[0] - a[0] || b[1].p.year - a[1].p.year);
  const top = scored.slice(0, 6);
  if (!top.length) return "";
  return `<h2>Similar questions</h2><ul>${top.map(([k, o]) => `<li><a href="q.html?id=${encodeURIComponent(o.id)}">${esc(cite(ix, o))}</a><span class="muted">${o.marks} marks · ${k} shared type${k > 1 ? "s" : ""}</span></li>`).join("")}</ul>`;
}

function prevNextHTML(ix, q, list, inPanel, key) {
  let ids = null, label = "", back = "";
  if (list && Array.isArray(list.ids)) {
    const i = list.ids.indexOf(key);
    if (i >= 0) { ids = list.ids; label = `${nf(i + 1)} of ${nf(ids.length)}`; back = inPanel ? "" : `index.html${list.qs ? "?" + list.qs : ""}`; }
  }
  if (!ids) { ids = q.p.qs.map((x) => x.id); label = `${ids.indexOf(q.id) + 1} of ${ids.length} in paper`; }
  const i = ids.indexOf(ids.includes(key) ? key : q.id);
  const prev = i > 0 ? ids[i - 1] : null, next = i < ids.length - 1 ? ids[i + 1] : null;
  const a = (to, txt, rel) => to ? `<a class="btn" rel="${rel}" href="${keyHref(to)}">${txt}</a>` : `<span class="btn" aria-disabled="true" style="opacity:.45">${txt}</span>`;
  return `${a(prev, "‹ Previous", "prev")}<span class="pos">${label}${back ? `<br><a href="${back}">Back to results</a>` : ""}</span>${a(next, "Next ›", "next")}`;
}

async function openDataSheet(p) {
  let dlg = document.getElementById("dsDialog");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "dsDialog"; dlg.className = "sheet";
    dlg.innerHTML = `<header><h2>Data sheet</h2><button class="btn small" type="button" value="close" id="dsClose">Close</button></header><div class="content" id="dsBody"><p class="loading">Loading…</p></div>`;
    document.body.appendChild(dlg);
    dlg.querySelector("#dsClose").addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  }
  dlg.showModal();
  try {
    const ds = await fetch(`data/datasheet/datasheets.json?v=${V}`).then((r) => r.json());
    const d = ds[p.paper];
    if (!d) { dlg.querySelector("#dsBody").innerHTML = `<p>No data sheet is available for ${esc(p.paper)}.</p>`; return; }
    const items = d.pages.map(([f, w, h], k) => ({ src: `data/datasheet/${f}`, w, h, alt: `Data sheet page ${k + 1}` }));
    dlg.querySelector("#dsBody").innerHTML = `<p class="muted">From the ${esc(d.source)} paper. ${p.grade < 12 ? "Grade 10 and 11 papers use a shorter version of this sheet." : ""} Tap a page to zoom.</p>` +
      items.map((it, k) => `<figure class="ds-page"><button type="button" data-k="${k}" aria-label="Open data sheet page ${k + 1} full screen"><img src="${it.src}" width="${it.w}" height="${it.h}" loading="lazy" alt="${it.alt}"></button></figure>`).join("");
    dlg.querySelector("#dsBody").onclick = async (e) => {
      const b = e.target.closest("[data-k]"); if (!b) return;
      const { openViewer } = await import(`./viewer.js?v=${V}`);
      openViewer(items, +b.dataset.k, `Data sheet ${p.paper}`);
    };
  } catch (e) {
    dlg.querySelector("#dsBody").innerHTML = `<p>The data sheet could not be loaded.</p>`;
  }
}
