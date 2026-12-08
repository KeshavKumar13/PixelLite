/* PixelLite single-image tools: crop, blur, meme. The page sets <div id="app" data-tool="crop|blur|meme">. */
(function () {
  const { $, $$ } = PL;
  const app = $('#app'); if (!app) return;
  const TOOL = app.dataset.tool;
  const drop = $('#drop'), input = $('#file-input'), work = $('#work'), status = $('#status');
  let file = null, img = null, stage = null, view = null;

  PL.bindDrop(drop, input, files => { const f = files.find(PL.isImage); if (f) open(f); else PL.toast('Please choose an image file.'); });
  $('#change') && $('#change').addEventListener('click', () => input.click());

  async function open(f) {
    try { img = await PL.loadImage(f); } catch (e) { PL.toast(e.message); return; }
    file = f; drop.hidden = true; work.hidden = false;
    view = PL.imageToCanvas(img);
    INIT[TOOL]();
    PL.setStatus(status, `${f.name} · ${img.naturalWidth}×${img.naturalHeight} · ${PL.fmtBytes(f.size)}`);
    work.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const fmtSel = () => $('#format');
  function outType() { const v = fmtSel() ? fmtSel().value : 'keep'; return v === 'keep' ? (PL.EXT[file.type] ? file.type : 'image/png') : v; }
  async function save(canvas, suffix) {
    const type = outType(), blob = await PL.encode(canvas, type, 0.92);
    const name = `${PL.baseName(file.name, 'image')}${suffix}.${PL.EXT[type]}`;
    PL.download(blob, name); PL.setStatus(status, `Saved ${name} · ${canvas.width}×${canvas.height} · ${PL.fmtBytes(blob.size)}`, 'ok');
  }

  const INIT = {
    /* ---------- Crop ---------- */
    crop() {
      const num = id => $('#' + id);
      stage = PL.Stage($('#stage'), { cls: 'crop', multi: false, draw: true, onChange: () => syncInputs() });
      stage.setCanvas(view);
      const reset = () => { const W = view.width, H = view.height; stage.add({ x: W * 0.1, y: H * 0.1, w: W * 0.8, h: H * 0.8 }); applyAspect(); };
      const ratioSeg = PL.seg($('#ratio'), applyAspect);
      function applyAspect() {
        const v = ratioSeg.value, a = v === 'free' ? null : v === 'orig' ? view.width / view.height : v.split(':').reduce((p, q) => +p / +q);
        stage.setAspect(a);
        if (!stage.rects.length) reset();
      }
      function syncInputs() {
        const r = stage.rects[0]; if (!r) return;
        ['x', 'y', 'w', 'h'].forEach(k => { const el = num('c' + k); if (document.activeElement !== el) el.value = Math.round(r[k]); });
      }
      ['x', 'y', 'w', 'h'].forEach(k => num('c' + k).addEventListener('input', () => {
        const r = stage.rects[0]; if (!r) return; const v = +num('c' + k).value; if (!(v >= 0)) return;
        const a = r.w / r.h; r[k] = v;
        if (ratioSeg.value !== 'free') { if (k === 'w') r.h = v / a; if (k === 'h') r.w = v * a; }
        stage.update(r);
      }));
      reset();
      $('#run').onclick = async () => {
        const r = stage.rects[0]; if (!r) { PL.toast('Drag on the image to choose the area to keep.'); return; }
        const c = PL.makeCanvas(r.w, r.h); c.getContext('2d').drawImage(view, Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h), 0, 0, c.width, c.height);
        await save(c, '-cropped');
      };
      $('#reset').onclick = () => { ratioSeg.set('free'); stage.clear(); reset(); };
    },

    /* ---------- Blur / pixelate ---------- */
    blur() {
      const display = PL.makeCanvas(view.width, view.height);
      stage = PL.Stage($('#stage'), { cls: 'box', multi: true, draw: true, onChange: () => schedule() });
      stage.setCanvas(display);
      const modeSeg = PL.seg($('#bmode'), () => schedule()), strength = $('#strength');
      strength.addEventListener('input', () => { $('[data-for="strength"]').textContent = strength.value; schedule(); });
      let t = 0; function schedule() { cancelAnimationFrame(t); t = requestAnimationFrame(() => paint(display.getContext('2d'))); }
      function apply(ctx, W) {
        const s = +strength.value, rects = stage.rects;
        rects.forEach(r => {
          const x = Math.round(r.x), y = Math.round(r.y), w = Math.round(r.w), h = Math.round(r.h);
          if (modeSeg.value === 'pixelate') {
            const block = Math.max(2, Math.round(Math.max(W, 400) * s / 1500)), tw = Math.max(1, Math.round(w / block)), th = Math.max(1, Math.round(h / block));
            const tmp = PL.makeCanvas(tw, th), tx = tmp.getContext('2d'); tx.drawImage(view, x, y, w, h, 0, 0, tw, th);
            ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(tmp, 0, 0, tw, th, x, y, w, h); ctx.restore();
          } else if (modeSeg.value === 'black') {
            ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h);
          } else {
            const rad = Math.max(2, Math.round(Math.max(W, 400) * s / 2500)), pad = rad * 3;
            ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.filter = `blur(${rad}px)`;
            ctx.drawImage(view, x - pad, y - pad, w + pad * 2, h + pad * 2, x - pad, y - pad, w + pad * 2, h + pad * 2); ctx.restore();
          }
        });
      }
      function paint(ctx) { ctx.clearRect(0, 0, display.width, display.height); ctx.drawImage(view, 0, 0); apply(ctx, view.width); }
      schedule();
      $('#run').onclick = async () => {
        if (!stage.rects.length) { PL.toast('Drag on the image to mark the areas to hide.'); return; }
        const out = PL.makeCanvas(view.width, view.height); paint(out.getContext('2d')); await save(out, '-blurred');
      };
      $('#reset').onclick = () => stage.clear();
    },

    /* ---------- Meme ---------- */
    meme() {
      const canvas = PL.makeCanvas(view.width, view.height); $('#stage').innerHTML = ''; const holder = document.createElement('div'); holder.className = 'stage'; holder.appendChild(canvas); $('#stage').appendChild(holder);
      const fields = ['top', 'bottom', 'msize', 'fill', 'outline', 'caps'].map(id => $('#' + id));
      fields.forEach(f => f.addEventListener('input', draw));
      function wrap(ctx, text, maxW) {
        const words = text.split(/\s+/), lines = []; let line = '';
        words.forEach(w => { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
        if (line) lines.push(line); return lines;
      }
      function draw() {
        const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
        ctx.drawImage(view, 0, 0);
        const size = Math.round(Math.min(W, H) * $('#msize').value / 100), caps = $('#caps').checked;
        ctx.font = `900 ${size}px Impact,"Anton","Arial Black","Helvetica Neue",Arial,sans-serif`;
        ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.fillStyle = $('#fill').value; ctx.strokeStyle = $('#outline').value; ctx.lineWidth = Math.max(2, size / 8);
        const block = (text, top) => {
          if (!text.trim()) return; const lines = wrap(ctx, caps ? text.toUpperCase() : text, W * 0.92), lh = size * 1.08;
          lines.forEach((l, i) => {
            const y = top ? size * 0.12 + lh * i : H - size * 0.18 - lh * (lines.length - 1 - i);
            ctx.textBaseline = top ? 'top' : 'bottom'; ctx.strokeText(l, W / 2, y); ctx.fillText(l, W / 2, y);
          });
        };
        block($('#top').value, true); block($('#bottom').value, false);
      }
      draw();
      $('#run').onclick = () => save(canvas, '-meme');
      $('#reset').onclick = () => { $('#top').value = ''; $('#bottom').value = ''; draw(); };
    }
  };
})();
