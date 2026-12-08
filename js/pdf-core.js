/* PixelLite PDF core: loading, page thumbnails grid, single page viewer and
   rotation-aware placement of images/rectangles on pages. Needs pdf-lib and PDF.js. */
(function () {
  const PL = window.PL;
  if (window.pdfjsLib && pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc)
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const norm = a => ((Math.round(a) % 360) + 360) % 360;
  let srcId = 0;

  const P = PL.pdf = {
    norm,
    /* Opens a PDF file. Returns {id, file, bytes, js (PDF.js doc), count}. Throws a friendly error. */
    async load(file, password) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const task = pdfjsLib.getDocument({ data: bytes.slice(0), password });
      let js;
      try { js = await task.promise; }
      catch (e) {
        if (e && e.name === 'PasswordException') { const err = new Error(`"${file.name}" is password protected. Use the Unlock PDF tool first.`); err.password = true; err.code = e.code; throw err; }
        throw new Error(`"${file.name}" could not be opened. It may be damaged; try Repair PDF.`);
      }
      js.__task = task;
      return { id: ++srcId, file, bytes, js, count: js.numPages, name: file.name };
    },
    close(src) { try { src && src.js && src.js.__task && src.js.__task.destroy(); } catch (e) { /* ignore */ } },
    /* pdf-lib document for a loaded source (cached). */
    async lib(src) {
      if (!src.lib) {
        src.lib = await PDFLib.PDFDocument.load(src.bytes, { ignoreEncryption: true, throwOnInvalidObject: false, updateMetadata: false });
        if (src.lib.isEncrypted) throw new Error(`"${src.name}" is encrypted. Use the Unlock PDF tool first.`);
      }
      return src.lib;
    },
    /* Renders a page to a canvas. size = max width in px (or {scale}). extraRot is added to the page's own rotation. */
    async render(src, index, { maxW = 200, maxH = 0, scale = 0, extraRot = 0, bg = '#fff' } = {}) {
      const page = await src.js.getPage(index + 1), rot = norm(page.rotate + extraRot);
      const base = page.getViewport({ scale: 1, rotation: rot });
      let s = scale || maxW / base.width; if (maxH) s = Math.min(s, maxH / base.height);
      const view = page.getViewport({ scale: s, rotation: rot });
      const c = PL.makeCanvas(view.width, view.height), ctx = c.getContext('2d');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: view }).promise;
      c.ptW = base.width; c.ptH = base.height; c.scale = s;
      return c;
    },
    async save(doc) { const out = await doc.save({ useObjectStreams: true, addDefaultPage: false }); return new Blob([out], { type: 'application/pdf' }); },
    /* Visible size and rotation of a pdf-lib page. */
    geom(pg) {
      const rot = norm(pg.getRotation().angle), box = pg.getCropBox(), swap = rot === 90 || rot === 270;
      return { rot, box, vw: swap ? box.height : box.width, vh: swap ? box.width : box.height };
    },
    /* Visible bottom-left based point -> PDF user space for a page rotated by r. */
    toUser(p, r, box) {
      const W = box.width, H = box.height;
      const m = r === 90 ? { x: W - p.y, y: p.x } : r === 180 ? { x: W - p.x, y: H - p.y } : r === 270 ? { x: p.y, y: H - p.x } : p;
      return { x: box.x + m.x, y: box.y + m.y };
    },
    /* Anchor + rotation for drawing a w×h box whose visible TOP-LEFT is (x,y) (points), optionally turned by angle° (CCW, about its centre). */
    anchor(pg, { x, y, w, h }, angle = 0) {
      const g = P.geom(pg), a = angle * Math.PI / 180;
      const cx = x + w / 2, cy = g.vh - (y + h / 2); // centre, bottom-left based
      const ll = { x: cx + (-w / 2) * Math.cos(a) - (-h / 2) * Math.sin(a), y: cy + (-w / 2) * Math.sin(a) + (-h / 2) * Math.cos(a) };
      const u = P.toUser(ll, g.rot, g.box);
      return { x: u.x, y: u.y, width: w, height: h, rotate: PDFLib.degrees(g.rot + angle) };
    },
    async embedCanvas(doc, canvas, type = 'png', q = 0.92) {
      const blob = await PL.canvasToBlob(canvas, type === 'jpg' ? 'image/jpeg' : 'image/png', q);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return type === 'jpg' ? doc.embedJpg(bytes) : doc.embedPng(bytes);
    },
    /* Draws an embedded image on a page at a visible top-left rect (points). */
    drawImage(pg, image, rect, { angle = 0, opacity = 1 } = {}) { pg.drawImage(image, Object.assign(P.anchor(pg, rect, angle), { opacity })); },
    drawRect(pg, rect, { color = [0, 0, 0], opacity = 1, border = null, borderWidth = 0 } = {}) {
      const a = P.anchor(pg, rect);
      pg.drawRectangle(Object.assign(a, {
        color: border ? undefined : PDFLib.rgb(...color), opacity: border ? undefined : opacity,
        borderColor: border ? PDFLib.rgb(...border) : undefined, borderWidth: border ? borderWidth : 0, borderOpacity: border ? opacity : undefined
      }));
    },
    hexToRgb: hex => { const n = parseInt(hex.replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; },
    outName: (src, suffix) => PL.baseName(src ? src.name : 'document', 'document') + suffix + '.pdf'
  };

  /* ---------- Page grid ---------- */
  PL.PageGrid = function (el, o = {}) {
    o = Object.assign({ select: false, reorder: false, actions: [], markClass: 'selected', onChange: null, labelFile: false, thumbW: 180 }, o);
    el.classList.add('page-grid');
    let pages = [], uid = 0, dragFrom = -1;
    const cache = new Map();
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); paint(e.target); } }), { rootMargin: '400px' }) : null;
    async function paint(card) {
      const p = pages.find(x => x.id === +card.dataset.id); if (!p) return;
      const key = `${p.src.id}:${p.index}:${p.rot}`;
      try {
        if (!cache.has(key)) cache.set(key, P.render(p.src, p.index, { maxW: o.thumbW, maxH: o.thumbW * 1.4, extraRot: p.rot }));
        const c = await cache.get(key), slot = card.querySelector('.pc-canvas');
        const copy = PL.makeCanvas(c.width, c.height); copy.getContext('2d').drawImage(c, 0, 0);
        slot.innerHTML = ''; slot.appendChild(copy);
      } catch (e) { console.error(e); }
    }
    function changed() { o.onChange && o.onChange(pages); }
    function render() {
      el.innerHTML = '';
      pages.forEach((p, i) => {
        const card = document.createElement('div');
        card.className = 'page-card' + (p.sel ? ' ' + o.markClass : '');
        card.dataset.id = p.id; card.tabIndex = 0;
        card.setAttribute('role', o.select ? 'checkbox' : 'group'); if (o.select) card.setAttribute('aria-checked', String(!!p.sel));
        card.setAttribute('aria-label', `Page ${i + 1}`);
        const acts = o.actions.map(a => ({ rotate: '<button type="button" class="icon-btn" data-a="rotate" title="Rotate" aria-label="Rotate page">↻</button>', delete: '<button type="button" class="icon-btn danger" data-a="delete" title="Delete" aria-label="Delete page">✕</button>', dup: '<button type="button" class="icon-btn" data-a="dup" title="Duplicate" aria-label="Duplicate page">⧉</button>', left: i > 0 ? '<button type="button" class="icon-btn" data-a="left" title="Move left" aria-label="Move left">←</button>' : '', right: i < pages.length - 1 ? '<button type="button" class="icon-btn" data-a="right" title="Move right" aria-label="Move right">→</button>' : '' }[a] || '')).join('');
        card.innerHTML = (o.select ? `<span class="pc-check" aria-hidden="true">${p.sel ? (o.markClass === 'removed' ? '✕' : '✓') : ''}</span>` : '') +
          (acts ? `<div class="pc-actions">${acts}</div>` : '') +
          `<div class="pc-canvas">${p.blank ? '<span class="hint">Blank page</span>' : ''}</div><div class="pc-label">${p.blank ? 'Blank' : (p.label || 'Page ' + (p.index + 1))}${p.rot ? ` · ${p.rot}°` : ''}</div>` +
          (o.labelFile && p.src ? `<div class="pc-file">${PL.esc(p.src.name)}</div>` : '');
        card.addEventListener('click', e => {
          const a = e.target.closest('[data-a]'); const act = a && a.dataset.a;
          if (act === 'rotate') { p.rot = norm(p.rot + 90); render(); changed(); return; }
          if (act === 'delete') { pages.splice(i, 1); render(); changed(); return; }
          if (act === 'dup') { pages.splice(i + 1, 0, Object.assign({}, p, { id: ++uid, sel: false })); render(); changed(); return; }
          if (act === 'left' || act === 'right') { const j = act === 'left' ? i - 1 : i + 1; [pages[i], pages[j]] = [pages[j], pages[i]]; render(); changed(); return; }
          if (o.select) { if (e.shiftKey && api.lastClicked != null) { const [a1, b1] = [Math.min(api.lastClicked, i), Math.max(api.lastClicked, i)]; for (let k = a1; k <= b1; k++) pages[k].sel = true; } else p.sel = !p.sel; api.lastClicked = i; render(); changed(); }
        });
        card.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && e.target === card) { e.preventDefault(); card.click(); } });
        if (o.reorder) {
          card.draggable = true;
          card.addEventListener('dragstart', e => { dragFrom = i; card.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); });
          card.addEventListener('dragend', () => { card.classList.remove('dragging'); el.querySelectorAll('.drop-before').forEach(x => x.classList.remove('drop-before')); });
          card.addEventListener('dragover', e => { if (dragFrom < 0) return; e.preventDefault(); e.stopPropagation(); el.querySelectorAll('.drop-before').forEach(x => x.classList.remove('drop-before')); card.classList.add('drop-before'); });
          card.addEventListener('drop', e => { if (dragFrom < 0) return; e.preventDefault(); e.stopPropagation(); const [m] = pages.splice(dragFrom, 1); pages.splice(dragFrom < i ? i - 1 : i, 0, m); dragFrom = -1; render(); changed(); });
        }
        el.appendChild(card);
        if (!p.blank) { if (io) io.observe(card); else paint(card); }
      });
      if (o.reorder) {
        el.ondragover = e => { if (dragFrom >= 0) e.preventDefault(); };
        el.ondrop = e => { if (dragFrom < 0) return; e.preventDefault(); const [m] = pages.splice(dragFrom, 1); pages.push(m); dragFrom = -1; render(); changed(); };
      }
    }
    const api = {
      get pages() { return pages; },
      add(src, { label } = {}) { for (let i = 0; i < src.count; i++) pages.push({ id: ++uid, src, index: i, rot: 0, sel: false, label: label ? label(i) : null }); render(); changed(); },
      addBlank(at, size) { pages.splice(at == null ? pages.length : at, 0, { id: ++uid, blank: true, size, rot: 0, sel: false }); render(); changed(); },
      set(list) { pages = list; render(); changed(); },
      clear() { pages = []; cache.clear(); render(); changed(); },
      render, refresh: render,
      selected: () => pages.filter(p => p.sel),
      selectedIdx: () => pages.map((p, i) => p.sel ? i : -1).filter(i => i >= 0),
      setSelected(idx) { const s = new Set(idx); pages.forEach((p, i) => { p.sel = s.has(i); }); render(); changed(); },
      selectAll(v = true) { pages.forEach(p => { p.sel = v; }); render(); changed(); },
      invert() { pages.forEach(p => { p.sel = !p.sel; }); render(); changed(); },
      rotateAll(d, onlySelected) { pages.forEach(p => { if (!onlySelected || p.sel) p.rot = norm(p.rot + d); }); render(); changed(); }
    };
    return api;
  };

  /* ---------- Single page viewer with a Stage on top (crop, edit, sign, redact) ---------- */
  PL.PageViewer = function (host, o = {}) {
    o = Object.assign({ stage: {}, onPage: null, maxW: 860 }, o);
    host.innerHTML = `<div class="stage-wrap light"><div class="viewer-stage"></div></div>
      <div class="stage-bar"><button type="button" class="btn btn-sm" data-nav="-1" aria-label="Previous page">← Prev</button><span class="pageinfo" aria-live="polite"></span><button type="button" class="btn btn-sm" data-nav="1" aria-label="Next page">Next →</button></div>`;
    const stage = PL.Stage(host.querySelector('.viewer-stage'), o.stage);
    const info = host.querySelector('.pageinfo');
    let src = null, idx = 0, state = {}, busy = false;
    const save = () => {
      if (!src || !stage.canvas) return;
      const W = stage.canvas.width, H = stage.canvas.height;
      state[idx] = stage.rects.map(r => ({ fx: r.x / W, fy: r.y / H, fw: r.w / W, fh: r.h / H, cls: r.cls, keepAspect: r.keepAspect, ratio: r.ratio, data: r.data, make: r.make }));
    };
    async function show(i, noSave) {
      if (!src || busy) return; busy = true;
      try {
        if (!noSave) save(); idx = Math.max(0, Math.min(src.count - 1, i));
        const width = Math.min(o.maxW, Math.max(320, host.clientWidth - 40));
        const c = await P.render(src, idx, { maxW: width * (window.devicePixelRatio > 1 ? 1.5 : 1), maxH: 1400 });
        stage.setCanvas(c);
        (state[idx] || []).forEach(s => api.addItem(s, true));
        info.textContent = `Page ${idx + 1} of ${src.count}`;
        host.querySelector('[data-nav="-1"]').disabled = idx === 0; host.querySelector('[data-nav="1"]').disabled = idx === src.count - 1;
        o.onPage && o.onPage(idx);
      } finally { busy = false; }
    }
    host.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => show(idx + +b.dataset.nav)));
    const api = {
      stage, get index() { return idx; }, get src() { return src; },
      async open(s) { src = s; state = {}; idx = 0; await show(0); },
      show, reload: () => show(idx, true),
      /* Adds an item described in fractions of the visible page. s.make(rect) may return a content element. */
      addItem(s, silent) {
        const c = stage.canvas, W = c.width, H = c.height;
        const content = s.make ? s.make(s.data, W * s.fw, H * s.fh) : null;
        const r = stage.add({ x: s.fx * W, y: s.fy * H, w: s.fw * W, h: s.fh * H }, { cls: s.cls || 'box', keepAspect: !!s.keepAspect, ratio: s.ratio || (s.fw * W) / (s.fh * H), data: s.data || {}, content, make: s.make });
        if (silent) stage.select(null);
        return r;
      },
      /* All items of every page, as fractions: {page: [{fx,fy,fw,fh,data,cls}]} */
      all() { save(); return state; },
      reset() { state = {}; stage.clear(); },
      canvas: () => stage.canvas
    };
    return api;
  };
})();
