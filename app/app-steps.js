/* Cathelco Service Report app — Photos, Tests, Sign-off, Text and Generate steps. */
(function () {
  const A = window.__app;
  const { S, esc, inp, uin, delBtn, getP } = A;
  const D = AppData, RC = ReportCore;
  const N = '–';

  // ---------- PHOTOS ----------
  function sectionsFor(job) {
    return D.PHOTO_SECTIONS[job.type].filter((s) => (job.include.iccp || !['iccp_unit', 'dock_bottom', 'replacement', 'cofferdams', 'undocking', 'testing', 'cellplot'].includes(s.key)) && (job.include.mgps || !['mgps_unit', 'mgps_inspection'].includes(s.key)));
  }
  function photoCard(p, idx, secs, units) {
    const sec = secs.find((s) => s.key === p.section) || { titles: [] };
    return `<div class="pc"><img src="${S.thumbs[p.id] || ''}" alt="">
      <div class="pcb"><input data-b="photos.${idx}.title" value="${esc(p.title)}" placeholder="Title (bold)" list="dl-t-${p.section}">
      <textarea data-b="photos.${idx}.caption" placeholder="Short note / caption">${esc(p.caption)}</textarea>
      <details><summary class="muted" style="cursor:pointer;margin:2px 0">Quick captions</summary><div class="chips">${D.QUICK_CAPTIONS.map((q, qi) => `<button class="chip" data-act="qc" data-i="${idx}" data-q="${qi}">${esc(q)}</button>`).join('')}</div></details>
      <div class="btns" style="margin:4px 0 0"><button class="btn ghost sm" data-act="rot" data-i="${idx}" data-d="-1">↺</button><button class="btn ghost sm" data-act="rot" data-i="${idx}" data-d="1">↻</button>
      <button class="btn ghost sm" data-act="mv" data-i="${idx}" data-d="-1">▲</button><button class="btn ghost sm" data-act="mv" data-i="${idx}" data-d="1">▼</button>
      ${units && units.length > 1 ? `<select data-act-change="moveunit" data-i="${idx}" style="width:auto;padding:5px">${units.map((u, ui) => `<option value="${ui}" ${Math.min(p.unit || 0, units.length - 1) === ui ? 'selected' : ''}>${esc(u.title || 'UNIT ' + (ui + 1))}</option>`).join('')}</select>` : ''}
      <select data-act-change="movesec" data-i="${idx}" style="width:auto;padding:5px">${secs.map((s) => `<option value="${s.key}" ${s.key === p.section ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select>
      <button class="btn ghost sm" data-act="polishcap" data-i="${idx}">✨</button><button class="btn red sm" data-act="delphoto" data-i="${idx}">🗑</button></div></div></div>`;
  }
  const ICCP_SECS = ['iccp_unit', 'dock_bottom', 'replacement', 'cofferdams', 'undocking', 'testing'];
  const MGPS_SECS = ['mgps_unit', 'mgps_inspection'];
  const unitKind = (sec) => (ICCP_SECS.includes(sec) ? 'iccpUnits' : MGPS_SECS.includes(sec) ? 'mgpsUnits' : null);
  function unitsFor(job, sec) { const k = unitKind(sec); return k ? job[k] || [] : []; }
  function unitLabel(u, i) {
    const loc = ((u.fields || []).find((f) => /location/i.test(f[0])) || [])[1];
    return `${u.title || 'UNIT ' + (i + 1)}${loc && String(loc).trim() ? ' · ' + String(loc).trim() : ''}`;
  }
  function cellPlotHtml(t) {
    return `<label class="f"><span>Half-cell</span><select data-act-change="electrode"><option ${t.cellPlot.electrode === 'Zinc' ? 'selected' : ''}>Zinc</option><option ${t.cellPlot.electrode === 'Silver' ? 'selected' : ''}>Silver</option></select></label>
      <p class="muted">${t.cellPlot.electrode === 'Silver' ? 'Ideal −850 mV · under −650 mV · over −1150 mV' : 'Ideal 220 mV · under 400 mV · over −50 mV'}</p>
      <table class="ed"><tr><th>Position</th><th>Port OFF</th><th>Port ON</th><th>Stbd OFF</th><th>Stbd ON</th></tr>
      ${t.cellPlot.rows.map((r, i) => `<tr><td>${inp(`tests.cellPlot.rows.${i}.pos`)}</td>${['pOff', 'pOn', 'sOff', 'sOn'].map((k) => uin(`tests.cellPlot.rows.${i}.${k}`, 'mV', { neg: true, check: 'cp' })).join('')}</tr>`).join('')}</table>`;
  }
  function stepPhotos() {
    const j = S.job;
    const secs = sectionsFor(j);
    return `<p class="muted">Take each photo here – rotation is fixed in the pixels as it is saved. ${j.type === 'DD' ? 'Each photo becomes a photo row (photo left, caption right).' : 'Control unit photos go in the System Description; all others go in the Photograph Index (2 × 2 grid).'}</p>` +
      secs.map((s) => {
        const list = j.photos.map((p, i) => [p, i]).filter(([p]) => p.section === s.key);
        const units = unitsFor(j, s.key);
        const btns = (u) => `<div class="btns"><button class="btn" data-act="cam" data-sec="${s.key}" data-unit="${u}">📷 Camera</button><button class="btn ghost" data-act="gal" data-sec="${s.key}" data-unit="${u}">🖼 Gallery</button></div>`;
        let body;
        if (units.length > 1) {
          body = units.map((u, ui) => {
            const mine = list.filter(([p]) => Math.min(p.unit || 0, units.length - 1) === ui);
            return `<div style="border-left:3px solid var(--rule);padding:4px 0 4px 10px;margin:10px 0"><b style="color:var(--navy)">${esc(unitLabel(u, ui))}</b> <span class="pill">${mine.length}</span>${btns(ui)}<div class="photos">${mine.map(([p, i]) => photoCard(p, i, secs, units)).join('')}</div></div>`;
          }).join('');
        } else body = btns(0) + `<div class="photos">${list.map(([p, i]) => photoCard(p, i, secs)).join('')}</div>`;
        const cp = s.key === 'cellplot' && j.include.iccp && j.tests.cellPlot ? `<h3 style="margin-top:12px">Cell plot readings</h3><p class="muted" style="margin-top:0">Photos are optional – type the readings here (same values as on the Tests page).</p>${cellPlotHtml(j.tests)}` : '';
        return `<div class="card sec"><h3>${esc(s.label)} <span class="pill">${list.length}</span></h3><p class="muted">${esc(s.hint)}</p>
        <datalist id="dl-t-${s.key}">${s.titles.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
        ${body}${cp}</div>`;
      }).join('');
  }
  function normaliseOrder(job) {
    const order = D.PHOTO_SECTIONS[job.type].map((s) => s.key);
    job.photos = job.photos.map((p, i) => [p, i]).sort((a, b) => (order.indexOf(a[0].section) - order.indexOf(b[0].section)) || ((a[0].unit || 0) - (b[0].unit || 0)) || (a[1] - b[1])).map((x) => x[0]);
  }

  // ---------- TESTS ----------
  function countFromLabel(label) {
    const m = /(\d+)\s*[–-]\s*(\d+)/.exec(label || '');
    if (m) return Array.from({ length: +m[2] - +m[1] + 1 }, (_, i) => +m[1] + i);
    const s = /(\d+)\s*$/.exec(label || '');
    return s ? [+s[1]] : [];
  }
  function stepTests() {
    const j = S.job, t = j.tests;
    if (!j.include.iccp) return '<div class="card"><p class="muted">ICCP is not included in this job, so there are no ICCP test forms.</p></div>';
    if (j.type === 'DD') {
      return `<div class="card"><h2>ICCP undocking tests</h2><p class="muted">Insulation resistance of each anode / reference electrode cable: <b>O.L. is good</b>. Enclosure earths must be <b>&lt; 0.2 Ω</b>. Units are added automatically.</p>
        <button class="btn blue sm" data-act="filltests">Fill rows from hull equipment</button></div>` +
        (t.undocking || []).map((g, gi) => `<div class="card"><div class="tbar"><input data-b="tests.undocking.${gi}.group" value="${esc(g.group)}" list="dl-grp"><button class="btn red sm" data-act="delrow" data-p="tests.undocking" data-i="${gi}">✕</button></div>
        <datalist id="dl-grp"><option>AFT<option>FORWARD<option>PORT<option>STARBOARD</datalist>
        <table class="ed"><tr><th>Anode / electrode no.</th><th>Type</th><th>Resistance</th><th></th></tr>
        ${(g.rows || []).map((r, ri) => { const base = `tests.undocking.${gi}.rows.${ri}`; const earth = RC.isEarthRow(r.no) || /n\/a/i.test(r.type || ''); return `<tr><td>${inp(base + '.no')}</td><td>${inp(base + '.type', { list: 'dl-eqtype' })}</td>${uin(base + '.value', '', { check: earth ? 'earth' : 'ins', list: 'dl-ol', ph: earth ? '< 0.2' : 'O.L. / 19 MΩ' })}${delBtn(`tests.undocking.${gi}.rows`, ri)}</tr>`; }).join('')}</table>
        <button class="btn ghost sm" data-act="addobj" data-p="tests.undocking.${gi}.rows" data-tpl='{"no":"","type":"","value":"O.L."}'>+ Add row</button></div>`).join('') +
        `<button class="btn ghost" data-act="addobj" data-p="tests.undocking" data-tpl='{"group":"FORWARD","rows":[]}'>+ Add group (e.g. FORWARD)</button>
        <p class="muted">Type values like <b>O.L.</b>, <b>&lt; 0.2</b> (Ω added), <b>19 MΩ</b>, <b>350 kΩ</b>. Flags turn red when a value is out of range.</p>`;
    }
    const nRef = Math.max(1, +t.refCount || 2);
    const refTds = (base) => Array.from({ length: nRef }, (_, i) => uin(`${base}.refs.${i}`, 'mV', { neg: true })).join('');
    return `<div class="card"><h2>System checklist</h2><button class="btn blue sm" data-act="fillchecklist">Fill serial / size from ICCP unit</button>
      <table class="ed">${(t.checklist || []).map((c, i) => `<tr><td style="width:58%;font-size:13px">${esc((RC.CHECKLIST[i] || {}).q || c.q)}</td><td>${inp(`tests.checklist.${i}.a`, { list: 'dl-yesno' })}</td></tr>`).join('')}</table></div>
      <div class="card"><h2>Unit switched off, cables disconnected</h2>
      <h3>Mains input voltage</h3><table class="ed"><tr><th>Measurement</th><th>Voltage</th><th></th></tr>${(t.mains || []).map((r, i) => `<tr><td>${inp(`tests.mains.${i}.m`)}</td>${uin(`tests.mains.${i}.v`, 'V')}${delBtn('tests.mains', i)}</tr>`).join('')}</table>
      <button class="btn ghost sm" data-act="addobj" data-p="tests.mains" data-tpl='{"m":"","v":""}'>+ Row</button>
      <h3>Anode back EMF</h3><table class="ed"><tr><th>Anode</th><th>Back EMF</th><th>Resistance</th><th></th></tr>${(t.backEmf || []).map((r, i) => `<tr><td style="width:60px">${inp(`tests.backEmf.${i}.n`)}</td>${uin(`tests.backEmf.${i}.emf`, 'mV')}${uin(`tests.backEmf.${i}.res`, '', { check: 'ins', list: 'dl-ol' })}${delBtn('tests.backEmf', i)}</tr>`).join('')}</table>
      <button class="btn ghost sm" data-act="addobj" data-p="tests.backEmf" data-tpl='{"n":"","emf":"","res":"O.L."}'>+ Anode</button>
      <h3>Measured reference cell potentials</h3><table class="ed"><tr><th>Cell</th><th>Potential</th><th>Resistance</th><th></th></tr>${(t.refCells || []).map((r, i) => `<tr><td style="width:60px">${inp(`tests.refCells.${i}.n`)}</td>${uin(`tests.refCells.${i}.pot`, 'mV', { neg: true })}${uin(`tests.refCells.${i}.res`, '', { check: 'ins', list: 'dl-ol' })}${delBtn('tests.refCells', i)}</tr>`).join('')}</table>
      <button class="btn ghost sm" data-act="addobj" data-p="tests.refCells" data-tpl='{"n":"","pot":"","res":"O.L."}'>+ Cell</button>
      <h3>Earth continuity (must be &lt; 0.2 Ω)</h3><table class="ed"><tr><th>Earth check</th><th>Result</th><th></th></tr>${(t.earth || []).map((r, i) => `<tr><td>${inp(`tests.earth.${i}.m`)}</td>${uin(`tests.earth.${i}.v`, 'Ω', { check: 'earth', list: 'dl-ol' })}${delBtn('tests.earth', i)}</tr>`).join('')}</table></div>
      <div class="card"><h2>Testing continued</h2>
      <label class="f"><span>Number of reference cells shown on the display</span><select data-act-change="refcount">${[1, 2, 3, 4].map((n) => `<option ${n === nRef ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <h3>Automatic mode</h3><table class="ed"><tr><th>Output</th><th>Current</th><th>Voltage</th>${Array.from({ length: nRef }, (_, i) => `<th>Ref ${i + 1}</th>`).join('')}</tr>
      <tr>${uin('tests.auto.output', '%')}${uin('tests.auto.current', 'A')}${uin('tests.auto.voltage', 'V')}${refTds('tests.auto')}</tr></table>
      <h3>Manual mode</h3><table class="ed"><tr><th>%</th><th>Voltage</th><th>Current</th>${Array.from({ length: nRef }, (_, i) => `<th>Ref ${i + 1}</th>`).join('')}</tr>
      ${(t.manual || []).map((r, i) => `<tr><td style="width:44px;text-align:center"><b>${r.pct}</b></td>${uin(`tests.manual.${i}.v`, 'V')}${uin(`tests.manual.${i}.a`, 'A')}${refTds(`tests.manual.${i}`)}</tr>`).join('')}</table>
      <h3>Load share at 20 %</h3><table class="ed"><tr><th>Anode</th><th>Load</th><th></th></tr>${(t.loadShare || []).map((r, i) => `<tr><td>${inp(`tests.loadShare.${i}.n`)}</td>${uin(`tests.loadShare.${i}.a`, 'A')}${delBtn('tests.loadShare', i)}</tr>`).join('')}</table>
      <button class="btn ghost sm" data-act="addobj" data-p="tests.loadShare" data-tpl='{"n":"Anode","a":""}'>+ Anode</button>
      <button class="btn blue sm" data-act="fillanodes">Set anode rows from hull equipment</button>
      <p class="muted">System alarm and cofferdam comments are on the Text step.</p></div>
      <div class="card"><h2>Cell plot OFF / ON</h2>${cellPlotHtml(t)}</div>`;
  }

  // ---------- SIGN-OFF ----------
  function stepSignoff() {
    const so = S.job.signoff || {};
    const th = so.photoId && S.thumbs[so.photoId];
    const s = A.settings();
    return `<div class="card"><h2>Onboard Service Report (sign-off sheet)</h2>
      ${th ? `<img class="cover-photo" src="${th}">` : '<p class="muted">Photograph the signed sheet flat, filling the frame.</p>'}
      <div class="btns"><button class="btn" data-act="cam" data-sec="signoff">📷 Photograph sheet</button><button class="btn ghost" data-act="gal" data-sec="signoff">🖼 Choose</button>
      <button class="btn blue" data-act="readsignoff" ${so.photoId && s.apiKey ? '' : 'disabled'}>✨ Read with Claude</button></div>
      <p class="muted">${s.apiKey ? 'Needs signal. Check every field afterwards.' : 'Add a Claude API key in Settings to read the sheet automatically; otherwise type the fields below.'}</p>
      ${so.uncertain && so.uncertain.length ? `<div class="warn warn">Claude was unsure of: <b>${esc([].concat(so.uncertain).join(', '))}</b></div>` : ''}</div>
      <div class="card"><h2>Sheet fields</h2>${D.SIGNOFF_FIELDS.map(([k, l, area]) => inp('signoff.' + k, { label: l, area })).join('')}
      <button class="btn" data-act="proposesignoff">Use these in the report…</button><div id="proposals">${proposalsHtml()}</div></div>`;
  }
  const SIGNOFF_MAP = [['customer', 'cover.customer'], ['vessel', 'vessel.name'], ['yard', 'cover.location'], ['system', 'cover.systems'], ['poNo', 'cover.yourRef'], ['caRef', 'cover.caRef'], ['attendanceTicks', 'cover.attendanceType']];
  function proposalsHtml() {
    const P = S.signoffProposals;
    if (!P) return '';
    if (!P.length) return '<p class="muted">Nothing new to apply.</p>';
    return `<div style="margin-top:10px">${P.map((p, i) => `<label class="f" style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" style="width:auto;margin-top:3px" data-prop="${i}" ${p.on ? 'checked' : ''}><span style="font-weight:normal;color:inherit"><b>${esc(p.label)}</b>: ${esc(p.value)}${p.current ? `<br><span class="muted">currently "${esc(p.current)}" – not changed unless ticked</span>` : ''}</span></label>`).join('')}
      <button class="btn blue" data-act="applysignoff">Apply ticked</button></div>`;
  }
  function buildProposals() {
    const j = S.job, so = j.signoff || {};
    const P = [];
    for (const [k, path] of SIGNOFF_MAP) {
      const v = (so[k] || '').trim(); if (!v) continue;
      const cur = String(getP(j, path) || '').trim();
      if (cur.toUpperCase() === v.toUpperCase()) continue;
      P.push({ label: (D.SIGNOFF_FIELDS.find((f) => f[0] === k) || [])[1] + ' → ' + path.split('.').pop(), path, value: k === 'vessel' ? v.toUpperCase() : v, current: cur, on: !cur });
    }
    if ((so.spares || '').trim()) P.push({ label: 'Spares used → Spares table', spares: true, value: so.spares, current: j.spares.length ? j.spares.length + ' row(s)' : '', on: !j.spares.length });
    if ((so.workUndertaken || '').trim()) P.push({ label: 'Work undertaken → add to Purpose notes', append: 'text.purpose', value: so.workUndertaken, on: false });
    if ((so.comments || '').trim()) P.push({ label: 'Comments → add to Recommendations', append: 'text.recommendations', value: so.comments, on: false });
    return P;
  }

  // ---------- TEXT ----------
  function stepText() {
    const j = S.job;
    const s = A.settings();
    const hide = (k) => (!j.include.mgps && /mgps/i.test(k)) || (!j.include.iccp && /^(iccpDesc|dockBottom|replacement|cofferdams|undocking|testing|autoMode|manualMode|loadShare|alarm|cellPlot|findingsIccp)/.test(k));
    return `<div class="card"><p class="muted" style="margin:0">One item per line. <b>- </b>bullet · <b>## </b>sub-heading · <b>Note: </b>callout · <b>1. </b>numbered step · anything else is a paragraph. ✨ Polish (needs signal + API key) turns notes into report prose; you can undo it.</p>
      <div class="btns"><button class="btn blue" data-act="polishall" ${s.apiKey ? '' : 'disabled'}>✨ Polish all sections</button></div></div>` +
      D.TEXT_SECTIONS[j.type].filter(([k]) => !hide(k)).map(([k, label, hint]) => `<div class="card"><h3 style="margin-top:0">${esc(label)}</h3>${hint ? `<p class="muted" style="margin:0 0 5px">${esc(hint)}</p>` : ''}
        ${inp('text.' + k, { area: true })}
        <div class="btns"><button class="btn ghost sm" data-act="polish" data-k="${k}" data-l="${esc(label)}" ${s.apiKey ? '' : 'disabled'}>✨ Polish</button>${S.polishPrev[k] != null ? `<button class="btn ghost sm" data-act="unpolish" data-k="${k}">↶ Undo polish</button>` : ''}
        ${k === 'recommendations' ? `<select data-act-change="weeks" style="width:auto;padding:5px">${[2, 3, 4].map((w) => `<option ${+(s.recWeeks || 4) === w ? 'selected' : ''}>${w}</option>`).join('')}</select><span class="muted">weeks</span>${D.STANDARD_RECS(+(s.recWeeks || 4)).map((r, i) => `<button class="chip" data-act="stdrec" data-i="${i}">+ ${esc(['ICCP off after undocking', 'MGPS in use / out of use', 'Refer to manuals'][i])}</button>`).join('')}` : ''}</div></div>`).join('');
  }

  // ---------- GENERATE ----------
  function stepGenerate() {
    const w = RC.validate(S.job);
    const n = { error: 0, warn: 0, info: 0 }; w.forEach((x) => n[x.level]++);
    return `<div class="card"><h2>Checks</h2><p class="muted">Shown as warnings only – nothing is changed automatically.</p>
      ${w.length ? w.map((x) => `<div class="warn ${x.level}"><b>${esc(x.where)}:</b> ${esc(x.msg)}</div>`).join('') : '<div class="warn info">No problems found.</div>'}</div>
      <div class="card"><h2>Report</h2><label class="f"><span><input type="checkbox" id="updVessel" checked style="width:auto"> Update the vessel record with this job's system details</span></label>
      <div class="btns"><button class="btn" data-act="gendocx">📄 Generate Word report (.docx)</button><button class="btn ghost" data-act="print">🖨 Print / save as PDF</button></div>
      <div id="genOut"></div>
      <p class="muted">${n.error ? `${n.error} error(s) above – you can still generate, but check them first.` : ''} The PDF option opens Android's print dialog: choose "Save as PDF". The .docx is the master copy.</p></div>`;
  }
  function genOutHtml() {
    if (!S.lastDocx) return '';
    return `<div class="warn info"><b>${esc(S.lastDocx.name)}</b> (${Math.round(S.lastDocx.blob.size / 1024)} KB)</div>
      <div class="btns"><button class="btn blue" data-act="sharedocx">📤 Share</button><button class="btn ghost" data-act="downloaddocx">⬇ Save to phone</button></div>`;
  }

  window.Views = Object.assign(window.Views || {}, { photos: stepPhotos, tests: stepTests, signoff: stepSignoff, text: stepText, generate: stepGenerate, after: { generate: () => { const o = document.getElementById('genOut'); if (o) o.innerHTML = genOutHtml(); } } });
  window.__steps = { unitKind, normaliseOrder, countFromLabel, buildProposals, proposalsHtml, genOutHtml, sectionsFor };
})();
