/* A "Clear" button at the foot of every card that has boxes to fill in.
   It empties the values on that card (row names, unit titles and positions stay), and for a photo
   section it removes that section's photos from the report. An Undo button shows for 10 seconds. */
(function () {
  const A = window.__app;
  const { S, setP } = A;
  const main = document.getElementById('main');
  // Paths that are labels rather than readings, so Clear keeps them
  const KEEP = /(\.(m|n|pos|no|group|title|type|manualNA|naText|loadPct|auto1Cap|auto2Cap)$)|(^|\.)fields\.\d+\.0$|(^|\.)(hull|anodes)\.\d+\.0$|^photos\./;

  const own = (card) => [...card.querySelectorAll('[data-b]')].filter((el) => el.closest('.card') === card);
  const clearable = (el) => el.tagName !== 'SELECT' && el.type !== 'checkbox' && el.type !== 'radio' && !el.disabled && !el.readOnly;

  function decorate() {
    if (!S.job) return;
    for (const card of main.querySelectorAll('.card')) {
      if ([...card.children].some((c) => c.classList.contains('cardfoot'))) continue;
      const els = own(card).filter(clearable);
      const photos = els.some((el) => /^photos\.\d+\./.test(el.dataset.b));
      if (!photos && !els.some((el) => !KEEP.test(el.dataset.b))) continue;
      const f = document.createElement('div'); f.className = 'cardfoot';
      f.innerHTML = `<button type="button" class="btn clr" data-clear="1">${photos ? 'Clear photos' : 'Clear'}</button>`;
      card.appendChild(f);
    }
  }
  let raf = 0;
  new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; decorate(); }); }).observe(main, { childList: true, subtree: true });

  function undoToast(msg, snap) {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    const t = document.createElement('div'); t.className = 'toast undo';
    t.innerHTML = `<span></span><button type="button">Undo</button>`; t.firstChild.textContent = msg;
    t.querySelector('button').onclick = () => { S.job = JSON.parse(snap); A.save(); A.render(); t.remove(); A.toast('Put back'); };
    document.body.appendChild(t); setTimeout(() => t.remove(), 10000);
  }

  window.__clear = { undoToast };
  main.addEventListener('click', (e) => {
    const b = e.target.closest('[data-clear]'); if (!b || !S.job) return;
    const card = b.closest('.card'), els = own(card).filter(clearable);
    const snap = JSON.stringify(S.job);
    const idx = [...new Set(els.map((el) => /^photos\.(\d+)\./.exec(el.dataset.b)).filter(Boolean).map((m) => +m[1]))];
    let n = 0;
    if (idx.length) {
      S.job.photos = (S.job.photos || []).filter((p, i) => !idx.includes(i)); n = idx.length;
    }
    const cleared = [];
    for (const el of els) {
      const p = el.dataset.b; if (KEEP.test(p)) continue;
      if (String(el.value || '') !== '') n++;
      setP(S.job, p, ''); cleared.push(p);
    }
    if (S.job.unconfirmed) S.job.unconfirmed = S.job.unconfirmed.filter((p) => !cleared.includes(p));
    if (!n) { A.toast('Nothing to clear on this card'); return; }
    A.save(); A.render();
    undoToast(idx.length ? `Removed ${idx.length} photo${idx.length > 1 ? 's' : ''}` : 'Card cleared', snap);
  });
})();
