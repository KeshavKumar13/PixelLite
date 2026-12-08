/* PixelLite PDF tools. The page sets <div id="app" data-tool="..."> and this file wires up that tool.
   Everything runs in the browser with pdf-lib (writing) and PDF.js (reading / rendering). */
(function () {
  const { $, $$ } = PL, P = PL.pdf;
  const app = $('#app'); if (!app) return;
  const TOOL = app.dataset.tool;
  const drop = $('#drop'), input = $('#file-input'), work = $('#work'), runBtn = $('#run');
  const status = $('#status'), prog = $('#progress'), result = $('#result');
  const { PDFDocument } = PDFLib;
  let lastFiles = [], busy = false;

  const setStatus = (t, k) => PL.setStatus(status, t, k);
  const showWork = () => { drop.hidden = true; work.hidden = false; result.hidden = true; work.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const segs = {}; $$('.seg[data-opt]').forEach(el => { segs[el.dataset.opt] = PL.seg(el, () => syncShow()); });
  function opt(name) {
    if (segs[name]) return segs[name].value;
    const el = $(`[data-opt="${name}"]`); if (!el) return undefined;
    if (el.type === 'checkbox') return el.checked;
    if (el.type === 'range' || el.type === 'number') return el.value === '' ? null : +el.value;
    return el.value;
  }
  function syncShow() { $$('[data-show]').forEach(el => { const [k, v] = el.dataset.show.split('='); el.hidden = !v.split('|').includes(String(opt(k))); }); }
  $$('input[type=range][data-opt]').forEach(el => { const out = $(`[data-for="${el.id}"]`), u = el.dataset.unit || ''; const s = () => { if (out) out.textContent = el.value + u; }; el.addEventListener('input', s); s(); });
  $$('[data-opt]').forEach(el => el.addEventListener('change', syncShow));
  syncShow();

  async function guard(fn) {
    if (busy) return; busy = true; if (runBtn) runBtn.disabled = true;
    try { await fn(); }
    catch (e) { if (!e.user) console.error(e); setStatus(e.message || 'Something went wrong.', 'error'); PL.progress(prog, null); }
    finally { busy = false; if (runBtn) runBtn.disabled = false; }
  }
  /* Shows the result panel and starts the download. */
  async function finish(files, title, sub, zipName) {
    lastFiles = files; PL.progress(prog, null);
    await PL.downloadAll(files, zipName || `pixellite-${TOOL}.zip`);
    $('#result-title').textContent = title; $('#result-sub').textContent = sub || '';
    result.hidden = false; setStatus('Done. Your download has started.', 'ok');
    result.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  $('#dl-again') && $('#dl-again').addEventListener('click', () => PL.downloadAll(lastFiles, `pixellite-${TOOL}.zip`));
  $('#restart') && $('#restart').addEventListener('click', () => location.reload());
  const pdfBlobFile = async (doc, name) => ({ blob: await P.save(doc), name });
  const pageRangeOpt = (n) => { const v = (opt('pages') || '').trim(); return v ? PL.parsePages(v, n) : [...Array(n).keys()]; };

  /* Single-PDF loader used by most tools. */
  let src = null;
  async function loadOne(files, after) {
    const f = files.find(PL.isPdf); if (!f) { PL.toast('Please choose a PDF file.'); return; }
    setStatus('Opening PDF…');
    try { if (src) P.close(src); src = await P.load(f); }
    catch (e) { PL.toast(e.message); setStatus(e.message, 'error'); return; }
    showWork(); const fi = $('#file-info'); if (fi) fi.textContent = `${f.name} · ${src.count} page${src.count === 1 ? '' : 's'} · ${PL.fmtBytes(f.size)}`;
    setStatus(''); await after(src);
  }
  const bind = (cb, o) => PL.bindDrop(drop, input, cb, o);
  const addMore = cb => { const b = $('#add-more'); if (b) { b.addEventListener('click', () => input.click()); } };

  /* Copies pages (with extra rotation) into a new document. list: [{src, index, rot, blank, size}] */
  async function assemble(list) {
    const out = await PDFDocument.create();
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.blank) { out.addPage(p.size || [595.28, 841.89]); continue; }
      const lib = await P.lib(p.src);
      const [pg] = await out.copyPages(lib, [p.index]);
      if (p.rot) pg.setRotation(PDFLib.degrees(P.norm(pg.getRotation().angle + p.rot)));
      out.addPage(pg);
      if (i % 20 === 0) { PL.progress(prog, i / list.length); await PL.nextFrame(); }
    }
    return out;
  }

  const T = {};

  /* ---------- Merge ---------- */
  T.merge = () => {
    const files = []; const list = $('#list');
    function render() {
      list.innerHTML = files.map((s, i) => `<div class="file-row"><span class="fi">PDF</span><span class="fname">${PL.esc(s.name)}</span><span class="fmeta">${s.count} pages · ${PL.fmtBytes(s.file.size)}</span><span class="row-actions"><button type="button" class="icon-btn" data-a="up" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button type="button" class="icon-btn" data-a="down" data-i="${i}" ${i < files.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button><button type="button" class="icon-btn danger" data-a="rm" data-i="${i}" aria-label="Remove">✕</button></span></div>`).join('');
      $('#count').textContent = `${files.length} file${files.length === 1 ? '' : 's'} · ${files.reduce((a, s) => a + s.count, 0)} pages`;
      if (!files.length) { work.hidden = true; drop.hidden = false; }
    }
    list.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b) return; const i = +b.dataset.i;
      if (b.dataset.a === 'rm') P.close(files.splice(i, 1)[0]); else { const j = b.dataset.a === 'up' ? i - 1 : i + 1; [files[i], files[j]] = [files[j], files[i]]; }
      render();
    });
    $('#sort-name') && $('#sort-name').addEventListener('click', () => { files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); render(); });
    bind(async fs => {
      const pdfs = fs.filter(PL.isPdf); if (!pdfs.length) { PL.toast('Please choose PDF files.'); return; }
      for (const f of pdfs) { try { files.push(await P.load(f)); } catch (e) { PL.toast(e.message); } }
      if (files.length) { showWork(); render(); setStatus(files.length < 2 ? 'Add at least one more PDF to merge.' : 'Drag the order with ↑ ↓, then press Merge PDF.'); }
    });
    addMore();
    runBtn.addEventListener('click', () => guard(async () => {
      if (files.length < 2) throw new Error('Add at least two PDF files to merge.');
      setStatus('Merging…');
      const list2 = []; files.forEach(s => { for (let i = 0; i < s.count; i++) list2.push({ src: s, index: i }); });
      const doc = await assemble(list2);
      await finish([await pdfBlobFile(doc, 'pixellite-merged.pdf')], 'PDFs merged', `${files.length} files · ${doc.getPageCount()} pages`);
    }));
  };

  /* ---------- Split ---------- */
  T.split = () => {
    let grid;
    bind(fs => loadOne(fs, s => {
      grid = PL.PageGrid($('#grid'), { select: true, onChange: () => { if (segs.mode.value === 'select') $('#ranges').value = PL.pagesToString(grid.selectedIdx()); } });
      grid.add(s); $('#ranges').value = s.count > 1 ? `1-${Math.ceil(s.count / 2)}, ${Math.ceil(s.count / 2) + 1}-${s.count}` : '1';
    }));
    $('#ranges').addEventListener('input', () => { if (segs.mode.value === 'select') { try { grid.setSelected(PL.parsePages($('#ranges').value, src.count)); } catch (e) { /* typing */ } } });
    runBtn.addEventListener('click', () => guard(async () => {
      const n = src.count, mode = segs.mode.value; let groups;
      if (mode === 'every') { const k = Math.max(1, opt('every') || 1); groups = []; for (let i = 0; i < n; i += k) groups.push([...Array(Math.min(k, n - i)).keys()].map(j => i + j)); }
      else if (mode === 'ranges') groups = PL.parseGroups($('#ranges').value, n);
      else { const sel = grid.selectedIdx(); if (!sel.length) throw new Error('Click the pages you want to extract.'); groups = opt('separate') ? sel.map(i => [i]) : [sel]; }
      if (!groups.length) throw new Error('Enter at least one page range, for example 1-3, 4-6.');
      const files = [];
      for (let g = 0; g < groups.length; g++) {
        setStatus(`Creating file ${g + 1} of ${groups.length}…`); PL.progress(prog, g / groups.length);
        const doc = await assemble(groups[g].map(i => ({ src, index: i })));
        const label = groups[g].length === 1 ? `page-${groups[g][0] + 1}` : `pages-${groups[g][0] + 1}-${groups[g][groups[g].length - 1] + 1}`;
        files.push(await pdfBlobFile(doc, `${PL.baseName(src.name)}-${label}.pdf`));
      }
      await finish(files, files.length > 1 ? `Split into ${files.length} PDFs` : 'PDF created', files.length > 1 ? 'Downloaded as a ZIP file' : '', `${PL.baseName(src.name)}-split.zip`);
    }));
  };

  /* ---------- Remove pages / Extract pages ---------- */
  const pickTool = (remove) => () => {
    let grid;
    bind(fs => loadOne(fs, s => {
      grid = PL.PageGrid($('#grid'), { select: true, markClass: remove ? 'removed' : 'selected', onChange: () => { $('#pages-input').value = PL.pagesToString(grid.selectedIdx()); $('#sel-count').textContent = `${grid.selectedIdx().length} of ${s.count} selected`; } });
      grid.add(s);
    }));
    $('#pages-input').addEventListener('change', () => { try { grid.setSelected(PL.parsePages($('#pages-input').value, src.count)); setStatus(''); } catch (e) { setStatus(e.message, 'error'); } });
    $('#sel-all') && $('#sel-all').addEventListener('click', () => grid.selectAll(true));
    $('#sel-none') && $('#sel-none').addEventListener('click', () => grid.selectAll(false));
    $('#sel-odd') && $('#sel-odd').addEventListener('click', () => grid.setSelected([...Array(src.count).keys()].filter(i => i % 2 === 0)));
    $('#sel-even') && $('#sel-even').addEventListener('click', () => grid.setSelected([...Array(src.count).keys()].filter(i => i % 2 === 1)));
    runBtn.addEventListener('click', () => guard(async () => {
      const sel = new Set(grid.selectedIdx());
      if (!sel.size) throw new Error(remove ? 'Click the pages you want to delete.' : 'Click the pages you want to extract.');
      const keep = [...Array(src.count).keys()].filter(i => remove ? !sel.has(i) : sel.has(i));
      if (!keep.length) throw new Error('You cannot remove every page.');
      if (!remove && opt('separate')) {
        const files = []; for (const i of keep) files.push(await pdfBlobFile(await assemble([{ src, index: i }]), `${PL.baseName(src.name)}-page-${i + 1}.pdf`));
        return finish(files, `${files.length} pages extracted`, 'Each page is a separate PDF in the ZIP', `${PL.baseName(src.name)}-pages.zip`);
      }
      const doc = await assemble(keep.map(i => ({ src, index: i })));
      await finish([await pdfBlobFile(doc, P.outName(src, remove ? '-pages-removed' : '-extracted'))], remove ? `${sel.size} page(s) removed` : `${keep.length} page(s) extracted`, `New PDF has ${keep.length} page${keep.length === 1 ? '' : 's'}`);
    }));
  };
  T['remove-pages'] = pickTool(true);
  T['extract-pages'] = pickTool(false);

  /* ---------- Organize ---------- */
  T.organize = () => {
    const grid = PL.PageGrid($('#grid'), { reorder: true, actions: ['left', 'rotate', 'dup', 'delete', 'right'], labelFile: true, onChange: pages => { $('#count').textContent = `${pages.length} page${pages.length === 1 ? '' : 's'}`; } });
    bind(async fs => {
      const pdfs = fs.filter(PL.isPdf); if (!pdfs.length) { PL.toast('Please choose PDF files.'); return; }
      for (const f of pdfs) { try { const s = await P.load(f); grid.add(s); if (!src) src = s; } catch (e) { PL.toast(e.message); } }
      if (grid.pages.length) { showWork(); setStatus('Drag pages to reorder. Use the buttons on each page to rotate, duplicate or delete.'); }
    });
    addMore();
    $('#add-blank').addEventListener('click', () => grid.addBlank());
    $('#rot-all').addEventListener('click', () => grid.rotateAll(90));
    $('#reverse').addEventListener('click', () => grid.set(grid.pages.slice().reverse()));
    runBtn.addEventListener('click', () => guard(async () => {
      if (!grid.pages.length) throw new Error('There are no pages left.');
      setStatus('Building PDF…');
      const doc = await assemble(grid.pages.map(p => ({ src: p.src, index: p.index, rot: p.rot, blank: p.blank })));
      await finish([await pdfBlobFile(doc, P.outName(src, '-organized'))], 'PDF organised', `${doc.getPageCount()} pages`);
    }));
  };

  /* ---------- Rotate ---------- */
  T.rotate = () => {
    let grid;
    bind(fs => loadOne(fs, s => { grid = PL.PageGrid($('#grid'), { select: true, actions: ['rotate'] }); grid.add(s); }));
    $('#rot-left').addEventListener('click', () => grid.rotateAll(-90, grid.selected().length > 0));
    $('#rot-right').addEventListener('click', () => grid.rotateAll(90, grid.selected().length > 0));
    $('#rot-reset').addEventListener('click', () => grid.set(grid.pages.map(p => Object.assign(p, { rot: 0 }))));
    runBtn.addEventListener('click', () => guard(async () => {
      if (!grid.pages.some(p => p.rot)) throw new Error('Rotate at least one page first (use the buttons or ↻ on a page).');
      const doc = await assemble(grid.pages.map(p => ({ src, index: p.index, rot: p.rot })));
      await finish([await pdfBlobFile(doc, P.outName(src, '-rotated'))], 'PDF rotated', `${grid.pages.filter(p => p.rot).length} page(s) rotated`);
    }));
  };

  /* ---------- Compress ---------- */
  T.compress = () => {
    bind(fs => loadOne(fs, async s => { const c = await P.render(s, 0, { maxW: 220 }); $('#preview').innerHTML = ''; $('#preview').appendChild(c); }));
    runBtn.addEventListener('click', () => guard(async () => {
      const lvl = { extreme: [0.45, 1100], recommended: [0.68, 1600], less: [0.85, 2200] }[segs.level.value], gray = opt('gray');
      const original = src.file.size; let best = null;
      for (let step = 0; step < 3; step++) {
        const q = Math.max(0.25, lvl[0] - step * 0.12), dim = Math.max(700, lvl[1] - step * 300), doc = await PDFDocument.create();
        for (let i = 0; i < src.count; i++) {
          setStatus(`Compressing page ${i + 1} of ${src.count}…`); PL.progress(prog, (i + step * src.count) / (src.count * 3));
          const page = await src.js.getPage(i + 1), base = page.getViewport({ scale: 1 });
          const c = await P.render(src, i, { scale: Math.min(2.5, Math.max(0.3, dim / Math.max(base.width, base.height))) });
          if (gray) { const x = c.getContext('2d'); x.filter = 'grayscale(1)'; x.drawImage(c, 0, 0); x.filter = 'none'; }
          const img = await P.embedCanvas(doc, c, 'jpg', q);
          doc.addPage([base.width, base.height]).drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
          c.width = c.height = 1; page.cleanup();
        }
        const blob = await P.save(doc);
        if (!best || blob.size < best.size) best = blob;
        if (blob.size < original * 0.97) break;
      }
      if (best.size >= original) { PL.progress(prog, null); setStatus(`This PDF is already well optimised (${PL.fmtBytes(original)}). Compression would make it bigger, so nothing was downloaded.`, 'ok'); return; }
      await finish([{ blob: best, name: P.outName(src, '-compressed') }], `Compressed by ${Math.round(100 * (1 - best.size / original))}%`, `${PL.fmtBytes(original)} → ${PL.fmtBytes(best.size)}`);
    }));
  };

  /* ---------- Repair ---------- */
  T.repair = () => {
    let file = null;
    bind(fs => { file = fs.find(PL.isPdf); if (!file) return PL.toast('Please choose a PDF file.'); showWork(); $('#file-info').textContent = `${file.name} · ${PL.fmtBytes(file.size)}`; setStatus('Press Repair PDF to rebuild the file.'); });
    runBtn.addEventListener('click', () => guard(async () => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      setStatus('Rebuilding the PDF structure…');
      try {
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, throwOnInvalidObject: false });
        if (doc.isEncrypted) throw new Error('enc');
        const fresh = await PDFDocument.create(); (await fresh.copyPages(doc, doc.getPageIndices())).forEach(p => fresh.addPage(p));
        const blob = await P.save(fresh);
        const check = await pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise; const n = check.numPages; check.destroy && check.destroy();
        return finish([{ blob, name: PL.baseName(file.name) + '-repaired.pdf' }], 'PDF repaired', `Structure rebuilt · ${n} pages`);
      } catch (e) { if (e.message === 'enc') throw new Error('This PDF is encrypted. Use Unlock PDF first.'); console.warn('structural repair failed', e); }
      setStatus('Recovering pages by rendering them…');
      const s = await P.load(file); const doc = await PDFDocument.create(); let ok = 0;
      for (let i = 0; i < s.count; i++) {
        try { const c = await P.render(s, i, { scale: 2 }); const img = await P.embedCanvas(doc, c, 'jpg', 0.9); doc.addPage([c.ptW, c.ptH]).drawImage(img, { x: 0, y: 0, width: c.ptW, height: c.ptH }); ok++; }
        catch (e) { console.warn('page', i + 1, e); }
        PL.progress(prog, (i + 1) / s.count);
      }
      if (!ok) throw new Error('No pages could be recovered from this file.');
      await finish([{ blob: await P.save(doc), name: PL.baseName(file.name) + '-repaired.pdf' }], 'PDF recovered', `${ok} of ${s.count} pages recovered as images (text is no longer selectable)`);
    }));
  };

  /* ---------- Images to PDF / Scan to PDF ---------- */
  const imagesTool = scan => () => {
    const items = [], grid = $('#files');
    function render() {
      grid.innerHTML = ''; items.forEach((it, i) => {
        const d = document.createElement('div'); d.className = 'file-card';
        d.innerHTML = `<div class="thumb"><img alt="" src="${it.img._url}"></div><div class="name">${i + 1}. ${PL.esc(it.file.name)}</div><div class="card-actions">${i ? '<button type="button" class="icon-btn" data-a="left" aria-label="Move left">←</button>' : ''}${i < items.length - 1 ? '<button type="button" class="icon-btn" data-a="right" aria-label="Move right">→</button>' : ''}<button type="button" class="icon-btn danger" data-a="rm" aria-label="Remove">✕</button></div>`;
        d.addEventListener('click', e => { const a = e.target.dataset.a; if (!a) return; if (a === 'rm') items.splice(i, 1); else { const j = a === 'left' ? i - 1 : i + 1; [items[i], items[j]] = [items[j], items[i]]; } render(); });
        grid.appendChild(d);
      });
      $('#count').textContent = `${items.length} image${items.length === 1 ? '' : 's'}`;
      if (!items.length) { work.hidden = true; drop.hidden = false; }
    }
    bind(async fs => {
      const imgs = fs.filter(PL.isImage); if (!imgs.length) { PL.toast('Please choose image files.'); return; }
      for (const f of imgs) { try { items.push({ file: f, img: await PL.loadImage(f) }); } catch (e) { PL.toast(e.message); } }
      if (items.length) { showWork(); render(); }
    });
    addMore();
    const SIZES = { a4: [595.28, 841.89], letter: [612, 792] };
    function enhance(c, mode) {
      if (mode === 'none') return c;
      const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height), a = d.data;
      for (let i = 0; i < a.length; i += 4) {
        let v = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2];
        if (mode === 'bw') v = v > 150 ? 255 : v < 90 ? 0 : (v - 90) * 255 / 60;
        else if (mode === 'gray') v = Math.min(255, Math.max(0, (v - 128) * 1.35 + 140));
        if (mode === 'color') { for (let k = 0; k < 3; k++) a[i + k] = Math.min(255, Math.max(0, (a[i + k] - 128) * 1.25 + 145)); } else a[i] = a[i + 1] = a[i + 2] = v;
      }
      x.putImageData(d, 0, 0); return c;
    }
    runBtn.addEventListener('click', () => guard(async () => {
      if (!items.length) throw new Error('Add at least one image.');
      const size = opt('size'), orient = segs.orient ? segs.orient.value : 'auto', margin = +opt('margin') || 0, merge = opt('merge') !== false, mode = scan ? segs.enhance.value : 'none';
      const docs = []; let doc = await PDFDocument.create();
      for (let i = 0; i < items.length; i++) {
        setStatus(`Adding image ${i + 1} of ${items.length}…`); PL.progress(prog, i / items.length); await PL.nextFrame();
        const it = items[i];
        let img;
        const bytes = new Uint8Array(await it.file.arrayBuffer()), isJpg = /jpe?g$/i.test(it.file.type) || /\.jpe?g$/i.test(it.file.name), isPng = /png$/i.test(it.file.type);
        try {
          if (mode === 'none' && isJpg && PL.jpegOrientation(bytes) === 1) img = await doc.embedJpg(bytes);
          else if (mode === 'none' && isPng) img = await doc.embedPng(bytes);
        } catch (e) { img = null; }
        if (!img) {
          let c = PL.imageToCanvas(it.img, '#ffffff');
          const maxSide = 3000; if (Math.max(c.width, c.height) > maxSide) { const s = maxSide / Math.max(c.width, c.height), t = PL.makeCanvas(c.width * s, c.height * s); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); c = t; }
          img = await P.embedCanvas(doc, enhance(c, mode), 'jpg', mode === 'bw' ? 0.85 : 0.9);
        }
        let pw, ph;
        if (size === 'fit') { pw = img.width + margin * 2; ph = img.height + margin * 2; }
        else { [pw, ph] = SIZES[size]; const land = orient === 'landscape' || (orient === 'auto' && img.width > img.height); if (land) [pw, ph] = [ph, pw]; }
        const pg = doc.addPage([pw, ph]), s = Math.min((pw - margin * 2) / img.width, (ph - margin * 2) / img.height), w = img.width * s, h = img.height * s;
        pg.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
        if (!merge) { docs.push(await pdfBlobFile(doc, PL.baseName(it.file.name, 'image') + '.pdf')); doc = await PDFDocument.create(); }
      }
      if (merge) docs.push(await pdfBlobFile(doc, items.length === 1 ? PL.baseName(items[0].file.name, 'image') + '.pdf' : (scan ? 'pixellite-scan.pdf' : 'pixellite-images.pdf')));
      await finish(docs, merge ? `PDF created with ${items.length} page${items.length === 1 ? '' : 's'}` : `${docs.length} PDFs created`, `${PL.fmtBytes(docs.reduce((a, d) => a + d.blob.size, 0))}`);
    }));
  };
  T['jpg-to-pdf'] = imagesTool(false);
  T.scan = imagesTool(true);

  /* ---------- PDF to images ---------- */
  T['pdf-to-jpg'] = () => {
    let outs = [];
    bind(fs => loadOne(fs, async s => { const c = await P.render(s, 0, { maxW: 220 }); $('#preview').innerHTML = ''; $('#preview').appendChild(c); }));
    runBtn.addEventListener('click', () => guard(async () => {
      const type = opt('format'), dpi = +opt('dpi'), idx = pageRangeOpt(src.count), ext = type === 'image/png' ? 'png' : 'jpg';
      outs = []; const grid = $('#out-grid'); grid.innerHTML = '';
      for (let k = 0; k < idx.length; k++) {
        const i = idx[k]; setStatus(`Rendering page ${i + 1} (${k + 1} of ${idx.length})…`); PL.progress(prog, k / idx.length);
        const c = await P.render(src, i, { scale: dpi / 72 });
        const blob = await PL.canvasToBlob(c, type, 0.92), name = `${PL.baseName(src.name)}-page-${i + 1}.${ext}`;
        outs.push({ blob, name });
        const card = document.createElement('div'); card.className = 'file-card';
        const url = URL.createObjectURL(blob);
        card.innerHTML = `<div class="thumb"><img alt="Page ${i + 1}" loading="lazy" src="${url}"></div><div class="name">Page ${i + 1}</div><div class="meta">${c.width}×${c.height} · ${PL.fmtBytes(blob.size)}</div><button type="button" class="btn btn-sm">Download</button>`;
        card.querySelector('button').onclick = () => PL.download(blob, name);
        grid.appendChild(card); c.width = c.height = 1;
      }
      await finish(outs, `${outs.length} image${outs.length === 1 ? '' : 's'} ready`, outs.length > 1 ? 'Downloaded as a ZIP. You can also download single pages below.' : '', `${PL.baseName(src.name)}-images.zip`);
    }));
  };

  /* ---------- Stamps: page numbers & watermark ---------- */
  const RES = 4; // text bitmap pixels per point
  T['page-numbers'] = () => {
    const pos = PL.posGrid($('#pos'), 'bc');
    bind(fs => loadOne(fs, async s => { const c = await P.render(s, 0, { maxW: 220 }); $('#preview').innerHTML = ''; $('#preview').appendChild(c); }));
    runBtn.addEventListener('click', () => guard(async () => {
      const doc = await P.lib(src), n = src.count, idx = pageRangeOpt(n), first = opt('start') || 1, size = opt('size') || 11, margin = opt('margin') || 24, fmt = opt('fmt'), color = opt('color') || '#333333';
      const total = idx.length + first - 1;
      for (let k = 0; k < idx.length; k++) {
        const pg = doc.getPage(idx[k]), num = first + k;
        const text = fmt.replace('{n}', num).replace('{total}', total);
        const c = PL.textCanvas(text, { size: size * RES, color, weight: opt('bold') ? 700 : 500, pad: 0.05 });
        const img = await P.embedCanvas(doc, c), w = c.width / RES, h = c.height / RES, g = P.geom(pg);
        let p = PL.place(pos.value, g.vw, g.vh, w, h, margin);
        if (opt('mirror') && num % 2 === 0 && pos.value[1] !== 'c') p = PL.place(pos.value[0] + (pos.value[1] === 'l' ? 'r' : 'l'), g.vw, g.vh, w, h, margin);
        P.drawImage(pg, img, { x: p.x, y: p.y, w, h });
        if (k % 10 === 0) { setStatus(`Numbering page ${k + 1} of ${idx.length}…`); PL.progress(prog, k / idx.length); await PL.nextFrame(); }
      }
      const blob = await P.save(doc); src.lib = null;
      await finish([{ blob, name: P.outName(src, '-numbered') }], 'Page numbers added', `${idx.length} pages numbered`);
    }));
  };
  T.watermark = () => {
    const pos = PL.posGrid($('#pos'), 'mc'); let logo = null;
    bind(fs => loadOne(fs, async s => { const c = await P.render(s, 0, { maxW: 220 }); $('#preview').innerHTML = ''; $('#preview').appendChild(c); }));
    $('#logo').addEventListener('change', async e => { const f = e.target.files[0]; if (f) { try { logo = await PL.loadImage(f); $('[data-for="logo"]').textContent = f.name; } catch (er) { PL.toast(er.message); } } });
    runBtn.addEventListener('click', () => guard(async () => {
      const doc = await P.lib(src), idx = pageRangeOpt(src.count), type = segs.wtype.value, opacity = (opt('opacity') || 40) / 100, angle = +opt('angle') || 0, scalePct = opt('wsize') || 40;
      let mark;
      if (type === 'image') { if (!logo) throw new Error('Choose an image for the watermark.'); mark = PL.imageToCanvas(logo); }
      else { const t = (opt('text') || '').trim(); if (!t) throw new Error('Type the watermark text.'); mark = PL.textCanvas(t, { size: 200, color: opt('color') || '#e0352b', weight: opt('bold') ? 800 : 500, pad: 0.08 }); }
      const img = await P.embedCanvas(doc, mark);
      for (let k = 0; k < idx.length; k++) {
        const pg = doc.getPage(idx[k]), g = P.geom(pg), w = g.vw * scalePct / 100, h = w * mark.height / mark.width;
        const a = angle * Math.PI / 180, bw = Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a)), bh = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a));
        if (opt('tile')) {
          const sx = bw * 1.5, sy = bh * 2.2;
          for (let y = -sy / 2; y < g.vh; y += sy) for (let x = ((y / sy) % 2 ? sx / 2 : 0) - sx / 2; x < g.vw; x += sx) P.drawImage(pg, img, { x: x + (bw - w) / 2, y: y + (bh - h) / 2, w, h }, { angle, opacity });
        } else {
          const p = PL.place(pos.value, g.vw, g.vh, bw, bh, 24);
          P.drawImage(pg, img, { x: p.x + (bw - w) / 2, y: p.y + (bh - h) / 2, w, h }, { angle, opacity });
        }
        if (k % 10 === 0) { setStatus(`Watermarking page ${k + 1} of ${idx.length}…`); PL.progress(prog, k / idx.length); await PL.nextFrame(); }
      }
      const blob = await P.save(doc); src.lib = null;
      await finish([{ blob, name: P.outName(src, '-watermarked') }], 'Watermark added', `${idx.length} pages`);
    }));
  };

  /* ---------- Crop ---------- */
  T.crop = () => {
    let viewer;
    bind(fs => loadOne(fs, async s => {
      viewer = PL.PageViewer($('#viewer'), { stage: { cls: 'crop', multi: false, draw: true } });
      await viewer.open(s);
      const c = viewer.canvas(); viewer.stage.add({ x: c.width * 0.08, y: c.height * 0.08, w: c.width * 0.84, h: c.height * 0.84 });
      setStatus('Drag the box to choose the area to keep.');
    }));
    runBtn.addEventListener('click', () => guard(async () => {
      const r = viewer.stage.rects[0], c = viewer.canvas(); if (!r) throw new Error('Draw the area to keep on the page.');
      const f = { fx: r.x / c.width, fy: r.y / c.height, fw: r.w / c.width, fh: r.h / c.height };
      const doc = await P.lib(src), all = segs.apply.value === 'all';
      const targets = all ? doc.getPageIndices() : [viewer.index];
      targets.forEach(i => {
        const pg = doc.getPage(i), g = P.geom(pg), x = f.fx * g.vw, y = f.fy * g.vh, w = f.fw * g.vw, h = f.fh * g.vh;
        const pts = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([px, py]) => P.toUser({ x: px, y: g.vh - py }, g.rot, g.box));
        const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys);
        pg.setCropBox(x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0);
        pg.setMediaBox(x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0);
      });
      const blob = await P.save(doc); src.lib = null;
      await finish([{ blob, name: P.outName(src, '-cropped') }], 'PDF cropped', `${targets.length} page(s) cropped`);
    }));
  };

  /* ---------- Placement tools: edit, sign, redact ---------- */
  function textItemMaker(d, w, h) { const c = PL.textCanvas(d.text, { size: 64, color: d.color, weight: d.bold ? 800 : 500, italic: d.italic, family: d.family || undefined, pad: 0.06 }); const im = new Image(); im.src = c.toDataURL(); im.alt = ''; d._canvas = c; return im; }
  function imageItemMaker(d) { const im = new Image(); im.src = d.url; im.alt = ''; return im; }
  function boxMaker(d) { const el = document.createElement('div'); el.style.cssText = `background:${d.fill || 'transparent'};opacity:${d.opacity == null ? 1 : d.opacity};${d.border ? `border:2px solid ${d.border};box-sizing:border-box` : ''}`; return el; }
  const MAKERS = { text: textItemMaker, image: imageItemMaker, box: boxMaker };
  /* Writes all placed items into the pdf-lib doc. */
  async function writeItems(doc, state) {
    const cache = new Map();
    for (const [pi, items] of Object.entries(state)) {
      const pg = doc.getPage(+pi), g = P.geom(pg);
      for (const it of items) {
        const rect = { x: it.fx * g.vw, y: it.fy * g.vh, w: it.fw * g.vw, h: it.fh * g.vh }, d = it.data;
        if (d.kind === 'box') { P.drawRect(pg, rect, d.border ? { border: P.hexToRgb(d.border), borderWidth: 1.5 } : { color: P.hexToRgb(d.fill), opacity: d.opacity == null ? 1 : d.opacity }); continue; }
        const key = d.kind === 'text' ? 'T' + JSON.stringify([d.text, d.color, d.bold, d.italic, d.family]) : d.url;
        if (!cache.has(key)) {
          let c;
          if (d.kind === 'text') c = PL.textCanvas(d.text, { size: Math.min(400, Math.max(48, rect.h * RES)), color: d.color, weight: d.bold ? 800 : 500, italic: d.italic, family: d.family || undefined, pad: 0.06 });
          else c = d.canvas;
          cache.set(key, await P.embedCanvas(doc, c));
        }
        P.drawImage(pg, cache.get(key), rect, { opacity: d.opacity == null ? 1 : d.opacity });
      }
    }
  }
  const countItems = st => Object.values(st).reduce((a, l) => a + l.length, 0);

  T.edit = () => {
    let viewer, mode = 'select', drawLayer = null;
    const pal = $$('#palette button');
    const setMode = m => { mode = m; pal.forEach(b => b.classList.toggle('active', b.dataset.mode === m)); if (viewer) viewer.stage.setDraw(['rect', 'highlight', 'whiteout'].includes(m)); toggleDraw(m === 'draw'); $('#text-opts').hidden = m !== 'text'; };
    bind(fs => loadOne(fs, async s => {
      viewer = PL.PageViewer($('#viewer'), { stage: { cls: 'item', multi: true, draw: false, onDrawEnd: r => {
        const d = mode === 'rect' ? { kind: 'box', border: $('#color').value } : mode === 'highlight' ? { kind: 'box', fill: '#ffe600', opacity: 0.38 } : { kind: 'box', fill: '#ffffff', opacity: 1 };
        r.data = d; r.make = boxMaker; const el = boxMaker(d); el.classList.add('content'); r.el.insertBefore(el, r.el.firstChild);
      } }, onPage: () => toggleDraw(mode === 'draw') });
      await viewer.open(s); setMode('text');
      setStatus('Pick a tool, then click or drag on the page.');
    }));
    pal.forEach(b => b.addEventListener('click', () => { if (b.dataset.mode === 'image') { $('#img-input').click(); return; } setMode(b.dataset.mode); }));
    // Click on the page with the text tool to add text there.
    $('#viewer').addEventListener('click', e => {
      if (mode !== 'text' || !viewer || e.target.closest('.sel') || !e.target.closest('.layer')) return;
      const text = $('#text-val').value.trim() || 'Text'; const c = viewer.canvas(), p = viewer.stage.toCanvas(e);
      const d = { kind: 'text', text, color: $('#color').value, bold: $('#bold').checked, italic: $('#italic').checked };
      const tc = PL.textCanvas(text, { size: 64, weight: d.bold ? 800 : 500, italic: d.italic, pad: 0.06 });
      const h = c.height * (+$('#fsize').value) / (c.ptH || 842) * 1.25, w = h * tc.width / tc.height;
      viewer.addItem({ fx: p.x / c.width, fy: (p.y - h / 2) / c.height, fw: w / c.width, fh: h / c.height, cls: 'item', keepAspect: true, data: d, make: textItemMaker });
    });
    $('#img-input').addEventListener('change', async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f || !viewer) return;
      const img = await PL.loadImage(f), cv = PL.imageToCanvas(img), c = viewer.canvas();
      const w = Math.min(c.width * 0.4, img.naturalWidth), h = w * img.naturalHeight / img.naturalWidth;
      viewer.addItem({ fx: 0.3, fy: 0.3, fw: w / c.width, fh: h / c.height, keepAspect: true, cls: 'item', data: { kind: 'image', url: img._url, canvas: cv }, make: imageItemMaker });
      setMode('select');
    });
    function toggleDraw(on) {
      if (drawLayer) { drawLayer.remove(); drawLayer = null; }
      if (!on || !viewer) return;
      const st = viewer.stage.el, c = viewer.canvas(); drawLayer = PL.makeCanvas(c.width, c.height);
      drawLayer.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;cursor:crosshair;z-index:5;touch-action:none'; st.appendChild(drawLayer);
      const x = drawLayer.getContext('2d'); let down = false, minX, minY, maxX, maxY;
      drawLayer.addEventListener('pointerdown', e => { down = true; drawLayer.setPointerCapture(e.pointerId); const p = viewer.stage.toCanvas(e); x.strokeStyle = $('#color').value; x.lineWidth = Math.max(2, c.width / 300 * (+$('#pen').value || 2)); x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(p.x, p.y); minX = maxX = p.x; minY = maxY = p.y; });
      drawLayer.addEventListener('pointermove', e => { if (!down) return; const p = viewer.stage.toCanvas(e); x.lineTo(p.x, p.y); x.stroke(); minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); });
      drawLayer.addEventListener('pointerup', () => {
        if (!down) return; down = false; const pad = x.lineWidth;
        const bx = Math.max(0, minX - pad), by = Math.max(0, minY - pad), bw = Math.min(c.width - bx, maxX - minX + pad * 2), bh = Math.min(c.height - by, maxY - minY + pad * 2);
        if (bw < 3 || bh < 3) { x.clearRect(0, 0, c.width, c.height); return; }
        const cut = PL.makeCanvas(bw, bh); cut.getContext('2d').drawImage(drawLayer, bx, by, bw, bh, 0, 0, bw, bh); x.clearRect(0, 0, c.width, c.height);
        viewer.addItem({ fx: bx / c.width, fy: by / c.height, fw: bw / c.width, fh: bh / c.height, keepAspect: true, cls: 'item', data: { kind: 'image', url: cut.toDataURL(), canvas: cut }, make: imageItemMaker }, true);
      });
    }
    runBtn.addEventListener('click', () => guard(async () => {
      const st = viewer.all(); if (!countItems(st)) throw new Error('Add something to the page first.');
      setStatus('Saving…'); const doc = await P.lib(src); await writeItems(doc, st);
      const blob = await P.save(doc); src.lib = null;
      await finish([{ blob, name: P.outName(src, '-edited') }], 'PDF saved', `${countItems(st)} addition(s)`);
    }));
  };

  T.sign = () => {
    let viewer, sigs = [], current = null;
    const pad = $('#pad'), px = pad.getContext('2d'); let drawing = false, dirty = false;
    function sizePad() { const r = pad.getBoundingClientRect(); if (!r.width) return; pad.width = r.width * 2; pad.height = r.height * 2; px.lineCap = px.lineJoin = 'round'; }
    const tabs = PL.seg($('#sig-mode'), () => { $$('[data-sig]').forEach(el => { el.hidden = el.dataset.sig !== tabs.value; }); if (tabs.value === 'draw') setTimeout(sizePad); });
    pad.addEventListener('pointerdown', e => { drawing = true; dirty = true; pad.setPointerCapture(e.pointerId); const r = pad.getBoundingClientRect(); px.strokeStyle = $('#ink').value; px.lineWidth = 5; px.beginPath(); px.moveTo((e.clientX - r.left) * 2, (e.clientY - r.top) * 2); });
    pad.addEventListener('pointermove', e => { if (!drawing) return; const r = pad.getBoundingClientRect(); px.lineTo((e.clientX - r.left) * 2, (e.clientY - r.top) * 2); px.stroke(); });
    pad.addEventListener('pointerup', () => { drawing = false; });
    $('#pad-clear').addEventListener('click', () => { px.clearRect(0, 0, pad.width, pad.height); dirty = false; });
    function trim(c) {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 <= x0) return null; const o = PL.makeCanvas(x1 - x0 + 8, y1 - y0 + 8); o.getContext('2d').drawImage(c, x0 - 4, y0 - 4, o.width, o.height, 0, 0, o.width, o.height); return o;
    }
    function addSig(c) {
      const s = { canvas: c, url: c.toDataURL() }; sigs.push(s); current = s;
      $('#sigs').innerHTML = sigs.map((x, i) => `<button type="button" data-i="${i}" class="${x === current ? 'active' : ''}" aria-label="Signature ${i + 1}"><img alt="" src="${x.url}"></button>`).join('');
      $('#place').disabled = false;
    }
    $('#sigs').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; current = sigs[+b.dataset.i]; $$('#sigs button').forEach(x => x.classList.toggle('active', x === b)); });
    $('#sig-create').addEventListener('click', async () => {
      let c = null;
      if (tabs.value === 'draw') { if (!dirty) return PL.toast('Draw your signature in the box first.'); c = trim(pad); }
      else if (tabs.value === 'type') { const t = $('#sig-text').value.trim(); if (!t) return PL.toast('Type your name first.'); c = PL.textCanvas(t, { size: 110, color: $('#ink').value, weight: 400, italic: true, family: $('#sig-font').value, pad: 0.1 }); }
      else { const f = $('#sig-file').files[0]; if (!f) return PL.toast('Choose an image of your signature.'); const img = await PL.loadImage(f); c = PL.imageToCanvas(img); if (opt('whitebg')) { const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i += 4) if (d.data[i] > 200 && d.data[i + 1] > 200 && d.data[i + 2] > 200) d.data[i + 3] = 0; x.putImageData(d, 0, 0); c = trim(c) || c; } }
      if (c) { addSig(c); PL.toast('Signature ready. Press "Place on page".'); }
    });
    $('#place').addEventListener('click', () => {
      if (!viewer || !current) return; const c = viewer.canvas(), w = c.width * 0.28, h = w * current.canvas.height / current.canvas.width;
      viewer.addItem({ fx: 0.6, fy: 0.78, fw: w / c.width, fh: h / c.height, keepAspect: true, cls: 'item', data: { kind: 'image', url: current.url, canvas: current.canvas }, make: imageItemMaker });
    });
    $('#add-date').addEventListener('click', () => {
      if (!viewer) return; const c = viewer.canvas(), d = { kind: 'text', text: new Date().toLocaleDateString(), color: $('#ink').value };
      const tc = PL.textCanvas(d.text, { size: 64, pad: 0.06, weight: 500 }), h = c.height * 12 / (c.ptH || 842) * 1.25, w = h * tc.width / tc.height;
      viewer.addItem({ fx: 0.6, fy: 0.9, fw: w / c.width, fh: h / c.height, keepAspect: true, cls: 'item', data: d, make: textItemMaker });
    });
    bind(fs => loadOne(fs, async s => { viewer = PL.PageViewer($('#viewer'), { stage: { cls: 'item', multi: true, draw: false } }); await viewer.open(s); sizePad(); setStatus('Create your signature, then place it on the page and drag it into position.'); }));
    window.addEventListener('resize', () => { if (!dirty) sizePad(); });
    runBtn.addEventListener('click', () => guard(async () => {
      const st = viewer.all(); if (!countItems(st)) throw new Error('Place your signature on a page first.');
      const doc = await P.lib(src); await writeItems(doc, st); const blob = await P.save(doc); src.lib = null;
      await finish([{ blob, name: P.outName(src, '-signed') }], 'PDF signed', `${countItems(st)} item(s) placed`);
    }));
  };

  T.redact = () => {
    let viewer;
    bind(fs => loadOne(fs, async s => { viewer = PL.PageViewer($('#viewer'), { stage: { cls: 'redact', multi: true, draw: true } }); await viewer.open(s); setStatus('Drag over anything you want to black out. Use Find to mark text automatically.'); }));
    $('#find-btn').addEventListener('click', () => guard(async () => {
      const q = $('#find').value.trim().toLowerCase(); if (!q) throw new Error('Type the text to find.');
      const st = viewer.all(); let hits = 0; const meas = document.createElement('canvas').getContext('2d'); meas.font = '100px Helvetica, Arial, sans-serif';
      for (let i = 0; i < src.count; i++) {
        const page = await src.js.getPage(i + 1), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
        for (const it of tc.items) {
          const s = (it.str || ''), low = s.toLowerCase(); let at = low.indexOf(q); if (at < 0) continue;
          const t = pdfjsLib.Util.transform(vp.transform, it.transform), fh = Math.hypot(t[2], t[3]), w = it.width * vp.scale;
          while (at >= 0) {
            // Estimate where the match starts with real text widths (not character counts).
            const full = meas.measureText(s).width || 1, x0 = t[4] + w * meas.measureText(s.slice(0, at)).width / full, ww = w * meas.measureText(s.slice(at, at + q.length)).width / full, pad = fh * 0.12;
            (st[i] = st[i] || []).push({ fx: (x0 - pad) / vp.width, fy: (t[5] - fh * 0.95) / vp.height, fw: (ww + pad * 2) / vp.width, fh: fh * 1.25 / vp.height, cls: 'redact', data: { kind: 'redact' } });
            hits++; at = low.indexOf(q, at + q.length);
          }
        }
        page.cleanup();
      }
      await viewer.reload(); // show the new marks on the current page
      setStatus(hits ? `Marked ${hits} match(es). Check each page before saving.` : 'No matches found. Scanned PDFs have no text to search.', hits ? 'ok' : 'error');
    }));
    runBtn.addEventListener('click', () => guard(async () => {
      const st = viewer.all(); const pagesWith = Object.keys(st).filter(k => st[k].length).map(Number);
      if (!pagesWith.length) throw new Error('Mark at least one area to redact.');
      const lib = await P.lib(src), out = await PDFDocument.create();
      for (let i = 0; i < src.count; i++) {
        PL.progress(prog, i / src.count);
        if (!st[i] || !st[i].length) { const [pg] = await out.copyPages(lib, [i]); out.addPage(pg); continue; }
        setStatus(`Redacting page ${i + 1}…`);
        // Redacted pages are flattened to an image so the hidden content is really gone.
        const c = await P.render(src, i, { scale: 2.2 }), x = c.getContext('2d'); x.fillStyle = '#000';
        st[i].forEach(r => x.fillRect(r.fx * c.width, r.fy * c.height, r.fw * c.width, r.fh * c.height));
        const img = await P.embedCanvas(out, c, 'jpg', 0.9); out.addPage([c.ptW, c.ptH]).drawImage(img, { x: 0, y: 0, width: c.ptW, height: c.ptH });
      }
      out.setTitle(''); out.setAuthor(''); out.setSubject(''); out.setKeywords([]); out.setProducer('PixelLite'); out.setCreator('PixelLite');
      await finish([await pdfBlobFile(out, P.outName(src, '-redacted'))], 'PDF redacted', `${pagesWith.length} page(s) redacted and flattened`);
    }));
  };

  /* ---------- Compare ---------- */
  T.compare = () => {
    const srcs = [null, null]; let page = 0;
    [0, 1].forEach(k => {
      const z = $('#drop-' + k), inp = $('#file-' + k);
      PL.bindDrop(z, inp, async fs => { const f = fs.find(PL.isPdf); if (!f) return PL.toast('Please choose a PDF.'); try { if (srcs[k]) P.close(srcs[k]); srcs[k] = await P.load(f); z.querySelector('strong').textContent = f.name; z.classList.add('loaded'); if (srcs[0] && srcs[1]) { work.hidden = false; page = 0; show(); } } catch (e) { PL.toast(e.message); } }, { paste: false, pageDrop: false });
    });
    $('#prev').addEventListener('click', () => { page--; show(); }); $('#next').addEventListener('click', () => { page++; show(); });
    async function show() {
      const n = Math.max(srcs[0].count, srcs[1].count); page = Math.max(0, Math.min(n - 1, page));
      $('#pinfo').textContent = `Page ${page + 1} of ${n}`; $('#prev').disabled = page === 0; $('#next').disabled = page === n - 1;
      const W = Math.min(700, $('#cmp').clientWidth / 2 - 30) * 1.5;
      const get = s => page < s.count ? P.render(s, page, { maxW: W }) : Promise.resolve(null);
      const [a, b] = await Promise.all([get(srcs[0]), get(srcs[1])]);
      const ca = $('#cv-a'), cb = $('#cv-b'); [[ca, a], [cb, b]].forEach(([el, c]) => { el.innerHTML = ''; if (c) el.appendChild(c); else el.innerHTML = '<p class="hint">No page here</p>'; });
      if (!a || !b) { setStatus('One file has fewer pages.', 'error'); return; }
      const w = Math.min(a.width, b.width), h = Math.min(a.height, b.height), da = a.getContext('2d').getImageData(0, 0, w, h).data, db = b.getContext('2d').getImageData(0, 0, w, h).data;
      const xb = b.getContext('2d'), mark = xb.createImageData(w, h); let diff = 0;
      for (let i = 0; i < da.length; i += 4) { if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 60) { diff++; mark.data[i] = 255; mark.data[i + 1] = 40; mark.data[i + 2] = 40; mark.data[i + 3] = 150; } }
      if (opt('highlight')) { const m = PL.makeCanvas(w, h); m.getContext('2d').putImageData(mark, 0, 0); xb.drawImage(m, 0, 0); }
      const pct = 100 * diff / (w * h);
      setStatus(diff ? `Differences on this page: ${pct < 0.1 ? '<0.1' : pct.toFixed(1)}% of the area (highlighted in red on the right).` : 'No visible differences on this page.', diff ? 'error' : 'ok');
    }
    $('[data-opt="highlight"]').addEventListener('change', () => srcs[0] && srcs[1] && show());
  };

  /* ---------- PDF to text ---------- */
  T['pdf-to-text'] = () => {
    let text = '';
    bind(fs => loadOne(fs, () => setStatus('Press Extract text.')));
    runBtn.addEventListener('click', () => guard(async () => {
      const parts = []; let chars = 0;
      for (let i = 0; i < src.count; i++) {
        setStatus(`Reading page ${i + 1} of ${src.count}…`); PL.progress(prog, i / src.count);
        const page = await src.js.getPage(i + 1), tc = await page.getTextContent(); let lastY = null, line = '', lines = [];
        tc.items.forEach(it => { const y = Math.round(it.transform[5]); if (lastY !== null && Math.abs(y - lastY) > 2) { lines.push(line); line = ''; } line += it.str + (it.hasEOL ? '' : ''); if (it.hasEOL) { lines.push(line); line = ''; lastY = null; } else lastY = y; });
        if (line) lines.push(line);
        const t = lines.map(l => l.replace(/\s+$/, '')).join('\n').replace(/\n{3,}/g, '\n\n'); chars += t.trim().length;
        parts.push(opt('markers') ? `--- Page ${i + 1} ---\n${t}` : t); page.cleanup();
      }
      text = parts.join('\n\n'); PL.progress(prog, null);
      $('#text-out').value = text; $('#text-wrap').hidden = false;
      if (!chars) setStatus('No text found. This PDF is probably a scan (images only), which needs OCR software.', 'error');
      else setStatus(`Extracted ${chars.toLocaleString()} characters.`, 'ok');
    }));
    $('#copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#text-out').value); PL.toast('Copied to clipboard'); } catch (e) { $('#text-out').select(); document.execCommand('copy'); PL.toast('Copied'); } });
    $('#save-txt').addEventListener('click', () => PL.download(new Blob([$('#text-out').value], { type: 'text/plain;charset=utf-8' }), PL.baseName(src.name) + '.txt'));
  };

  /* ---------- Unlock ---------- */
  T.unlock = () => {
    let file = null;
    bind(async fs => {
      file = fs.find(PL.isPdf); if (!file) return PL.toast('Please choose a PDF file.');
      showWork(); $('#file-info').textContent = `${file.name} · ${PL.fmtBytes(file.size)}`;
      try {
        const lib = await PDFDocument.load(new Uint8Array(await file.arrayBuffer()), { ignoreEncryption: true });
        if (!lib.isEncrypted) setStatus('This PDF is not password protected. You can use it as it is.', 'ok');
        else setStatus('Enter the password and press Unlock PDF.');
      } catch (e) { setStatus('Enter the password and press Unlock PDF.'); }
    });
    runBtn.addEventListener('click', () => guard(async () => {
      if (!file) throw new Error('Choose a PDF first.');
      const pw = $('#password').value; let s;
      try { s = await P.load(file, pw || undefined); }
      catch (e) { if (e.password) throw Object.assign(new Error(e.code === 2 ? 'Wrong password. Please try again.' : 'This PDF needs a password. Type it above.'), { user: true }); throw e; }
      const out = await PDFDocument.create();
      for (let i = 0; i < s.count; i++) {
        setStatus(`Unlocking page ${i + 1} of ${s.count}…`); PL.progress(prog, i / s.count);
        const c = await P.render(s, i, { scale: (+opt('quality') || 150) / 72 }), img = await P.embedCanvas(out, c, 'jpg', 0.9);
        out.addPage([c.ptW, c.ptH]).drawImage(img, { x: 0, y: 0, width: c.ptW, height: c.ptH }); c.width = c.height = 1;
      }
      P.close(s);
      await finish([await pdfBlobFile(out, PL.baseName(file.name) + '-unlocked.pdf')], 'PDF unlocked', `${s.count} pages · no password needed`);
    }));
  };

  if (T[TOOL]) T[TOOL](); else console.error('Unknown PDF tool', TOOL);
})();
