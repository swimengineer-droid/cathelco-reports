/* Tests page add-on: read test readings from photos (or a video) of meters and panel displays.
   Claude places each reading in the right box of the selected unit's test form; you tick what to use.
   Filled boxes are marked "check me" until you look at them. */
(function () {
  const A = window.__app;
  const { S, esc, getP, setP } = A;
  const D = AppData;
  const RC = ReportCore;
  const ST = window.__steps;
  const TR = { items: null, extra: [], unread: [], titles: {}, newFiles: [], addToReport: true, err: '', key: '' };

  // ---------- which unit, which boxes ----------
  const tab = () => { const tabs = []; const j = S.job;
    if (j.include.iccp) (j.iccpUnits || [{}]).forEach((u, i) => tabs.push('iccp:' + i));
    if (j.include.mgps) (j.mgpsUnits || [{}]).forEach((u, i) => tabs.push('mgps:' + i));
    if (S.testTab === 'sv:0') return null;
    const id = tabs.includes(S.testTab) ? S.testTab : tabs[0]; if (!id) return null;
    const [k, i] = id.split(':'); return { id, kind: k, ui: +i }; };
  const baseOf = (ui) => (ui === 0 ? 'tests' : `tests.more.${ui - 1}`);
  const unitName = (t) => (t.kind === 'iccp' ? ((S.job.iccpUnits || []).length > 1 ? RC.iccpPos(S.job, t.ui) + ' ICCP' : 'ICCP') : (((S.job.mgpsUnits || [])[t.ui] || {}).title || 'MGPS'));

  /** Every box on the form for this unit: { id (path), label, unit }. */
  function slots(t) {
    const j = S.job, out = [], add = (id, label, unit) => out.push({ id, label, unit: unit || '' });
    if (t.kind === 'mgps') {
      const m = (j.tests.mgps || [])[t.ui] || {}, B = `tests.mgps.${t.ui}`;
      add(`${B}.voltage`, 'MGPS output voltage (anode cable to ground)', 'V');
      (m.anodes || []).forEach((r, i) => { add(`${B}.anodes.${i}.set`, `${r.n} current setting`, 'A'); add(`${B}.anodes.${i}.disp`, `${r.n} current shown on the panel`, 'A'); add(`${B}.anodes.${i}.meas`, `${r.n} current measured (clamp meter)`, 'A'); });
      return out;
    }
    const B = baseOf(t.ui), tt = getP(j, B) || {};
    if (j.type === 'DD') {
      (tt.undocking || []).forEach((g, gi) => (g.rows || []).forEach((r, ri) => add(`${B}.undocking.${gi}.rows.${ri}.value`, `Undocking ${g.group}: ${r.no} ${r.type || ''} insulation resistance`.trim(), '')));
      return out;
    }
    const nRef = Math.max(1, +tt.refCount || 2);
    (tt.mains || []).forEach((r, i) => add(`${B}.mains.${i}.v`, `Mains input voltage ${r.m}`, 'V'));
    (tt.backEmf || []).forEach((r, i) => { add(`${B}.backEmf.${i}.emf`, `Anode ${r.n} back EMF`, 'mV'); add(`${B}.backEmf.${i}.res`, `Anode ${r.n} cable insulation resistance`, ''); });
    (tt.refCells || []).forEach((r, i) => { add(`${B}.refCells.${i}.pot`, `Reference cell ${r.n} potential (unit off)`, 'mV'); add(`${B}.refCells.${i}.res`, `Reference cell ${r.n} cable insulation resistance`, ''); });
    (tt.earth || []).forEach((r, i) => add(`${B}.earth.${i}.v`, `Earth continuity: ${r.m}`, 'Ω'));
    add(`${B}.auto.output`, 'Automatic mode output', '%'); add(`${B}.auto.current`, 'Automatic mode current', 'A'); add(`${B}.auto.voltage`, 'Automatic mode voltage', 'V');
    for (let k = 0; k < nRef; k++) add(`${B}.auto.refs.${k}`, `Automatic mode reference cell ${k + 1}`, 'mV');
    (tt.manual || []).forEach((r, i) => { add(`${B}.manual.${i}.v`, `Manual mode ${r.pct} %: voltage`, 'V'); add(`${B}.manual.${i}.a`, `Manual mode ${r.pct} %: current`, 'A');
      for (let k = 0; k < nRef; k++) add(`${B}.manual.${i}.refs.${k}`, `Manual mode ${r.pct} %: reference cell ${k + 1}`, 'mV'); });
    (tt.loadShare || []).forEach((r, i) => add(`${B}.loadShare.${i}.a`, `Load share at ${RC.loadPct(tt)} %: ${r.n}`, 'A'));
    if (t.ui === 0 && j.tests.cellPlot) (j.tests.cellPlot.rows || []).forEach((r, i) => [['pOff', 'port, system off'], ['pOn', 'port, system on'], ['sOff', 'starboard, system off'], ['sOn', 'starboard, system on']]
      .forEach(([k, l]) => add(`tests.cellPlot.rows.${i}.${k}`, `Cell plot ${r.pos} ${l}`, 'mV')));
    return out;
  }
  /** Tables a reading can add a row to when the form has no row for it yet. */
  function tables(t) {
    if (t.kind === 'mgps') return { mgpsAnodes: { path: `tests.mgps.${t.ui}.anodes`, cols: ['set', 'disp', 'meas'], tpl: (n) => ({ n, set: '', disp: '', meas: '' }) } };
    const B = baseOf(t.ui);
    if (S.job.type === 'DD') return {};
    return {
      backEmf: { path: `${B}.backEmf`, cols: ['emf', 'res'], tpl: (n) => ({ n, emf: '', res: '' }) },
      refCells: { path: `${B}.refCells`, cols: ['pot', 'res'], tpl: (n) => ({ n, pot: '', res: '' }) },
      loadShare: { path: `${B}.loadShare`, cols: ['a'], tpl: (n) => ({ n: /^anode/i.test(n) ? n : 'Anode ' + n, a: '' }) },
      manual: { path: `${B}.manual`, cols: ['v', 'a', ...Array.from({ length: Math.max(1, +(getP(S.job, B) || {}).refCount || 2) }, (_, k) => 'ref' + (k + 1))],
        tpl: (n) => ({ pct: pctOf(n), v: '', a: '', refs: [] }), sorted: true },
    };
  }
  const pctOf = (n) => { const m = /-?\d+(\.\d+)?/.exec(String(n)); return m ? +m[0] : String(n); };
  /** Insert a manual-mode row in % order; "check me" marks on later rows move down with them. */
  function insertSorted(path, row) {
    const j = S.job, arr = getP(j, path) || [];
    let at = arr.findIndex((r) => +r.pct > +row.pct); if (at < 0) at = arr.length;
    arr.splice(at, 0, row); setP(j, path, arr);
    const re = new RegExp('^' + path.replace(/\./g, '\\.') + '\\.(\\d+)(\\..*)$');
    j.unconfirmed = (j.unconfirmed || []).map((p) => { const m = re.exec(p); return m && +m[1] >= at ? `${path}.${+m[1] + 1}${m[2]}` : p; });
    return at;
  }
  const SECS = (t) => (t.kind === 'mgps' ? ['mgps_tests'] : S.job.type === 'DD' ? ['undocking'] : ['testing', ...(t.ui === 0 ? ['cellplot'] : [])]);
  const photosFor = (t) => (S.job.photos || []).filter((p) => SECS(t).includes(p.section) && (p.unit || 0) === t.ui);

  // ---------- video → still frames ----------
  async function videoFrames(file, maxFrames = 16) {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    try {
      await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error('This video format cannot be opened on this phone.')); });
      const d = isFinite(v.duration) ? v.duration : 0;
      const n = Math.max(1, Math.min(maxFrames, Math.ceil(d / 1.2)));
      const scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
      const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale);
      const out = [];
      for (let k = 0; k < n; k++) {
        const at = n === 1 ? Math.min(0.5, d / 2) : (d * (k + 0.5)) / n;
        await new Promise((res) => { v.onseeked = res; v.currentTime = at; });
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        out.push(await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8)));
      }
      return out;
    } finally { URL.revokeObjectURL(url); }
  }

  // ---------- reading ----------
  async function read(t, useSaved) {
    const pics = []; // { blob, label, savedId?, fileIdx? }
    if (useSaved) for (const p of photosFor(t)) { const rec = await AppStore.Store.get('photos', p.id); if (rec) pics.push({ blob: rec.blob, label: `saved photo "${p.title || ''}"${p.caption ? ' – ' + p.caption : ''}`, savedId: p.id }); }
    for (const [fi, f] of TR.newFiles.entries()) {
      if (/^video\//.test(f.type)) { const fr = await videoFrames(f); fr.forEach((b, k) => pics.push({ blob: b, label: `video ${f.name || ''} frame ${k + 1} of ${fr.length}`, fileIdx: fi, video: true })); }
      else pics.push({ blob: f, label: `new photo ${f.name || ''}`, fileIdx: fi });
    }
    if (!pics.length) throw new Error('No photos to read.');
    if (pics.length > 40) pics.length = 40;
    const content = [];
    for (const [n, p] of pics.entries()) {
      const im = await AppStore.processPhoto(p.blob, 0, 1400);
      content.push({ type: 'text', text: `Photo ${n + 1}: ${p.label}` });
      content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await AppStore.blobToBase64(im.blob) } });
    }
    const SL = slots(t), TB = tables(t);
    content.push({ type: 'text', text: JSON.stringify({
      unit: unitName(t), referenceCellsOnDisplay: t.kind === 'iccp' ? Math.max(1, +(getP(S.job, baseOf(t.ui)) || {}).refCount || 2) : undefined,
      boxes: SL.map((s) => ({ id: s.id, label: s.label, unit: s.unit, current: String(getP(S.job, s.id) || '') })),
      tablesThatCanTakeNewRows: Object.keys(TB),
    }) });
    const system = `You read test results from photos taken by an ICCP / MGPS service engineer: multimeter and clamp-meter screens, insulation testers, and the control panel display.
Put each reading you can read clearly into the matching box (by "id"). Rules:
- Only use values you can actually read. Never estimate or invent. Copy the value exactly as displayed, with its unit, e.g. "235 V", "-852 mV", "O.L.", "19.5 MΩ", "0.1 Ω", "84 A", "15 %".
- Work out which box from what the photo shows: labels or tags on cables, the meter's function (V, mV, A, Ω), the panel's screen headings, the engineer's photo title, and the order of photos.
- The panel display in manual mode shows the output %: match it to the manual mode row with the same %. If there is no manual mode row for that % yet, put the readings in "extra" with table "manual", row = the % as a number (e.g. "50"), and values v (voltage), a (current), ref1, ref2… (reference cells). In automatic mode the display shows output %, current, voltage and reference cell readings.
- Video frames of one video are in time order; take the settled value, not one that is still changing.
- If a reading clearly belongs to a table row that does not exist yet (e.g. anode 3 when the form only has anodes 1–2), put it in "extra" for one of tablesThatCanTakeNewRows.
- If you can read a value but cannot tell which box it belongs to, put it in "unread" with what you saw.
Return JSON only: {"readings":[{"box":"<id>","value":"<as displayed>","photo":<photo number>}],"extra":[{"table":"<name>","row":"<anode / cell number>","values":{"<column>":"<value>"},"photo":<n>}],"unread":[{"photo":<n>,"saw":"<what was visible>"}]}
Columns for extra rows: backEmf: emf, res · refCells: pot, res · loadShare: a · mgpsAnodes: set, disp, meas · manual: v, a, ref1, ref2….`;
    const out = await AppStore.claude({ system, content, maxTokens: 4000 });
    const s = out.indexOf('{'), e = out.lastIndexOf('}');
    if (s < 0) throw new Error('⁣AI⁣ did not return any readings.');
    const r = JSON.parse(out.slice(s, e + 1));
    const byId = Object.fromEntries(SL.map((x) => [x.id, x]));
    const seen = new Set();
    TR.items = (r.readings || []).filter((x) => byId[x.box] && String(x.value || '').trim() && !seen.has(x.box) && seen.add(x.box)).map((x) => {
      const cur = String(getP(S.job, x.box) || '').trim();
      return { box: x.box, label: byId[x.box].label, value: tidy(String(x.value).trim(), byId[x.box].unit), cur, on: !cur, photo: pics[(x.photo || 0) - 1] };
    });
    TR.extra = (r.extra || []).filter((x) => TB[x.table] && x.values).map((x) => ({ ...x, on: true, photo: pics[(x.photo || 0) - 1] }));
    TR.unread = (r.unread || []).map((x) => ({ ...x, photo: pics[(x.photo || 0) - 1] }));
    TR.titles = {};
    (r.titles || []).forEach((x) => { const p = pics[(x.photo || 0) - 1]; if (p && p.fileIdx != null && !p.video) TR.titles[p.fileIdx] = String(x.title || '').trim(); });
    TR.err = '';
  }
  /** "235 V" → "235" when the box adds V itself; resistance boxes keep their unit. */
  function tidy(v, unit) {
    if (!unit) return v;
    const re = new RegExp('\\s*' + unit.replace(/[%Ω]/g, (m) => '\\' + m) + '$', 'i');
    return /^-?[\d.,]+\s*\S+$/.test(v) && re.test(v) ? v.replace(re, '') : v;
  }

  async function apply(t) {
    const j = S.job, TB = tables(t);
    j.unconfirmed = j.unconfirmed || [];
    let n = 0;
    const mark = (p) => { if (!j.unconfirmed.includes(p)) j.unconfirmed.push(p); };
    for (const x of TR.items || []) if (x.on) { setP(j, x.box, x.value); mark(x.box); n++; }
    for (const x of TR.extra) {
      if (!x.on) continue;
      const tb = TB[x.table], arr = getP(j, tb.path) || [];
      let row, ri;
      const same = x.table === 'manual' ? arr.findIndex((r) => +r.pct === +pctOf(x.row)) : -1;
      if (same >= 0) { row = arr[same]; ri = same; } // a row for that % already exists: fill it
      else if (tb.sorted) { row = tb.tpl(String(x.row)); ri = insertSorted(tb.path, row); }
      else { row = tb.tpl(String(x.row)); arr.push(row); setP(j, tb.path, arr); ri = arr.length - 1; }
      for (const c of tb.cols) if (x.values[c] != null && String(x.values[c]).trim()) {
        const rk = /^ref(\d+)$/.exec(c), val = tidy(String(x.values[c]).trim(), rk ? 'mV' : { emf: 'mV', pot: 'mV', v: 'V', a: 'A', set: 'A', disp: 'A', meas: 'A' }[c] || '');
        if (rk) { row.refs = row.refs || []; row.refs[+rk[1] - 1] = val; mark(`${tb.path}.${ri}.refs.${+rk[1] - 1}`); n++; continue; }
        row[c] = val; mark(`${tb.path}.${ri}.${c}`); n++; }
    }
    reset();
    A.save(); A.render();
    A.toast(n ? `Added ${n} reading${n > 1 ? 's' : ''} – marked "check me" until you look at them.` : 'Nothing added.', 5000);
  }
  function reset() { TR.items = null; TR.extra = []; TR.unread = []; TR.titles = {}; TR.newFiles = []; TR.err = ''; }

  // ---------- view ----------
  const thumb = (p) => (!p ? '' : p.savedId && S.thumbs[p.savedId] ? `<img src="${S.thumbs[p.savedId]}" alt="">` : p.url ? `<img src="${p.url}" alt="">` : '');
  function card() {
    if (A.mil()) return '';
    const t = tab(); if (!t) return '';
    const key = S.job.id + t.id;
    if (TR.key !== key) { reset(); TR.key = key; }
    const s = A.settings(), saved = photosFor(t), nNew = TR.newFiles.length;
    const nVid = TR.newFiles.filter((f) => /^video\//.test(f.type)).length;
    let h = `<section class="card readcard"><h2>Fill in readings from photos</h2>`;
    if (!TR.items) {
      h += `<p>⁣AI⁣ reads the meters and the panel display in your photos or a video and fills in the ${esc(unitName(t))} test boxes. You check each reading before it is added.</p>
        <div class="btns">${saved.length ? `<button class="btn blue" data-tr="saved" ${s.apiKey ? '' : 'disabled'}>Read my ${saved.length} test photo${saved.length > 1 ? 's' : ''}</button>` : ''}
        <button class="btn ghost" data-tr="cam">Take photos</button><button class="btn ghost" data-tr="pick">Add photos or a video</button>${A.android ? '<button class="btn ghost" data-tr="pick" data-full="1">Gallery / files</button>' : ''}</div>
        ${nNew ? `<p class="muted">${nNew} file${nNew > 1 ? 's' : ''} ready to read${nVid ? ` (${nVid} video, read as still frames)` : ''}. They are only read for the readings – nothing is added to the report.</p>
          <div class="btns"><button class="btn blue" data-tr="new" ${s.apiKey ? '' : 'disabled'}>Read ${nNew} new file${nNew > 1 ? 's' : ''}${saved.length ? ` and my ${saved.length} saved photos` : ''}</button><button class="btn ghost" data-tr="clear">Clear</button></div>` : ''}
        ${TR.err ? `<div class="warn error">${esc(TR.err)}</div>` : ''}
        ${s.apiKey ? '' : '<p class="muted">Reading needs an AI service (Settings) and signal.</p>'}`;
    } else {
      const n = TR.items.length + TR.extra.length;
      h += n ? `<p>${n} reading${n > 1 ? 's' : ''} found. Untick any that are wrong, or correct the value, then add them. Boxes that already have a value are unticked.</p>` : '<p>No readings could be placed in this unit\'s boxes.</p>';
      h += `<div class="reads">${TR.items.map((x, i) => `<div class="read">${thumb(x.photo)}<div><label class="tick"><input type="checkbox" data-tr-on="${i}" ${x.on ? 'checked' : ''}><b>${esc(x.label)}</b></label>
          <input data-tr-val="${i}" value="${esc(x.value)}" aria-label="Value for ${esc(x.label)}">${x.cur ? `<div class="muted">Now: ${esc(x.cur)}</div>` : ''}</div></div>`).join('')}
        ${TR.extra.map((x, i) => `<div class="read">${thumb(x.photo)}<div><label class="tick"><input type="checkbox" data-tr-ex="${i}" ${x.on ? 'checked' : ''}><b>New row: ${esc({ backEmf: 'Anode', refCells: 'Reference cell', loadShare: 'Load share', mgpsAnodes: 'MGPS anode', manual: 'Manual mode' }[x.table] || x.table)} ${esc(x.row)}${x.table === 'manual' ? ' %' : ''}</b></label>
          <div class="pv">${esc(Object.entries(x.values).map(([k, v]) => `${k}: ${v}`).join(', '))}</div></div></div>`).join('')}</div>
        ${TR.unread.length ? `<p class="muted"><b>Read but not placed:</b> ${TR.unread.map((x) => esc(x.saw || '')).join('; ')}</p>` : ''}
        <div class="btns">${n ? '<button class="btn" data-tr="apply">Add ticked readings</button>' : ''}<button class="btn ghost" data-tr="cancel">Cancel</button></div>`;
    }
    return h + '</section>';
  }
  const orig = window.Views.tests;
  window.Views.tests = () => { const html = orig(); const i = html.indexOf('<div class="card">'); const c = card(); return i > 0 ? html.slice(0, i) + c + html.slice(i) : c + html; };

  // ---------- events ----------
  const mk = (cap) => { const i = document.createElement('input'); i.type = 'file'; i.hidden = true; i.accept = cap ? 'image/*' : 'image/*,video/*'; if (cap) i.capture = 'environment'; i.multiple = !cap;
    i.addEventListener('change', () => { TR.newFiles.push(...i.files); A.render(); }); document.body.appendChild(i); return i; };
  const camIn = mk(true), pickIn = mk(false);
  const main = document.getElementById('main');
  main.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-tr]'); if (!b || !S.job) return;
    const a = b.dataset.tr, t = tab();
    if (a === 'cam') { camIn.value = ''; camIn.click(); return; }
    if (a === 'pick') { A.openPicker(pickIn, !!b.dataset.full); return; }
    if (a === 'clear') { TR.newFiles = []; A.render(); return; }
    if (a === 'cancel') { reset(); A.render(); return; }
    if (a === 'apply') { await A.busy('Adding readings…', () => apply(t)); return; }
    if (a === 'saved' || a === 'new') {
      try {
        if (a === 'saved') TR.newFiles = [];
        await A.busy(TR.newFiles.some((f) => /^video\//.test(f.type)) ? 'Taking frames from the video and reading them…' : '⁣AI⁣ is reading the photos…', () => read(t, true));
        // previews for new photos in the results
        for (const x of [...(TR.items || []), ...TR.extra]) if (x.photo && !x.photo.savedId && !x.photo.url) x.photo.url = URL.createObjectURL(x.photo.blob);
      } catch (err) { reset(); TR.key = S.job.id + t.id; TR.err = 'Could not read the photos: ' + err.message; }
      A.render();
    }
  });
  main.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.trOn != null && TR.items) TR.items[+el.dataset.trOn].on = el.checked;
    if (el.dataset.trEx != null) TR.extra[+el.dataset.trEx].on = el.checked;
  });
  main.addEventListener('input', (e) => { const el = e.target; if (el.dataset.trVal != null && TR.items) { TR.items[+el.dataset.trVal].value = el.value; TR.items[+el.dataset.trVal].on = true; const c = main.querySelector(`[data-tr-on="${el.dataset.trVal}"]`); if (c) c.checked = true; } });

  window.TestRead = { slots, tables, tidy, videoFrames };
})();
