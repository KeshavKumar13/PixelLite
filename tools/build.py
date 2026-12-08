#!/usr/bin/env python3
"""PixelLite static site generator.

Builds every HTML page (home, the two hubs, all tool pages, content pages,
redirects), sitemap.xml and robots.txt from the data in this file.

    python3 tools/build.py

Edit tool names, SEO text, FAQs and the tool UI markup here, then re-run.
Shared CSS/JS live in css/pixellite.css and js/*.js.
"""
import json, os, re, html
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://pixellite.in'
TODAY = date.today().isoformat()
VERSION = '4.0'
CSS_V = '4'
JS_V = '4'
GA = 'G-QHZR2VLP4X'
PUB = 'ca-pub-1741589992062370'
CDN = {
    'pdflib': 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js',
    'pdfjs': 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
    'jszip': 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
}
esc = lambda s: html.escape(s, quote=True)

# --------------------------------------------------------------------------- icons
# 24×24 stroke icons (drawn for PixelLite).
I = {
 'compress': '<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="M14 10l7-7"/><path d="M3 21l7-7"/>',
 'resize': '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 15l6-6"/><path d="M11 9h4v4"/>',
 'crop': '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
 'convert': '<path d="M4 7h13l-3-3"/><path d="M20 17H7l3 3"/>',
 'rotate': '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
 'watermark': '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
 'upscale': '<path d="M15 3h6v6"/><path d="M21 3l-7 7"/><rect x="3" y="11" width="10" height="10" rx="2"/>',
 'blur': '<circle cx="12" cy="12" r="9"/><path d="M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',
 'meme': '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01M15 9h.01"/>',
 'editor': '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
 'image': '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>',
 'merge': '<path d="M8 3v5a4 4 0 0 0 4 4h0a4 4 0 0 1 4 4v5"/><path d="M16 3v5a4 4 0 0 1-4 4"/><path d="M13 18l3 3 3-3"/>',
 'split': '<path d="M16 3h5v5"/><path d="M8 3H3v5"/><path d="M12 22v-8.3a4 4 0 0 0-1.2-2.8L3 3"/><path d="M21 3l-6.5 6.5"/>',
 'remove': '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M9 15h6"/>',
 'extract': '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M12 18v-6"/><path d="M9 15l3 3 3-3"/>',
 'organize': '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
 'scan': '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
 'repair': '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>',
 'topdf': '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M12 12v6"/><path d="M9 15l3-3 3 3"/>',
 'fromdf': '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>',
 'text': '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
 'numbers': '<path d="M4 9h16"/><path d="M4 15h16"/><path d="M10 3L8 21"/><path d="M16 3l-2 18"/>',
 'sign': '<path d="M3 17c3-3 5-9 7-9s-1 9 2 9 3-4 5-4 2 3 4 3"/><path d="M3 21h18"/>',
 'redact': '<rect x="3" y="5" width="18" height="4" rx="1"/><rect x="3" y="11" width="12" height="4" rx="1"/><path d="M3 19h8"/>',
 'compare': '<rect x="3" y="3" width="7" height="18" rx="1"/><rect x="14" y="3" width="7" height="18" rx="1"/><path d="M10 12h4"/>',
 'unlock': '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.8-1.3"/>',
 'lock': '<path d="M20 6L9 17l-5-5"/>',
 'shield': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
 'bolt': '<path d="M13 2L3 14h9l-1 8 10-12h-9z"/>',
 'free': '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
}
def icon(name, cat='image', cls=''):
    return f'<span class="ticon {"pdf" if cat == "pdf" else ""} {cls}" aria-hidden="true"><svg viewBox="0 0 24 24">{I[name]}</svg></span>'
LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>'

# --------------------------------------------------------------------------- UI builders
def dropzone(accept, multiple=False, label='Select files', sub='or drop them here', capture=False, did='drop', iid='file-input'):
    return (f'<div class="dropzone" id="{did}"><input type="file" id="{iid}" accept="{accept}"{" multiple" if multiple else ""}{" capture=\"environment\"" if capture else ""}/>'
            f'<span class="btn btn-primary btn-lg">{label}</span><strong>{sub}</strong>'
            f'<small>Files are processed on your device and never uploaded.</small></div>')
PRIV = f'<p class="privacy-note">{LOCK}Private: your files never leave your browser.</p>'
PROG = '<div class="progress" id="progress" hidden><i></i></div><p class="status box" id="status" role="status" aria-live="polite"></p>'
RESULT = ('<div class="results" id="result" hidden><div class="result-head"><div><strong id="result-title"></strong><p id="result-sub"></p></div>'
          '<div class="cta-row" style="margin:0"><button class="btn btn-primary" id="dl-again" type="button">Download again</button><button class="btn" id="restart" type="button">Start over</button></div></div></div>')
def rng(id_, opt, label, mn, mx, val, unit='', step=1):
    return (f'<div class="opt"><label for="{id_}">{label} <span class="opt-value" data-for="{id_}">{val}{unit}</span></label>'
            f'<input type="range" id="{id_}" data-opt="{opt}" min="{mn}" max="{mx}" step="{step}" value="{val}" data-unit="{unit}"/></div>')
def sel(id_, opt, label, options, value=None, show=None, hint=''):
    o = ''.join(f'<option value="{esc(str(v))}"{" selected" if str(v) == str(value) else ""}>{esc(t)}</option>' for v, t in options)
    return f'<div class="opt"{f" data-show={chr(34)}{show}{chr(34)}" if show else ""}><label for="{id_}">{label}</label><select id="{id_}"{f" data-opt={chr(34)}{opt}{chr(34)}" if opt else ""}>{o}</select>{f"<p class=hint>{hint}</p>" if hint else ""}</div>'
def seg(opt, label, options, active=None, show=None, id_=None):
    b = ''.join(f'<button type="button" data-value="{v}"{" class=active" if v == (active or options[0][0]) else ""}>{t}</button>' for v, t in options)
    return f'<div class="opt"{f" data-show={chr(34)}{show}{chr(34)}" if show else ""}><label>{label}</label><div class="seg"{f" id={chr(34)}{id_}{chr(34)}" if id_ else ""}{f" data-opt={chr(34)}{opt}{chr(34)}" if opt else ""} role="group" aria-label="{esc(label)}">{b}</div></div>'
def chk(opt, label, checked=False, show=None, id_=None):
    return f'<label class="check"{f" data-show={chr(34)}{show}{chr(34)}" if show else ""}><input type="checkbox" data-opt="{opt}"{f" id={chr(34)}{id_}{chr(34)}" if id_ else ""}{" checked" if checked else ""}/> {label}</label>'
def txt(id_, opt, label, placeholder='', value='', show=None, typ='text', hint=''):
    return f'<div class="opt"{f" data-show={chr(34)}{show}{chr(34)}" if show else ""}><label for="{id_}">{label}</label><input type="{typ}" id="{id_}"{f" data-opt={chr(34)}{opt}{chr(34)}" if opt else ""} placeholder="{esc(placeholder)}" value="{esc(value)}"/>{f"<p class=hint>{hint}</p>" if hint else ""}</div>'
def color(id_, opt, label, value):
    return f'<div class="opt"><label for="{id_}">{label}</label><input type="color" id="{id_}"{f" data-opt={chr(34)}{opt}{chr(34)}" if opt else ""} value="{value}"/></div>'
FMT_KEEP = [('keep', 'Same as original'), ('image/jpeg', 'JPG'), ('image/png', 'PNG'), ('image/webp', 'WEBP')]
POS = '<div class="opt"><label>Position</label><div id="pos" data-initial="{0}"></div></div>'

def batch_app(tool, side, button, fmt=None, accept='image/*'):
    return (f'<div class="tool-app" id="app" data-tool="{tool}"{f" data-format={chr(34)}{fmt}{chr(34)}" if fmt else ""}>'
            + dropzone(accept, True, 'Select images', 'or drop images here · paste with Ctrl+V') +
            '<div class="workspace" id="work" hidden><div class="work-main">'
            '<div class="result-head" id="result-head" hidden><div><strong id="result-title"></strong><p id="result-sub"></p></div><button class="btn btn-primary" id="dl-all" type="button">Download all</button></div>'
            '<div class="toolbar"><span class="count" id="count"></span><span class="grow"></span><button class="btn btn-sm" id="add-more" type="button">+ Add images</button><button class="btn btn-sm btn-ghost" id="clear-all" type="button">Clear all</button></div>'
            '<div class="file-grid" id="files"></div></div>'
            f'<aside class="side" aria-label="Options"><h2>Options</h2><div id="opts">{side}</div>'
            f'<div class="side-actions"><button class="btn btn-primary btn-lg btn-block" id="run" type="button">{button}</button></div>{PROG}</aside></div>{PRIV}</div>')
def single_app(tool, side, button, fmt=True):
    f = sel('format', None, 'Save as', FMT_KEEP, 'keep').replace(' data-opt="None"', '') if fmt else ''
    return (f'<div class="tool-app" id="app" data-tool="{tool}">' + dropzone('image/*', False, 'Select image', 'or drop an image here · paste with Ctrl+V') +
            '<div class="workspace" id="work" hidden><div class="work-main"><div class="stage-wrap" id="stage"></div></div>'
            f'<aside class="side" aria-label="Options"><h2>Options</h2>{side}{f}'
            f'<div class="side-actions"><button class="btn btn-primary btn-lg btn-block" id="run" type="button">{button}</button>'
            '<div class="cta-row" style="margin:0"><button class="btn btn-sm" id="reset" type="button">Reset</button><button class="btn btn-sm" id="change" type="button">Change image</button></div></div>'
            f'<p class="status box" id="status" role="status" aria-live="polite"></p></aside></div>{PRIV}</div>')
def pdf_app(tool, main, side, button, multiple=False, accept='application/pdf,.pdf', label='Select PDF file', sub='or drop a PDF here', capture=False, side_title='Options'):
    if multiple and label == 'Select PDF file': label, sub = 'Select PDF files', 'or drop PDFs here'
    return (f'<div class="tool-app" id="app" data-tool="{tool}">' + dropzone(accept, multiple, label, sub, capture) +
            f'<div class="workspace" id="work" hidden><div class="work-main">{main}{RESULT}</div>'
            f'<aside class="side" aria-label="{side_title}"><h2>{side_title}</h2>{side}'
            f'<div class="side-actions"><button class="btn btn-primary btn-lg btn-block" id="run" type="button">{button}</button></div>{PROG}</aside></div>{PRIV}</div>')
INFO = '<p class="hint" id="file-info"></p>'
PREVIEW = '<div class="opt"><div id="preview" style="display:grid;place-items:center;background:#eef1f6;border-radius:12px;padding:12px;min-height:120px"></div></div>'
PAGES_OPT = txt('pages', 'pages', 'Pages', 'All pages (or e.g. 1-3, 5)', '', hint='Leave empty for every page.')

# --------------------------------------------------------------------------- tool definitions
T = []
def tool(**k):
    k.setdefault('scripts', []); k.setdefault('faqs', []); k.setdefault('related', []); T.append(k); return k

IMG_SCRIPTS = ['core', 'image-batch']
IMG_SINGLE = ['core', 'stage', 'image-single']
PDF_SCRIPTS = ['pdflib', 'pdfjs', 'jszip', 'core', 'stage', 'pdf-core', 'pdf-tools']

# ---- Image tools ----
tool(slug='compress-image', cat='image', group='Optimize', icon='compress', name='Compress Image',
     title='Compress Image Online Free – Reduce JPG, PNG & WEBP Size | PixelLite',
     desc='Compress JPG, PNG and WEBP images online for free. Reduce image file size in bulk without uploading – PixelLite compresses images privately in your browser.',
     h1='Compress Image', lead='Reduce the file size of JPG, PNG and WEBP images in bulk while keeping them sharp. Free, fast and private.',
     card='Shrink JPG, PNG and WEBP files while keeping quality.',
     app=batch_app('compress', sel('format', 'format', 'Output format', [('auto', 'Auto (recommended)'), ('image/jpeg', 'JPG'), ('image/webp', 'WEBP')], 'auto', hint='Auto keeps transparency and picks the smallest format.') +
         rng('q', 'quality', 'Quality', 10, 100, 75, '%') +
         sel('maxw', 'maxw', 'Maximum width', [('', 'Keep original size'), ('3840', '3840 px (4K)'), ('2560', '2560 px'), ('1920', '1920 px (Full HD)'), ('1280', '1280 px'), ('800', '800 px')], '', hint='Shrinking big photos saves the most space.'),
         'Compress images'),
     scripts=IMG_SCRIPTS + ['jszip'],
     steps=[('Add your images', 'Select or drop one or many JPG, PNG or WEBP images.'), ('Pick a quality', 'Start with 75%. Lower values give smaller files.'), ('Download', 'Save each image, or all of them as one ZIP file.')],
     about='<p>PixelLite re-encodes each image with an optimised quality level and, if you choose, scales very large photos down to a sensible width. Most phone photos shrink by 60–90% with no visible difference. If an image is already well optimised, PixelLite keeps your original instead of making it bigger.</p>',
     faqs=[('How much can I reduce an image?', 'Photos usually shrink by 60–90%. Screenshots and graphics saved as PNG may shrink less, but converting them to WEBP often helps.'),
           ('Does compression reduce quality?', 'Lossy compression removes detail that is hard to see. At 70–80% quality the difference is usually invisible. Compare the result before you delete your original.'),
           ('Are my images uploaded?', 'No. Compression runs in your browser on your own device, so your photos stay private.'),
           ('Can I compress many images at once?', 'Yes. Add as many images as you like and download them all as a ZIP file.')],
     related=['resize-image', 'convert', 'compress-pdf', 'crop-image'])
tool(slug='resize-image', cat='image', group='Optimize', icon='resize', name='Resize Image',
     title='Resize Image Online Free – Change Image Size in Pixels or % | PixelLite',
     desc='Resize JPG, PNG and WEBP images by pixels or percentage. Bulk resize photos online for free, keep the aspect ratio and process everything in your browser.',
     h1='Resize Image', lead='Change the dimensions of one or many images by exact pixels or by percentage.',
     card='Set exact pixels or a percentage, in bulk.',
     app=batch_app('resize', seg('mode', 'Resize by', [('px', 'Pixels'), ('pct', 'Percentage')]) +
         '<div class="opt-row" data-show="mode=px">' + txt('w', 'w', 'Width (px)', 'Auto', typ='number') + txt('h', 'h', 'Height (px)', 'Auto', typ='number') + '</div>' +
         chk('keep', 'Keep aspect ratio (fit inside)', True, show='mode=px') +
         '<div data-show="mode=pct">' + rng('pct', 'pct', 'Size', 5, 200, 50, '%') + '</div>' +
         chk('noup', 'Do not enlarge smaller images', True) + sel('rfmt', 'format', 'Save as', FMT_KEEP, 'keep'),
         'Resize images'),
     scripts=IMG_SCRIPTS + ['jszip'],
     steps=[('Add images', 'Select or drop the images you want to resize.'), ('Choose the size', 'Type a width and/or height in pixels, or pick a percentage.'), ('Download', 'Save the resized images one by one or as a ZIP.')],
     about='<p>With <strong>Keep aspect ratio</strong> on, PixelLite fits each image inside the width and height you enter, so nothing is stretched. Enter only a width (or only a height) and the other side is calculated for you. Large reductions use step-by-step scaling for a sharper result.</p>',
     faqs=[('How do I resize without stretching?', 'Keep “Keep aspect ratio” switched on. The image is scaled to fit inside the box you enter.'),
           ('What size should I use for websites?', 'For most websites 1200–1920 pixels wide is plenty. For social media profile pictures, 400–800 pixels is common.'),
           ('Can I make an image bigger?', 'Yes, switch off “Do not enlarge”. For better enlargements use the Upscale Image tool.')],
     related=['compress-image', 'crop-image', 'upscale-image', 'convert'])
tool(slug='upscale-image', cat='image', group='Optimize', icon='upscale', name='Upscale Image',
     title='Upscale Image Online Free – Enlarge Photos 2x, 3x, 4x | PixelLite',
     desc='Enlarge images 2x, 3x or 4x with smooth high-quality scaling and optional sharpening. Free online image upscaler that runs privately in your browser.',
     h1='Upscale Image', lead='Make small images bigger – 2×, 3× or 4× – with smooth scaling and adjustable sharpening.',
     card='Enlarge images 2×, 3× or 4× with sharpening.',
     app=batch_app('upscale', seg('factor', 'Enlarge by', [('2', '2×'), ('3', '3×'), ('4', '4×')]) + rng('sharp', 'sharpen', 'Sharpening', 0, 100, 40, '%') + sel('ufmt', 'format', 'Save as', FMT_KEEP, 'keep'), 'Upscale images'),
     scripts=IMG_SCRIPTS + ['jszip'],
     steps=[('Add images', 'Select small images, icons or photos.'), ('Choose a factor', 'Pick 2×, 3× or 4× and adjust sharpening.'), ('Download', 'Save the enlarged images.')],
     about='<p>PixelLite enlarges images with high-quality interpolation and then applies an unsharp-mask style filter to restore edge definition. It cannot invent detail that was never in the photo the way server-side AI upscalers do, but it is instant, free and private.</p>',
     faqs=[('Is this AI upscaling?', 'No. It uses high-quality scaling plus sharpening in your browser. Results are smooth and clean, but missing detail is not invented.'),
           ('What is the largest size?', 'Up to about 50 megapixels, depending on your browser and device memory.')],
     related=['resize-image', 'compress-image', 'editor', 'convert'])
tool(slug='crop-image', cat='image', group='Edit', icon='crop', name='Crop Image',
     title='Crop Image Online Free – Square, 16:9, 4:3 & Custom | PixelLite',
     desc='Crop JPG, PNG and WEBP images online. Drag to select an area or type exact pixels, use 1:1, 4:3, 16:9 and more ratios. Free and private.',
     h1='Crop Image', lead='Cut out the part of the image you want with a visual editor, preset ratios or exact pixels.',
     card='Trim images visually or with exact pixels.',
     app=single_app('crop', seg(None, 'Aspect ratio', [('free', 'Free'), ('1:1', '1:1'), ('4:3', '4:3'), ('16:9', '16:9'), ('9:16', '9:16'), ('3:2', '3:2'), ('orig', 'Orig')], id_='ratio') +
         '<div class="opt-row">' + txt('cx', None, 'X (px)', typ='number') + txt('cy', None, 'Y (px)', typ='number') + '</div><div class="opt-row">' + txt('cw', None, 'Width (px)', typ='number') + txt('ch', None, 'Height (px)', typ='number') + '</div>' +
         '<p class="hint">Drag the box or its corners. Arrow keys nudge it (Shift = 10 px).</p>', 'Crop & download'),
     scripts=IMG_SINGLE,
     steps=[('Open your image', 'Select or drop a JPG, PNG or WEBP image.'), ('Select the area', 'Drag the crop box, pick a ratio, or type exact pixels.'), ('Download', 'Save the cropped image.')],
     about='<p>Use preset aspect ratios for profile pictures (1:1), presentations and YouTube thumbnails (16:9), Instagram stories (9:16) or prints (3:2 and 4:3). The crop is pixel-exact and keeps full resolution.</p>',
     faqs=[('How do I crop to a square?', 'Choose the 1:1 ratio and drag the box over the part you want to keep.'), ('Does cropping reduce quality?', 'No. Cropping keeps the original pixels; only the area outside the box is removed.')],
     related=['resize-image', 'rotate-image', 'editor', 'crop-pdf'])
tool(slug='rotate-image', cat='image', group='Edit', icon='rotate', name='Rotate Image',
     title='Rotate Image Online Free – Rotate & Flip Photos in Bulk | PixelLite',
     desc='Rotate images 90°, 180° or 270° and flip them horizontally or vertically. Rotate many JPG, PNG and WEBP photos at once, free and private.',
     h1='Rotate Image', lead='Turn sideways photos the right way up and mirror images – one at a time or in bulk.',
     card='Rotate or flip many images at once.',
     app=batch_app('rotate', seg('angle', 'Rotation', [('90', '90° right'), ('270', '90° left'), ('180', '180°'), ('0', 'None')]) +
         chk('flipH', 'Flip horizontally (mirror)') + chk('flipV', 'Flip vertically') +
         sel('only', 'only', 'Apply to', [('all', 'All images'), ('landscape', 'Only landscape images'), ('portrait', 'Only portrait images')], 'all') + sel('rofmt', 'format', 'Save as', FMT_KEEP, 'keep'), 'Rotate images'),
     scripts=IMG_SCRIPTS + ['jszip'],
     steps=[('Add images', 'Select the photos to rotate.'), ('Choose rotation', 'Pick 90°, 180° or 270° and optional flips.'), ('Download', 'Save the rotated images or a ZIP.')],
     about='<p>Rotation is lossless in size: pixels are turned, not resampled. Use the “Apply to” filter to fix only landscape or only portrait photos in a mixed batch.</p>',
     faqs=[('Why is my photo sideways?', 'Phones store an orientation flag that some apps ignore. Rotating here bakes the correct orientation into the image.')],
     related=['crop-image', 'editor', 'rotate-pdf', 'resize-image'])
tool(slug='watermark-image', cat='image', group='Edit', icon='watermark', name='Watermark Image',
     title='Add Watermark to Image Online Free – Text or Logo | PixelLite',
     desc='Add a text or logo watermark to photos in bulk. Choose position, size, opacity, angle or tile it across the image. Free and private, no upload.',
     h1='Watermark Image', lead='Protect your photos with a text or logo watermark. Control position, size, transparency and angle.',
     card='Stamp text or a logo over your photos.',
     app=batch_app('watermark', seg('wtype', 'Watermark type', [('text', 'Text'), ('image', 'Logo image')]) +
         '<div data-show="wtype=text">' + txt('wtext', 'text', 'Text', '© Your name', '© PixelLite') + '<div class="opt-row">' + color('wcolor', 'color', 'Colour', '#ffffff') + '<div class="opt"><label>&nbsp;</label>' + chk('bold', 'Bold', True) + '</div></div></div>' +
         '<div class="opt" data-show="wtype=image"><label for="logo">Logo image</label><input type="file" id="logo" data-opt="logo" accept="image/*"/><p class="hint" data-for="logo">PNG with transparency works best.</p></div>' +
         rng('wsize', 'size', 'Size', 5, 100, 35, '%') + rng('wop', 'opacity', 'Opacity', 5, 100, 50, '%') +
         sel('wang', 'angle', 'Angle', [('0', '0°'), ('30', '30°'), ('45', '45°'), ('-45', '-45°'), ('90', '90°')], '0') +
         POS.format('br') + chk('tile', 'Repeat across the whole image') + sel('wfmt', 'format', 'Save as', FMT_KEEP, 'keep'), 'Add watermark'),
     scripts=IMG_SCRIPTS + ['jszip'],
     steps=[('Add images', 'Select the photos to protect.'), ('Design the watermark', 'Type text or pick a logo, then set size, opacity and position.'), ('Download', 'Save the watermarked images.')],
     about='<p>A semi-transparent watermark in a corner keeps photos clean, while a tiled diagonal watermark makes copying much harder. Text supports any language and emoji.</p>',
     faqs=[('Can I use my logo?', 'Yes. Choose “Logo image” and select a PNG. Transparent PNG logos look best.'), ('Can I watermark PDFs too?', 'Yes, use the Watermark PDF tool.')],
     related=['watermark-pdf', 'editor', 'compress-image', 'blur-image'])
tool(slug='blur-image', cat='image', group='Edit', icon='blur', name='Blur Image',
     title='Blur or Pixelate Part of an Image – Hide Faces & Text | PixelLite',
     desc='Blur, pixelate or black out faces, number plates and private details in photos. Select areas by dragging. Free, private and runs in your browser.',
     h1='Blur Image', lead='Hide faces, number plates, addresses or anything private by blurring or pixelating selected areas.',
     card='Hide faces, plates and private details.',
     app=single_app('blur', seg(None, 'Effect', [('blur', 'Blur'), ('pixelate', 'Pixelate'), ('black', 'Black box')], id_='bmode') +
         '<div class="opt"><label for="strength">Strength <span class="opt-value" data-for="strength">60</span></label><input type="range" id="strength" min="5" max="100" value="60"/></div>' +
         '<p class="hint">Drag on the image to add areas. Drag again to add more. Select an area and press Delete to remove it.</p>', 'Download image'),
     scripts=IMG_SINGLE,
     steps=[('Open your image', 'Select or drop a photo.'), ('Mark the areas', 'Drag over every face or detail you want to hide.'), ('Download', 'Choose blur, pixelate or black box and save.')],
     about='<p>For sensitive information such as ID numbers, choose <strong>Black box</strong> or strong pixelation – light blur can sometimes be reversed. The original photo never leaves your device.</p>',
     faqs=[('Is blurring safe for private information?', 'Strong pixelation or a black box is safest. For documents, use Redact PDF.')],
     related=['redact-pdf', 'crop-image', 'editor', 'watermark-image'])
tool(slug='meme-generator', cat='image', group='Edit', icon='meme', name='Meme Generator',
     title='Meme Generator – Add Top & Bottom Text to Any Image | PixelLite',
     desc='Make a meme from your own image. Add classic top and bottom captions with outline, choose size and colours, and download instantly. Free.',
     h1='Meme Generator', lead='Add bold top and bottom captions to any picture and share it in seconds.',
     card='Add classic top and bottom captions.',
     app=single_app('meme', '<div class="opt"><label for="top">Top text</label><textarea id="top" rows="2" placeholder="Top text"></textarea></div><div class="opt"><label for="bottom">Bottom text</label><textarea id="bottom" rows="2" placeholder="Bottom text"></textarea></div>' +
         '<div class="opt"><label for="msize">Text size</label><input type="range" id="msize" min="4" max="20" value="10"/></div><div class="opt-row">' + color('fill', None, 'Text', '#ffffff') + color('outline', None, 'Outline', '#000000') + '</div>' +
         '<label class="check"><input type="checkbox" id="caps" checked/> CAPITAL LETTERS</label>', 'Download meme'),
     scripts=IMG_SINGLE,
     steps=[('Pick an image', 'Use any photo or screenshot.'), ('Write captions', 'Type the top and bottom text.'), ('Download', 'Save the meme as JPG, PNG or WEBP.')],
     about='<p>Captions wrap automatically to fit the width and use a thick outline so they stay readable on any background.</p>',
     related=['editor', 'watermark-image', 'crop-image', 'compress-image'])
tool(slug='editor', cat='image', group='Edit', icon='editor', name='Photo Editor',
     title='Free Online Photo Editor – Crop, Resize, Filters & More | PixelLite',
     desc='Edit photos online for free: crop, resize, rotate, flip, adjust brightness, contrast, saturation and filters, with undo. Runs privately in your browser.',
     h1='Photo Editor', lead='Crop, resize, rotate and fine-tune colours with live preview and undo – all in one place.',
     card='Crop, resize, filters and colour fixes.',
     app=None, scripts=['app'],
     steps=[('Open a photo', 'Select, drop or paste an image.'), ('Edit', 'Use Resize, Crop, Filters, Rotate and Compress. Press Apply Changes to keep them.'), ('Download', 'Pick JPG, PNG or WEBP and download.')],
     about='<p>Filters stay adjustable after you apply them, and Undo (Ctrl+Z) steps back through your changes. Format and quality are applied when you download.</p>',
     faqs=[('Can I undo?', 'Yes. Use the Undo button or Ctrl+Z.'), ('Why did my transparent PNG get a white background?', 'JPG does not support transparency. Save as PNG or WEBP to keep it.')],
     related=['crop-image', 'resize-image', 'compress-image', 'blur-image'])
tool(slug='convert', cat='image', group='Convert', icon='convert', name='Convert Image',
     title='Image Converter – Convert to JPG, PNG or WEBP Online Free | PixelLite',
     desc='Convert images to JPG, PNG or WEBP in bulk. Supports PNG, JPG, WEBP, GIF, BMP and AVIF input. Free online image converter that works in your browser.',
     h1='Convert Image', lead='Convert PNG, JPG, WEBP, GIF, BMP and AVIF images to JPG, PNG or WEBP – many at once.',
     card='Turn any image into JPG, PNG or WEBP.',
     app=batch_app('convert', sel('format', 'format', 'Convert to', [('image/jpeg', 'JPG'), ('image/png', 'PNG'), ('image/webp', 'WEBP')], 'image/jpeg') +
         '<div data-show="format=image/jpeg|image/webp">' + rng('cq', 'quality', 'Quality', 10, 100, 90, '%') + '</div>' +
         '<div data-show="format=image/jpeg">' + color('bg', 'bg', 'Background for transparent areas', '#ffffff') + '</div>', 'Convert images'),
     scripts=IMG_SCRIPTS + ['jszip'],
     steps=[('Add images', 'Select or drop images in any common format.'), ('Choose the format', 'Pick JPG, PNG or WEBP and the quality.'), ('Download', 'Save the converted files or a ZIP.')],
     about='<p><strong>JPG</strong> is best for photos, <strong>PNG</strong> for screenshots, logos and transparency, and <strong>WEBP</strong> gives the smallest files for websites while supporting transparency.</p>',
     faqs=[('Which format is smallest?', 'WEBP is usually smallest, followed by JPG. PNG is lossless and larger for photos.'), ('Can I convert HEIC iPhone photos?', 'Only if your browser can open HEIC (Safari on Apple devices can). Otherwise set your iPhone camera to “Most Compatible”.')],
     related=['compress-image', 'jpg-to-pdf', 'resize-image', 'png-to-jpg'])
FORMATS = [('jpg', 'png', 'image/png'), ('png', 'jpg', 'image/jpeg'), ('webp', 'jpg', 'image/jpeg'), ('webp', 'png', 'image/png'), ('jpg', 'webp', 'image/webp'), ('png', 'webp', 'image/webp')]
WHY = {'png': 'PNG is lossless and supports transparency, ideal for screenshots, logos and images you will edit again.',
       'jpg': 'JPG opens everywhere and keeps photos small. Transparent areas are filled with a background colour you choose.',
       'webp': 'WEBP creates much smaller files than JPG or PNG at the same quality and supports transparency – perfect for websites.'}
for a, b, mime in FORMATS:
    A, B = a.upper(), b.upper()
    tool(slug=f'{a}-to-{b}', cat='image', group='Formats', icon='convert', name=f'{A} to {B}', hidden=True,
         title=f'{A} to {B} Converter – Convert {A} to {B} Online Free | PixelLite',
         desc=f'Convert {A} to {B} online for free. Batch convert {A} images to {B} in your browser – fast, private and no upload or sign-up needed.',
         h1=f'{A} to {B} Converter', lead=f'Convert one or many {A} images to {B} in seconds, right in your browser.', card=f'Convert {A} images to {B}.',
         app=batch_app('convert', sel('format', 'format', 'Convert to', [('image/jpeg', 'JPG'), ('image/png', 'PNG'), ('image/webp', 'WEBP')], mime) +
             '<div data-show="format=image/jpeg|image/webp">' + rng('cq', 'quality', 'Quality', 10, 100, 90, '%') + '</div>' +
             '<div data-show="format=image/jpeg">' + color('bg', 'bg', 'Background for transparent areas', '#ffffff') + '</div>', f'Convert to {B}', fmt=mime),
         scripts=IMG_SCRIPTS + ['jszip'],
         steps=[(f'Add {A} images', f'Select or drop your {A} files.'), (f'{B} is preselected', 'Adjust quality if you like.'), ('Download', f'Save your {B} images or a ZIP.')],
         about=f'<p>{WHY[b]}</p>',
         faqs=[(f'Is converting {A} to {B} free?', 'Yes, completely free with no limits or watermarks.'), ('Are my files uploaded?', 'No. The conversion happens in your browser.')],
         related=['convert', 'compress-image', 'jpg-to-pdf', 'resize-image'])

# ---- PDF tools ----
tool(slug='merge-pdf', cat='pdf', group='Organize PDF', icon='merge', name='Merge PDF',
     title='Merge PDF Online Free – Combine PDF Files into One | PixelLite',
     desc='Merge PDF files online for free. Combine multiple PDFs into one document in the order you want. No upload, no sign-up – runs in your browser.',
     h1='Merge PDF', lead='Combine several PDF files into one document, in exactly the order you want.', card='Combine PDFs in the order you want.',
     app=pdf_app('merge', '<div class="toolbar"><span class="count" id="count"></span><span class="grow"></span><button class="btn btn-sm" id="sort-name" type="button">Sort A–Z</button><button class="btn btn-sm" id="add-more" type="button">+ Add PDFs</button></div><div class="file-list" id="list"></div>',
                 '<p class="hint">Use ↑ ↓ to set the order. The first file comes first in the merged PDF.</p>', 'Merge PDF', multiple=True),
     scripts=PDF_SCRIPTS,
     steps=[('Select PDFs', 'Choose two or more PDF files.'), ('Set the order', 'Move files up or down, or sort A–Z.'), ('Merge', 'Download one combined PDF.')],
     about='<p>Merging copies the original pages, so text stays selectable and quality is unchanged. To reorder individual pages or remove some, use Organize PDF.</p>',
     faqs=[('Is there a file limit?', 'No fixed limit. Very large files depend on your device memory.'), ('Will quality change?', 'No. Pages are copied exactly.'), ('Can I merge password-protected PDFs?', 'Unlock them first with Unlock PDF.')],
     related=['split-pdf', 'organize-pdf', 'compress-pdf', 'jpg-to-pdf'])
tool(slug='split-pdf', cat='pdf', group='Organize PDF', icon='split', name='Split PDF',
     title='Split PDF Online Free – Separate PDF Pages or Ranges | PixelLite',
     desc='Split a PDF into several files by page ranges, every N pages, or selected pages. Free online PDF splitter that runs privately in your browser.',
     h1='Split PDF', lead='Separate a PDF into several files by page ranges, every few pages, or just the pages you pick.', card='Separate pages or ranges into new PDFs.',
     app=pdf_app('split', '<div class="page-grid" id="grid"></div>',
                 INFO + seg('mode', 'Split mode', [('ranges', 'Ranges'), ('every', 'Every N'), ('select', 'Pick pages')]) +
                 txt('ranges', None, 'Page ranges', '1-3, 4-6, 7', show='mode=ranges|select', hint='Each range becomes its own PDF. Example: 1-3, 4-6') +
                 '<div class="opt" data-show="mode=every"><label for="every">Pages per file</label><input type="number" id="every" data-opt="every" min="1" value="1"/></div>' +
                 chk('separate', 'Save each picked page as its own PDF', False, show='mode=select'), 'Split PDF'),
     scripts=PDF_SCRIPTS,
     steps=[('Select a PDF', 'Choose the file to split.'), ('Choose how', 'Enter ranges, split every N pages, or click pages.'), ('Download', 'Get the new PDFs in a ZIP.')],
     about='<p>Every new file keeps the original page content, so text remains searchable. Splitting every 1 page gives one PDF per page.</p>',
     faqs=[('How do I extract a single page?', 'Choose “Pick pages”, click the page, and press Split PDF. Or use Extract Pages.')],
     related=['extract-pages', 'remove-pages', 'merge-pdf', 'organize-pdf'])
REMOVE_SIDE = (INFO + '<p class="count hint" id="sel-count"></p>' + txt('pages-input', None, 'Pages', 'e.g. 2, 5-7') +
               '<div class="cta-row" style="margin:0"><button class="btn btn-sm" id="sel-all" type="button">All</button><button class="btn btn-sm" id="sel-none" type="button">None</button><button class="btn btn-sm" id="sel-odd" type="button">Odd</button><button class="btn btn-sm" id="sel-even" type="button">Even</button></div>')
tool(slug='remove-pages', cat='pdf', group='Organize PDF', icon='remove', name='Remove Pages',
     title='Remove Pages from PDF Online Free – Delete PDF Pages | PixelLite',
     desc='Delete pages from a PDF online for free. Click the pages to remove or type page numbers, then download the cleaned PDF. Private, no upload.',
     h1='Remove PDF Pages', lead='Delete unwanted pages from a PDF – click them or type page numbers.', card='Delete the pages you do not need.',
     app=pdf_app('remove-pages', '<div class="page-grid" id="grid"></div>', REMOVE_SIDE + '<p class="hint">Click pages to mark them for deletion. Shift-click selects a range.</p>', 'Remove pages'),
     scripts=PDF_SCRIPTS, steps=[('Select a PDF', 'Choose your file.'), ('Mark pages', 'Click the pages to delete.'), ('Download', 'Save the PDF without them.')],
     about='<p>The remaining pages are copied exactly, so nothing else changes.</p>', related=['extract-pages', 'organize-pdf', 'split-pdf', 'merge-pdf'])
tool(slug='extract-pages', cat='pdf', group='Organize PDF', icon='extract', name='Extract Pages',
     title='Extract Pages from PDF Online Free – Save Selected Pages | PixelLite',
     desc='Extract pages from a PDF into a new file. Pick pages visually or by number and download them as one PDF or separate files. Free and private.',
     h1='Extract PDF Pages', lead='Pull the pages you need out of a PDF into a new document.', card='Save selected pages as a new PDF.',
     app=pdf_app('extract-pages', '<div class="page-grid" id="grid"></div>', REMOVE_SIDE + chk('separate', 'Save each page as a separate PDF'), 'Extract pages'),
     scripts=PDF_SCRIPTS, steps=[('Select a PDF', 'Choose your file.'), ('Pick pages', 'Click the pages to keep.'), ('Download', 'Save them as a new PDF.')],
     about='<p>Useful for sending only the relevant pages of a long report, or for saving a single form page.</p>', related=['split-pdf', 'remove-pages', 'organize-pdf', 'pdf-to-jpg'])
tool(slug='organize-pdf', cat='pdf', group='Organize PDF', icon='organize', name='Organize PDF',
     title='Organize PDF Pages Online Free – Reorder, Rotate, Delete | PixelLite',
     desc='Rearrange PDF pages by drag and drop, rotate, duplicate, delete pages, insert blank pages and combine PDFs. Free online PDF organizer, no upload.',
     h1='Organize PDF', lead='Drag pages into a new order, rotate, duplicate or delete them, add blank pages and combine files.', card='Reorder, rotate and delete pages.',
     app=pdf_app('organize', '<div class="toolbar"><span class="count" id="count"></span><span class="grow"></span><button class="btn btn-sm" id="add-more" type="button">+ Add PDF</button></div><div class="page-grid" id="grid"></div>',
                 '<div class="cta-row" style="margin:0;flex-direction:column"><button class="btn" id="add-blank" type="button">Add blank page</button><button class="btn" id="rot-all" type="button">Rotate all 90°</button><button class="btn" id="reverse" type="button">Reverse order</button></div><p class="hint">Drag pages to move them. Hover a page for rotate, duplicate and delete.</p>', 'Save PDF', multiple=True),
     scripts=PDF_SCRIPTS, steps=[('Add PDFs', 'Select one or more PDF files.'), ('Arrange', 'Drag, rotate, duplicate or delete pages.'), ('Save', 'Download the organised PDF.')],
     about='<p>Pages from several PDFs can be mixed freely. Content is copied without re-compression.</p>',
     faqs=[('Can I combine pages from different PDFs?', 'Yes. Add more PDFs and drag their pages anywhere.')], related=['merge-pdf', 'rotate-pdf', 'remove-pages', 'split-pdf'])
SIZE_OPTS = (sel('psize', 'size', 'Page size', [('a4', 'A4'), ('letter', 'US Letter'), ('fit', 'Same as image')], 'a4') +
             seg('orient', 'Orientation', [('auto', 'Auto'), ('portrait', 'Portrait'), ('landscape', 'Landscape')]) +
             sel('pmargin', 'margin', 'Margin', [('0', 'None'), ('18', 'Small'), ('40', 'Large')], '18') + chk('merge', 'Merge all images into one PDF', True))
IMG_GRID = '<div class="toolbar"><span class="count" id="count"></span><span class="grow"></span><button class="btn btn-sm" id="add-more" type="button">+ Add images</button></div><div class="file-grid" id="files"></div>'
tool(slug='scan-to-pdf', cat='pdf', group='Organize PDF', icon='scan', name='Scan to PDF',
     title='Scan to PDF – Turn Phone Photos into a Clean PDF | PixelLite',
     desc='Scan documents with your phone camera and save them as a clean, high-contrast PDF. Black & white, greyscale or colour enhancement. Free, no app needed.',
     h1='Scan to PDF', lead='Photograph paper documents with your phone and turn them into a clean, readable PDF.', card='Phone photos to a clean PDF scan.',
     app=pdf_app('scan', IMG_GRID, seg('enhance', 'Enhance', [('bw', 'B&amp;W'), ('gray', 'Grey'), ('color', 'Colour'), ('none', 'Off')]) + SIZE_OPTS, 'Create PDF', multiple=True, accept='image/*', label='Take or choose photos', sub='or drop photos here', capture=True),
     scripts=PDF_SCRIPTS, steps=[('Take photos', 'On a phone, the button opens the camera. Add as many pages as you need.'), ('Enhance', 'Black & white gives the crispest text.'), ('Download', 'Save the scanned PDF.')],
     about='<p>Lay the document flat in good light and fill the frame. The enhancement boosts contrast and whitens the paper so text is easy to read and files stay small.</p>', related=['jpg-to-pdf', 'compress-pdf', 'merge-pdf', 'sign-pdf'])
tool(slug='compress-pdf', cat='pdf', group='Optimize PDF', icon='compress', name='Compress PDF',
     title='Compress PDF Online Free – Reduce PDF File Size | PixelLite',
     desc='Reduce PDF file size online for free. Choose extreme, recommended or light compression, optional black and white. Private – your PDF is never uploaded.',
     h1='Compress PDF', lead='Make PDFs smaller for email and uploads. Works best on scanned and image-heavy documents.', card='Reduce PDF size for email and uploads.',
     app=pdf_app('compress', '', INFO + PREVIEW + seg('level', 'Compression level', [('extreme', 'Extreme'), ('recommended', 'Recommended'), ('less', 'Light')], 'recommended') + chk('gray', 'Convert to black and white (smaller)') +
                 '<p class="hint">Pages are rebuilt as optimised images: text in the result cannot be selected. Keep your original.</p>', 'Compress PDF'),
     scripts=PDF_SCRIPTS, steps=[('Select a PDF', 'Choose the file to shrink.'), ('Pick a level', 'Recommended suits most files.'), ('Download', 'Save the smaller PDF.')],
     about='<p>PixelLite renders each page and stores it as an optimised JPEG at the original page size. Scanned documents often shrink by 70–90%. If the result would be bigger than your original, nothing is downloaded.</p>',
     faqs=[('Why is my PDF not getting smaller?', 'Text-only PDFs are already compact. Compression works best for scans and photos.'), ('Is it safe for confidential files?', 'Yes. The PDF never leaves your device.')],
     related=['compress-image', 'merge-pdf', 'pdf-to-jpg', 'repair-pdf'])
tool(slug='repair-pdf', cat='pdf', group='Optimize PDF', icon='repair', name='Repair PDF',
     title='Repair PDF Online Free – Fix Damaged or Corrupt PDF Files | PixelLite',
     desc='Repair damaged or corrupt PDF files online. PixelLite rebuilds the PDF structure or recovers readable pages – free, private, in your browser.',
     h1='Repair PDF', lead='Try to fix a PDF that will not open or shows errors, and recover as many pages as possible.', card='Rebuild damaged or corrupt PDFs.',
     app=pdf_app('repair', '', INFO + '<p class="hint">First the file structure is rebuilt. If that fails, readable pages are recovered as images.</p>', 'Repair PDF'),
     scripts=PDF_SCRIPTS, steps=[('Select the PDF', 'Choose the damaged file.'), ('Repair', 'PixelLite rebuilds the structure.'), ('Download', 'Save the repaired PDF.')],
     about='<p>Many “broken” PDFs have a damaged cross-reference table or were cut off while downloading. Rebuilding often fixes them. Truly incomplete files can only be partly recovered.</p>', related=['compress-pdf', 'unlock-pdf', 'organize-pdf', 'pdf-to-jpg'])
tool(slug='jpg-to-pdf', cat='pdf', group='Convert PDF', icon='topdf', name='JPG to PDF',
     title='JPG to PDF Converter – Convert Images to PDF Online Free | PixelLite',
     desc='Convert JPG, PNG, WEBP and other images to PDF. Set A4 or Letter page size, orientation and margins, merge into one PDF. Free and private.',
     h1='JPG to PDF', lead='Turn JPG, PNG and other images into a PDF – one file or one PDF per image.', card='Turn images into a PDF document.',
     app=pdf_app('jpg-to-pdf', IMG_GRID, SIZE_OPTS, 'Convert to PDF', multiple=True, accept='image/*', label='Select images', sub='or drop images here'),
     scripts=PDF_SCRIPTS, steps=[('Add images', 'Select JPG, PNG or WEBP images.'), ('Arrange', 'Order the images and pick page size and margins.'), ('Convert', 'Download your PDF.')],
     about='<p>Phone photos are automatically turned the right way up. JPG images are embedded without re-compression for the best quality.</p>',
     faqs=[('Can I convert PNG to PDF?', 'Yes. JPG, PNG, WEBP, GIF, BMP and AVIF all work.'), ('Each image on its own page?', 'Yes. Untick “Merge all images into one PDF” to get separate files.')], related=['scan-to-pdf', 'pdf-to-jpg', 'merge-pdf', 'compress-pdf'])
tool(slug='pdf-to-jpg', cat='pdf', group='Convert PDF', icon='fromdf', name='PDF to JPG',
     title='PDF to JPG Converter – Convert PDF Pages to Images Free | PixelLite',
     desc='Convert PDF pages to JPG or PNG images in high resolution (up to 300 DPI). Download single pages or all as a ZIP. Free, private, no upload.',
     h1='PDF to JPG', lead='Save every PDF page – or just the ones you choose – as a high-quality JPG or PNG image.', card='Save PDF pages as JPG or PNG images.',
     app=pdf_app('pdf-to-jpg', '<div class="file-grid" id="out-grid"></div>', INFO + PREVIEW + sel('ifmt', 'format', 'Image format', [('image/jpeg', 'JPG'), ('image/png', 'PNG')], 'image/jpeg') +
                 sel('dpi', 'dpi', 'Resolution', [('72', 'Screen (72 DPI)'), ('150', 'Standard (150 DPI)'), ('300', 'Print (300 DPI)')], '150') + PAGES_OPT, 'Convert to images'),
     scripts=PDF_SCRIPTS, steps=[('Select a PDF', 'Choose your PDF file.'), ('Pick format and quality', 'JPG for small files, PNG for sharp text. 300 DPI for printing.'), ('Download', 'Get a ZIP of all pages or single images.')],
     about='<p>Each page is rendered at the resolution you choose. 150 DPI suits screens and sharing; 300 DPI is ideal for printing.</p>', related=['jpg-to-pdf', 'pdf-to-text', 'compress-pdf', 'split-pdf'])
tool(slug='pdf-to-text', cat='pdf', group='Convert PDF', icon='text', name='PDF to Text',
     title='PDF to Text – Extract Text from PDF Online Free | PixelLite',
     desc='Extract all text from a PDF and copy it or save it as a .txt file. Free online PDF text extractor that runs privately in your browser.',
     h1='PDF to Text', lead='Pull the text out of a PDF to copy, search or reuse it.', card='Extract the text from any PDF.',
     app=pdf_app('pdf-to-text', '<div id="text-wrap" hidden><textarea class="text-out" id="text-out" aria-label="Extracted text"></textarea><div class="cta-row"><button class="btn btn-primary" id="copy" type="button">Copy text</button><button class="btn" id="save-txt" type="button">Download .txt</button></div></div>',
                 INFO + chk('markers', 'Add page markers', True), 'Extract text'),
     scripts=PDF_SCRIPTS, steps=[('Select a PDF', 'Choose a PDF with selectable text.'), ('Extract', 'Text is read page by page.'), ('Copy or save', 'Copy it or download a .txt file.')],
     about='<p>This works for PDFs created from documents. Scanned PDFs contain only pictures of text and need OCR software instead.</p>', related=['pdf-to-jpg', 'split-pdf', 'compress-pdf', 'redact-pdf'])
tool(slug='rotate-pdf', cat='pdf', group='Edit PDF', icon='rotate', name='Rotate PDF',
     title='Rotate PDF Online Free – Rotate PDF Pages Permanently | PixelLite',
     desc='Rotate all or selected PDF pages 90° left or right and save them permanently. Free online PDF rotator, no upload or sign-up needed.',
     h1='Rotate PDF', lead='Turn PDF pages the right way up and save the rotation permanently.', card='Fix sideways or upside-down pages.',
     app=pdf_app('rotate', '<div class="page-grid" id="grid"></div>', INFO + '<div class="cta-row" style="margin:0"><button class="btn" id="rot-left" type="button">↺ Left</button><button class="btn" id="rot-right" type="button">↻ Right</button><button class="btn btn-ghost" id="rot-reset" type="button">Reset</button></div><p class="hint">With pages selected, only they rotate. With none selected, all pages rotate. Use ↻ on a page to rotate just that one.</p>', 'Save rotated PDF'),
     scripts=PDF_SCRIPTS, steps=[('Select a PDF', 'Choose your file.'), ('Rotate', 'Rotate all pages or click the ↻ on single pages.'), ('Save', 'Download the rotated PDF.')],
     about='<p>Rotation is stored in the PDF without re-rendering, so quality and text selection are unchanged.</p>', related=['organize-pdf', 'rotate-image', 'crop-pdf', 'merge-pdf'])
tool(slug='add-page-numbers', cat='pdf', group='Edit PDF', icon='numbers', name='Add Page Numbers',
     title='Add Page Numbers to PDF Online Free | PixelLite',
     desc='Add page numbers to a PDF. Choose position, format (1, Page 1, 1 of 10), start number, size and pages. Free online tool, runs in your browser.',
     h1='Add Page Numbers', lead='Number your PDF pages with the position, style and starting number you want.', card='Number pages with your choice of style.',
     app=pdf_app('page-numbers', '', INFO + PREVIEW + POS.format('bc') +
                 sel('fmt', 'fmt', 'Format', [('{n}', '1'), ('Page {n}', 'Page 1'), ('{n} / {total}', '1 / 10'), ('Page {n} of {total}', 'Page 1 of 10'), ('- {n} -', '- 1 -')], '{n}') +
                 '<div class="opt-row">' + txt('start', 'start', 'Start at', '1', '1', typ='number') + txt('nsize', 'size', 'Font size', '11', '11', typ='number') + '</div>' +
                 '<div class="opt-row">' + txt('nmargin', 'margin', 'Margin (pt)', '24', '24', typ='number') + color('ncolor', 'color', 'Colour', '#333333') + '</div>' +
                 chk('bold', 'Bold') + chk('mirror', 'Mirror left/right on even pages (books)') + PAGES_OPT, 'Add page numbers'),
     scripts=PDF_SCRIPTS, steps=[('Select a PDF', 'Choose your file.'), ('Style the numbers', 'Pick position, format and start number.'), ('Download', 'Save the numbered PDF.')],
     about='<p>Numbers are placed correctly even on rotated pages. Use “Pages” to skip a cover page, for example 2- to start numbering from page 2.</p>', related=['watermark-pdf', 'edit-pdf', 'organize-pdf', 'merge-pdf'])
tool(slug='watermark-pdf', cat='pdf', group='Edit PDF', icon='watermark', name='Watermark PDF',
     title='Add Watermark to PDF Online Free – Text or Image | PixelLite',
     desc='Stamp a text or image watermark on PDF pages. Set position, size, transparency, angle or tile it. Free online PDF watermark tool, no upload.',
     h1='Watermark PDF', lead='Stamp text like “CONFIDENTIAL” or your logo across PDF pages.', card='Stamp text or a logo on every page.',
     app=pdf_app('watermark', '', INFO + PREVIEW + seg('wtype', 'Type', [('text', 'Text'), ('image', 'Image')]) +
                 '<div data-show="wtype=text">' + txt('wtext', 'text', 'Text', 'CONFIDENTIAL', 'CONFIDENTIAL') + '<div class="opt-row">' + color('wcolor', 'color', 'Colour', '#e0352b') + '<div class="opt"><label>&nbsp;</label>' + chk('bold', 'Bold', True) + '</div></div></div>' +
                 '<div class="opt" data-show="wtype=image"><label for="logo">Image</label><input type="file" id="logo" accept="image/*"/><p class="hint" data-for="logo">PNG with transparency works best.</p></div>' +
                 rng('wsize', 'wsize', 'Size (% of page width)', 10, 100, 60, '%') + rng('opacity', 'opacity', 'Opacity', 5, 100, 30, '%') +
                 sel('angle', 'angle', 'Angle', [('0', '0°'), ('45', '45°'), ('-45', '-45°'), ('90', '90°')], '45') + POS.format('mc') + chk('tile', 'Repeat across the page') + PAGES_OPT, 'Add watermark'),
     scripts=PDF_SCRIPTS, steps=[('Select a PDF', 'Choose your file.'), ('Design the watermark', 'Text or image, size, opacity and angle.'), ('Download', 'Save the watermarked PDF.')],
     about='<p>The watermark is added on top of the existing page content and works on rotated pages. Text supports any language.</p>', related=['add-page-numbers', 'watermark-image', 'sign-pdf', 'edit-pdf'])
tool(slug='crop-pdf', cat='pdf', group='Edit PDF', icon='crop', name='Crop PDF',
     title='Crop PDF Online Free – Trim PDF Margins | PixelLite',
     desc='Crop PDF pages visually: drag a box to trim margins on all pages or one page. Free online PDF cropper that works in your browser.',
     h1='Crop PDF', lead='Trim white margins or cut PDF pages down to the area you need.', card='Trim margins or select an area.',
     app=pdf_app('crop', '<div id="viewer"></div>', INFO + seg('apply', 'Apply to', [('all', 'All pages'), ('current', 'This page only')]) + '<p class="hint">Drag the box and its corners to choose the area to keep.</p>', 'Crop PDF'),
     scripts=PDF_SCRIPTS, steps=[('Select a PDF', 'Choose your file.'), ('Draw the crop box', 'Drag to select the area to keep.'), ('Download', 'Save the cropped PDF.')],
     about='<p>Cropping changes the visible page area (the crop box). Content outside it is hidden from view and printing.</p>', related=['crop-image', 'organize-pdf', 'rotate-pdf', 'edit-pdf'])
tool(slug='edit-pdf', cat='pdf', group='Edit PDF', icon='editor', name='Edit PDF',
     title='Edit PDF Online Free – Add Text, Images, Shapes & Drawings | PixelLite',
     desc='Edit PDF files online: add text, images, rectangles, highlights, white-out and freehand drawing. Free PDF editor that keeps your file private.',
     h1='Edit PDF', lead='Add text, images, highlights, shapes, white-out and freehand drawing to any PDF page.', card='Add text, images, shapes and drawings.',
     app=pdf_app('edit', '<div class="tool-palette" id="palette" role="toolbar" aria-label="Editing tools" style="margin-bottom:12px"><button type="button" data-mode="select">↖ Select</button><button type="button" data-mode="text">T Text</button><button type="button" data-mode="image">🖼 Image</button><button type="button" data-mode="draw">✎ Draw</button><button type="button" data-mode="rect">▭ Box</button><button type="button" data-mode="highlight">▮ Highlight</button><button type="button" data-mode="whiteout">◻ White-out</button></div><input type="file" id="img-input" accept="image/*" hidden/><div id="viewer"></div>',
                 INFO + '<div id="text-opts">' + txt('text-val', None, 'Text to add', 'Type, then click the page', '') + '<div class="opt-row">' + sel('fsize', None, 'Size', [('10', '10'), ('12', '12'), ('16', '16'), ('20', '20'), ('28', '28'), ('40', '40')], '16').replace(' data-opt="None"', '') + '<div class="opt"><label>Style</label><label class="check"><input type="checkbox" id="bold"/> Bold</label><label class="check"><input type="checkbox" id="italic"/> Italic</label></div></div></div>' +
                 color('color', None, 'Colour', '#1f2430') + '<div class="opt"><label for="pen">Pen size</label><input type="range" id="pen" min="1" max="8" value="2"/></div>' +
                 '<p class="hint">Select an item to move or resize it; press Delete to remove it. Items are kept per page.</p>', 'Save PDF'),
     scripts=PDF_SCRIPTS, steps=[('Open a PDF', 'Select the file to edit.'), ('Add content', 'Pick a tool and click or drag on the page.'), ('Save', 'Download the edited PDF.')],
     about='<p>Added text supports every language. Use white-out to cover something and type new text on top. To change existing text in the PDF itself, the original document is needed.</p>',
     faqs=[('Can I change existing text?', 'You can cover it with white-out and type over it. True text editing needs the original Word or source file.')], related=['sign-pdf', 'redact-pdf', 'watermark-pdf', 'add-page-numbers'])
tool(slug='sign-pdf', cat='pdf', group='PDF Security', icon='sign', name='Sign PDF',
     title='Sign PDF Online Free – Draw, Type or Upload Signature | PixelLite',
     desc='Sign PDF documents online for free. Draw, type or upload your signature, add the date and place it anywhere. Your document stays on your device.',
     h1='Sign PDF', lead='Draw, type or upload your signature and place it on any page – with the date if you need it.', card='Draw, type or upload a signature.',
     app=pdf_app('sign', '<div id="viewer"></div>',
                 INFO + seg(None, 'Create signature', [('draw', 'Draw'), ('type', 'Type'), ('upload', 'Upload')], id_='sig-mode') +
                 '<div class="opt" data-sig="draw"><canvas class="sig-pad" id="pad" aria-label="Signature pad"></canvas><button class="btn btn-sm btn-ghost" id="pad-clear" type="button">Clear</button></div>' +
                 '<div data-sig="type" hidden>' + txt('sig-text', None, 'Your name', 'Your name') + sel('sig-font', None, 'Style', [('"Segoe Script","Brush Script MT","Lucida Handwriting",cursive', 'Script'), ('"Bradley Hand","Comic Sans MS",cursive', 'Hand'), ('Georgia,serif', 'Serif')], '').replace(' data-opt="None"', '') + '</div>' +
                 '<div data-sig="upload" hidden><div class="opt"><label for="sig-file">Signature image</label><input type="file" id="sig-file" accept="image/*"/></div>' + chk('whitebg', 'Remove white background', True) + '</div>' +
                 color('ink', None, 'Ink colour', '#1b2a8a') + '<button class="btn" id="sig-create" type="button">Use this signature</button><div class="sig-preview" id="sigs"></div>' +
                 '<div class="cta-row" style="margin:0"><button class="btn btn-primary" id="place" type="button" disabled>Place on page</button><button class="btn" id="add-date" type="button">Add date</button></div>', 'Save signed PDF', side_title='Signature'),
     scripts=PDF_SCRIPTS, steps=[('Open the PDF', 'Select the document to sign.'), ('Create your signature', 'Draw, type or upload it.'), ('Place and save', 'Drag it into position and download.')],
     about='<p>This adds a visual signature, like signing a printout. It is not a certificate-based digital signature. Your signature image is never uploaded or stored.</p>',
     faqs=[('Is this legally binding?', 'Simple electronic signatures are accepted for many everyday documents, but rules vary by country and document type. Check if a certified digital signature is required.')], related=['edit-pdf', 'scan-to-pdf', 'redact-pdf', 'merge-pdf'])
tool(slug='redact-pdf', cat='pdf', group='PDF Security', icon='redact', name='Redact PDF',
     title='Redact PDF Online Free – Permanently Black Out Text | PixelLite',
     desc='Permanently black out sensitive text and images in a PDF. Search for words or draw boxes; redacted pages are flattened so the content is really gone.',
     h1='Redact PDF', lead='Permanently hide names, numbers and other sensitive details – search for text or draw boxes.', card='Permanently black out sensitive info.',
     app=pdf_app('redact', '<div id="viewer"></div>', INFO + txt('find', None, 'Find text to redact', 'e.g. a name or account number') + '<button class="btn" id="find-btn" type="button">Find &amp; mark all</button><p class="hint">Or drag on the page to draw boxes. Pages with redactions are flattened to images so hidden content cannot be copied back.</p>', 'Redact & download'),
     scripts=PDF_SCRIPTS, steps=[('Open the PDF', 'Select your document.'), ('Mark sensitive content', 'Search for words or draw boxes.'), ('Download', 'Save the redacted PDF.')],
     about='<p>Unlike drawing a black rectangle in a normal editor, PixelLite flattens every redacted page, so the text underneath is removed rather than just covered. Metadata such as title and author is also cleared.</p>', related=['blur-image', 'edit-pdf', 'sign-pdf', 'compare-pdf'])
tool(slug='compare-pdf', cat='pdf', group='PDF Security', icon='compare', name='Compare PDF',
     title='Compare PDF Files Online Free – Find Differences | PixelLite',
     desc='Compare two PDF files side by side and highlight the differences page by page. Free online PDF comparison that runs privately in your browser.',
     h1='Compare PDF', lead='Put two versions of a document side by side and see what changed, highlighted in red.', card='Spot differences between two versions.',
     app=('<div class="tool-app" id="app" data-tool="compare"><div class="opt-row" style="gap:14px">' +
          dropzone('application/pdf,.pdf', False, 'Original PDF', 'Select or drop', did='drop-0', iid='file-0') + dropzone('application/pdf,.pdf', False, 'Changed PDF', 'Select or drop', did='drop-1', iid='file-1') +
          '</div><div id="work" hidden style="margin-top:18px"><div class="toolbar"><button class="btn btn-sm" id="prev" type="button">← Prev</button><span class="count" id="pinfo"></span><button class="btn btn-sm" id="next" type="button">Next →</button><span class="grow"></span>' + chk('highlight', 'Highlight differences', True) + '</div>' +
          '<p class="status box" id="status" role="status" aria-live="polite"></p><div class="compare-view" id="cmp"><figure><figcaption>Original</figcaption><div id="cv-a"></div></figure><figure><figcaption>Changed</figcaption><div id="cv-b"></div></figure></div></div>' + PRIV + '</div>'),
     scripts=PDF_SCRIPTS, steps=[('Add both files', 'Select the original and the changed PDF.'), ('Review', 'Differences are highlighted in red on each page.'), ('Browse pages', 'Use Prev and Next to check every page.')],
     about='<p>The comparison is visual, so it catches changed words, moved images and layout differences alike.</p>', related=['redact-pdf', 'pdf-to-text', 'merge-pdf', 'edit-pdf'])
tool(slug='unlock-pdf', cat='pdf', group='PDF Security', icon='unlock', name='Unlock PDF',
     title='Unlock PDF Online Free – Remove PDF Password | PixelLite',
     desc='Remove the password from a PDF you are allowed to open. Enter the password once and save an unlocked copy. Free and private, runs in your browser.',
     h1='Unlock PDF', lead='Save a copy of a password-protected PDF that opens without the password.', card='Remove a known password from a PDF.',
     app=pdf_app('unlock', '', INFO + txt('password', None, 'PDF password', '', typ='password') + sel('uq', 'quality', 'Quality', [('150', 'Standard'), ('200', 'High'), ('300', 'Print')], '200') +
                 '<p class="hint">You need the password. Pages are saved as high-quality images, so text in the copy is not selectable.</p>', 'Unlock PDF'),
     scripts=PDF_SCRIPTS, steps=[('Select the PDF', 'Choose the protected file.'), ('Enter the password', 'Type the password you use to open it.'), ('Download', 'Save the unlocked copy.')],
     about='<p>Only unlock documents you own or have permission to use. PixelLite cannot crack unknown passwords.</p>', related=['repair-pdf', 'compress-pdf', 'merge-pdf', 'pdf-to-jpg'])

BY = {t['slug']: t for t in T}
def url(slug): return 'index.html' if slug == 'index' else f'{slug}.html'
def cat_tools(cat, visible=True): return [t for t in T if t['cat'] == cat and (not visible or not t.get('hidden'))]
GROUPS = {'image': ['Optimize', 'Edit', 'Convert'], 'pdf': ['Organize PDF', 'Optimize PDF', 'Convert PDF', 'Edit PDF', 'PDF Security']}

# --------------------------------------------------------------------------- page chrome
def mega(cat):
    hub = 'image-tools.html' if cat == 'image' else 'pdf-tools.html'
    out = ''
    for g in GROUPS[cat]:
        out += f'<div class="mega-group">{g.replace(" PDF", "")}</div>'
        for t in cat_tools(cat):
            if t['group'] == g: out += f'<a href="{url(t["slug"])}">{icon(t["icon"], cat)}{t["name"]}</a>'
    title = 'Image tools' if cat == 'image' else 'PDF tools'
    return f'<div class="mega" role="menu"><div class="mega-head"><strong>{title}</strong><a href="{hub}">See all {title.lower()} →</a></div><div class="mega-grid">{out}</div></div>'
def header(active=None):
    def cur(x): return ' aria-current="page"' if active == x else ''
    return ('<header class="site-header"><div class="wrap bar">'
            '<a class="brand" href="index.html" aria-label="PixelLite home"><span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="brand-name">Pixel<span>Lite</span></span></a>'
            '<nav class="main-nav" aria-label="Main">'
            f'<div class="nav-item"><button class="nav-link" type="button" aria-expanded="false"{cur("image")}><span class="nav-dot img"></span>Image tools<span class="caret"></span></button>{mega("image")}</div>'
            f'<div class="nav-item"><button class="nav-link" type="button" aria-expanded="false"{cur("pdf")}><span class="nav-dot pdf"></span>PDF tools<span class="caret"></span></button>{mega("pdf")}</div>'
            f'<a class="nav-link" href="guide.html"{cur("guide")}>Guide</a><a class="nav-link" href="faq.html"{cur("faq")}>FAQ</a><a class="nav-link" href="about.html"{cur("about")}>About</a>'
            '</nav><div class="header-cta"><a class="btn btn-sm" href="compress-image.html">Compress image</a><a class="btn btn-sm btn-primary" href="merge-pdf.html" style="--accent:var(--pdf);--accent-2:var(--pdf-2)">Merge PDF</a></div>'
            '<button class="menu-toggle" type="button" aria-label="Open menu" aria-expanded="false"><span></span></button></div></header>')
def footer():
    il = ''.join(f'<li><a href="{url(t["slug"])}">{t["name"]}</a></li>' for t in cat_tools('image'))
    pl = ''.join(f'<li><a href="{url(t["slug"])}">{t["name"]}</a></li>' for t in cat_tools('pdf'))
    fl = ''.join(f'<li><a href="{url(t["slug"])}">{t["name"]}</a></li>' for t in T if t.get('hidden'))
    return ('<footer class="site-footer"><div class="wrap"><div class="foot-grid">'
            '<div class="foot-brand"><a class="brand" href="index.html"><span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="brand-name">Pixel<span>Lite</span></span></a>'
            '<p>Free image and PDF tools that run entirely in your browser. Your files never leave your device.</p>'
            f'<ul><li><a href="about.html">About</a></li><li><a href="guide.html">Guide</a></li><li><a href="faq.html">FAQ</a></li><li><a href="contact.html">Contact</a></li><li><a href="privacy.html">Privacy policy</a></li></ul></div>'
            f'<div class="foot-cols-2"><h4><a href="image-tools.html">Image tools</a></h4><ul>{il}</ul></div>'
            f'<div class="foot-cols-2"><h4><a href="pdf-tools.html">PDF tools</a></h4><ul>{pl}</ul></div>'
            f'<div><h4>Converters</h4><ul>{fl}</ul></div></div>'
            f'<div class="foot-bottom"><span>© <span data-year>{date.today().year}</span> PixelLite · pixellite.in</span><span>v{VERSION} · Files are processed locally in your browser</span></div></div></footer>')
AD_NATIVE = ('<div class="pixellite-ad-shell pixellite-ad-native-shell"><div aria-label="Advertisement" class="pixellite-ad pixellite-ad-native">'
             '<script async="async" data-cfasync="false" src="https://bauval.org/21/f170b91d2f6ef4279b1cff9d2c36b961"></script><div id="container-f170b91d2f6ef4279b1cff9d2c36b961"></div></div><div class="pixellite-ad-label">Advertisement</div></div>')
def ad_banner(key, w, h, cls):
    return (f'<div class="pixellite-ad-shell {cls}-shell"><div aria-label="Advertisement" class="pixellite-ad {cls}">'
            f"<script>atOptions = {{'key' : '{key}','format' : 'iframe','height' : {h},'width' : {w},'params' : {{}}}};</script>"
            f'<script src="https://bauval.org/22/{key}"></script></div><div class="pixellite-ad-label">Advertisement</div></div>')
ADS_BOTTOM = ad_banner('e1ef0e82020e47eee202584f45134dca', 468, 60, 'pixellite-ad-468x60') + ad_banner('09272a64c79dff749523dec9e9bd72fc', 300, 250, 'pixellite-ad-300x250')

def page(path, title, desc, body, cat=None, active=None, jsonld=(), scripts=(), robots='index,follow,max-image-preview:large', canonical=True, preload_libs=False):
    canon = f'{SITE}/' if path == 'index.html' else f'{SITE}/{path}'
    js = []
    for s in scripts:
        if s in CDN: js.append(f'<script src="{CDN[s]}" defer></script>')
        else: js.append(f'<script src="js/{s}.js?v={JS_V}" defer></script>')
    ld = ''.join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False, separators=(",", ":"))}</script>' for x in jsonld)
    pre = '<link rel="preconnect" href="https://cdnjs.cloudflare.com" crossorigin/>' if any(s in CDN for s in scripts) else ''
    doc = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}"/>
<meta name="robots" content="{robots}"/>
{f'<link rel="canonical" href="{canon}"/>' if canonical else ''}
<meta property="og:type" content="website"/><meta property="og:site_name" content="PixelLite"/><meta property="og:url" content="{canon}"/>
<meta property="og:title" content="{esc(title)}"/><meta property="og:description" content="{esc(desc)}"/>
<meta property="og:image" content="{SITE}/assets/pixellite-og.png"/><meta property="og:image:width" content="1200"/><meta property="og:image:height" content="630"/>
<meta name="twitter:card" content="summary_large_image"/><meta name="twitter:title" content="{esc(title)}"/><meta name="twitter:description" content="{esc(desc)}"/><meta name="twitter:image" content="{SITE}/assets/pixellite-og.png"/>
<meta name="theme-color" content="#4f46e5"/>
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml"/><link rel="apple-touch-icon" href="assets/apple-touch-icon.png"/>
{pre}<link rel="stylesheet" href="css/pixellite.css?v={CSS_V}"/>
{ld}
<script>
window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments);}}
gtag('consent','default',{{'ad_storage':'granted','ad_user_data':'granted','ad_personalization':'granted','analytics_storage':'granted'}});
gtag('consent','default',{{'ad_storage':'denied','ad_user_data':'denied','ad_personalization':'denied','analytics_storage':'denied','wait_for_update':500,'region':['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH']}});
gtag('js',new Date());gtag('config','{GA}');
</script>
<script async src="https://www.googletagmanager.com/gtag/js?id={GA}"></script>
<script async crossorigin="anonymous" src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={PUB}"></script>
</head>
<body{f' class="cat-{cat}"' if cat else ''}>
<a class="skip-link" href="#main">Skip to content</a>
{header(active)}
<main id="main">
{body}
</main>
{ADS_BOTTOM}
{footer()}
{''.join(js)}
<script src="js/site.js?v={JS_V}" defer></script>
</body>
</html>
'''
    with open(os.path.join(ROOT, path), 'w', encoding='utf-8') as f: f.write(doc)
    PAGES.append((path, robots.startswith('index')))
PAGES = []

def crumbs(items):
    vis = '<nav class="breadcrumb" aria-label="Breadcrumb">' + '<span>/</span>'.join(f'<a href="{u}">{n}</a>' if u else f'<span aria-current="page" style="margin:0;color:var(--text)">{n}</span>' for n, u in items) + '</nav>'
    ld = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': n, **({'item': f'{SITE}/{u}' if u != 'index.html' else f'{SITE}/'} if u else {})} for i, (n, u) in enumerate(items)]}
    return vis, ld
def tool_card(t):
    return f'<a class="tool-card" href="{url(t["slug"])}">{icon(t["icon"], t["cat"])}<h3>{t["name"]}</h3><p>{t["card"]}</p></a>'
def grid_for(cat, groups=True):
    out = ''
    for g in GROUPS[cat]:
        if groups: out += f'<div class="group-label">{g}</div>'
        out += ''.join(tool_card(t) for t in cat_tools(cat) if t['group'] == g)
    return f'<div class="tool-grid">{out}</div>'

# --------------------------------------------------------------------------- editor markup (kept from the original editor)
EDITOR_APP = '''<div class="tool-app">
<div class="editor-upload-card"><div class="dropzone" id="drop"><input accept="image/*" hidden="" id="file" type="file"/><button class="btn btn-primary btn-lg" id="choose" type="button" style="pointer-events:auto">Select image</button><strong>or drop an image here · paste with Ctrl+V</strong><small>Files are processed on your device and never uploaded.</small></div></div>
<div class="editor" hidden="" id="editor">
<div>
<div class="toolbar"><button class="btn" disabled="" id="undo" title="Undo last applied change (Ctrl+Z)" type="button">Undo</button><button class="btn" id="reset" title="Go back to the original image" type="button">Reset</button><button class="btn" id="clear" type="button">Remove</button></div>
<div class="preview" id="preview"><canvas id="canvas"></canvas><div aria-hidden="true" id="cropOverlay"></div></div>
</div>
<aside class="panel">
<div aria-label="Editor tools" class="editor-feature-tabs">
<button class="editor-feature active" data-open-section="Resize" type="button"><span class="editor-feature-icon">↗</span><strong>Resize</strong></button>
<button class="editor-feature" data-open-section="Crop" type="button"><span class="editor-feature-icon">✂</span><strong>Crop</strong></button>
<button class="editor-feature" data-open-section="Filters" type="button"><span class="editor-feature-icon">☷</span><strong>Filters</strong></button>
<button class="editor-feature" data-open-section="Rotate" type="button"><span class="editor-feature-icon">↻</span><strong>Rotate</strong></button>
<button class="editor-feature" data-open-section="Compress" type="button"><span class="editor-feature-icon">↓</span><strong>Export</strong></button>
</div>
<div class="accordion" id="controlsAccordion">
<section class="accordion-item open" data-section="Resize"><button aria-expanded="true" class="accordion-trigger" type="button">Resize</button><div class="accordion-content"><div class="accordion-content-inner">
<div class="row"><div><label for="w">Width (px)</label><input id="w" max="16000" min="1" type="number"/></div><div><label for="h">Height (px)</label><input id="h" max="16000" min="1" type="number"/></div></div>
<label class="check"><input checked="" id="lock" type="checkbox"/> Lock aspect ratio</label></div></div></section>
<section class="accordion-item" data-section="Crop"><button aria-expanded="false" class="accordion-trigger" type="button">Crop</button><div class="accordion-content"><div class="accordion-content-inner">
<label for="aspect">Aspect ratio</label><select id="aspect"><option value="free">Free</option><option value="1">1:1 Square</option><option value="1.3333">4:3</option><option value="1.7778">16:9</option><option value=".6667">2:3</option></select>
<p class="stats">Drag on the preview to select the area to keep, then press Apply Changes. For more crop options use <a href="crop-image.html">Crop Image</a>.</p></div></div></section>
<section class="accordion-item" data-section="Filters"><button aria-expanded="false" class="accordion-trigger" type="button">Filters</button><div class="accordion-content"><div class="accordion-content-inner">
<div class="filter-control"><label for="blur">Blur <span id="blurv">0px</span></label><input id="blur" max="20" min="0" type="range" value="0"/></div>
<div class="filter-control"><label for="brightness">Brightness <span id="bv">100%</span></label><input id="brightness" max="150" min="50" type="range" value="100"/></div>
<div class="filter-control"><label for="contrast">Contrast <span id="cv">100%</span></label><input id="contrast" max="150" min="50" type="range" value="100"/></div>
<div class="filter-control"><label for="grayscale">Grayscale <span id="grayv">0%</span></label><input id="grayscale" max="100" min="0" type="range" value="0"/></div>
<div class="filter-control"><label for="hue">Hue <span id="huev">0°</span></label><input id="hue" max="360" min="0" type="range" value="0"/></div>
<div class="filter-control"><label for="invert">Invert <span id="invertv">0%</span></label><input id="invert" max="100" min="0" type="range" value="0"/></div>
<div class="filter-control"><label for="opacity">Opacity <span id="opacityv">100%</span></label><input id="opacity" max="100" min="0" type="range" value="100"/></div>
<div class="filter-control"><label for="saturation">Saturation <span id="sv">100%</span></label><input id="saturation" max="200" min="0" type="range" value="100"/></div>
<div class="filter-control"><label for="sepia">Sepia <span id="sepiav">0%</span></label><input id="sepia" max="100" min="0" type="range" value="0"/></div>
<div class="filter-control"><label for="shadow">Drop shadow <span id="shadowv">0px</span></label><input id="shadow" max="20" min="0" type="range" value="0"/></div>
<p class="stats filter-note">Move a slider to preview. Filters stay adjustable after you apply them.</p></div></div></section>
<section class="accordion-item" data-section="Rotate"><button aria-expanded="false" class="accordion-trigger" type="button">Rotate</button><div class="accordion-content"><div class="accordion-content-inner">
<label for="rotation">Rotation</label><select id="rotation"><option value="0">0°</option><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select>
<label class="check"><input id="flipH" type="checkbox"/> Flip horizontally</label><label class="check"><input id="flipV" type="checkbox"/> Flip vertically</label></div></div></section>
<section class="accordion-item" data-section="Compress"><button aria-expanded="false" class="accordion-trigger" type="button">Export</button><div class="accordion-content"><div class="accordion-content-inner">
<label for="format">Format</label><select id="format"><option value="image/jpeg">JPG</option><option value="image/webp">WEBP</option><option value="image/png">PNG</option></select>
<label for="quality">Quality <span id="qv">82%</span></label><input id="quality" max="100" min="10" type="range" value="82"/>
<p class="stats" id="estimate">Estimated output size will appear here.</p></div></div></section>
</div>
<div class="download-area"><button class="btn" disabled="" id="applyChangesBottom" type="button">Apply Changes</button><button class="btn" id="download" type="button">Download Image</button></div>
</aside>
</div>''' + PRIV + '</div>'
BY['editor']['app'] = EDITOR_APP

# --------------------------------------------------------------------------- build tool pages
HOWTO = {'compress-image': 'How to compress an image', 'resize-image': 'How to resize an image', 'crop-image': 'How to crop an image', 'rotate-image': 'How to rotate an image',
 'watermark-image': 'How to watermark an image', 'convert': 'How to convert an image', 'merge-pdf': 'How to merge PDF files', 'split-pdf': 'How to split a PDF',
 'compress-pdf': 'How to compress a PDF', 'jpg-to-pdf': 'How to convert JPG to PDF', 'pdf-to-jpg': 'How to convert PDF to JPG', 'sign-pdf': 'How to sign a PDF',
 'edit-pdf': 'How to edit a PDF', 'rotate-pdf': 'How to rotate a PDF', 'remove-pages': 'How to remove pages from a PDF', 'extract-pages': 'How to extract pages from a PDF',
 'add-page-numbers': 'How to add page numbers to a PDF', 'watermark-pdf': 'How to watermark a PDF', 'unlock-pdf': 'How to unlock a PDF', 'redact-pdf': 'How to redact a PDF'}
for a, b, _ in FORMATS: HOWTO[f'{a}-to-{b}'] = f'How to convert {a.upper()} to {b.upper()}'
def build_tool(t):
    cat = t['cat']; hub = ('Image tools', 'image-tools.html') if cat == 'image' else ('PDF tools', 'pdf-tools.html')
    vis, bl = crumbs([('Home', 'index.html'), hub, (t['name'], None)])
    steps = ''.join(f'<li><strong>{a}</strong>{b}</li>' for a, b in t['steps'])
    faqs = t['faqs'] + [('Is PixelLite free?', 'Yes. Every tool is free with no sign-up, no watermark and no file limit.'),
                        ('Are my files safe?', 'Your files are processed by your own browser and are never uploaded to a server, so nobody else can see them.')]
    faq_html = ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in faqs)
    rel = [BY[s] for s in t['related'] if s in BY][:4]
    rel_html = ''.join(f'<a href="{url(r["slug"])}">{icon(r["icon"], r["cat"])}{r["name"]}</a>' for r in rel)
    body = f'''<div class="wrap">{vis}
<section class="tool-hero">{icon(t["icon"], cat)}<h1>{t["h1"]}</h1><p>{t["lead"]}</p></section>
{t["app"]}
{AD_NATIVE}
<div class="content">
<section><h2>{HOWTO.get(t["slug"], "How to use " + t["name"])}</h2><ol class="steps">{steps}</ol></section>
<section class="prose"><h2>About {t["name"]}</h2>{t["about"]}</section>
<section><h2>Frequently asked questions</h2><div class="faq">{faq_html}</div></section>
<section><h2>Related tools</h2><div class="related">{rel_html}</div></section>
</div></div>'''
    app_ld = {'@context': 'https://schema.org', '@type': 'WebApplication', 'name': f'PixelLite {t["name"]}', 'url': f'{SITE}/{url(t["slug"])}', 'description': t['desc'],
              'applicationCategory': 'MultimediaApplication' if cat == 'image' else 'BusinessApplication', 'operatingSystem': 'Any (web browser)',
              'browserRequirements': 'Requires JavaScript and a modern browser', 'isAccessibleForFree': True,
              'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}, 'publisher': {'@type': 'Organization', 'name': 'PixelLite', 'url': SITE + '/'}}
    faq_ld = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': re.sub('<[^>]+>', '', a)}} for q, a in faqs]}
    page(url(t['slug']), t['title'], t['desc'], body, cat=cat, active=cat, jsonld=[app_ld, bl, faq_ld], scripts=t['scripts'])

for t in T: build_tool(t)

# --------------------------------------------------------------------------- hubs
def hub(cat):
    name = 'Image tools' if cat == 'image' else 'PDF tools'
    path = 'image-tools.html' if cat == 'image' else 'pdf-tools.html'
    vis, bl = crumbs([('Home', 'index.html'), (name, None)])
    lead = ('Compress, resize, crop, convert, watermark and edit images – in bulk, for free, without uploading anything.' if cat == 'image'
            else 'Merge, split, compress, convert, edit, sign and protect PDFs – free, fast and completely private.')
    extra = ''
    if cat == 'image':
        extra = '<section class="content"><h2>Format converters</h2><div class="related">' + ''.join(f'<a href="{url(t["slug"])}">{icon("convert")}{t["name"]}</a>' for t in T if t.get('hidden')) + '</div></section>'
    items = {'@context': 'https://schema.org', '@type': 'ItemList', 'name': f'PixelLite {name}', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'url': f'{SITE}/{url(t["slug"])}', 'name': t['name']} for i, t in enumerate(cat_tools(cat))]}
    body = f'''<div class="wrap">{vis}
<section class="tool-hero"><span class="cat-badge {"img" if cat == "image" else "pdf"}" style="margin-bottom:12px">{"IMG" if cat == "image" else "PDF"}</span><h1>Free online {name.lower()}</h1><p>{lead}</p></section>
{grid_for(cat)}
{AD_NATIVE}
{extra}
<section class="content"><div class="features">
<div class="feature">{icon("shield", cat)}<h3 style="margin-top:12px">Private by design</h3><p>Files are processed by your browser. Nothing is uploaded, so nothing can leak.</p></div>
<div class="feature">{icon("bolt", cat)}<h3 style="margin-top:12px">Fast, no waiting</h3><p>No upload or download queue. Results are ready the moment processing finishes.</p></div>
<div class="feature">{icon("free", cat)}<h3 style="margin-top:12px">Free, no sign-up</h3><p>No account, no watermarks and no daily limits.</p></div>
</div></section></div>'''
    title = ('Free Online Image Tools – Compress, Resize, Convert & Edit | PixelLite' if cat == 'image'
             else 'Free Online PDF Tools – Merge, Split, Compress, Convert & Sign | PixelLite')
    desc = ('All the image tools you need in one place: compress, resize, crop, convert, rotate, watermark, upscale and edit images online for free. Private – no upload.' if cat == 'image'
            else 'Every PDF tool you need, free: merge, split, compress, convert JPG to PDF and PDF to JPG, rotate, add page numbers, watermark, sign, redact and more – no upload.')
    page(path, title, desc, body, cat=cat, active=cat, jsonld=[bl, items])
hub('image'); hub('pdf')

# --------------------------------------------------------------------------- home
def home():
    body = f'''<section class="home-hero wrap">
<h1>Every tool you need for <span class="grad">images and PDFs</span></h1>
<p class="lead">Compress, convert, edit, merge, split and sign – free, with no sign-up and no uploads. Everything runs privately in your browser.</p>
<div class="cat-switch" role="navigation" aria-label="Tool categories"><a href="#image-tools"><span class="nav-dot img"></span>Image tools</a><a href="#pdf-tools"><span class="nav-dot pdf"></span>PDF tools</a></div>
<div class="hero-pills"><span class="pill"><b>✓</b> Files never uploaded</span><span class="pill"><b>✓</b> {len(cat_tools("image")) + len(cat_tools("pdf"))} free tools</span><span class="pill"><b>✓</b> No account or watermark</span></div>
</section>
<div class="wrap">
<section class="cat-section" id="image-tools"><div class="cat-head"><div><h2><span class="cat-badge img">IMG</span>Image tools</h2><p>Compress, resize, crop, convert and edit photos and graphics.</p></div><a class="btn btn-sm" href="image-tools.html">All image tools →</a></div>{grid_for("image", False)}</section>
{AD_NATIVE}
<section class="cat-section cat-pdf" id="pdf-tools" style="--accent:var(--pdf);--accent-2:var(--pdf-2);--accent-soft:var(--pdf-soft)"><div class="cat-head"><div><h2><span class="cat-badge pdf">PDF</span>PDF tools</h2><p>Organise, convert, edit, sign and secure PDF documents.</p></div><a class="btn btn-sm" href="pdf-tools.html">All PDF tools →</a></div>{grid_for("pdf", False)}</section>
<section class="content"><h2 style="text-align:center;margin-top:20px">Why PixelLite?</h2><div class="features">
<div class="feature">{icon("shield")}<h3 style="margin-top:12px">Your files stay private</h3><p>Other sites upload your documents to their servers. PixelLite does the work inside your browser, so your files never leave your device.</p></div>
<div class="feature">{icon("bolt")}<h3 style="margin-top:12px">Instant results</h3><p>No upload, no queue, no download wait. Even big batches are processed right away.</p></div>
<div class="feature">{icon("free")}<h3 style="margin-top:12px">Free forever</h3><p>No account, no watermarks, no daily limits and no file size caps except your device memory.</p></div>
</div></section>
</div>'''
    site_ld = {'@context': 'https://schema.org', '@type': 'WebSite', 'name': 'PixelLite', 'url': SITE + '/', 'description': 'Free online image and PDF tools that run privately in your browser.'}
    org_ld = {'@context': 'https://schema.org', '@type': 'Organization', 'name': 'PixelLite', 'url': SITE + '/', 'logo': f'{SITE}/assets/apple-touch-icon.png', 'email': 'support@pixellite.in'}
    page('index.html', 'PixelLite – Free Online Image & PDF Tools (No Upload)', 'Free online tools to compress, resize, convert and edit images, and to merge, split, compress, sign and convert PDFs. Private: files are processed in your browser, never uploaded.', body, jsonld=[site_ld, org_ld])
home()

# --------------------------------------------------------------------------- content pages
def content(name):
    s = open(os.path.join(ROOT, 'tools', 'content', name + '.html'), encoding='utf-8').read()
    s = s.replace('class="hero"', 'class="page-head"').replace('class="page-hero"', 'class="page-head"').replace('class="content-card"', 'class="card"').replace('class="btn primary"', 'class="btn btn-primary"').replace('class="tip"', 'class="hint"')
    return s
def simple(path, name, title, desc, inner, active=None):
    vis, bl = crumbs([('Home', 'index.html'), (name, None)])
    page(path, title, desc, f'<div class="wrap-narrow">{vis}{inner}</div>', active=active, jsonld=[bl])
guide = content('guide').replace('Open the <a href="editor.html">PixelLite Image Editor</a>, upload an image and use the Resize controls.', 'Open <a href="resize-image.html">Resize Image</a>, add your images and enter the size you need.')
guide = guide.replace('In PixelLite, select an aspect ratio and drag across the image to create the crop area.', 'In <a href="crop-image.html">Crop Image</a>, select an aspect ratio and drag the crop box.')
guide += '''<section class="card"><h2>Work with PDFs</h2><p>PixelLite also includes a full set of PDF tools:</p><ul>
<li><a href="merge-pdf.html">Merge PDF</a> and <a href="split-pdf.html">Split PDF</a> to combine or separate documents.</li>
<li><a href="compress-pdf.html">Compress PDF</a> to make scanned documents small enough for email.</li>
<li><a href="jpg-to-pdf.html">JPG to PDF</a> and <a href="pdf-to-jpg.html">PDF to JPG</a> to convert between images and PDF.</li>
<li><a href="sign-pdf.html">Sign PDF</a>, <a href="edit-pdf.html">Edit PDF</a> and <a href="redact-pdf.html">Redact PDF</a> for paperwork.</li></ul></section>'''
simple('guide.html', 'Guide', 'Image & PDF Guide – Resize, Compress, Convert and More | PixelLite', 'Practical guide to resizing, cropping, compressing and converting images, choosing JPG, PNG or WEBP, and working with PDF files.', guide, 'guide')
simple('about.html', 'About', 'About PixelLite – Free, Private Image & PDF Tools', 'PixelLite is a free set of image and PDF tools that run in your browser, so your files never leave your device.', content('about').replace('<a class="btn" href="tools.html">', '<a class="btn" href="image-tools.html">').replace('Browse All Tools', 'Image tools'), 'about')
simple('contact.html', 'Contact', 'Contact PixelLite – Support & Feedback', 'Contact PixelLite for support, feedback, feature requests or privacy questions.', content('contact').replace('href="tools.html"', 'href="image-tools.html"').replace('Browse Tools', 'Image tools'))
simple('privacy.html', 'Privacy policy', 'Privacy Policy | PixelLite', 'How PixelLite handles your files, analytics, advertising cookies and consent. Your images and PDFs are processed locally in your browser.', content('privacy'))
GEN_FAQ = [
 ('Is PixelLite really free?', 'Yes. All image and PDF tools are free with no account, no watermark and no usage limits. The site is supported by ads.'),
 ('Are my files uploaded to a server?', 'No. PixelLite processes files with JavaScript inside your browser. Your images and PDFs never leave your device, which also makes it fast.'),
 ('Which image formats are supported?', 'JPG, PNG, WEBP, GIF, BMP and AVIF can be opened (depending on your browser). You can save as JPG, PNG or WEBP.'),
 ('Can I process many files at once?', 'Yes. Compress, resize, convert, rotate, watermark and upscale work in bulk, and you can download everything as a ZIP.'),
 ('How do I reduce the size of a PDF?', 'Use <a href="compress-pdf.html">Compress PDF</a>. It works best on scanned and image-heavy PDFs.'),
 ('Can I combine or split PDFs?', 'Yes. Use <a href="merge-pdf.html">Merge PDF</a>, <a href="split-pdf.html">Split PDF</a>, <a href="extract-pages.html">Extract Pages</a> or <a href="organize-pdf.html">Organize PDF</a>.'),
 ('Can I convert Word, Excel or PowerPoint files?', 'Not yet. Office conversions need server software, and PixelLite keeps everything on your device. Save the file as PDF from Office, then use our PDF tools.'),
 ('Can PixelLite add a password to a PDF?', 'Not at the moment. You can remove a password you know with <a href="unlock-pdf.html">Unlock PDF</a>.'),
 ('Why did my transparent PNG get a white background?', 'JPG does not support transparency. Save as PNG or WEBP to keep transparent areas.'),
 ('Does it work on my phone?', 'Yes. All tools work in modern mobile browsers. Scan to PDF can use your phone camera directly.'),
]
faq_body = '<section class="page-head"><h1>Frequently asked questions</h1><p>Answers about PixelLite image and PDF tools.</p></section><div class="faq" style="margin:0 auto 30px">' + ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in GEN_FAQ) + '</div>'
vis, bl = crumbs([('Home', 'index.html'), ('FAQ', None)])
page('faq.html', 'FAQ – PixelLite Image & PDF Tools', 'Frequently asked questions about PixelLite: privacy, supported formats, bulk processing, PDF compression, merging and more.', f'<div class="wrap-narrow">{vis}{faq_body}</div>', active='faq',
     jsonld=[bl, {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': re.sub('<[^>]+>', '', a)}} for q, a in GEN_FAQ]}])

# 404
nf = f'''<div class="wrap-narrow"><section class="page-head"><h1>Page not found</h1><p>The page you were looking for does not exist or has moved. Try one of these tools:</p></section>
<div class="related" style="margin-bottom:40px">{''.join(f'<a href="/{url(s)}">{icon(BY[s]["icon"], BY[s]["cat"])}{BY[s]["name"]}</a>' for s in ['compress-image', 'convert', 'merge-pdf', 'compress-pdf'])}</div></div>'''
page('404.html', 'Page not found | PixelLite', 'The page you were looking for could not be found.', nf, robots='noindex', canonical=False)
# 404 can be served at any depth on GitHub Pages: make links absolute.
p404 = os.path.join(ROOT, '404.html'); s = open(p404).read()
s = re.sub(r'(href|src)="(?!https?:|#|/|mailto:|data:)([^"]+)"', r'\1="/\2"', s); open(p404, 'w').write(s)

# --------------------------------------------------------------------------- redirects for old URLs
REDIRECTS = {'tools.html': 'index.html', 'pdf-converter.html': 'pdf-tools.html', 'pdf-editor.html': 'organize-pdf.html',
             'pdf-compressor.html': 'compress-pdf.html', 'pdf-to-image.html': 'pdf-to-jpg.html'}
for old, new in REDIRECTS.items():
    canon = f'{SITE}/' if new == 'index.html' else f'{SITE}/{new}'
    with open(os.path.join(ROOT, old), 'w') as f:
        f.write(f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><title>Moved | PixelLite</title><meta name="robots" content="noindex,follow"/>'
                f'<link rel="canonical" href="{canon}"/><meta http-equiv="refresh" content="0; url={new}"/><script>location.replace("{new}"+location.hash);</script></head>'
                f'<body><p>This page has moved to <a href="{new}">{new}</a>.</p></body></html>\n')

# --------------------------------------------------------------------------- sitemap & robots
def prio(p):
    if p == 'index.html': return '1.0'
    if p in ('image-tools.html', 'pdf-tools.html'): return '0.9'
    if p in ('about.html', 'contact.html', 'privacy.html', 'faq.html', 'guide.html'): return '0.5'
    return '0.8'
sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
for p, idx in PAGES:
    if not idx: continue
    loc = f'{SITE}/' if p == 'index.html' else f'{SITE}/{p}'
    sm += f'  <url><loc>{loc}</loc><lastmod>{TODAY}</lastmod><priority>{prio(p)}</priority></url>\n'
sm += '</urlset>\n'
open(os.path.join(ROOT, 'sitemap.xml'), 'w').write(sm)
open(os.path.join(ROOT, 'robots.txt'), 'w').write(f'User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n')
print(f'Built {len(PAGES)} pages ({sum(1 for _, i in PAGES if i)} indexable), {len(REDIRECTS)} redirects.')
