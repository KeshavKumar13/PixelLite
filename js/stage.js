/* PL.Stage – shows a canvas and lets the user draw, move and resize rectangles on it.
   Used by Crop image, Blur image and the PDF placement tools (edit, sign, redact, crop).
   All rectangle coordinates are in canvas pixels; elements are positioned in % so they
   follow the canvas when the layout changes size. */
(function () {
  const PL = window.PL;
  let uid = 0;
  PL.Stage = function (host, opts = {}) {
    const o = Object.assign({ multi: false, draw: true, cls: 'box', aspect: null, min: 6, onChange: null, onSelect: null, onDrawEnd: null }, opts);
    const stage = document.createElement('div'); stage.className = 'stage';
    const layer = document.createElement('div'); layer.className = 'layer';
    stage.appendChild(layer); host.innerHTML = ''; host.appendChild(stage);
    let canvas = null, rects = [], active = null, drag = null;
    const api = {
      el: stage, get canvas() { return canvas; }, get rects() { return rects; }, get active() { return active; },
      setCanvas(c) { if (canvas) canvas.remove(); canvas = c; stage.insertBefore(c, layer); layer.innerHTML = ''; rects = []; active = null; },
      setAspect(a) { o.aspect = a || null; if (active && o.aspect) { fitAspect(active); paint(active); changed(); } },
      setDraw(v) { o.draw = v; stage.classList.toggle('drawing', !!v); },
      setClass(c) { o.cls = c; },
      add(r, extra = {}) {
        const rect = Object.assign({ id: ++uid, cls: o.cls, keepAspect: false, data: {} }, extra, { x: r.x, y: r.y, w: r.w, h: r.h });
        rect.el = document.createElement('div'); rect.el.className = 'sel ' + rect.cls; rect.el.dataset.id = rect.id;
        if (rect.content) { rect.content.classList.add('content'); rect.el.appendChild(rect.content); }
        ['nw', 'ne', 'sw', 'se'].forEach(h => { const d = document.createElement('div'); d.className = 'h ' + h; d.dataset.h = h; rect.el.appendChild(d); });
        const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'Remove');
        x.addEventListener('pointerdown', e => { e.stopPropagation(); }); x.addEventListener('click', e => { e.stopPropagation(); api.remove(rect.id); });
        rect.el.appendChild(x);
        if (!o.multi) rects.slice().forEach(r2 => api.remove(r2.id, true));
        rects.push(rect); layer.appendChild(rect.el); clamp(rect); paint(rect); select(rect); changed();
        return rect;
      },
      remove(id, silent) { const i = rects.findIndex(r => r.id === id); if (i < 0) return; rects[i].el.remove(); if (active === rects[i]) active = null; rects.splice(i, 1); if (!silent) changed(); },
      clear() { rects.slice().forEach(r => api.remove(r.id, true)); changed(); },
      update(rect) { clamp(rect); paint(rect); changed(); },
      select: r => select(r),
      toCanvas, paint
    };
    function changed() { o.onChange && o.onChange(rects, active); }
    function select(r) { active = r; rects.forEach(x => x.el.classList.toggle('active', x === r)); o.onSelect && o.onSelect(r); }
    function paint(r) {
      if (!canvas) return;
      const W = canvas.width, H = canvas.height;
      Object.assign(r.el.style, { left: r.x / W * 100 + '%', top: r.y / H * 100 + '%', width: r.w / W * 100 + '%', height: r.h / H * 100 + '%' });
    }
    function ratio(r) { return o.aspect || (r.keepAspect ? r.ratio : null); }
    function fitAspect(r) {
      const a = ratio(r); if (!a) return;
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      if (r.w / r.h > a) r.w = r.h * a; else r.h = r.w / a;
      r.x = cx - r.w / 2; r.y = cy - r.h / 2; clamp(r);
    }
    function clamp(r) {
      const W = canvas ? canvas.width : 1e9, H = canvas ? canvas.height : 1e9;
      r.w = Math.max(o.min, Math.min(r.w, W)); r.h = Math.max(o.min, Math.min(r.h, H));
      r.x = Math.max(0, Math.min(r.x, W - r.w)); r.y = Math.max(0, Math.min(r.y, H - r.h));
    }
    function toCanvas(e) {
      const b = canvas.getBoundingClientRect();
      return { x: Math.max(0, Math.min(canvas.width, (e.clientX - b.left) * canvas.width / b.width)), y: Math.max(0, Math.min(canvas.height, (e.clientY - b.top) * canvas.height / b.height)) };
    }
    layer.addEventListener('pointerdown', e => {
      if (!canvas || e.button > 0) return;
      const p = toCanvas(e), el = e.target.closest('.sel'), handle = e.target.dataset && e.target.dataset.h;
      if (el) {
        const r = rects.find(x => x.id === +el.dataset.id); select(r);
        drag = { mode: handle ? 'resize' : 'move', h: handle, r, start: p, orig: { x: r.x, y: r.y, w: r.w, h: r.h } };
      } else if (o.draw) {
        drag = { mode: 'new', start: p, r: null };
      } else { select(null); return; }
      layer.setPointerCapture(e.pointerId); e.preventDefault();
    });
    layer.addEventListener('pointermove', e => {
      if (!drag) return;
      const p = toCanvas(e), dx = p.x - drag.start.x, dy = p.y - drag.start.y;
      if (drag.mode === 'new') {
        if (!drag.r) { if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return; drag.r = api.add({ x: p.x, y: p.y, w: o.min, h: o.min }); }
        let w = Math.abs(dx), h = Math.abs(dy); const a = o.aspect;
        if (a) { if (w / Math.max(h, 1e-6) > a) h = w / a; else w = h * a; }
        const r = drag.r; r.w = w; r.h = h; r.x = dx < 0 ? drag.start.x - w : drag.start.x; r.y = dy < 0 ? drag.start.y - h : drag.start.y;
        if (a) { // keep inside without breaking the ratio
          const maxW = dx < 0 ? drag.start.x : canvas.width - drag.start.x, maxH = dy < 0 ? drag.start.y : canvas.height - drag.start.y;
          if (r.w > maxW) { r.w = maxW; r.h = r.w / a; } if (r.h > maxH) { r.h = maxH; r.w = r.h * a; }
          r.x = dx < 0 ? drag.start.x - r.w : drag.start.x; r.y = dy < 0 ? drag.start.y - r.h : drag.start.y;
        }
        clamp(r); paint(r);
      } else if (drag.mode === 'move') {
        const r = drag.r; r.x = drag.orig.x + dx; r.y = drag.orig.y + dy; clamp(r); paint(r);
      } else {
        const r = drag.r, g = drag.orig, h = drag.h, a = ratio(r);
        let x1 = g.x, y1 = g.y, x2 = g.x + g.w, y2 = g.y + g.h;
        if (h.includes('w')) x1 = Math.min(x2 - o.min, g.x + dx); else x2 = Math.max(x1 + o.min, g.x + g.w + dx);
        if (h.includes('n')) y1 = Math.min(y2 - o.min, g.y + dy); else y2 = Math.max(y1 + o.min, g.y + g.h + dy);
        x1 = Math.max(0, x1); y1 = Math.max(0, y1); x2 = Math.min(canvas.width, x2); y2 = Math.min(canvas.height, y2);
        let w = x2 - x1, hh = y2 - y1;
        if (a) { if (w / hh > a) w = hh * a; else hh = w / a; if (h.includes('w')) x1 = x2 - w; if (h.includes('n')) y1 = y2 - hh; }
        Object.assign(r, { x: x1, y: y1, w, h: hh }); paint(r);
      }
      changed();
    });
    const end = () => { if (!drag) return; const d = drag; drag = null; if (d.mode === 'new' && d.r) o.onDrawEnd && o.onDrawEnd(d.r); changed(); };
    layer.addEventListener('pointerup', end); layer.addEventListener('pointercancel', end);
    document.addEventListener('keydown', e => {
      if (!active || /INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName)) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && o.multi) { e.preventDefault(); api.remove(active.id); }
      const step = e.shiftKey ? 10 : 1, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (mv && stage.isConnected && stage.offsetParent) { e.preventDefault(); active.x += mv[0]; active.y += mv[1]; clamp(active); paint(active); changed(); }
    });
    api.setDraw(o.draw);
    return api;
  };
})();
