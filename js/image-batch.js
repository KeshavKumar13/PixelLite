/* PixelLite batch image tools. The page sets <div id="app" data-tool="compress|resize|convert|rotate|watermark|upscale">.
   Every image is processed locally on a canvas; results can be downloaded one by one or as a ZIP. */
(function () {
  const { $, $$ } = PL;
  const app = $('#app'); if (!app) return;
  const TOOL = app.dataset.tool;
  const drop = $('#drop'), input = $('#file-input'), work = $('#work'), grid = $('#files'), runBtn = $('#run');
  const status = $('#status'), prog = $('#progress'), resultHead = $('#result-head'), optsForm = $('#opts');
  let items = [], processed = false, busy = false;

  /* ---------- options ---------- */
  function opts() {
    const o = {};
    $$('[data-opt]', optsForm).forEach(el => {
      const k = el.dataset.opt;
      if (el.classList.contains('seg')) o[k] = el.dataset.value;
      else if (el.type === 'checkbox') o[k] = el.checked;
      else if (el.type === 'range' || el.type === 'number') o[k] = el.value === '' ? null : +el.value;
      else if (el.type === 'file') o[k] = el._img || null;
      else o[k] = el.value;
    });
    if (posPicker) o.pos = posPicker.value;
    return o;
  }
  const segs = $$('.seg', optsForm).map(el => PL.seg(el, () => { syncVisibility(); invalidate(); }));
  const posEl = $('#pos', optsForm);
  const posPicker = posEl ? PL.posGrid(posEl, posEl.dataset.initial || 'mc', invalidate) : null;
  $$('input,select,textarea', optsForm).forEach(el => el.addEventListener(el.type === 'range' ? 'input' : 'change', () => { syncVisibility(); invalidate(); }));
  $$('input[type=range]', optsForm).forEach(el => {
    const out = $(`[data-for="${el.id}"]`, optsForm), unit = el.dataset.unit || '';
    const sync = () => { if (out) out.textContent = el.value + unit; };
    el.addEventListener('input', sync); sync();
  });
  // logo picker for the watermark tool
  $$('input[type=file][data-opt]', optsForm).forEach(el => el.addEventListener('change', async () => {
    const f = el.files[0]; if (!f) return;
    try { el._img = await PL.loadImage(f); const n = $(`[data-for="${el.id}"]`, optsForm); if (n) n.textContent = f.name; invalidate(); } catch (e) { PL.toast(e.message); }
  }));
  function syncVisibility() {
    const o = opts();
    $$('[data-show]', optsForm).forEach(el => {
      const [k, v] = el.dataset.show.split('='); el.hidden = !v.split('|').includes(String(o[k]));
    });
  }
  // Format pages preselect the output (e.g. PNG to JPG).
  const preset = app.dataset.format;
  if (preset) { const s = $('[data-opt="format"]', optsForm); if (s) s.value = preset; }
  if (!PL.webpSupported) $$('option[value="image/webp"]', optsForm).forEach(op => { op.disabled = true; op.textContent += ' (not supported in this browser)'; });
  syncVisibility();

  /* ---------- files ---------- */
  PL.bindDrop(drop, input, addFiles);
  $('#add-more') && $('#add-more').addEventListener('click', () => input.click());
  $('#clear-all') && $('#clear-all').addEventListener('click', () => { items.forEach(revoke); items = []; render(); });
  async function addFiles(files) {
    const imgs = files.filter(PL.isImage);
    if (!imgs.length) { PL.toast('Please choose image files (JPG, PNG, WEBP, GIF, BMP or AVIF).'); return; }
    if (imgs.length < files.length) PL.toast(`${files.length - imgs.length} file(s) skipped because they are not images.`);
    for (const f of imgs) {
      try { const img = await PL.loadImage(f); items.push({ id: Math.random().toString(36).slice(2), file: f, img, out: null }); }
      catch (e) { PL.toast(e.message); }
    }
    invalidate(); render();
    if (items.length) work.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function revoke(it) { if (it.img && it.img._url) URL.revokeObjectURL(it.img._url); if (it.outUrl) URL.revokeObjectURL(it.outUrl); }
  function invalidate() {
    if (!processed) return;
    processed = false; items.forEach(it => { if (it.outUrl) URL.revokeObjectURL(it.outUrl); it.out = it.outUrl = null; });
    resultHead.hidden = true; render(); PL.setStatus(status, 'Options changed. Press the button again to apply them.');
  }
  function render() {
    drop.hidden = items.length > 0; work.hidden = !items.length;
    $('#count').textContent = `${items.length} image${items.length === 1 ? '' : 's'}`;
    grid.innerHTML = '';
    items.forEach((it, i) => {
      const card = document.createElement('div'); card.className = 'file-card';
      const src = it.outUrl || it.img._url;
      const w = it.out ? it.out.w : it.img.naturalWidth, h = it.out ? it.out.h : it.img.naturalHeight;
      let meta = `${w}×${h} · ${PL.fmtBytes(it.out ? it.out.blob.size : it.file.size)}`;
      if (it.out) {
        const d = Math.round(100 * (it.out.blob.size - it.file.size) / it.file.size);
        meta += d === 0 ? '' : ` <b class="${d > 0 ? 'up' : ''}">${d > 0 ? '+' : ''}${d}%</b>`;
      }
      card.innerHTML = `<div class="thumb"><img alt="" loading="lazy" src="${src}"></div><div class="name" title="${PL.esc(it.out ? it.out.name : it.file.name)}">${PL.esc(it.out ? it.out.name : it.file.name)}</div><div class="meta">${meta}</div>` +
        `<div class="card-actions">${i > 0 ? '<button type="button" class="icon-btn" data-a="left" aria-label="Move left">←</button>' : ''}<button type="button" class="icon-btn danger" data-a="remove" aria-label="Remove">✕</button></div>` +
        (it.out ? `<button type="button" class="btn btn-sm" data-a="dl">Download</button>` : '');
      if (it.out && it.out.note) card.title = it.out.note;
      card.addEventListener('click', e => {
        const a = e.target.dataset.a; if (!a) return;
        if (a === 'remove') { revoke(it); items.splice(i, 1); render(); }
        if (a === 'left') { [items[i - 1], items[i]] = [items[i], items[i - 1]]; render(); }
        if (a === 'dl') PL.download(it.out.blob, it.out.name);
      });
      grid.appendChild(card);
    });
    runBtn.disabled = !items.length || busy;
  }

  /* ---------- processing ---------- */
  const fitCanvas = (img, w, h) => { const c = PL.makeCanvas(w, h), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); return c; };
  /* Resizes in halving steps for better quality on big reductions. */
  function scaleTo(src, w, h) {
    let cur = src, cw = src.naturalWidth || src.width, ch = src.naturalHeight || src.height;
    while (cw / 2 > w && ch / 2 > h) { cw = Math.round(cw / 2); ch = Math.round(ch / 2); cur = fitCanvas(cur, cw, ch); }
    return fitCanvas(cur, w, h);
  }
  function hasAlpha(img) {
    const s = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight)), c = fitCanvas(img, Math.max(1, img.naturalWidth * s), Math.max(1, img.naturalHeight * s));
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
    return false;
  }
  const srcType = f => PL.EXT[f.type] ? f.type : (/\.jpe?g$/i.test(f.name) ? 'image/jpeg' : /\.webp$/i.test(f.name) ? 'image/webp' : 'image/png');
  const outType = (o, f) => o.format && o.format !== 'keep' ? o.format : srcType(f);
  function sharpen(c, amount) {
    if (!amount) return c;
    const x = c.getContext('2d'), w = c.width, h = c.height, src = x.getImageData(0, 0, w, h), s = src.data, out = x.createImageData(w, h), d = out.data, k = amount / 100;
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
      const i = (y * w + xx) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const up = y > 0 ? s[i - w * 4 + ch] : s[i + ch], dn = y < h - 1 ? s[i + w * 4 + ch] : s[i + ch], lf = xx > 0 ? s[i - 4 + ch] : s[i + ch], rt = xx < w - 1 ? s[i + 4 + ch] : s[i + ch];
        d[i + ch] = s[i + ch] + k * (4 * s[i + ch] - up - dn - lf - rt);
      }
      d[i + 3] = s[i + 3];
    }
    x.putImageData(out, 0, 0); return c;
  }
  function drawWatermark(c, o) {
    const x = c.getContext('2d'), W = c.width, H = c.height;
    let mark;
    if (o.wtype === 'image') {
      if (!o.logo) throw new Error('Choose a logo image for the watermark.');
      const w = Math.max(8, W * o.size / 100), h = w * o.logo.naturalHeight / o.logo.naturalWidth;
      mark = fitCanvas(o.logo, w, h);
    } else {
      if (!(o.text || '').trim()) throw new Error('Type the watermark text.');
      mark = PL.textCanvas(o.text, { size: Math.max(8, Math.round(W * o.size / 100 / Math.max(4, o.text.length) * 1.6)), color: o.color, weight: o.bold ? 800 : 500, pad: 0.1 });
    }
    x.save(); x.globalAlpha = o.opacity / 100;
    const ang = (o.angle || 0) * Math.PI / 180, m = Math.round(Math.min(W, H) * 0.03);
    const stampAt = (cx, cy) => { x.save(); x.translate(cx, cy); x.rotate(-ang); x.drawImage(mark, -mark.width / 2, -mark.height / 2); x.restore(); };
    if (o.tile) {
      const sx = mark.width * 1.6 + W * 0.05, sy = mark.height * 2.4 + H * 0.05;
      for (let yy = -sy; yy < H + sy; yy += sy) for (let xx = -sx + ((yy / sy) % 2 ? sx / 2 : 0); xx < W + sx; xx += sx) stampAt(xx, yy);
    } else {
      const bw = Math.abs(mark.width * Math.cos(ang)) + Math.abs(mark.height * Math.sin(ang)), bh = Math.abs(mark.width * Math.sin(ang)) + Math.abs(mark.height * Math.cos(ang));
      const p = PL.place(o.pos, W, H, bw, bh, m); stampAt(p.x + bw / 2, p.y + bh / 2);
    }
    x.restore();
  }
  const PROC = {
    async compress(it, o) {
      const f = it.file, img = it.img;
      let type = o.format;
      if (type === 'auto') type = srcType(f) === 'image/png' ? (hasAlpha(img) ? (PL.webpSupported ? 'image/webp' : 'image/png') : 'image/jpeg') : srcType(f);
      let w = img.naturalWidth, h = img.naturalHeight;
      if (+o.maxw && w > +o.maxw) { h = Math.round(h * +o.maxw / w); w = +o.maxw; }
      const blob = await PL.encode(scaleTo(img, w, h), type, o.quality / 100);
      if (blob.size >= f.size && type === srcType(f) && w === img.naturalWidth) return { blob: f, type, w, h, note: 'Already optimised: original kept' };
      return { blob, type, w, h };
    },
    async resize(it, o) {
      const img = it.img, W0 = img.naturalWidth, H0 = img.naturalHeight; let w, h;
      if (o.mode === 'pct') { w = W0 * o.pct / 100; h = H0 * o.pct / 100; }
      else {
        const tw = o.w || 0, th = o.h || 0;
        if (!tw && !th) throw new Error('Enter a width or a height.');
        if (o.keep) { const s = tw && th ? Math.min(tw / W0, th / H0) : tw ? tw / W0 : th / H0; w = W0 * s; h = H0 * s; }
        else { w = tw || W0; h = th || H0; }
      }
      if (o.noup && (w > W0 || h > H0)) { const s = Math.min(W0 / w, H0 / h); w *= s; h *= s; }
      w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
      if (w * h > 60e6) throw new Error('The result would be too large for the browser (over 60 megapixels).');
      const type = outType(o, it.file);
      return { blob: await PL.encode(scaleTo(img, w, h), type, 0.92), type, w, h };
    },
    async convert(it, o) {
      const c = PL.imageToCanvas(it.img), type = o.format;
      return { blob: await PL.encode(c, type, o.quality / 100, o.bg || '#ffffff'), type, w: c.width, h: c.height };
    },
    async rotate(it, o) {
      const img = it.img, W = img.naturalWidth, H = img.naturalHeight;
      if ((o.only === 'landscape' && W <= H) || (o.only === 'portrait' && H <= W)) return { blob: it.file, type: srcType(it.file), w: W, h: H, note: 'Skipped by filter' };
      const a = +o.angle || 0, swap = a === 90 || a === 270, c = PL.makeCanvas(swap ? H : W, swap ? W : H), x = c.getContext('2d');
      x.translate(c.width / 2, c.height / 2); x.rotate(a * Math.PI / 180); x.scale(o.flipH ? -1 : 1, o.flipV ? -1 : 1); x.drawImage(img, -W / 2, -H / 2);
      const type = outType(o, it.file);
      return { blob: await PL.encode(c, type, 0.92), type, w: c.width, h: c.height };
    },
    async watermark(it, o) {
      const c = PL.imageToCanvas(it.img); drawWatermark(c, o);
      const type = outType(o, it.file);
      return { blob: await PL.encode(c, type, 0.92), type, w: c.width, h: c.height };
    },
    async upscale(it, o) {
      const img = it.img, f = +o.factor || 2;
      let w = img.naturalWidth * f, h = img.naturalHeight * f;
      const cap = Math.min(1, 12000 / Math.max(w, h), Math.sqrt(50e6 / (w * h)));
      w = Math.round(w * cap); h = Math.round(h * cap);
      let c = PL.makeCanvas(w, h), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
      if (o.sharpen && w * h <= 30e6) c = sharpen(c, o.sharpen);
      const type = outType(o, it.file);
      return { blob: await PL.encode(c, type, 0.95), type, w, h, note: cap < 1 ? 'Limited to the largest size this browser can handle' : '' };
    }
  };
  const SUFFIX = { compress: '-compressed', resize: '-resized', convert: '', rotate: '-rotated', watermark: '-watermarked', upscale: '-upscaled' };

  runBtn.addEventListener('click', async () => {
    if (busy || !items.length) return;
    busy = true; runBtn.disabled = true; const o = opts(); let failed = 0, before = 0, after = 0;
    try {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        PL.setStatus(status, `Processing ${i + 1} of ${items.length}…`); PL.progress(prog, i / items.length); await PL.nextFrame();
        try {
          const r = await PROC[TOOL](it, o);
          const ext = PL.EXT[r.type] || 'png';
          r.name = PL.baseName(it.file.name, 'image') + (SUFFIX[TOOL] || '') + (TOOL === 'upscale' ? '' : '') + '.' + ext;
          if (r.blob === it.file) r.name = it.file.name;
          if (it.outUrl) URL.revokeObjectURL(it.outUrl);
          it.out = r; it.outUrl = URL.createObjectURL(r.blob); before += it.file.size; after += r.blob.size;
        } catch (e) { failed++; console.error(e); PL.toast(e.message); if (/Enter|Type|Choose/.test(e.message)) break; }
      }
      processed = items.some(i => i.out);
      PL.progress(prog, null); render();
      if (processed) {
        const n = items.filter(i => i.out).length, saved = before - after;
        $('#result-title').textContent = `${n} image${n === 1 ? '' : 's'} ready`;
        $('#result-sub').textContent = TOOL === 'compress' ? (saved > 0 ? `Saved ${PL.fmtBytes(saved)} (${Math.round(100 * saved / before)}% smaller) · ${PL.fmtBytes(before)} → ${PL.fmtBytes(after)}` : 'These images are already well optimised.') : `Total size ${PL.fmtBytes(after)}${failed ? ` · ${failed} failed` : ''}`;
        $('#dl-all').textContent = n > 1 ? 'Download all (ZIP)' : 'Download image';
        resultHead.hidden = false; PL.setStatus(status, failed ? `${failed} image(s) could not be processed.` : 'Done. Change the options and run again any time.', failed ? 'error' : 'ok');
        resultHead.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else PL.setStatus(status, 'Nothing was processed.', 'error');
    } finally { busy = false; render(); }
  });
  $('#dl-all').addEventListener('click', () => PL.downloadAll(items.filter(i => i.out).map(i => ({ blob: i.out.blob, name: i.out.name })), `pixellite-${TOOL}.zip`));
  render();
})();
