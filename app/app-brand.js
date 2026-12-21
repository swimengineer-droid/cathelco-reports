/* Settings card: the company's logo, footer and wording, with a live picture of the page. */
(function () {
  const A = window.__app, { S, esc } = A, B = window.Brand;
  const main = document.getElementById('main');
  let slot = null;
  const pageHtml = () => { const G = B.geom(); return `<div class="copage" style="height:${G.top + 34 + G.foot + 7}mm"><div style="position:absolute;top:10.3mm;left:0;right:0">${B.headHtml()}</div>
      <div style="position:absolute;top:${G.top}mm;left:25.4mm;right:25.4mm"><div class="cot">Purpose of Attendance</div><i></i><i></i><i style="width:60%"></i></div>
      <div style="position:absolute;bottom:7mm;left:0;right:0">${B.footHtml()}</div><span style="position:absolute;bottom:${G.foot + 1}mm;right:17mm;font:11pt Calibri,Arial;color:#2F5496">2</span></div>`; };
  function preview() { const d = document.getElementById('coPrev'); if (!d) return; d.innerHTML = pageHtml(); const p = d.firstChild; p.style.zoom = Math.min(1, d.clientWidth / (210 * 96 / 25.4)); }
  function card() {
    const b = B.get();
    const img = (k, label, hint) => `<div class="coimg"><div><b>${label}</b><small>${hint}</small></div><div class="btns"><button type="button" class="btn ghost sm" data-co="pick" data-k="${k}">🖼 ${b[k] ? 'Change' : 'Choose picture'}</button>${b[k] ? `<button type="button" class="btn red sm" data-co="unset" data-k="${k}">Remove</button>` : ''}</div>
      ${b[k] ? `<label class="f"><span>Width</span><input type="range" data-co-f="${k}W" min="${k === 'logo' ? 15 : 10}" max="${k === 'logo' ? 100 : 160}" step="1" value="${b[k + 'W']}"></label>` : ''}</div>`;
    const f = (k, label, ph) => `<label class="f"><span>${label}</span><input data-co-f="${k}" value="${esc(b[k])}" placeholder="${esc(ph)}"></label>`;
    requestAnimationFrame(preview); // fit it once the card is on the page
    const u = B.using(), top = `<div class="card" id="coCard"><h2>Company header and footer</h2><p>Used on every page of the Word report, the PDF and the preview.</p>
      <label class="f"><span>Header and footer to use</span><select id="coUse">${[...Object.entries(B.PRE).map(([k, v]) => [k, v.label]), ['own', 'My own'], ['none', 'None']].map(([v, l]) => `<option value="${esc(v)}" ${v === u ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      ${u === 'none' ? '<p class="muted">Reports carry page numbers only.</p>' : `<div id="coPrev" aria-label="How a page will look">${pageHtml()}</div>`}
`;
    if (u !== 'own') return top + (u === 'none' ? '' : '<div class="btns"><button type="button" class="btn ghost" data-co="copy">Make a copy I can edit</button></div>') + '</div>';
    return top + `
      <h3>Header</h3>
      ${img('logo', 'Logo', 'Blank edges are trimmed off for you.')}
      ${f('company', 'Company name', 'Printed at the top if there is no logo')}
      <label class="f"><span>Position</span><select data-co-f="pos">${[['left', 'Left'], ['centre', 'Centre'], ['right', 'Right']].map(([v, l]) => `<option value="${v}" ${v === b.pos ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <h3>Footer</h3>
      <label class="f"><span>Footer text</span><textarea data-co-f="text" rows="3" placeholder="**Company Ltd,** Address&#10;Tel: 01234 567890 | email: service@example.com | www.example.com">${esc(b.text)}</textarea></label>
      <p class="muted">One line of text per line. Put ** either side of words to make them bold. Web addresses become links.</p>
      ${img('img', 'Footer picture', 'For example certification logos, side by side in one picture.')}
      <h3>Wording</h3>
      ${f('refLabel', 'What you call your own job number', 'Job reference')}
      ${f('contact', 'Contact for spares and service', 'service@example.com')}
      <p class="muted">Printed after the Recommendations: “Please contact … for any further spares or service.” Leave empty to leave it out.</p>
      ${f('maker', 'Usual equipment manufacturer', 'Filled in on new reports')}
      <h3>Share this set-up</h3><p class="muted">Save it as a file to use on another phone or pass to a colleague. It holds only what is on this card.</p>
      <div class="btns"><button type="button" class="btn ghost" data-co="load">Load company file</button>${B.isSet() ? '<button type="button" class="btn ghost" data-co="save">Save company file</button><button type="button" class="btn red" data-co="clear">Clear all</button>' : ''}</div></div>`;
  }
  /** Read a picture, trim blank edges, and keep it a sensible size. */
  async function readImage(file, maxW) {
    const url = URL.createObjectURL(file);
    try {
      const im = new Image(); im.src = url;
      try { await im.decode(); } catch (e) { throw new Error('That file isn’t a picture the app can read. Use a PNG or JPG.'); }
      const w0 = im.naturalWidth || 800, h0 = im.naturalHeight || 300, k = Math.min(1, 1800 / Math.max(w0, h0));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
      const x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data; let l = c.width, r = -1, t = c.height, b = -1;
      for (let y = 0; y < c.height; y++) for (let q = 0; q < c.width; q++) { const i = (y * c.width + q) * 4; if (d[i + 3] > 20 && Math.min(d[i], d[i + 1], d[i + 2]) < 238) { if (q < l) l = q; if (q > r) r = q; if (y < t) t = y; if (y > b) b = y; } }
      if (r < l) { l = 0; t = 0; r = c.width - 1; b = c.height - 1; }
      const w = r - l + 1, h = b - t + 1, s = Math.min(1, maxW / w), o = document.createElement('canvas'); o.width = Math.max(1, Math.round(w * s)); o.height = Math.max(1, Math.round(h * s));
      const y = o.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(c, l, t, w, h, 0, 0, o.width, o.height);
      let out = o.toDataURL('image/png');
      if (out.length > 900000) { const j = document.createElement('canvas'); j.width = o.width; j.height = o.height; const z = j.getContext('2d'); z.fillStyle = '#fff'; z.fillRect(0, 0, j.width, j.height); z.drawImage(o, 0, 0); out = j.toDataURL('image/jpeg', 0.88); }
      return { data: out, ratio: o.height / o.width };
    } finally { URL.revokeObjectURL(url); }
  }
  const mk = (accept, fn) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.hidden = true; i.addEventListener('change', async () => { const f = i.files[0]; i.value = ''; if (f) try { await fn(f); } catch (e) { alert(e.message); } }); document.body.appendChild(i); return i; };
  const picIn = mk('image/*', async (f) => { const r = await readImage(f, slot === 'logo' ? 1000 : 1500); B.set({ [slot]: r.data, [slot + 'R']: r.ratio }); A.render(); });
  const cfgIn = mk('.json,application/json', async (f) => {
    let d; try { d = JSON.parse(await f.text()); } catch (e) { d = null; }
    if (!d || d.app !== 'service-report-company') throw new Error('That isn’t a company file from this app.');
    B.set(B.clean(d)); A.render(); A.toast(`${B.get().company || 'Company'} header and footer loaded`);
  });
  picIn.id = 'coPic'; cfgIn.id = 'coCfg';
  addEventListener('resize', preview); // folding the phone
  main.addEventListener('input', (e) => { const k = e.target.dataset.coF; if (k) { B.set({ [k]: e.target.value }); preview(); } });
  main.addEventListener('change', (e) => { if (e.target.id === 'coUse') { B.use(e.target.value); A.render(); } });
  main.addEventListener('click', (e) => {
    const b = e.target.closest('[data-co]'); if (!b) return;
    ({
      pick() { slot = b.dataset.k; picIn.click(); }, unset() { B.set({ [b.dataset.k]: '' }); A.render(); }, load() { cfgIn.click(); },
      save() { window.__shareBlob(new Blob([JSON.stringify({ app: 'service-report-company', ...B.get() })], { type: 'application/json' }), `${(B.get().company || 'Company').replace(/[^\w]+/g, '_')}_report_set-up.json`); },
      copy() { const o = B.state().own; if ((o.logo || o.text || o.company) && !confirm('Replace your own header and footer with a copy of this one?')) return; B.set(B.clean(B.get())); A.render(); },
      preset() { B.use(b.dataset.k); A.render(); A.toast(`Using the ${B.PRE[b.dataset.k].label} header and footer`); },
      clear() { if (confirm('Clear the logo, footer and company wording?')) { B.set(B.DEF); A.render(); } },
      open() { if (B.using() === 'none') B.use('own'); document.getElementById('settingsBtn').click(); },
      later() { localStorage.setItem('cr-company-later', '1'); A.render(); },
    })[b.dataset.co]();
  });
  window.addEventListener('resize', preview);
  window.BrandSettings = { card, readImage, nudge: () => (B.chosen() || localStorage.getItem('cr-company-later') ? '' : '<section class="card conudge"><h2>Choose a header and footer</h2><p>Reports have no logo or footer until you pick one.</p><div class="btns">' + Object.entries(B.PRE).map(([k, v]) => `<button type="button" class="btn" data-co="preset" data-k="${esc(k)}">Use ${esc(v.label)}</button>`).join('') + '<button type="button" class="btn ghost" data-co="open">Set up my own</button><button type="button" class="btn ghost" data-co="later">Not now</button></div></section>') };
  const V = window.Views; V.after = V.after || {}; V.after.settings = preview;
})();
