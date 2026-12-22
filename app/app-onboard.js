/* On-board report step: photograph the Onboard Service Report (several pages) or upload it as a PDF,
   Claude reads every page, and the details it finds are offered for the report – you tick what to use.
   Jobs started "after the visit" open here first. */
(function () {
  const A = window.__app;
  const { S, esc, getP } = A;
  const D = AppData;
  const ST = window.__steps;

  // ---------- pages ----------
  const pages = () => { const so = (S.job.signoff = S.job.signoff || {}); if (!so.pages) so.pages = so.photoId ? [{ id: so.photoId, kind: 'img' }] : []; return so.pages; };
  function mkInput(capture, pics) {
    const i = document.createElement('input');
    i.type = 'file'; i.hidden = true;
    if (capture) { i.accept = 'image/*'; i.capture = 'environment'; } else { i.accept = pics ? 'image/*' : 'image/*,application/pdf'; i.multiple = true; }
    i.addEventListener('change', () => addFiles([...i.files]));
    document.body.appendChild(i);
    return i;
  }
  const camIn = mkInput(true), fileIn = mkInput(false), picIn = mkInput(false, true); // Android only opens its photo picker when a button takes pictures alone
  async function addFiles(files) {
    if (!files.length || !S.job) return;
    await A.busy(`Adding ${files.length} page${files.length > 1 ? 's' : ''}…`, async () => {
      for (const f of files) {
        if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '')) {
          const id = 'pdf-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          await AppStore.Store.put('photos', { id, blob: f, pdf: true, name: f.name || 'report.pdf' });
          pages().push({ id, kind: 'pdf', name: f.name || 'report.pdf' });
        } else {
          const ph = await AppStore.savePhoto(f, {});
          S.thumbs[ph.id] = ph.thumb;
          pages().push({ id: ph.id, kind: 'img' });
        }
      }
      const first = pages().find((p) => p.kind === 'img');
      S.job.signoff.photoId = first ? first.id : null;
    });
    A.save(); A.render();
  }

  // ---------- reading ----------
  async function readAll() {
    const content = [];
    for (const p of pages()) {
      const rec = await AppStore.Store.get('photos', p.id);
      if (!rec) continue;
      if (p.kind === 'pdf') content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: await AppStore.blobToBase64(rec.blob) } });
      else {
        const im = await AppStore.processPhoto(rec.blob, 0, 2200);
        content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await AppStore.blobToBase64(im.blob) } });
      }
    }
    if (!content.length) throw new Error('Add the on-board report first.');
    content.push({ type: 'text', text: `These ${content.length} file(s) are one "Onboard Service Report" (handwritten or filled in electronically), possibly over several pages.
Return JSON only, with these string keys (empty string when not on the form):
customer, vessel, imo (7 digits), yard (yard / port / address), system, date, dateStart and dateEnd (first and last day of attendance as YYYY-MM-DD), poNo, caRef (the service company’s own job reference, called ${JSON.stringify(Brand.ref())}), attendanceTicks (ticked attendance type boxes, comma separated), workUndertaken (all of it, keep the engineer's line breaks), comments (comments / recommendations), spares (one per line as "qty x description"), days, attendanceDates, customerName, customerRank,
uncertain (array of the fields you could not read with confidence).` });
    const out = await AppStore.claude({
      maxTokens: 3000,
      system: 'You transcribe on-board service reports accurately, word for word. Never guess: leave a field empty if it is not legible, and list anything uncertain in "uncertain". Dates on these forms are day-first (UK).',
      content,
    });
    const s = out.indexOf('{'), e = out.lastIndexOf('}');
    if (s < 0) throw new Error('⁣AI⁣ did not return the report details.');
    const r = JSON.parse(out.slice(s, e + 1));
    const so = S.job.signoff;
    for (const [k] of D.SIGNOFF_FIELDS) if (r[k] != null && String(r[k]).trim()) so[k] = String(r[k]).trim();
    so.uncertain = [].concat(r.uncertain || []);
    so.readAt = new Date().toISOString();
    S.signoffProposals = buildProposals();
  }

  // ---------- proposals (what goes where) ----------
  const TEXT_TARGETS = [['text.purpose', 'Purpose of Attendance'], ['text.findings', 'Findings on Arrival'], ['text.conclusion', 'Conclusion'], ['text.recommendations', 'Recommendations']];
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  function buildProposals() {
    const P = ST.buildProposalsBase();
    const j = S.job, so = j.signoff || {};
    const add = (k, path, label, ok) => {
      const v = String(so[k] || '').trim(); if (!v || (ok && !ok(v))) return;
      const cur = String(getP(j, path) || '').trim(); if (cur === v) return;
      P.unshift({ label: `${label} → ${path.split('.').pop()}`, path, value: v, current: cur, on: !cur || (path === 'dateStart' && j.mode === 'after') });
    };
    add('dateEnd', 'dateEnd', 'Last day', (v) => ISO.test(v));
    add('dateStart', 'dateStart', 'First day', (v) => ISO.test(v));
    add('imo', 'vessel.imo', 'IMO number', (v) => /^\d{7}$/.test(v));
    const NAMES = { 'vessel.name': 'Vessel name', 'vessel.imo': 'IMO number', dateStart: 'First day', dateEnd: 'Last day', 'cover.customer': 'Customer',
      'cover.location': 'Location', 'cover.systems': 'Systems (cover)', 'cover.yourRef': 'Your reference (PO no.)', 'cover.caRef': Brand.ref(), 'cover.attendanceType': 'Attendance type' };
    P.forEach((p) => { if (p.path && NAMES[p.path]) p.label = NAMES[p.path]; if (p.spares) p.label = 'Spares used'; });
    // free text: you choose the section; after the visit it is ticked by default
    P.forEach((p) => {
      if (!p.append) return;
      if (p.append === 'text.purpose') p.append = 'text.conclusion';
      p.choose = true; p.on = j.mode === 'after';
      p.label = /comments/i.test(p.label) ? 'Comments / recommendations' : 'Work undertaken';
    });
    return P;
  }
  function proposalsHtml() {
    const P = S.signoffProposals;
    if (!P) return '';
    if (!P.length) return '<p class="muted">Everything on the sheet is already in the report.</p>';
    return `<div class="props">${P.map((p, i) => `<div class="prop">
      <label class="tick"><input type="checkbox" data-prop="${i}" ${p.on ? 'checked' : ''}><span><b>${esc(p.label)}</b></span></label>
      ${p.choose ? `<label class="f"><span>Add to</span><select data-propt="${i}">${TEXT_TARGETS.map(([v, l]) => `<option value="${v}" ${v === p.append ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : ''}
      <div class="pv">${esc(p.value)}</div>${p.current ? `<div class="muted">Now: ${esc(p.current)} – kept unless ticked</div>` : ''}</div>`).join('')}
      <div class="btns"><button class="btn" data-act="applysignoff">Use ticked details</button></div></div>`;
  }
  ST.buildProposalsBase = ST.buildProposalsBase || ST.buildProposals;
  ST.buildProposals = buildProposals;
  ST.proposalsHtml = proposalsHtml;

  // ---------- view ----------
  function view() {
    const j = S.job, so = j.signoff || {}, P = pages(), s = A.settings();
    const after = j.mode === 'after', m = A.mil();
    const th = (p) => (p.kind === 'pdf' ? `<div class="page pdf"><span>PDF</span><small>${esc(p.name || 'report.pdf')}</small><button class="x" data-ob="del" data-id="${p.id}" aria-label="Remove page">✕</button></div>`
      : `<div class="page"><img src="${S.thumbs[p.id] || ''}" alt="Report page" data-act="viewphoto" data-id="${p.id}"><button class="x" data-ob="del" data-id="${p.id}" aria-label="Remove page">✕</button></div>`);
    return `<section class="card lead-card">
      <h2>${after ? 'Start with the on-board report' : 'On-board service report'}</h2>
      <p>${m ? 'Photograph each page of the signed on-board service report, or attach the PDF, to keep it with this report. Tap a page to see it full size while you type the details below.'
        : after ? 'Photograph each page of the signed on-board service report, or upload it as a PDF. ⁣AI⁣ reads it and fills in the vessel, dates, references, work done and comments for you to check.'
        : 'Photograph the signed sheet at the end of the visit, or upload it as a PDF. ⁣AI⁣ reads it and offers the details for the report.'}</p>
      ${P.length ? `<div class="pages">${P.map(th).join('')}</div>` : ''}
      <div class="btns"><button class="btn" data-ob="cam">📷 Photograph a page</button><button class="btn ghost" data-ob="pics">🖼 Photos</button><button class="btn ghost" data-ob="file">Files or PDF</button></div>
      ${P.length && !m ? `<div class="btns"><button class="btn blue wide" data-ob="read" ${s.apiKey ? '' : 'disabled'}>${so.readAt ? 'Read again' : `Read ${P.length > 1 ? `all ${P.length} pages` : 'the report'}`}</button></div>` : ''}
      ${s.apiKey || m ? '' : '<p class="muted">Reading needs an AI service (Settings) and signal. Without it, type the details below.</p>'}
      ${!m && so.uncertain && so.uncertain.length ? `<div class="warn warn">Check these – ⁣AI⁣ was unsure of: <b>${esc([].concat(so.uncertain).map((k) => ((D.SIGNOFF_FIELDS.find((f) => f[0] === k) || [])[1] || k)).join(', '))}</b></div>` : ''}
      <div id="proposals">${proposalsHtml()}</div></section>
      <details class="card" ${so.readAt || !after || m ? 'open' : ''}><summary><h2>Details from the sheet</h2></summary>
      ${D.SIGNOFF_FIELDS.map(([k, l, area]) => A.inp('signoff.' + k, { label: l, area })).join('')}
      <button class="btn ghost" data-act="proposesignoff">Offer these for the report</button></details>`;
  }
  window.Views.signoff = view;

  // ---------- events ----------
  const main = document.getElementById('main');
  main.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ob]');
    if (!b || !S.job) return;
    const a = b.dataset.ob;
    if (a === 'cam') { if (A.mil()) { window.Military.camera(addFiles); return; } camIn.value = ''; camIn.click(); return; }
    if (a === 'pics') { A.openPicker(picIn); return; }
    if (a === 'file') { fileIn.value = ''; fileIn.click(); return; }
    if (a === 'del') {
      const so = S.job.signoff; so.pages = pages().filter((p) => p.id !== b.dataset.id);
      try { await AppStore.Store.del('photos', b.dataset.id); } catch (err) { /* already gone */ }
      const first = so.pages.find((p) => p.kind === 'img'); so.photoId = first ? first.id : null;
      A.save(); A.render(); return;
    }
    if (a === 'read') {
      try { await A.busy('⁣AI⁣ is reading the on-board report…', readAll); A.save(); }
      catch (err) { A.toast('Could not read the report: ' + err.message, 6000); }
      A.render();
      const pr = document.getElementById('proposals'); if (pr) pr.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  main.addEventListener('change', (e) => {
    const t = e.target.closest('[data-propt]');
    if (t && S.signoffProposals) S.signoffProposals[+t.dataset.propt].append = t.value;
  });

  window.Onboard = { buildProposals, readAll, pages };
})();
