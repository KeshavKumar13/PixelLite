/* PixelLite image editor
 * Model:
 *   base    – canvas holding the committed geometry (crop / resize / rotate / flip baked in)
 *   filters – committed colour filters, kept non-destructive so they stay editable
 *   pending – what the user is previewing right now (geometry + filters)
 *   crop    – rectangle in preview pixel coordinates (applied after rotate/resize)
 * Export = base -> filters -> (white background for JPG) -> encode.
 */
(() => {
  const $ = id => document.getElementById(id);
  const file = $('file'), drop = $('drop'), choose = $('choose'), editor = $('editor');
  const canvas = $('canvas'), cropOverlay = $('cropOverlay'), ctx = canvas.getContext('2d');
  const applyBtn = $('applyChangesBottom'), downloadBtn = $('download'), undoBtn = $('undo');
  const estimate = $('estimate'), panel = document.querySelector('.panel');

  const FILTER_DEFAULTS = { blur: 0, brightness: 100, contrast: 100, grayscale: 0, hue: 0, invert: 0, opacity: 100, saturation: 100, sepia: 0, shadow: 0 };
  const SLIDERS = { blur: ['blurv', 'px'], brightness: ['bv', '%'], contrast: ['cv', '%'], grayscale: ['grayv', '%'], hue: ['huev', '°'], invert: ['invertv', '%'], opacity: ['opacityv', '%'], saturation: ['sv', '%'], sepia: ['sepiav', '%'], shadow: ['shadowv', 'px'] };
  const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const MAX_HISTORY = 15;

  // Older Safari versions ignore ctx.filter, which would silently drop every filter.
  const FILTERS_SUPPORTED = (() => { const c = document.createElement('canvas').getContext('2d'); c.filter = 'blur(1px)'; return c.filter === 'blur(1px)'; })();

  let original = null, base = null, filters = { ...FILTER_DEFAULTS }, pending = null, crop = null;
  let history = [], baseName = 'image';
  let exportFormat = 'image/jpeg', exportQuality = 82;
  let dragging = false, start = null;

  /* ---------- helpers ---------- */
  const makeCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const sameFilters = (a, b) => Object.keys(FILTER_DEFAULTS).every(k => a[k] === b[k]);
  const isNeutral = f => sameFilters(f, FILTER_DEFAULTS);
  const isSwapped = r => r === 90 || r === 270;
  const validCrop = () => crop && crop.w >= 2 && crop.h >= 2;
  const formatBytes = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB';
  const freshPending = () => ({ w: base.width, h: base.height, rotation: 0, flipH: false, flipV: false, filters: { ...filters } });

  function geometryChanged(p = pending) { return p.w !== base.width || p.h !== base.height || p.rotation !== 0 || p.flipH || p.flipV; }
  function isDirty() { return !!pending && (geometryChanged() || !sameFilters(pending.filters, filters) || validCrop()); }

  function filterString(f) {
    let s = `blur(${f.blur}px) brightness(${f.brightness}%) contrast(${f.contrast}%) grayscale(${f.grayscale}%) hue-rotate(${f.hue}deg) invert(${f.invert}%) opacity(${f.opacity}%) saturate(${f.saturation}%) sepia(${f.sepia}%)`;
    if (f.shadow > 0) s += ` drop-shadow(${f.shadow}px ${f.shadow}px ${Math.max(1, f.shadow / 2)}px rgba(0,0,0,.35))`;
    return s;
  }

  /* Rotate / flip / resize `src` according to p. Output size is always p.w × p.h. */
  function transform(src, p) {
    if (!geometryChanged(p)) return src;
    const out = makeCanvas(p.w, p.h), o = out.getContext('2d');
    o.imageSmoothingQuality = 'high';
    const swap = isSwapped(p.rotation), dw = swap ? out.height : out.width, dh = swap ? out.width : out.height;
    o.translate(out.width / 2, out.height / 2);
    o.rotate(p.rotation * Math.PI / 180);
    o.scale(p.flipH ? -1 : 1, p.flipV ? -1 : 1);
    o.drawImage(src, -dw / 2, -dh / 2, dw, dh);
    return out;
  }
  function applyFilters(src, f) {
    if (isNeutral(f) || !FILTERS_SUPPORTED) return src;
    const out = makeCanvas(src.width, src.height), o = out.getContext('2d');
    o.filter = filterString(f); o.drawImage(src, 0, 0); o.filter = 'none';
    return out;
  }
  function cropCanvas(src, r) {
    const out = makeCanvas(r.w, r.h);
    out.getContext('2d').drawImage(src, r.x, r.y, r.w, r.h, 0, 0, out.width, out.height);
    return out;
  }
  /* The exact pixels that Download would write (includes anything not yet applied). */
  function buildOutput() {
    let g = transform(base, pending);
    if (validCrop()) g = cropCanvas(g, crop);
    let out = applyFilters(g, pending.filters);
    if (exportFormat === 'image/jpeg') { // JPG has no transparency: flatten on white instead of black
      const flat = makeCanvas(out.width, out.height), f = flat.getContext('2d');
      f.fillStyle = '#fff'; f.fillRect(0, 0, flat.width, flat.height); f.drawImage(out, 0, 0); out = flat;
    }
    return out;
  }
  const encode = c => new Promise(res => c.toBlob(res, exportFormat, exportFormat === 'image/png' ? undefined : exportQuality / 100));

  /* ---------- rendering ---------- */
  let geoCache = { key: '', canvas: null }, frame = 0;
  function render() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!base) return;
      const key = [pending.w, pending.h, pending.rotation, pending.flipH, pending.flipV].join('|');
      if (geoCache.key !== key || geoCache.base !== base) geoCache = { key, base, canvas: transform(base, pending) };
      const view = applyFilters(geoCache.canvas, pending.filters);
      if (canvas.width !== view.width || canvas.height !== view.height) { canvas.width = view.width; canvas.height = view.height; }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(view, 0, 0);
      drawCropOverlay();
    });
    updateButtons();
    scheduleEstimate();
  }
  function updateButtons() {
    const dirty = isDirty();
    applyBtn.disabled = !dirty;
    downloadBtn.disabled = !base;
    if (undoBtn) undoBtn.disabled = !history.length;
  }

  let estimateTimer = 0, estimateId = 0;
  function scheduleEstimate() {
    clearTimeout(estimateTimer);
    if (!base) { estimate.textContent = 'No image selected'; estimate.classList.add('warning'); return; }
    estimate.classList.remove('warning');
    estimate.textContent = 'Calculating output size…';
    const id = ++estimateId;
    estimateTimer = setTimeout(async () => {
      if (!base || !pending || id !== estimateId) return;
      const out = buildOutput(), blob = await encode(out);
      if (id !== estimateId || !blob) return;
      estimate.textContent = `Estimated output: ${formatBytes(blob.size)} · ${out.width} × ${out.height}px`;
    }, 350);
  }

  /* ---------- controls ---------- */
  function syncControls() {
    $('w').value = pending.w; $('h').value = pending.h;
    Object.entries(SLIDERS).forEach(([id, [out, unit]]) => { $(id).value = pending.filters[id]; $(out).textContent = pending.filters[id] + unit; });
    $('rotation').value = String(pending.rotation); $('flipH').checked = pending.flipH; $('flipV').checked = pending.flipV;
    $('format').value = exportFormat; $('quality').value = exportQuality;
    $('quality').disabled = exportFormat === 'image/png';
    $('qv').textContent = exportFormat === 'image/png' ? 'Lossless' : exportQuality + '%';
  }

  ['w', 'h'].forEach(id => $(id).addEventListener('input', e => {
    if (!base) return;
    const value = Math.max(1, Math.min(16000, Math.round(+e.target.value) || 1));
    pending[id] = value;
    if ($('lock').checked) {
      const swap = isSwapped(pending.rotation);
      const ratio = swap ? base.height / base.width : base.width / base.height;
      if (id === 'w') { pending.h = Math.max(1, Math.round(value / ratio)); $('h').value = pending.h; }
      else { pending.w = Math.max(1, Math.round(value * ratio)); $('w').value = pending.w; }
    }
    crop = null; render();
  }));

  Object.entries(SLIDERS).forEach(([id, [out, unit]]) => $(id).addEventListener('input', () => {
    if (!base) return;
    pending.filters[id] = +$(id).value; $(out).textContent = pending.filters[id] + unit; render();
  }));
  if (!FILTERS_SUPPORTED) {
    Object.keys(SLIDERS).forEach(id => { $(id).disabled = true; });
    const note = document.querySelector('.filter-note');
    if (note) note.textContent = 'Filters are not supported by this browser version. Please update your browser or try Chrome, Edge or Firefox.';
  }

  $('rotation').addEventListener('change', () => {
    if (!base) return;
    const next = +$('rotation').value;
    // Keep width/height describing the output: swap them when the orientation changes.
    if (isSwapped(next) !== isSwapped(pending.rotation)) [pending.w, pending.h] = [pending.h, pending.w];
    pending.rotation = next; crop = null; $('w').value = pending.w; $('h').value = pending.h; render();
  });
  ['flipH', 'flipV'].forEach(id => $(id).addEventListener('change', () => { if (!base) return; pending[id] = $(id).checked; render(); }));

  // Format and quality are export settings – they never need "Apply".
  $('format').addEventListener('change', () => { exportFormat = $('format').value; syncControls(); scheduleEstimate(); });
  $('quality').addEventListener('input', () => { exportQuality = +$('quality').value; $('qv').textContent = exportQuality + '%'; scheduleEstimate(); });
  $('aspect').addEventListener('change', () => { crop = null; drawCropOverlay(); updateButtons(); scheduleEstimate(); });

  /* ---------- crop ---------- */
  function getCanvasPoint(e) {
    const r = canvas.getBoundingClientRect();
    return { x: Math.max(0, Math.min(canvas.width, (e.clientX - r.left) * canvas.width / r.width)), y: Math.max(0, Math.min(canvas.height, (e.clientY - r.top) * canvas.height / r.height)) };
  }
  function drawCropOverlay() {
    if (!validCrop() && !dragging) { cropOverlay.style.display = 'none'; return; }
    if (!crop) { cropOverlay.style.display = 'none'; return; }
    const cr = canvas.getBoundingClientRect(), pr = canvas.parentElement.getBoundingClientRect();
    const sx = cr.width / Math.max(canvas.width, 1), sy = cr.height / Math.max(canvas.height, 1);
    Object.assign(cropOverlay.style, { display: 'block', left: (cr.left - pr.left + crop.x * sx) + 'px', top: (cr.top - pr.top + crop.y * sy) + 'px', width: (crop.w * sx) + 'px', height: (crop.h * sy) + 'px' });
  }
  canvas.addEventListener('pointerdown', e => {
    if (!base) return;
    start = getCanvasPoint(e); crop = { x: start.x, y: start.y, w: 0, h: 0 }; dragging = true;
    canvas.setPointerCapture(e.pointerId);
    if (!document.querySelector('.accordion-item.open[data-section="Crop"]')) openSection('Crop');
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const p = getCanvasPoint(e), a = $('aspect').value;
    let w = Math.abs(p.x - start.x), h = Math.abs(p.y - start.y);
    if (a !== 'free') {
      const ratio = +a;
      if (w / Math.max(h, 1e-6) > ratio) h = w / ratio; else w = h * ratio;
      const maxW = p.x < start.x ? start.x : canvas.width - start.x, maxH = p.y < start.y ? start.y : canvas.height - start.y;
      if (w > maxW) { w = maxW; h = w / ratio; }
      if (h > maxH) { h = maxH; w = h * ratio; }
    }
    const x = p.x < start.x ? start.x - w : start.x, y = p.y < start.y ? start.y - h : start.y;
    crop = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
    drawCropOverlay();
  });
  const endDrag = () => { if (!dragging) return; dragging = false; if (!validCrop()) crop = null; drawCropOverlay(); updateButtons(); scheduleEstimate(); };
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  window.addEventListener('resize', drawCropOverlay);

  /* ---------- actions ---------- */
  function pushHistory() { history.push({ base, filters: { ...filters } }); if (history.length > MAX_HISTORY) history.shift(); }
  function commit() {
    if (!isDirty()) return;
    pushHistory();
    let g = transform(base, pending);
    if (validCrop()) g = cropCanvas(g, crop);
    base = g;
    filters = { ...pending.filters };
    crop = null; pending = freshPending(); syncControls(); render();
  }
  applyBtn.addEventListener('click', commit);
  if (undoBtn) undoBtn.addEventListener('click', undo);
  function undo() {
    const prev = history.pop(); if (!prev) return;
    base = prev.base; filters = prev.filters; crop = null; pending = freshPending(); syncControls(); render();
  }
  $('reset').addEventListener('click', () => {
    if (!original) return;
    pushHistory();
    base = original; filters = { ...FILTER_DEFAULTS }; crop = null; pending = freshPending(); syncControls(); render();
  });
  $('clear').addEventListener('click', () => {
    original = base = pending = crop = null; history = []; file.value = '';
    clearTimeout(estimateTimer); cancelAnimationFrame(frame); estimateId++;
    editor.hidden = true; drop.hidden = false; cropOverlay.style.display = 'none';
    canvas.style.position = 'absolute'; canvas.style.visibility = 'hidden';
    estimate.textContent = 'No image selected'; estimate.classList.add('warning'); updateButtons();
  });
  downloadBtn.addEventListener('click', async () => {
    if (!base) return;
    downloadBtn.disabled = true;
    try {
      const blob = await encode(buildOutput());
      if (!blob) throw new Error('encode failed');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `${baseName}-edited.${EXT[exportFormat]}`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      estimate.textContent = `Downloaded ${formatBytes(blob.size)} · ${a.download}`;
    } catch (e) {
      console.error(e); estimate.textContent = 'Export failed. The image may be too large for this browser.'; estimate.classList.add('warning');
    } finally { downloadBtn.disabled = false; }
  });
  document.addEventListener('keydown', e => {
    if (!base || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) return;
    e.preventDefault(); undo();
  });

  /* ---------- tool sections ---------- */
  function openSection(target) {
    document.querySelectorAll('.editor-feature[data-open-section]').forEach(tab => tab.classList.toggle('active', tab.dataset.openSection === target));
    document.querySelectorAll('.accordion-item').forEach(item => {
      const selected = item.dataset.section === target;
      item.classList.toggle('open', selected);
      item.querySelector('.accordion-trigger')?.setAttribute('aria-expanded', String(selected));
    });
  }
  document.querySelectorAll('.accordion-trigger').forEach(t => t.addEventListener('click', () => openSection(t.parentElement.dataset.section)));
  document.querySelectorAll('[data-open-section]').forEach(card => card.addEventListener('click', () => openSection(card.dataset.openSection)));
  // Deep links such as editor.html#crop open the matching tool.
  const fromHash = { resize: 'Resize', crop: 'Crop', filters: 'Filters', rotate: 'Rotate', compress: 'Compress' }[location.hash.slice(1).toLowerCase()];
  if (fromHash) openSection(fromHash);

  /* ---------- loading ---------- */
  function loadFile(f) {
    if (!f || !(f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name))) { alert('Please choose an image file (JPG, PNG, WEBP, GIF, BMP or AVIF).'); return; }
    baseName = (f.name || 'image').replace(/\.[^.]+$/, '') || 'image';
    const url = URL.createObjectURL(f), im = new Image();
    im.onload = () => {
      const c = makeCanvas(im.naturalWidth, im.naturalHeight);
      c.getContext('2d').drawImage(im, 0, 0);
      URL.revokeObjectURL(url);
      original = base = c; filters = { ...FILTER_DEFAULTS }; crop = null; history = [];
      exportFormat = EXT[f.type] ? f.type : 'image/png'; exportQuality = 82;
      pending = freshPending(); syncControls();
      editor.hidden = false; drop.hidden = true;
      canvas.style.position = 'relative'; canvas.style.visibility = 'visible';
      render();
      setTimeout(() => {
        if (!panel) return;
        const header = document.querySelector('header'), headerHeight = header ? header.getBoundingClientRect().height : 0;
        window.scrollTo({ top: Math.max(0, panel.getBoundingClientRect().top + window.scrollY - headerHeight - 12), behavior: 'smooth' });
      }, 180);
    };
    im.onerror = () => { URL.revokeObjectURL(url); alert('This image could not be opened. Try a JPG, PNG or WEBP file.'); };
    im.src = url;
  }
  choose.addEventListener('click', e => { e.stopPropagation(); file.click(); });
  drop.addEventListener('click', () => file.click());
  ['dragenter', 'dragover'].forEach(x => drop.addEventListener(x, e => { e.preventDefault(); drop.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(x => drop.addEventListener(x, e => { e.preventDefault(); drop.classList.remove('drag'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) loadFile(f); });
  file.addEventListener('change', e => { if (e.target.files[0]) loadFile(e.target.files[0]); });
  // Paste an image from the clipboard (Ctrl+V) to open it.
  document.addEventListener('paste', e => {
    const item = Array.from(e.clipboardData?.items || []).find(i => i.type.startsWith('image/'));
    if (item) { const f = item.getAsFile(); if (f) { e.preventDefault(); loadFile(new File([f], f.name || 'pasted-image.png', { type: f.type })); } }
  });

  updateButtons();
})();
