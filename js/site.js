/* PixelLite site chrome: mega menus, mobile menu, footer year. */
(function () {
  const header = document.querySelector('.site-header');
  if (header) {
    const toggle = header.querySelector('.menu-toggle');
    const items = Array.from(header.querySelectorAll('.nav-item'));
    const desktop = () => window.matchMedia('(min-width: 901px) and (hover: hover)').matches;
    const close = except => items.forEach(it => { if (it !== except) { it.classList.remove('open'); it.querySelector('.nav-link')?.setAttribute('aria-expanded', 'false'); } });
    items.forEach(it => {
      const btn = it.querySelector('button.nav-link'); if (!btn) return;
      const set = open => { it.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); };
      btn.addEventListener('click', e => { e.stopPropagation(); const open = !it.classList.contains('open'); close(it); set(open); });
      let t;
      it.addEventListener('mouseenter', () => { if (!desktop()) return; clearTimeout(t); close(it); set(true); });
      it.addEventListener('mouseleave', () => { if (!desktop()) return; t = setTimeout(() => set(false), 160); });
    });
    const setNav = open => { header.classList.toggle('nav-open', open); if (toggle) { toggle.setAttribute('aria-expanded', String(open)); toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); } };
    if (toggle) toggle.addEventListener('click', e => { e.stopPropagation(); setNav(!header.classList.contains('nav-open')); });
    document.addEventListener('click', e => { if (!header.contains(e.target)) { close(); setNav(false); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); setNav(false); } });
  }
  document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });
})();
