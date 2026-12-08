/* PixelLite core helpers shared by every tool. Exposes window.PL. */
(function () {
  const PL = window.PL = window.PL || {};
  PL.$ = (s, r = document) => r.querySelector(s);
  PL.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  PL.fmtBytes = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB';
  PL.baseName = (name, fb = 'file') => (name || '').replace(/\.[^.]+$/, '') || fb;
  PL.esc = s => String(s).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
  PL.EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  PL.isImage = f => !!f && (/^image\//i.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif|ico)$/i.test(f.name || '')) && !/svg/i.test(f.type);
  PL.isPdf = f => !!f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''));
  PL.sleep = ms => new Promise(r => setTimeout(r, ms));
  PL.nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

  PL.download = function (blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
  };
  /* Downloads one file directly, or several as a ZIP. */
  PL.downloadAll = async function (files, zipName) {
    if (!files.length) return;
    if (files.length === 1) return PL.download(files[0].blob, files[0].name);
    if (!window.JSZip) { PL.toast('ZIP is unavailable, downloading files one by one'); for (const f of files) { PL.download(f.blob, f.name); await PL.sleep(400); } return; }
    const zip = new JSZip(), used = new Set();
    files.forEach(f => {
      let n = f.name, i = 2; while (used.has(n)) n = f.name.replace(/(\.[^.]+)?$/, `-${i++}$1`); used.add(n);
      zip.file(n, f.blob);
    });
    PL.download(await zip.generateAsync({ type: 'blob', compression: 'STORE' }), zipName);
  };
  PL.canvasToBlob = (c, type = 'image/png', q) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Could not encode the image (it may be too large).')), type, q));
  PL.makeCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  PL.loadImage = file => new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => res(Object.assign(im, { _url: url }));
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error(`"${file.name}" could not be opened as an image.`)); };
    im.src = url;
  });
  PL.imageToCanvas = (img, bg) => {
    const c = PL.makeCanvas(img.naturalWidth || img.width, img.naturalHeight || img.height), x = c.getContext('2d');
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
    x.drawImage(img, 0, 0, c.width, c.height); return c;
  };
  /* Flattens transparency for JPG output and encodes. */
  PL.encode = async (canvas, type, quality, bg = '#ffffff') => {
    let c = canvas;
    if (type === 'image/jpeg') { c = PL.makeCanvas(canvas.width, canvas.height); const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.drawImage(canvas, 0, 0); }
    return PL.canvasToBlob(c, type, type === 'image/png' ? undefined : quality);
  };
  PL.webpSupported = (() => { const c = document.createElement('canvas'); c.width = c.height = 1; return c.toDataURL('image/webp').startsWith('data:image/webp'); })();

  PL.setStatus = (el, text, kind = '') => { if (!el) return; el.textContent = text || ''; el.className = el.className.replace(/\b(ok|error)\b/g, '').trim() + (kind ? ' ' + kind : ''); };
  PL.progress = (el, frac) => { if (el) { el.hidden = frac == null; const i = el.querySelector('i'); if (i) i.style.width = Math.round((frac || 0) * 100) + '%'; } };
  let toastTimer;
  PL.toast = msg => {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  };

  /* Click / keyboard / drag-and-drop / paste binding for a drop zone. */
  PL.bindDrop = function (zone, input, onFiles, { paste = true, pageDrop = true } = {}) {
    if (!zone.hasAttribute('tabindex')) zone.setAttribute('tabindex', '0');
    zone.setAttribute('role', 'button');
    zone.addEventListener('click', e => { if (e.target !== input) input.click(); });
    zone.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
    ['dragenter', 'dragover'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.remove('drag'); }));
    zone.addEventListener('drop', e => onFiles(Array.from(e.dataTransfer.files || [])));
    input.addEventListener('change', () => { const f = Array.from(input.files || []); input.value = ''; if (f.length) onFiles(f); });
    if (paste) document.addEventListener('paste', e => {
      if (/INPUT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName)) return;
      const files = Array.from(e.clipboardData && e.clipboardData.files || []);
      if (files.length) { e.preventDefault(); onFiles(files.map((f, i) => new File([f], f.name && f.name !== 'image.png' ? f.name : `pasted-${Date.now()}-${i}.png`, { type: f.type }))); }
    });
    // Page-wide drop: dropping anywhere on the page counts.
    if (pageDrop) document.addEventListener('dragover', e => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault(); });
    if (pageDrop) document.addEventListener('drop', e => { if (!zone.contains(e.target) && e.dataTransfer && e.dataTransfer.files.length && !e.defaultPrevented) { e.preventDefault(); onFiles(Array.from(e.dataTransfer.files)); } });
  };

  /* Segmented control: <div class="seg" data-name="x"><button data-value="a">…</button></div> */
  PL.seg = function (el, onChange) {
    const btns = PL.$$('button', el);
    btns.forEach(b => { b.type = 'button'; b.addEventListener('click', () => { btns.forEach(x => x.classList.toggle('active', x === b)); el.dataset.value = b.dataset.value; onChange && onChange(b.dataset.value); }); });
    const act = btns.find(b => b.classList.contains('active')) || btns[0];
    if (act) { act.classList.add('active'); el.dataset.value = act.dataset.value; }
    return { get value() { return el.dataset.value; }, set(v) { const b = btns.find(x => x.dataset.value === v); if (b) b.click(); } };
  };
  /* 3×3 position picker: values tl tc tr ml mc mr bl bc br */
  PL.posGrid = function (el, initial = 'mc', onChange) {
    const vals = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'];
    const names = { tl: 'Top left', tc: 'Top centre', tr: 'Top right', ml: 'Middle left', mc: 'Centre', mr: 'Middle right', bl: 'Bottom left', bc: 'Bottom centre', br: 'Bottom right' };
    el.classList.add('pos-grid'); el.setAttribute('role', 'radiogroup');
    el.innerHTML = vals.map(v => `<button type="button" data-v="${v}" aria-label="${names[v]}" title="${names[v]}"></button>`).join('');
    const api = { value: initial };
    const set = v => { api.value = v; PL.$$('button', el).forEach(b => { b.classList.toggle('active', b.dataset.v === v); b.setAttribute('aria-checked', String(b.dataset.v === v)); }); };
    PL.$$('button', el).forEach(b => b.addEventListener('click', () => { set(b.dataset.v); onChange && onChange(b.dataset.v); }));
    set(initial); api.set = set; return api;
  };
  /* Top-left based placement of a w×h box inside W×H for a position code. */
  PL.place = (pos, W, H, w, h, m) => {
    const x = pos[1] === 'l' ? m : pos[1] === 'r' ? W - w - m : (W - w) / 2;
    const y = pos[0] === 't' ? m : pos[0] === 'b' ? H - h - m : (H - h) / 2;
    return { x, y };
  };
  /* Renders text (any language / emoji) to a canvas. */
  PL.textCanvas = function (text, { size = 48, color = '#000', weight = 700, family = 'system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Noto Sans Devanagari",Arial,sans-serif', italic = false, stroke = null, strokeWidth = 0, pad = 0.15 } = {}) {
    const font = `${italic ? 'italic ' : ''}${weight} ${size}px ${family}`;
    const lines = String(text).split('\n');
    const m = document.createElement('canvas').getContext('2d'); m.font = font;
    const w = Math.max(...lines.map(l => m.measureText(l).width)) + size * pad * 2 + strokeWidth * 2;
    const lh = size * 1.25, c = PL.makeCanvas(Math.ceil(w), Math.ceil(lh * lines.length + size * pad));
    const x = c.getContext('2d'); x.font = font; x.textBaseline = 'middle'; x.fillStyle = color;
    lines.forEach((l, i) => {
      const y = size * pad / 2 + lh * i + lh / 2, tx = size * pad + strokeWidth;
      if (stroke && strokeWidth) { x.lineJoin = 'round'; x.strokeStyle = stroke; x.lineWidth = strokeWidth * 2; x.strokeText(l, tx, y); }
      x.fillText(l, tx, y);
    });
    return c;
  };
  /* Parses "1-3, 5, 8-" into 0-based page indexes (in order, unique). */
  PL.parsePages = function (str, n) {
    const out = [], seen = new Set();
    String(str || '').split(/[,;\s]+/).filter(Boolean).forEach(part => {
      const m = part.match(/^(\d*)\s*-\s*(\d*)$/);
      let a, b;
      if (m) { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : n; } else if (/^\d+$/.test(part)) { a = b = +part; } else throw new Error(`"${part}" is not a valid page or range.`);
      if (a < 1 || b < 1 || a > n || b > n) throw new Error(`Page ${Math.max(a, b)} does not exist (the PDF has ${n} pages).`);
      const step = a <= b ? 1 : -1;
      for (let i = a; step > 0 ? i <= b : i >= b; i += step) if (!seen.has(i - 1)) { seen.add(i - 1); out.push(i - 1); }
    });
    return out;
  };
  /* Splits "1-3, 4-6, 7" into groups of 0-based indexes (one group per range). */
  PL.parseGroups = (str, n) => String(str || '').split(/[,;]+/).map(s => s.trim()).filter(Boolean).map(s => PL.parsePages(s, n));
  PL.pagesToString = idx => {
    const s = [...idx].sort((a, b) => a - b).map(i => i + 1), out = [];
    for (let i = 0; i < s.length; i++) { let j = i; while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++; out.push(j > i ? `${s[i]}-${s[j]}` : `${s[i]}`); i = j; }
    return out.join(', ');
  };
  /* Reads the EXIF orientation of JPEG bytes (1 = upright). */
  PL.jpegOrientation = function (bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return 1;
    let off = 2;
    while (off + 4 < v.byteLength) {
      const marker = v.getUint16(off), len = v.getUint16(off + 2);
      if (marker === 0xFFE1 && off + 10 < v.byteLength && v.getUint32(off + 4) === 0x45786966) {
        const t = off + 10, le = v.getUint16(t) === 0x4949, ifd = t + v.getUint32(t + 4, le), n = v.getUint16(ifd, le);
        for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; if (e + 10 > v.byteLength) break; if (v.getUint16(e, le) === 0x0112) return v.getUint16(e + 8, le); }
        return 1;
      }
      if ((marker & 0xFF00) !== 0xFF00) break;
      off += 2 + len;
    }
    return 1;
  };
})();
