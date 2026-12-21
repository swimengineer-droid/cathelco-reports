/* Report preview: the same pages as the PDF, laid out as A4 sheets with the company header and footer,
   page numbers and the report's own page breaks, scaled to fit the screen. Opened from "Create report". */
(function () {
  const A = window.__app;
  const { S } = A;
  const PAGE_W = 794, PAGE_H = 1123;                 // A4 at 96 dpi
  const MM = PAGE_W / 210, bodyH = () => Math.round(Brand.geom().body * MM);
  let urls = [];

  async function photoUrls() {
    const out = {};
    const ids = [...(S.job.photos || []).map((p) => p.id), S.job.vesselPhotoId].filter(Boolean);
    for (const id of ids) { const r = await AppStore.Store.get('photos', id); if (r) { const u = URL.createObjectURL(r.blob); urls.push(u); out[id] = { url: u, w: r.w, h: r.h }; } }
    return out;
  }
  const loaded = (root) => Promise.all([...root.querySelectorAll('img')].map((i) => (i.complete && i.naturalWidth ? null : new Promise((r) => { i.onload = i.onerror = r; }))));
  const isBreak = (el) => el.nodeType === 1 && (el.matches('.pb') || !!el.querySelector(':scope > .pb:first-child'));

  function newSheet(pages) {
    const s = document.createElement('div');
    s.className = 'pvs';
    s.innerHTML = `<div class="pvh">${Brand.headHtml()}</div><div class="body" style="top:${Brand.geom().top}mm;height:${Brand.geom().body}mm"></div><div class="pvf">${Brand.footHtml()}</div><span class="pvn"></span>`;
    pages.appendChild(s);
    return s.querySelector('.body');
  }
  /** Lay the report body out on sheets: new sheet at each forced break, and when a sheet is full.
      A table taller than a page is split between rows, repeating its heading rows. */
  function paginate(src, pages) {
    const BH = bodyH();
    let body = newSheet(pages);
    const over = () => body.scrollHeight > BH - 14; // small margin: zoomed-out line heights round up
    const isHead = (n) => n && n.nodeType === 1 && /^H[1-3]$/.test(n.tagName);
    // move el to a fresh sheet, taking a heading just above it along (a heading never ends a page)
    const moveOn = (el) => {
      body.removeChild(el);
      const prev = body.lastElementChild, carry = isHead(prev) && body.childNodes.length > 1 ? prev : null;
      if (carry) body.removeChild(carry);
      body = newSheet(pages); if (carry) body.appendChild(carry); body.appendChild(el);
    };
    const place = (el) => {
      if (isBreak(el) && body.childNodes.length) body = newSheet(pages);
      body.appendChild(el);
      if (!over()) return;
      // long tables and the Photograph Index flow on from where they start, row by row, as in Word
      if (el.tagName === 'TABLE' && (el.classList.contains('idx') || el.rows.length > 8)) { splitTable(el); return; }
      if (body.childNodes.length > 1) moveOn(el);
      if (over() && el.tagName === 'TABLE') splitTable(el);
    };
    const splitTable = (tbl) => {
      const rows = [...tbl.rows];
      const head = rows.filter((r) => r.querySelector('th') || r.classList.contains('bar'));
      let cur = tbl;
      const fresh = () => { const t = tbl.cloneNode(false); const tb = document.createElement('tbody'); t.appendChild(tb); head.forEach((h) => tb.appendChild(h.cloneNode(true))); return t; };
      [...tbl.rows].forEach((r) => { if (!head.includes(r)) r.remove(); });
      for (const r of rows.filter((x) => !head.includes(x))) {
        (cur.tBodies[0] || cur).appendChild(r);
        if (!over()) continue;
        if (cur.rows.length > head.length + 1) { r.remove(); body = newSheet(pages); cur = fresh(); body.appendChild(cur); (cur.tBodies[0] || cur).appendChild(r); }
        else if (cur === tbl && body.childNodes.length > 1) moveOn(cur); // not even one row fits here
      }
    };
    [...src.childNodes].forEach((n) => {
      if (n.nodeType === 3) { if (n.textContent.trim()) { const p = document.createElement('p'); p.textContent = n.textContent; place(p); } return; }
      if (n.nodeType === 1) place(n);
    });
    const all = [...pages.querySelectorAll('.pvs')];
    all.forEach((s, i) => { s.querySelector('.pvn').textContent = i ? String(i + 1) : ''; });
    return all.length;
  }

  async function open(hidden) {
    close();
    hidden = hidden === true;
    const html = PrintView.html(S.job, await photoUrls());
    const css = (html.match(/<style>([\s\S]*?)<\/style>/) || [, ''])[1].replace(/@page\s*\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, '').split('#print').join('.pvs');
    const o = document.createElement('div');
    o.id = 'pvo';
    o.innerHTML = `<style>${css}</style><div class="pvbar"><b>Preview</b><span class="pvc"></span><button class="btn ghost sm" data-pv="close">Close</button><button class="btn sm" data-pv="make">Create report</button></div>
      <div class="pvscroll"><p class="pvnote">Tap a page to zoom in, tap again to fit. Pages are laid out as in the PDF; in Word a page may break a few lines earlier or later.</p><div class="pvpages"></div></div>`;
    if (hidden) o.style.cssText = 'right:auto;width:900px;z-index:-1'; // laid out behind the app, to make the PDF
    document.body.appendChild(o);
    if (!hidden) document.body.style.overflow = 'hidden';
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    await loaded(tmp);
    const src = tmp.querySelector('.body') || tmp;
    const pages = o.querySelector('.pvpages');
    o.classList.add('measuring'); // page bodies grow to their content while sheets are filled
    const n = paginate(src, pages);
    o.classList.remove('measuring');
    if (hidden) { await loaded(pages); return [...pages.querySelectorAll('.pvs')]; }
    o.querySelector('.pvc').textContent = `${n} page${n > 1 ? 's' : ''}`;
    const fit = () => { pages.style.zoom = o.dataset.full ? '1' : String(Math.min(1, (o.clientWidth - 20) / PAGE_W)); };
    fit(); window.addEventListener('resize', fit); o._fit = fit;
    // tap a page: full size for reading, tap again to fit the screen; stays on the same page
    pages.addEventListener('click', (e) => {
      const sheet = e.target.closest('.pvs'); if (!sheet) return;
      const sc = o.querySelector('.pvscroll'), z0 = parseFloat(pages.style.zoom) || 1;
      const rel = (e.clientY - sc.getBoundingClientRect().top + sc.scrollTop) / z0;
      if (o.dataset.full) delete o.dataset.full; else o.dataset.full = '1';
      fit();
      const z1 = parseFloat(pages.style.zoom) || 1;
      sc.scrollTop = rel * z1 - (e.clientY - sc.getBoundingClientRect().top);
      if (o.dataset.full) sc.scrollLeft = Math.max(0, (e.clientX - 10) / z0 * z1 - sc.clientWidth / 2);
    });
  }
  function close() {
    const o = document.getElementById('pvo');
    if (o) { window.removeEventListener('resize', o._fit); o.remove(); }
    document.body.style.overflow = '';
    urls.forEach((u) => URL.revokeObjectURL(u)); urls = [];
  }

  /** The report as a PDF file, page for page as in the preview. */
  async function pdf(title, author) {
    try { return await PdfFile.build(await open(true), { title, author }); } finally { close(); }
  }

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pv]'); if (!b) return;
    if (b.dataset.pv === 'open') { if (!S.job) return; await A.busy('Laying out the pages…', () => open()); }
    else if (b.dataset.pv === 'close') close();
    else if (b.dataset.pv === 'make') { close(); const g = document.querySelector('[data-act=gendocx]'); if (g) g.click(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  window.ReportPreview = { open, close, paginate, pdf };
})();
