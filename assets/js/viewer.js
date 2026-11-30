// viewer.js - full-screen image viewer: pinch-zoom, double-tap, wheel, drag-pan, + / − / reset, Esc, swipe-down.
// Loaded only when a user opens an image.

const MAX = 6, MIN_FIT = 1;

export function openViewer(items, start = 0, title = "") {
  // items: [{src, fallback?, w?, h?, alt}]
  const prevFocus = document.activeElement;
  const el = document.createElement("div");
  el.className = "viewer";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", title || "Image viewer");
  el.innerHTML = `<div class="vbar">
      <span class="ttl"></span>
      <span class="grp">
        ${items.length > 1 ? '<button type="button" data-a="prev" aria-label="Previous page">‹</button><button type="button" data-a="next" aria-label="Next page">›</button>' : ""}
        <button type="button" data-a="out" aria-label="Zoom out">−</button>
        <button type="button" data-a="in" aria-label="Zoom in">+</button>
        <button type="button" data-a="reset" aria-label="Fit to screen" style="font-size:14px">Fit</button>
        <button type="button" data-a="close" aria-label="Close viewer">×</button>
      </span></div>
    <div class="stage"><img alt=""><span class="vhint">Pinch, scroll or double-tap to zoom · drag to move</span></div>`;
  document.body.appendChild(el);
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  const stage = el.querySelector(".stage"), img = el.querySelector("img"), ttl = el.querySelector(".ttl");
  let idx = start, s = 1, fit = 1, x = 0, y = 0, nw = 0, nh = 0;

  const apply = () => { img.style.transform = `translate(${x}px, ${y}px) scale(${s})`; };
  const clamp = () => {
    const W = stage.clientWidth, H = stage.clientHeight, iw = nw * s, ih = nh * s;
    x = iw <= W ? (W - iw) / 2 : Math.min(0, Math.max(W - iw, x));
    y = ih <= H ? (H - ih) / 2 : Math.min(0, Math.max(H - ih, y));
  };
  let fitMode = true;
  const fitImage = () => {
    const W = stage.clientWidth, H = stage.clientHeight;
    fit = Math.min(W / nw, 1.6);           // fit width (long questions scroll vertically)
    if (nh * fit < H) fit = Math.min(W / nw, H / nh, 1.6);
    s = fit; x = (W - nw * s) / 2; y = Math.max(0, (H - nh * s) / 2); fitMode = true; apply();
  };
  const zoomAt = (ns, cx, cy) => {
    ns = Math.max(fit * MIN_FIT, Math.min(fit * MAX, ns));
    x = cx - ((cx - x) * ns) / s; y = cy - ((cy - y) * ns) / s; s = ns; fitMode = false;
    clamp(); apply();
  };
  const center = () => ({ cx: stage.clientWidth / 2, cy: stage.clientHeight / 2 });

  const load = (i) => {
    idx = (i + items.length) % items.length;
    const it = items[idx];
    ttl.textContent = (title ? title + " " : "") + (items.length > 1 ? `(${idx + 1} of ${items.length})` : "");
    img.alt = it.alt || "";
    img.onload = () => { nw = img.naturalWidth; nh = img.naturalHeight; img.style.width = nw + "px"; img.style.height = nh + "px"; fitImage(); };
    img.onerror = () => { if (it.fallback && img.src.indexOf(it.fallback) < 0) img.src = it.fallback; };
    img.src = it.src;
  };

  // buttons
  el.querySelector(".vbar").addEventListener("click", (e) => {
    const a = e.target.closest("button")?.dataset.a;
    if (!a) return;
    const { cx, cy } = center();
    if (a === "in") zoomAt(s * 1.5, cx, cy);
    else if (a === "out") zoomAt(s / 1.5, cx, cy);
    else if (a === "reset") fitImage();
    else if (a === "close") close();
    else if (a === "prev") load(idx - 1);
    else if (a === "next") load(idx + 1);
  });

  // wheel / trackpad
  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    if (e.ctrlKey || Math.abs(e.deltaY) > 0 && !e.shiftKey && (e.deltaMode === 1 || Math.abs(e.deltaY) >= 40 || e.ctrlKey)) {
      zoomAt(s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025)), e.clientX - r.left, e.clientY - r.top);
    } else { x -= e.deltaX; y -= e.deltaY; fitMode = false; clamp(); apply(); }
  }, { passive: false });

  // pointers: pan, pinch, double-tap, swipe-down
  const pts = new Map();
  let start0 = null, pinch0 = null, lastTap = 0, moved = false;
  stage.addEventListener("pointerdown", (e) => {
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = false;
    if (pts.size === 1) start0 = { px: e.clientX, py: e.clientY, x, y, t: Date.now(), s };
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), s, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, x, y };
    }
    stage.classList.add("drag");
  });
  stage.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = stage.getBoundingClientRect();
    if (pts.size >= 2 && pinch0) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
      let ns = Math.max(fit, Math.min(fit * MAX, pinch0.s * (d / pinch0.d)));
      const ox = pinch0.mx - r.left, oy = pinch0.my - r.top;
      x = mx - ((ox - pinch0.x) * ns) / pinch0.s; y = my - ((oy - pinch0.y) * ns) / pinch0.s; s = ns;
      fitMode = false; moved = true; clamp(); apply();
    } else if (start0) {
      const dx = e.clientX - start0.px, dy = e.clientY - start0.py;
      if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
      x = start0.x + dx; y = start0.y + dy; fitMode = false;
      const W = stage.clientWidth, H = stage.clientHeight;
      if (s <= fit * 1.01 && nh * s <= H + 1 && dy > 0) { img.style.opacity = String(Math.max(0.3, 1 - dy / 400)); }
      clamp(); apply();
    }
  });
  const end = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch0 = null;
    if (pts.size === 0) {
      stage.classList.remove("drag");
      img.style.opacity = "";
      if (start0) {
        const dy = e.clientY - start0.py, dt = Date.now() - start0.t;
        const H = stage.clientHeight;
        if (start0.s <= fit * 1.01 && nh * s <= H + 1 && dy > 120 && dt < 700) { close(); return; }
        if (!moved && dt < 300) {
          const now = Date.now();
          if (now - lastTap < 320) {
            const r = stage.getBoundingClientRect();
            if (s > fit * 1.2) fitImage(); else zoomAt(fit * 2.5, e.clientX - r.left, e.clientY - r.top);
            lastTap = 0;
          } else lastTap = now;
        }
      }
      start0 = null;
    } else if (pts.size === 1) {
      const p = [...pts.values()][0];
      start0 = { px: p.x, py: p.y, x, y, t: Date.now(), s };
    }
  };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);

  // keyboard
  const onKey = (e) => {
    const { cx, cy } = center();
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "+" || e.key === "=") zoomAt(s * 1.25, cx, cy);
    else if (e.key === "-") zoomAt(s / 1.25, cx, cy);
    else if (e.key === "0") fitImage();
    else if (e.key === "ArrowDown") { y -= 60; clamp(); apply(); }
    else if (e.key === "ArrowUp") { y += 60; clamp(); apply(); }
    else if (e.key === "ArrowLeft") { if (items.length > 1 && s <= fit * 1.01) load(idx - 1); else { x += 60; clamp(); apply(); } }
    else if (e.key === "ArrowRight") { if (items.length > 1 && s <= fit * 1.01) load(idx + 1); else { x -= 60; clamp(); apply(); } }
    else if (e.key === "Tab") {
      const f = [...el.querySelectorAll("button")];
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  };
  document.addEventListener("keydown", onKey);
  const onResize = () => { if (fitMode) fitImage(); else { clamp(); apply(); } };
  window.addEventListener("resize", onResize);

  function close() {
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("resize", onResize);
    document.body.style.overflow = prevOverflow;
    el.remove();
    prevFocus && prevFocus.focus && prevFocus.focus();
  }
  load(start);
  el.querySelector('[data-a="close"]').focus();
  return close;
}
