// papers.js - list of all papers (text only)
import { loadIndex, sittingName, esc, nf, F } from "./data.js?v=c803ef71";

const root = document.getElementById("root");
const u = new URLSearchParams(location.search);

(async () => {
  const ix = await loadIndex();
  const L = ix.L;
  root.innerHTML = `
    <div class="qhead"><div class="wrap"><h1>All papers</h1><div class="sub"><span>${nf(ix.papers.length)} papers · ${nf(ix.qs.length)} questions</span></div></div></div>
    <div class="wrap">
    <div class="ptools">
      <label>Grade <select id="pg"><option value="">All grades</option><option>12</option><option>11</option><option>10</option><option>9</option><option>8</option></select></label>
      <label>Body <select id="pb"><option value="">All</option>${L.bodyG.map((b, i) => `<option value="${i}">${esc(b)}</option>`).join("")}</select></label>
      <label>Session <select id="ps"><option value="">All</option>${L.sessG.map((s, i) => `<option value="${i}">${esc(s)}</option>`).join("")}</select></label>
    </div>
    <div class="listbox"><table class="plist"><thead><tr><th>Paper</th><th class="hide-s">Grade</th><th class="num">Questions</th><th class="num">Marks</th><th class="hide-s">Memo</th></tr></thead><tbody id="pbody"></tbody></table></div></div>`;
  const sel = { g: document.getElementById("pg"), b: document.getElementById("pb"), s: document.getElementById("ps") };
  sel.g.value = u.get("g") || ""; sel.b.value = u.get("b") || ""; sel.s.value = u.get("s") || "";
  const draw = () => {
    const g = sel.g.value, b = sel.b.value, s = sel.s.value;
    const ps = ix.papers.filter((p) => (!g || p.grade === +g) && (b === "" || p.bodyG === +b) && (s === "" || p.sessG === +s))
      .sort((a, c) => c.year - a.year || c.grade - a.grade || c.month - a.month || (a.id < c.id ? -1 : 1));
    let h = "", yr = 0;
    for (const p of ps) {
      if (p.year !== yr) { yr = p.year; h += `<tr class="yr"><td colspan="5">${yr}</td></tr>`; }
      const marks = p.qs.reduce((t, q) => t + q.marks, 0);
      const gen = p.qs.some((q) => q.flags & F.GEN), exp = p.qs.some((q) => q.flags & F.EXPL), none = !p.qs.some((q) => q.flags & (F.MEMO | F.PAGES));
      h += `<tr><td><a href="paper.html?id=${encodeURIComponent(p.id)}">${esc(sittingName(ix, p))}${p.paper ? " · Paper " + p.paper.slice(1) : ""}</a></td>
        <td class="hide-s">${p.grade}</td><td class="num">${p.qs.length}</td><td class="num">${nf(marks)}</td>
        <td class="hide-s">${none ? '<span class="muted">none</span>' : gen ? '<span class="badge gen">Generated</span>' : "Official"}${exp ? ' <span class="badge steps">Steps</span>' : ""}</td></tr>`;
    }
    document.getElementById("pbody").innerHTML = h || `<tr><td colspan="5">No papers for this choice.</td></tr>`;
    const q = new URLSearchParams(); if (g) q.set("g", g); if (b) q.set("b", b); if (s) q.set("s", s);
    history.replaceState(null, "", q.toString() ? "?" + q : location.pathname);
  };
  Object.values(sel).forEach((x) => x.addEventListener("change", draw));
  draw();
})().catch((e) => { root.innerHTML = `<p class="noresults">The paper list could not be loaded (${esc(e.message)}).</p>`; });
