// paper.js - every question of one paper, in order
import { loadIndex, paperName, esc, nf, topicName, F, imgPath, enc, qLabel, V } from "./data.js?v=c803ef71";

const root = document.getElementById("root");
const id = new URLSearchParams(location.search).get("id") || "";

(async () => {
  const ix = await loadIndex();
  const p = ix.paperById.get(id);
  if (!p) { root.innerHTML = `<div class="noresults"><h1>Paper not found</h1><p>No paper with the reference <code>${esc(id)}</code>. <a href="papers.html">See all papers</a>.</p></div>`; return; }
  const name = paperName(ix, p);
  document.title = `${name} · Al-Falaah Question Bank`;
  const qs = [...p.qs].sort((a, b) => a.sec - b.sec || a.num - b.num);
  const total = qs.reduce((s, q) => s + q.marks, 0);
  const withExp = qs.filter((q) => q.flags & F.EXPL).length;
  const gen = qs.some((q) => q.flags & F.GEN);
  root.innerHTML = `
    <div class="qhead"><div class="wrap">
      <p class="crumbs"><a href="papers.html">Papers</a> › <a href="papers.html?g=${p.grade}">Grade ${p.grade}</a></p>
      <h1>${esc(name)}</h1>
      <div class="sub"><span>${qs.length} questions</span><span class="marks">${nf(total)} marks</span>
        ${withExp ? `<span class="badge">Steps: ${withExp}/${qs.length}</span>` : ""}
        ${gen ? `<span class="badge gen">Generated memo</span>` : ""}</div>
    </div></div>
    <div class="wrap">
    ${qs.map((q) => `<section class="paperq" id="${esc(qLabel(q).replace(/\s/g, ""))}">
      <h2><a href="q.html?id=${encodeURIComponent(q.id)}">${q.sec ? `Section ${q.sec} · ` : ""}Question ${q.num}</a> <span class="marks">${q.marks}</span></h2>
      <p class="ptopic">${esc(topicName(ix, q.topic))} · <a href="q.html?id=${encodeURIComponent(q.id)}">Memo &amp; steps</a></p>
      ${q.flags & F.IMG ? `<figure class="q-figure"><button type="button" data-z="${esc(q.id)}" aria-label="Open question ${q.num} full screen"><img src="${enc(imgPath(q))}" width="${q.w || 924}" height="${q.h || 1200}" loading="lazy" decoding="async" alt="Question ${q.num}"></button></figure>` : `<p class="noimg">No image for this question.</p>`}
    </section>`).join("")}</div>`;
  root.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-z]"); if (!b) return;
    const q = ix.byId.get(b.dataset.z);
    const { openViewer } = await import(`./viewer.js?v=${V}`);
    openViewer([{ src: enc(imgPath(q)), alt: "Question " + q.num }], 0, `${name} · Q${q.num}`);
  });
})().catch((e) => { root.innerHTML = `<p class="noresults">The paper could not be loaded (${esc(e.message)}).</p>`; });
