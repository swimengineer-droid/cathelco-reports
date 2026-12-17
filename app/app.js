/* Cathelco Service Report app — UI. */
(function () {
  const { Store, savePhoto, rotatePhoto, photoBytes } = AppStore;
  const D = AppData, RC = ReportCore;
  const N = '–';
  const $ = (s, r = document) => r.querySelector(s);
  const main = $('#main');
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const S = { view: 'home', job: null, step: 'job', thumbs: {}, pending: null, lastDocx: null, polishPrev: {}, signoffProposals: null };
  const settings = () => AppStore.settings();
  const saveSettings = (s) => localStorage.setItem('cr-settings', JSON.stringify(s));
  if (!settings().engineer) saveSettings({ engineer: 'Sam Weatherall', model: 'claude-sonnet-5-5', recWeeks: 4, ...settings() });

  // ---------- path helpers ----------
  function getP(o, p) { return p.split('.').reduce((a, k) => (a == null ? a : a[k]), o); }
  function setP(o, p, v) {
    const ks = p.split('.'); let a = o;
    for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null) a[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; a = a[ks[i]]; }
    a[ks[ks.length - 1]] = v;
  }

  // ---------- feedback ----------
  function toast(msg, ms = 2600) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }
  async function busy(msg, fn) {
    const b = document.createElement('div'); b.className = 'busy'; b.textContent = msg; document.body.appendChild(b);
    try { return await fn(); } catch (e) { console.error(e); alert(e.message || String(e)); } finally { b.remove(); }
  }

  // ---------- saving ----------
  let saveT;
  function save() {
    if (!S.job) return;
    S.job.updated = new Date().toISOString();
    clearTimeout(saveT);
    saveT = setTimeout(() => Store.put('jobs', JSON.parse(JSON.stringify(S.job))), 350);
  }
  async function saveNow() { clearTimeout(saveT); if (S.job) await Store.put('jobs', JSON.parse(JSON.stringify(S.job))); }

  // ---------- small renderers ----------
  const need = (p) => S.job && (S.job.unconfirmed || []).includes(p);
  function inp(p, o = {}) {
    const v = getP(S.job, p);
    const cls = need(p) ? 'chk need' : 'chk';
    const tag = need(p) ? `<span class="needtag" data-act="confirm" data-p="${p}">check me ✓</span>` : '';
    const attrs = `data-b="${p}" ${o.list ? `list="${o.list}"` : ''} ${o.mode ? `inputmode="${o.mode}"` : ''} placeholder="${esc(o.ph || '')}" ${o.type ? `type="${o.type}"` : ''} ${o.check ? `data-check="${o.check}"` : ''}`;
    const field = o.area ? `<textarea ${attrs}>${esc(v)}</textarea>` : `<input ${attrs} value="${esc(v)}">`;
    if (o.label) return `<label class="f ${cls}"><span>${esc(o.label)}${tag}</span>${field}</label>`;
    return `<div class="${cls}">${field}${tag}</div>`;
  }
  function uin(p, unit, o = {}) {
    const v = getP(S.job, p);
    const bad = o.check ? problem(o.check, v) : null;
    return `<td class="${bad ? 'bad' : ''}" ${bad ? `title="${esc(bad)}"` : ''}><div class="unit"><input data-b="${p}" value="${esc(v)}" ${o.neg ? '' : 'inputmode="decimal"'} ${o.check ? `data-check="${o.check}"` : ''} ${o.list ? `list="${o.list}"` : ''} placeholder="${esc(o.ph || '')}">${o.neg ? `<button class="btn ghost sm" data-act="neg" data-p="${p}" title="Toggle minus">±</button>` : ''}<em>${unit}</em></div></td>`;
  }
  function problem(kind, v) {
    if (kind === 'earth') return RC.earthProblem(v);
    if (kind === 'ins') return RC.insulationProblem(v);
    if (kind === 'cp') { const c = RC.classifyPotential(v, (S.job.tests.cellPlot || {}).electrode); return c === 'under' || c === 'over' ? `${c}-protection` : null; }
    return null;
  }
  const delBtn = (p, i) => `<td class="x"><button class="btn red sm" data-act="delrow" data-p="${p}" data-i="${i}">✕</button></td>`;
  function gridEditor(p, headers, nCols, o = {}) {
    const rows = getP(S.job, p) || [];
    return `<table class="ed"><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}<th></th></tr>${rows.map((r, i) => `<tr>${Array.from({ length: nCols }, (_, c) => `<td>${inp(`${p}.${i}.${c}`, { list: o.lists && o.lists[c] })}</td>`).join('')}${delBtn(p, i)}</tr>`).join('')}</table>
      <button class="btn ghost sm" data-act="addrow" data-p="${p}" data-n="${nCols}">+ Add row</button>`;
  }
  function kvEditor(base, label) {
    const units = getP(S.job, base) || [];
    return units.map((u, ui) => `<div style="margin-bottom:12px"><div class="tbar"><input data-b="${base}.${ui}.title" value="${esc(u.title)}"><button class="btn red sm" data-act="delrow" data-p="${base}" data-i="${ui}">✕</button></div>
      <table class="ed">${(u.fields || []).map((f, fi) => `<tr><td style="width:38%">${inp(`${base}.${ui}.fields.${fi}.0`)}</td><td>${inp(`${base}.${ui}.fields.${fi}.1`, { list: 'dl-' + (f[0] || '').toLowerCase().replace(/[^a-z]/g, '') })}</td>${delBtn(`${base}.${ui}.fields`, fi)}</tr>`).join('')}</table>
      <button class="btn ghost sm" data-act="addfield" data-p="${base}.${ui}.fields">+ Add line</button>
      ${base === 'iccpUnits' ? `<h3 style="margin:12px 0 4px">Hull equipment – ${esc(u.title || 'unit ' + (ui + 1))}</h3>${gridEditor(`${base}.${ui}.hull`, ['Anode / electrode no.', 'Equipment type', 'Size / material'], 3, { lists: [null, 'dl-eqtype', null] })}`
        : base === 'mgpsUnits' ? `<h3 style="margin:12px 0 4px">Anodes – ${esc(u.title || 'unit ' + (ui + 1))}</h3>${gridEditor(`${base}.${ui}.anodes`, ['Anode no.', 'Equipment type'], 2, { lists: [null, 'dl-eqtype'] })}` : ''}</div>`).join('') +
      `<button class="btn ghost sm" data-act="addunit" data-p="${base}" data-label="${label}">+ Add ${label} unit</button>`;
  }
  const DATALISTS = `
  <datalist id="dl-yesno"><option>Yes<option>No<option>N/A</datalist>
  <datalist id="dl-ol"><option>O.L.<option>&lt; 0.2</datalist>
  <datalist id="dl-input"><option>440 V, 60 Hz, 3 ph<option>400 V, 50 Hz, 3 ph<option>230 V, 60 Hz, 1 ph<option>220 V, 60 Hz, 1 ph<option>220 V, 1 ph</datalist>
  <datalist id="dl-panellocation"><option>Engine room<option>Engine control room (ECR)<option>Steering gear room<option>Main engine<option>Aft thruster room</datalist>
  <datalist id="dl-manufacturer"><option>Cathelco</datalist>
  <datalist id="dl-eqtype"><option>Large disc<option>C-Max disc<option>Disc<option>Loop<option>Elliptical<option>Push-in<option>Screw-in<option>Copper<option>Aluminium<option>Iron</datalist>
  <datalist id="dl-att">${D.ATTENDANCE_OPTIONS.map((a) => `<option>${esc(a)}`).join('')}</datalist>`;

  // ---------- navigation ----------
  const STEPS = [['job', 'Job'], ['systems', 'Systems'], ['photos', 'Photos'], ['tests', 'Tests'], ['signoff', 'Sign-off'], ['text', 'Text'], ['generate', 'Generate']];
  function render() {
    $('#backBtn').hidden = S.view === 'home';
    const nav = $('#steps');
    if (S.view === 'job') {
      const nUn = (S.job.unconfirmed || []).length;
      nav.hidden = false;
      nav.innerHTML = STEPS.map(([k, l]) => `<button data-step="${k}" class="${S.step === k ? 'on' : ''}">${l}${k === 'systems' && nUn ? `<span class="badge">${nUn}</span>` : ''}</button>`).join('');
      $('#title').textContent = (S.job.vessel.name || 'New job') + ' · ' + D.JOB_TYPES[S.job.type].label;
    } else { nav.hidden = true; $('#title').textContent = S.view === 'settings' ? 'Settings' : 'Cathelco Service Reports'; }
    const V = window.Views;
    const fn = S.view === 'job' ? V[S.step] : V[S.view];
    try { main.innerHTML = DATALISTS + fn(); }
    catch (err) {
      console.error(err);
      $('#backBtn').hidden = false;
      main.innerHTML = `<div class="card"><h2>Something went wrong on this screen</h2><p>Your data is safe. Tap <b>←</b> or the button below to go back to the job list, then send Claude this message:</p>
        <pre style="white-space:pre-wrap;font-size:12px;background:#f3f5f9;padding:8px;border-radius:8px">${esc('v' + window.APP_VERSION + ' · ' + S.view + (S.view === 'job' ? '/' + S.step : '') + '\n' + (err && err.stack || err))}</pre>
        <button class="btn" data-act="gohome">Go to job list</button></div>`;
      return;
    }
    if (V.after && V.after[S.view === 'job' ? S.step : S.view]) V.after[S.view === 'job' ? S.step : S.view]();
  }
  async function openJob(id) {
    S.job = RC.migrate(await Store.get('jobs', id));
    S.view = 'job'; S.step = 'job'; S.lastDocx = null; S.signoffProposals = null; S.testTab = null;
    await loadThumbs();
    render(); window.scrollTo(0, 0);
  }
  async function loadThumbs() {
    const ids = [...(S.job.photos || []).map((p) => p.id), S.job.vesselPhotoId, (S.job.signoff || {}).photoId].filter(Boolean);
    for (const id of ids) if (!S.thumbs[id]) { const r = await Store.get('photos', id); if (r) S.thumbs[id] = r.thumb; }
  }

  // ---------- HOME ----------
  let homeCache = { jobs: [], vessels: [] };
  async function refreshHome() { homeCache.jobs = (await Store.all('jobs')).sort((a, b) => (b.updated || '').localeCompare(a.updated || '')); homeCache.vessels = await Store.all('vessels'); if (S.view === 'home') render(); }
  function viewHome() {
    const j = (homeCache.jobs || []).filter((x) => x && x.id);
    return `<div class="card"><h2>New job</h2><div class="btns">
      ${Object.entries(D.JOB_TYPES).map(([k, v]) => `<button class="btn" data-act="newjob" data-type="${k}">+ ${v.label}</button>`).join('')}</div>
      <p class="muted">Diver change, pre-docking inspection, service and survey attendances use the Inspection or RCV layout – set the attendance type on the Job page.</p></div>
      <div class="card"><h2>Jobs (${j.length})</h2><div class="jobs">${j.length ? j.map((x) => `<div class="job"><div class="t" data-act="open" data-id="${x.id}"><b>${esc((x.vessel || {}).name || 'Untitled')}</b> <span class="pill">${esc((D.JOB_TYPES[x.type] || {}).label || x.type || '?')}</span><br><span class="muted">${esc(RC.formatDateRange(x.dateStart, x.dateEnd))} · ${(x.photos || []).length} photos · CA ${esc((x.cover || {}).caRef || '–')}</span></div>
        <button class="btn ghost sm" data-act="open" data-id="${x.id}">Open</button><button class="btn ghost sm" data-act="dupjob" data-id="${x.id}" title="Duplicate">⧉</button><button class="btn red sm" data-act="deljob" data-id="${x.id}">✕</button></div>`).join('') : '<p class="muted">No jobs yet.</p>'}</div></div>
      <div class="card"><h2>Vessel records (${(homeCache.vessels || []).length})</h2>${(homeCache.vessels || []).map((v) => `<div class="job" style="display:flex;gap:8px;align-items:center;padding:6px 0"><div style="flex:1"><b>${esc(v.name)}</b> <span class="muted">${v.imo ? 'IMO ' + esc(v.imo) : ''} · ${esc(v.customer || '')} · updated ${esc((v.updated || '').slice(0, 10))}</span></div><button class="btn red sm" data-act="delvessel" data-key="${esc(v.key)}">✕</button></div>`).join('') || '<p class="muted">Saved automatically when you generate a report.</p>'}</div>`;
  }

  // ---------- SETTINGS ----------
  function viewSettings() {
    const s = settings();
    return `<div class="card"><h2>Engineer</h2><label class="f"><span>Name on reports</span><input data-s="engineer" value="${esc(s.engineer || '')}"></label>
      <label class="f"><span>Default "leave ICCP off" period (weeks)</span><input data-s="recWeeks" inputmode="numeric" value="${esc(s.recWeeks || 4)}"></label></div>
      <div class="card"><h2>Claude API (optional)</h2>
      <p class="muted">Used only for reading the sign-off sheet and polishing text, when you have signal. The key is stored on this phone only. Everything else works without it.</p>
      <label class="f"><span>API key</span><input data-s="apiKey" type="password" autocomplete="off" value="${esc(s.apiKey || '')}" placeholder="sk-ant-..."></label>
      <label class="f"><span>Model</span><input data-s="model" value="${esc(s.model || 'claude-sonnet-5-5')}"></label>
      <button class="btn blue" data-act="testkey">Test connection</button></div>
      <div class="card"><h2>Backup</h2><p class="muted">Exports all jobs, vessel records and photos into one .json file (share it to Drive or your PC). Import restores it.</p>
      <div class="btns"><button class="btn" data-act="export">Export backup</button><button class="btn ghost" data-act="import">Import backup</button><button class="btn ghost" data-act="sample">Load Holmes sample job</button></div>
      <p class="muted" id="storageInfo"></p></div>
      <div class="card"><h2>About</h2><p class="muted">Cathelco Service Reports <b>version ${esc(window.APP_VERSION)}</b> · works offline · reports are built on the phone.</p><button class="btn ghost" data-act="checkupdate">Check for updates</button></div>`;
  }

  // ---------- JOB step ----------
  function stepJob() {
    const j = S.job;
    const vp = j.vesselPhotoId && S.thumbs[j.vesselPhotoId];
    const vf = j.vessel.imo ? `https://www.vesselfinder.com/vessels/details/${encodeURIComponent(j.vessel.imo)}` : `https://www.vesselfinder.com/vessels?name=${encodeURIComponent(j.vessel.name || '')}`;
    return `<div class="card"><h2>Job type</h2><div class="seg">${Object.entries(D.JOB_TYPES).map(([k, v]) => `<button data-act="settype" data-type="${k}" class="${j.type === k ? 'on' : ''}">${v.label}</button>`).join('')}</div>
      <div class="row" style="margin-top:10px"><label class="f"><span><input type="checkbox" data-bc="include.iccp" ${j.include.iccp ? 'checked' : ''} style="width:auto"> ICCP</span></label><label class="f"><span><input type="checkbox" data-bc="include.mgps" ${j.include.mgps ? 'checked' : ''} style="width:auto"> MGPS</span></label></div></div>
      <div class="card"><h2>Vessel</h2><div class="row">${inp('vessel.name', { label: 'Vessel name', list: 'dl-vessels' })}${inp('vessel.imo', { label: 'IMO', mode: 'numeric' })}</div>
      <datalist id="dl-vessels">${(homeCache.vessels || []).map((v) => `<option value="${esc(v.name)}">`).join('')}</datalist>
      <div id="vesselMatch">${vesselMatchHtml()}</div></div>
      <div class="card"><h2>Attendance</h2><div class="row"><label class="f"><span>First day</span><input type="date" data-b="dateStart" value="${esc(j.dateStart)}"></label><label class="f"><span>Last day</span><input type="date" data-b="dateEnd" value="${esc(j.dateEnd)}"></label></div>
      <p class="muted">Report shows: <b id="dateText">${esc(RC.formatDateRange(j.dateStart, j.dateEnd)) || '–'}</b> (${RC.daysInclusive(j.dateStart, j.dateEnd) || 0} day(s))</p>
      <div class="row">${inp('cover.customer', { label: 'Customer' })}${inp('cover.systems', { label: 'Systems', ph: 'ICCP and MGPS' })}</div>
      <div class="row">${inp('cover.location', { label: 'Location (yard, port, country)' })}${inp('cover.attendanceType', { label: 'Attendance type', list: 'dl-att' })}</div>
      <div class="row">${inp('cover.yourRef', { label: 'Your reference (PO no.)' })}${inp('cover.caRef', { label: 'CA reference', mode: 'numeric' })}</div>
      <div class="row">${inp('cover.engineer', { label: 'Engineer' })}${inp('subtitle', { label: 'Cover subtitle (optional override)', ph: 'e.g. DRY DOCK ATTENDANCE · ICCP AND MGPS' })}</div></div>
      <div class="card"><h2>Vessel photo (cover)</h2>${vp ? `<img class="cover-photo" src="${vp}">` : '<p class="muted">No vessel photo yet.</p>'}
      <div class="btns"><button class="btn" data-act="cam" data-sec="vessel">📷 Take photo</button><button class="btn ghost" data-act="gal" data-sec="vessel">🖼 Choose / upload</button>${vp ? '<button class="btn red sm" data-act="delvphoto">Remove</button>' : ''}
      <a class="btn ghost" href="${vf}" target="_blank" rel="noopener">🔎 Find on VesselFinder</a></div>
      <p class="muted">Automatic download isn't possible: vessel-tracking sites don't offer a free photo API, their terms forbid automated copying, and the photos belong to their photographers. Use your own photo, or save one you're allowed to use and upload it here.</p></div>`;
  }
  function vesselKey(v) { return (v.imo && String(v.imo).trim()) || String(v.name || '').trim().toUpperCase(); }
  function vesselMatchHtml() {
    const v = S.job.vessel;
    const m = homeCache.vessels.find((r) => (v.imo && r.imo === String(v.imo).trim()) || (v.name && r.name.toUpperCase() === v.name.trim().toUpperCase()));
    if (!m) return v.name ? '<p class="muted">New vessel – its systems will be saved to a vessel record when you generate the report.</p>' : '';
    return `<div class="warn info"><b>${esc(m.name)}</b> has a saved record (${esc((m.updated || '').slice(0, 10))}). <button class="btn sm blue" data-act="loadvessel" data-key="${esc(m.key)}">Copy system details</button><br><span class="muted">Copied fields are marked "check me" until you confirm them.</span></div>`;
  }

  // ---------- SYSTEMS step ----------
  function stepSystems() {
    const j = S.job;
    const nUn = (j.unconfirmed || []).length;
    return `${nUn ? `<div class="warn warn"><b>${nUn} copied field(s) to check.</b> Tap "check me" on each, or edit it. <button class="btn sm" data-act="confirmall">Confirm all</button></div>` : ''}
      ${j.include.iccp ? `<div class="card"><h2>ICCP units and hull equipment</h2><p class="muted" style="margin-top:0">Each unit has its own hull equipment table – it appears directly under that unit in the System Description.</p>${kvEditor('iccpUnits', 'ICCP')}</div>
      <div class="card"><h2>Ancillary equipment</h2>${gridEditor('ancillary', ['Qty', 'Ancillary equipment'], 2)}<p class="muted">e.g. 1 × Shaft earthing assembly, 1 × Rudder stock bonding.</p></div>` : ''}
      ${j.include.mgps ? `<div class="card"><h2>MGPS units and anodes</h2>${kvEditor('mgpsUnits', 'MGPS')}</div>` : ''}
      <div class="card"><h2>Spares used</h2>${gridEditor('spares', ['Qty', 'Description'], 2)}<p class="muted">Leave empty to omit the Spares Used section.</p></div>`;
  }

  window.Views = Object.assign(window.Views || {}, { home: viewHome, settings: viewSettings, job: stepJob, systems: stepSystems });
  window.__app = { S, render, getP, setP, save, saveNow, toast, busy, openJob, refreshHome, loadThumbs, inp, uin, gridEditor, delBtn, problem, esc, vesselKey, vesselMatchHtml, settings, saveSettings, $ };
})();
