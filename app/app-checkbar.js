/* While a page has "check me" boxes, a bar above Back / Next shows how many are left,
   steps through them one at a time ("Next ›") and can mark the whole page as checked (with Undo). */
(function () {
  const A = window.__app, { S } = A;
  const main = document.getElementById('main'), flow = document.getElementById('flow');

  const list = () => [...main.querySelectorAll('.chk.need')];
  function flash(el) {
    const box = el.tagName === 'TD' ? el : el.closest('.pc, label.f, tr, .cpos') || el; // a reading cell flashes on its own
    box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    document.querySelectorAll('.flash').forEach((x) => x.classList.remove('flash')); // only the current one glows
    void box.offsetWidth; box.classList.add('flash');
    setTimeout(() => box.classList.remove('flash'), 2400);
  }
  const pathOf = (el) => { const i = el.matches('[data-b]') ? el : el.querySelector('[data-b]'); return i ? i.dataset.b : null; };
  let lastPath = null;
  function goTo(el) { lastPath = pathOf(el); flash(el); }
  function next() {
    const xs = list(); if (!xs.length) return;
    const ps = xs.map(pathOf);
    let i = lastPath ? ps.indexOf(lastPath) : -1;
    if (i >= 0) i = (i + 1) % xs.length;
    else { // first one below the top of the screen
      i = xs.findIndex((x) => x.getBoundingClientRect().top > 120); if (i < 0) i = 0;
    }
    goTo(xs[i]);
  }
  function markPage() {
    const paths = [...main.querySelectorAll('.chk.need .needtag[data-p]')].map((t) => t.dataset.p);
    if (!paths.length) return;
    const snap = JSON.stringify(S.job);
    S.job.unconfirmed = (S.job.unconfirmed || []).filter((p) => !paths.includes(p));
    A.save(); A.render();
    if (window.__clear) window.__clear.undoToast(`${paths.length} marked as checked`, snap);
  }

  function update() {
    let bar = document.getElementById('checkbar');
    const n = S.view === 'job' && S.job ? list().length : 0;
    if (!n) { if (bar) bar.remove(); return; }
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'checkbar';
      bar.innerHTML = '<b></b><button type="button" class="btn sm" data-cb="next">Next ›</button><button type="button" class="btn ghost sm" data-cb="all">✓ All OK</button>';
      bar.addEventListener('click', (e) => { const b = e.target.closest('[data-cb]'); if (!b) return; if (b.dataset.cb === 'next') next(); else markPage(); });
      flow.insertBefore(bar, flow.firstChild);
    } else if (bar.parentNode !== flow || flow.firstChild !== bar) flow.insertBefore(bar, flow.firstChild);
    bar.querySelector('b').textContent = `${n} to check here`;
  }
  let raf = 0;
  const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); }); };
  new MutationObserver(later).observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  new MutationObserver(later).observe(flow, { childList: true });
  window.__checkbar = { goTo, next, update };
})();
