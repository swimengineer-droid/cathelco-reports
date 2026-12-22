/* Service Report app — Photos, Tests, Sign-off, Text and Generate steps. */
(function () {
  const A = window.__app;
  const { S, esc, inp, uin, delBtn, getP } = A;
  const D = AppData, RC = ReportCore;
  const N = '–';

  // ---------- PHOTOS ----------
  function sectionsFor(job) {
    return D.PHOTO_SECTIONS[job.type].filter((s) => (job.include.iccp || !['iccp_unit', 'dock_bottom', 'replacement', 'cofferdams', 'undocking', 'testing', 'cellplot'].includes(s.key)) && (job.include.mgps || !['mgps_unit', 'mgps_inspection', 'mgps_tests'].includes(s.key)));
  }
  function photoCard(p, idx, secs, units) {
    const sec = secs.find((s) => s.key === p.section) || { titles: [] };
    return `<div class="pc"><img src="${S.thumbs[p.id] || ''}" alt="${esc(p.title || 'Photo')}" data-act="viewphoto" data-id="${p.id}">
      <div class="pcb"><input data-b="photos.${idx}.title" value="${esc(p.title)}" placeholder="Title" aria-label="Photo title" list="dl-t-${p.section}">
      <textarea data-b="photos.${idx}.caption" placeholder="Note" aria-label="Photo note">${esc(p.caption)}</textarea></div>
      <details class="qcs"><summary>Quick captions</summary><div class="chips">${D.quickCaptions(p.section).map((q, qi) => `<button class="chip" data-act="qc" data-i="${idx}" data-q="${qi}">${esc(q)}</button>`).join('')}</div></details>
      <div class="ptools"><button class="btn ghost sm" data-act="rot" data-i="${idx}" data-d="-1" aria-label="Turn left">↺</button><button class="btn ghost sm" data-act="rot" data-i="${idx}" data-d="1" aria-label="Turn right">↻</button>
      <button class="btn ghost sm" data-act="mv" data-i="${idx}" data-d="-1" aria-label="Move earlier">▲</button><button class="btn ghost sm" data-act="mv" data-i="${idx}" data-d="1" aria-label="Move later">▼</button>
      ${A.aiOn() ? `<button class="btn ghost sm" data-act="polishcap" data-i="${idx}" aria-label="Polish the note">✨</button>` : ''}<button class="btn red sm" data-act="delphoto" data-i="${idx}" aria-label="Delete photo">🗑</button></div>
      <div class="pmove">${units && units.length > 1 ? `<select data-act-change="moveunit" data-i="${idx}" aria-label="Unit">${units.map((u, ui) => `<option value="${ui}" ${Math.min(p.unit || 0, units.length - 1) === ui ? 'selected' : ''}>${esc(u.title || 'UNIT ' + (ui + 1))}</option>`).join('')}</select>` : ''}
      <select data-act-change="movesec" data-i="${idx}" aria-label="Section">${secs.map((s) => `<option value="${s.key}" ${s.key === p.section ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></div></div>`;
  }
  const ICCP_SECS = ['iccp_unit', 'dock_bottom', 'replacement', 'cofferdams', 'undocking', 'testing'];
  const MGPS_SECS = ['mgps_unit', 'mgps_inspection', 'mgps_tests'];
  const unitKind = (sec) => (ICCP_SECS.includes(sec) ? 'iccpUnits' : MGPS_SECS.includes(sec) ? 'mgpsUnits' : null);
  function unitsFor(job, sec) { const k = unitKind(sec); return k ? job[k] || [] : []; }
  function unitLabel(u, i) {
    const loc = ((u.fields || []).find((f) => /location/i.test(f[0])) || [])[1];
    return `${u.title || 'UNIT ' + (i + 1)}${loc && String(loc).trim() ? ' · ' + String(loc).trim() : ''}`;
  }
  const vplot = (cp) => { const g2 = RC.vesselPlotSVG(cp); return g2 ? g2.svg.replace('<svg ', '<svg role="img" aria-label="Cell plot on the vessel outline" ') : '<p class="muted" style="padding:10px">The diagram appears once readings are entered.</p>'; };
  function cellPlotHtml(t) {
    return `<label class="f"><span>Half-cell</span><select data-act-change="electrode"><option ${t.cellPlot.electrode === 'Zinc' ? 'selected' : ''}>Zinc</option><option ${t.cellPlot.electrode === 'Silver' ? 'selected' : ''}>Silver</option></select></label>
      <p class="muted">${t.cellPlot.electrode === 'Silver' ? 'Ideal −850 mV · under −650 mV · over −1150 mV' : 'Ideal 220 mV · under 400 mV · over −50 mV'}</p>
      <p class="muted">List the positions from bow to stern – they are placed along the hull in this order.</p>
      <div class="cposes">${t.cellPlot.rows.map((r, i, a) => { const P = `tests.cellPlot.rows.${i}`; return `<div class="cpos">
        <div class="cpos-h"><span class="cpos-n">${i + 1}</span>${inp(P + '.pos', { list: 'dl-cpos', ph: 'Position' })}
          <div class="cpos-b">${i ? `<button class="btn ghost sm" data-act="moverow" data-p="tests.cellPlot.rows" data-i="${i}" data-d="-1" aria-label="Move towards the bow">▲</button>` : ''}${i < a.length - 1 ? `<button class="btn ghost sm" data-act="moverow" data-p="tests.cellPlot.rows" data-i="${i}" data-d="1" aria-label="Move towards the stern">▼</button>` : ''}${a.length > 1 ? `<button class="btn red sm" data-act="delrow" data-p="tests.cellPlot.rows" data-i="${i}" aria-label="Remove position">✕</button>` : ''}</div></div>
        <table class="ed cpt"><tr><th></th><th>System OFF</th><th>System ON</th></tr>
          <tr><th>Port</th>${uin(P + '.pOff', 'mV', { neg: true, check: 'cp' })}${uin(P + '.pOn', 'mV', { neg: true, check: 'cp' })}</tr>
          <tr><th>Stbd</th>${uin(P + '.sOff', 'mV', { neg: true, check: 'cp' })}${uin(P + '.sOn', 'mV', { neg: true, check: 'cp' })}</tr></table></div>`; }).join('')}</div>
      <datalist id="dl-cpos"><option>Bow<option>Forward<option>Forward hold<option>Midships<option>Engine room<option>Aft<option>Stern<option>Rudder</datalist>
      <button class="btn ghost sm" data-act="addobj" data-p="tests.cellPlot.rows" data-tpl='{"pos":"","pOff":"","pOn":"","sOff":"","sOn":""}'>+ Add position</button>
      <div class="systems-pick" style="margin-top:12px"><span>Show the results in the report as</span>
        <label class="tick"><input type="checkbox" data-bc="tests.cellPlot.table" ${t.cellPlot.table !== false ? 'checked' : ''}> Table</label>
        <label class="tick"><input type="checkbox" data-bc="tests.cellPlot.diagram" ${t.cellPlot.diagram !== false ? 'checked' : ''}> Vessel diagram</label></div>
      ${t.cellPlot.table === false && t.cellPlot.diagram === false ? '<div class="warn warn">Neither is ticked – the report will show the recommended levels and your notes only.</div>' : ''}
      ${t.cellPlot.diagram !== false ? `<div class="graph vplot">${vplot(t.cellPlot)}</div>` : ''}`;
  }
  /** Where a photo section's photos and notes end up in the report, in plain words. */
  function whereInReport(j, key) {
    const desc = { iccp_unit: ['ICCP System Description', 'iccpDesc'], mgps_unit: ['MGPS System Description', 'mgpsDesc'] }[key];
    if (desc) return { sec: desc[1], at: `${desc[0]} – after the equipment table and its notes, with the photo’s own caption beside it.`, notes: 'Go directly under the equipment table, above the photo.' };
    if (j.type === 'DD') {
      const m = { dock_bottom: ['Dock Bottom Inspection', 'dockBottom'], replacement: ['Hull Equipment Replacement', 'replacement'], cofferdams: [j.cofferdamTitle || 'Cofferdams', 'cofferdams'],
        undocking: ['ICCP Undocking Tests', 'undocking'], mgps_inspection: ['MGPS Inspection', 'mgpsInspection'], mgps_tests: ['MGPS Output Tests', 'mgpsTesting'], additional: ['Additional Pictures (end of the report)', 'additional'] }[key] || ['its own section', null];
      return { sec: m[1], at: `${m[0]} – photo on the left, your note on the right.`, notes: 'Printed beside each photo, as typed.' };
    }
    const m = { testing: ['ICCP System Testing (auto mode, manual mode, load share or alarm – picked from your words)', 'iccpTesting@0'], cofferdams: ['the Cofferdams part of ICCP System Testing', 'iccpTesting@0'],
      mgps_inspection: ['MGPS Inspection (panel, junction box, safety caps or anodes)', 'mgpsInspection'], mgps_tests: ['MGPS Output Tests', 'mgpsTesting'], cellplot: ['Cell Plot', 'cellPlot'], additional: ['Findings on Arrival', 'findings'] }[key] || ['Findings on Arrival', 'findings'];
    return { sec: key === 'additional' ? null : m[1], at: 'Photograph Index at the end of the report, numbered in order.',
      notes: `Added to the text of ${m[0]}. You can check and change the wording under “Photo notes” on the Text page before it goes in.` };
  }
  /** A row of links to the parts of a long page. */
  const jumpBar = (items, label) => `<nav class="jump" aria-label="${label}">${items.map((x) => `<button type="button" data-jump="${x.id}" class="${x.on ? 'has' : ''}">${esc(x.label)}${x.n ? ` <b>${x.n}</b>` : ''}</button>`).join('')}</nav>`;
  function stepPhotos() {
    const j = S.job;
    const secs = sectionsFor(j);
    return jumpBar(secs.map((s) => { const n = j.photos.filter((p) => p.section === s.key).length; return { id: 'ps-' + s.key, label: s.label.replace(' (Photograph Index)', ''), n, on: !!n }; }), 'Photo sections') +
      secs.map((s) => {
        const list = j.photos.map((p, i) => [p, i]).filter(([p]) => p.section === s.key);
        const units = unitsFor(j, s.key);
        const btns = (u) => `<div class="btns"><button class="btn" data-act="cam" data-sec="${s.key}" data-unit="${u}">📷 Camera</button>${A.galBtns(`data-act="gal" data-sec="${s.key}" data-unit="${u}"`)}</div>`;
        let body;
        if (units.length > 1) {
          body = units.map((u, ui) => {
            const mine = list.filter(([p]) => Math.min(p.unit || 0, units.length - 1) === ui);
            return `<div style="border-left:3px solid var(--rule);padding:4px 0 4px 10px;margin:10px 0"><b style="color:var(--navy)">${esc(unitLabel(u, ui))}</b> <span class="pill">${mine.length}</span>${btns(ui)}<div class="photos">${mine.map(([p, i]) => photoCard(p, i, secs, units)).join('')}</div></div>`;
          }).join('');
        } else body = btns(0) + `<div class="photos">${list.map(([p, i]) => photoCard(p, i, secs)).join('')}</div>`;
        const cp = s.key === 'cellplot' && j.include.iccp && j.tests.cellPlot ? `<h3 style="margin-top:12px">Cell plot readings</h3><p class="muted" style="margin-top:0">Photos are optional – type the readings here (same values as on the Tests page).</p>${cellPlotHtml(j.tests)}` : '';
        const wr = whereInReport(j, s.key), unitSec = wr.sec && /^iccpTesting@/.test(wr.sec);
        const off = wr.sec && (unitSec ? !RC.reportSections(j).some((x) => /^iccpTesting@/.test(x.key) && RC.sectionOn(j, x.key)) : !RC.sectionOn(j, wr.sec));
        const where = `<div class="where${off ? ' off' : ''}"><div><b>In the report:</b> ${esc(wr.at)}</div><div><b>Notes by each photo:</b> ${esc(wr.notes)}</div>${off ? '<div class="offnote">This section is unticked on the Create report page, so these photos are left out.</div>' : ''}</div>`;
        return `<div class="card sec" id="ps-${s.key}"><h3>${esc(s.label)} <span class="pill">${list.length}</span></h3><p class="muted">${esc(s.hint)}</p>${where}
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

  // ---------- per-unit test storage ----------
  function unitTests(j, i) {
    if (!i) return j.tests;
    j.tests.more = j.tests.more || [];
    if (!j.tests.more[i - 1]) { const n = D.newTests(j.type); delete n.cellPlot; if (n.undocking) n.undocking[0].group = RC.iccpPos(j, i).toUpperCase(); j.tests.more[i - 1] = n; }
    return j.tests.more[i - 1];
  }
  const baseOf = (i) => (i ? `tests.more.${i - 1}` : 'tests');
  function mgpsTests(j, i) {
    j.tests.mgps = j.tests.mgps || [];
    if (!j.tests.mgps[i]) {
      const an = (((j.mgpsUnits || [])[i] || {}).anodes || j.mgpsAnodes || []).filter((r) => r[0]).flatMap((r) => { const m = /^(.*?)(\d+)\s*[\u2013-]\s*(\d+)\s*$/.exec(r[0]); return m ? Array.from({ length: +m[3] - +m[2] + 1 }, (_, k) => `${m[1].trim()} ${+m[2] + k}`) : [r[0]]; });
      j.tests.mgps[i] = { insp: {}, voltage: '', anodes: (an.length ? an : ['MG 1', 'MG 2', 'TC 1', 'TC 2']).map((n) => ({ n, set: '', disp: '', meas: '' })) };
    }
    return j.tests.mgps[i];
  }
  function curTab() {
    const j = S.job, tabs = [];
    if (RC.isService(j)) tabs.push({ id: 'sv:0', label: 'Service' });
    if (j.include.iccp) (j.iccpUnits || [{}]).forEach((u, i) => tabs.push({ id: 'iccp:' + i, label: (j.iccpUnits || []).length > 1 ? (u.title || 'ICCP UNIT ' + (i + 1)) : 'ICCP' }));
    if (j.include.mgps) (j.mgpsUnits || [{}]).forEach((u, i) => tabs.push({ id: 'mgps:' + i, label: (j.mgpsUnits || []).length > 1 ? (u.title || 'MGPS UNIT ' + (i + 1)) : 'MGPS' }));
    if (!tabs.find((t) => t.id === S.testTab)) S.testTab = tabs.length ? tabs[0].id : null;
    return { tabs, id: S.testTab };
  }
  /** Test values of the unit selected on the Tests page (used by the fill buttons). */
  function curTests() { const { id } = curTab(); const [k, i] = (!id || id === 'sv:0' ? 'iccp:0' : id).split(':'); return k === 'iccp' ? unitTests(S.job, +i) : mgpsTests(S.job, +i); }
  /** Short button labels; sentences that start the same show where they differ. */
  function chipLabels(list) {
    const short = (x) => (x.length > 48 ? x.slice(0, 46) + '…' : x);
    const labs = list.map(short);
    return list.map((x, i) => {
      if (labs.filter((l) => l === labs[i]).length < 2) return labs[i];
      const other = list.find((y, j) => j !== i && short(y) === labs[i]);
      let d = 0; while (d < x.length && x[d] === other[d]) d++;
      d = Math.max(0, x.lastIndexOf(' ', d - 1));
      return x.slice(0, Math.max(8, x.lastIndexOf(' ', 20))).trim() + ' …' + (x.length - d > 40 ? x.slice(d, d + 38) + '…' : x.slice(d));
    });
  }
  function mgpsTestsHtml(i) {
    const j = S.job, m = mgpsTests(j, i), B = `tests.mgps.${i}`;
    const bad = (r) => { const d = RC.parseReading(r.disp).num, x = RC.parseReading(r.meas).num; return d != null && x != null && Math.abs(d - x) > 0.5; };
    m.insp = m.insp || {};
    const insp = `<div class="card"><h2>MGPS inspection</h2><p class="muted" style="margin-top:0">Each item becomes a sub-heading under "MGPS Inspection" in the report. Leave an item empty to leave it out.</p>
      ${RC.MGPS_INSP.map(([k, lab]) => `<label class="f"><span>${esc(lab)}</span><textarea data-b="${B}.insp.${k}" rows="2">${esc(m.insp[k] || '')}</textarea></label>
      <div class="chips">${chipLabels(D.MGPS_INSP_TEXT[k] || []).map((lab, xi) => `<button class="chip" data-act="insptext" data-p="${B}.insp.${k}" data-k="${k}" data-i="${xi}">+ ${esc(lab)}</button>`).join('')}</div>`).join('')}
      <p class="muted">Other comments go in "MGPS inspection – other comments" on the Text page.</p></div>`;
    return insp + `<div class="card"><h2>MGPS output voltage test</h2><p class="muted" style="margin-top:0">Voltage from each anode cable to ground (normally 12 V).</p>
      <table class="ed"><tr><th>Measured voltage</th></tr><tr>${uin(B + '.voltage', 'V', { ph: '12' })}</tr></table></div>
      <div class="card"><h2>MGPS current output</h2><p class="muted" style="margin-top:0">Displayed current must match the measured current at each anode (± 0.5 A).</p>
      <table class="ed"><tr><th>Anode</th><th>Setting</th><th>Displayed</th><th>Measured</th><th></th></tr>
      ${m.anodes.map((r, ri) => `<tr><td style="width:24%">${inp(`${B}.anodes.${ri}.n`)}</td>${uin(`${B}.anodes.${ri}.set`, 'A')}${uin(`${B}.anodes.${ri}.disp`, 'A')}${uin(`${B}.anodes.${ri}.meas`, 'A', { bad: bad(r) ? 'Displayed and measured current differ by more than 0.5 A' : null })}${delBtn(B + '.anodes', ri)}</tr>`).join('')}</table>
      <button class="btn ghost sm" data-act="addobj" data-p="${B}.anodes" data-tpl='{"n":"","set":"","disp":"","meas":""}'>+ Anode</button>
      <p class="muted">Comments go in "MGPS output tests – comments" on the Text page.</p></div>`;
  }
  function stepTests() {
    const j = S.job;
    const { tabs, id } = curTab();
    if (!tabs.length) return '<div class="card"><p class="muted">Neither ICCP nor MGPS is included in this job.</p></div>';
    const bar = tabs.length > 1 ? `<div class="seg tabstick" style="margin-bottom:12px;flex-wrap:wrap">${tabs.map((t) => `<button data-act="testtab" data-tab="${t.id}" class="${t.id === id ? 'on' : ''}">${esc(t.label)}</button>`).join('')}</div>` : '';
    const [k, i] = id.split(':');
    let html;
    if (k === 'sv') html = window.ServiceTab.html();
    else if (k === 'iccp') { unitTests(j, +i); if (window.__autofill) window.__autofill(); html = iccpTestsHtml(baseOf(+i)); }
    else { html = mgpsTestsHtml(+i); if (RC.isMixed(j) && RC.sysOf(j.mgpsUnits[+i]) === 'ICAF') html = A.asICAF(html); }
    const cp = j.type !== 'DD' && j.include.iccp && j.tests.cellPlot ? `<div class="card"><h2>Cell plot OFF / ON <span class="pill">whole hull</span></h2>${cellPlotHtml(j.tests)}</div>` : '';
    return bar + html + (k === 'iccp' ? cp : '');
  }

  /** Mains input voltages as a compact grid, three to a row (phase to phase, then phase to ground). */
  function mainsGrid(B, t) {
    const rows = t.mains || [], chunks = [];
    for (let i = 0; i < rows.length; i += 3) chunks.push(rows.slice(i, i + 3).map((r, k) => i + k));
    return `<table class="ed mains">${chunks.map((c) => `<tr class="ml">${c.map((i) => `<td>${inp(`${B}.mains.${i}.m`, { list: 'dl-mainsm' })}</td>`).join('')}${'<td></td>'.repeat(3 - c.length)}</tr>
      <tr>${c.map((i) => uin(`${B}.mains.${i}.v`, 'V')).join('')}${'<td></td>'.repeat(3 - c.length)}</tr>`).join('')}</table>
      <div class="btns" style="margin:4px 0 10px"><button class="btn ghost sm" data-act="addobj" data-p="${B}.mains" data-tpl='{"m":"","v":""}'>+ Reading</button>${rows.length ? `<button class="btn ghost sm" data-act="delrow" data-p="${B}.mains" data-i="${rows.length - 1}">Remove last</button>` : ''}</div>`;
  }
  function iccpTestsHtml(B) {
    const j = S.job, t = getP(j, B);
    if (j.type === 'DD') {
      return `<div class="card"><h2>ICCP undocking tests</h2><p class="muted">Insulation resistance of each anode / reference electrode cable: <b>O.L. is good</b>. Enclosure earths must be <b>&lt; 0.2 Ω</b>. Units are added automatically.</p>
        <button class="btn blue sm" data-act="filltests">Fill rows from hull equipment</button></div>` +
        (t.undocking || []).map((g, gi) => `<div class="card"><div class="tbar"><input data-b="${B}.undocking.${gi}.group" value="${esc(g.group)}" list="dl-grp"><button class="btn red sm" data-act="delrow" data-p="${B}.undocking" data-i="${gi}">✕</button></div>
        <datalist id="dl-grp"><option>AFT<option>FORWARD<option>PORT<option>STARBOARD</datalist>
        <table class="ed"><tr><th>Anode / electrode no.</th><th>Type</th><th>Resistance</th><th></th></tr>
        ${(g.rows || []).map((r, ri) => { const base = `${B}.undocking.${gi}.rows.${ri}`; const earth = RC.isEarthRow(r.no) || /n\/a/i.test(r.type || ''); return `<tr><td>${inp(base + '.no', { list: 'dl-undno' })}</td><td>${inp(base + '.type', { list: 'dl-hulltype' })}</td>${uin(base + '.value', '', { check: earth ? 'earth' : 'ins', list: earth ? 'dl-earth' : 'dl-ins', ph: earth ? '< 0.2' : 'O.L. / 19 MΩ' })}${delBtn(`${B}.undocking.${gi}.rows`, ri)}</tr>`; }).join('')}</table>
        <button class="btn ghost sm" data-act="addobj" data-p="${B}.undocking.${gi}.rows" data-tpl='{"no":"","type":"","value":""}'>+ Add row</button></div>`).join('') +
        `<button class="btn ghost" data-act="addobj" data-p="${B}.undocking" data-tpl='{"group":"FORWARD","rows":[]}'>+ Add group (e.g. FORWARD)</button>
        <p class="muted">Type values like <b>O.L.</b>, <b>&lt; 0.2</b> (Ω added), <b>19 MΩ</b>, <b>350 kΩ</b>. Flags turn red when a value is out of range.</p>`;
    }
    const nRef = Math.max(1, +t.refCount || 2);
    const autoTable = (B0, t0, k, capK, def) => `${t0.auto2On ? `<label class="f"><span>Heading in the report</span><input data-b="${B0}.${capK}" value="${esc(t0[capK] == null ? def : t0[capK])}"></label>` : ''}<table class="ed"><tr><th>Output</th><th>Current</th><th>Voltage</th>${Array.from({ length: nRef }, (_, i) => `<th>Ref ${i + 1}</th>`).join('')}</tr>
      <tr>${uin(`${B0}.${k}.output`, '%')}${uin(`${B0}.${k}.current`, 'A')}${uin(`${B0}.${k}.voltage`, 'V')}${refTds(`${B0}.${k}`)}</tr></table>`;
    const refTds = (base) => Array.from({ length: nRef }, (_, i) => uin(`${base}.refs.${i}`, 'mV', { neg: true })).join('');
    return `<div class="card"><h2>System checklist</h2><button class="btn blue sm" data-act="fillchecklist">Fill serial / size from ICCP unit</button>
      <table class="ed">${(t.checklist || []).map((c, i) => `<tr><td style="width:58%;font-size:13px">${esc((RC.CHECKLIST[i] || {}).q || c.q)}</td><td>${inp(`${B}.checklist.${i}.a`, { list: 'dl-cl-' + i })}${/\?$/.test((RC.CHECKLIST[i] || {}).q || '') ? `<div style="display:flex;gap:4px;margin-top:3px"><button class="btn ghost sm" data-act="setval" data-p="${B}.checklist.${i}.a" data-v="Yes">Yes</button><button class="btn ghost sm" data-act="setval" data-p="${B}.checklist.${i}.a" data-v="No">No</button></div>` : ''}</td></tr>`).join('')}</table></div>
      <div class="card"><h2>Unit switched off, cables disconnected</h2>
      <h3>Mains input voltage</h3>${mainsGrid(B, t)}
      <h3>Anode back EMF</h3><table class="ed"><tr><th>Anode</th><th>Back EMF</th><th>Resistance</th><th></th></tr>${(t.backEmf || []).map((r, i) => `<tr><td style="width:60px">${inp(`${B}.backEmf.${i}.n`)}</td>${uin(`${B}.backEmf.${i}.emf`, 'mV')}${uin(`${B}.backEmf.${i}.res`, '', { check: 'ins', list: 'dl-ins' })}${delBtn(`${B}.backEmf`, i)}</tr>`).join('')}</table>
      <button class="btn ghost sm" data-act="addobj" data-p="${B}.backEmf" data-tpl='{"n":"","emf":"","res":""}'>+ Anode</button>
      <h3>Measured reference cell potentials</h3><table class="ed"><tr><th>Cell</th><th>Potential</th><th>Resistance</th><th></th></tr>${(t.refCells || []).map((r, i) => `<tr><td style="width:60px">${inp(`${B}.refCells.${i}.n`)}</td>${uin(`${B}.refCells.${i}.pot`, 'mV', { neg: true })}${uin(`${B}.refCells.${i}.res`, '', { check: 'ins', list: 'dl-ins' })}${delBtn(`${B}.refCells`, i)}</tr>`).join('')}</table>
      <button class="btn ghost sm" data-act="addobj" data-p="${B}.refCells" data-tpl='{"n":"","pot":"","res":""}'>+ Cell</button>
      <h3>Earth continuity (must be &lt; 0.2 Ω)</h3><table class="ed"><tr><th>Earth check</th><th>Result</th><th></th></tr>${(t.earth || []).map((r, i) => `<tr><td>${inp(`${B}.earth.${i}.m`, { list: 'dl-earthm' })}</td>${uin(`${B}.earth.${i}.v`, 'Ω', { check: 'earth', list: 'dl-earth' })}${delBtn(`${B}.earth`, i)}</tr>`).join('')}</table></div>
      <div class="card"><h2>Testing continued</h2>
      <label class="f"><span>Number of reference cells shown on the display</span><select data-act-change="refcount">${[1, 2, 3, 4].map((n) => `<option ${n === nRef ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <h3>Automatic mode</h3>${autoTable(B, t, 'auto', 'auto1Cap', 'As found')}
      <label class="tick opt"><input type="checkbox" data-bc="${B}.auto2On" ${t.auto2On ? 'checked' : ''}> Add a second set of results (before and after a repair or adjustment)</label>
      ${t.auto2On ? autoTable(B, t, 'auto2', 'auto2Cap', 'After repair or adjustment') : ''}
      <h3>Manual mode</h3><table class="ed"><tr><th>%</th><th>Voltage</th><th>Current</th>${Array.from({ length: nRef }, (_, i) => `<th>Ref ${i + 1}</th>`).join('')}</tr>
      ${(t.manual || []).map((r, i) => `<tr><td style="width:44px;text-align:center"><b>${r.pct}</b></td>${uin(`${B}.manual.${i}.v`, 'V')}${uin(`${B}.manual.${i}.a`, 'A')}${refTds(`${B}.manual.${i}`)}</tr>`).join('')}</table>
      <div class="btns" style="margin:4px 0 8px"><span class="addpct"><input id="manPct" inputmode="decimal" placeholder="%" aria-label="New row %"><button class="btn ghost sm" data-act="manadd" data-p="${B}.manual">+ Row at this %</button></span>
        <button class="btn ghost sm clrt" data-act="manclear" data-p="${B}.manual">Clear table</button></div>
      ${(t.manual || []).some((r) => [r.v, r.a, ...(r.refs || [])].some((x) => String(x || '').trim())) ? '' : `<label class="f"><span>Table empty – the report says (clear this box to say nothing)</span><input data-b="${B}.manualNA" value="${esc(RC.manualNA(t))}"></label>`}
      <label class="tick" style="margin:4px 0 8px"><input type="checkbox" data-bc="${B}.manualGraph" ${t.manualGraph ? 'checked' : ''}> Add a graph of these results to the report</label>
      ${t.manualGraph ? (() => { const g2 = RC.manualChartSVG(t.manual, nRef, 'Manual mode results'); return g2 ? `<div class="graph">${g2.svg.replace('<svg ', '<svg role="img" aria-label="Manual mode graph" ')}</div>` : '<p class="muted">The graph appears once at least two rows have readings.</p>'; })() : ''}
      <h3>Load share</h3><label class="loadpct"><span>Tested at</span><input data-b="${B}.loadPct" value="${esc(t.loadPct == null ? '20' : t.loadPct)}" inputmode="decimal" placeholder="20" aria-label="Load share test output in percent"><span>% output</span></label><table class="ed"><tr><th>Anode</th><th>Load</th><th></th></tr>${(t.loadShare || []).map((r, i) => `<tr><td>${inp(`${B}.loadShare.${i}.n`)}</td>${uin(`${B}.loadShare.${i}.a`, 'A')}${delBtn(`${B}.loadShare`, i)}</tr>`).join('')}</table>
      <button class="btn ghost sm" data-act="addobj" data-p="${B}.loadShare" data-tpl='{"n":"Anode","a":""}'>+ Anode</button>
      <button class="btn blue sm" data-act="fillanodes">Set anode rows from hull equipment</button>
      <p class="muted">System alarm and cofferdam comments are on the Text step.</p>
      <h3>Tests that couldn’t be done</h3><p class="muted" style="margin-top:0">Optional. Tick a test to say why it has no results.</p>
      <div class="naticks">${[['auto', 'Automatic mode'], ['load', 'Load share'], ['alarm', 'System alarm']].map(([k, l]) => `<label class="tick"><input type="checkbox" data-bc="${B}.na.${k}" ${(t.na || {})[k] ? 'checked' : ''}> ${l}</label>`).join('')}</div>
      ${Object.values(t.na || {}).some(Boolean) ? `<label class="f"><span>The report says</span><input data-b="${B}.naText" value="${esc(t.naText == null ? RC.NA_TEXT : t.naText)}"></label>` : ''}</div>`;
  }

  // ---------- SIGN-OFF ----------
  function stepSignoff() {
    const so = S.job.signoff || {};
    const th = so.photoId && S.thumbs[so.photoId];
    const s = A.settings();
    return `<div class="card"><h2>Onboard Service Report (sign-off sheet)</h2>
      ${th ? `<img class="cover-photo" src="${th}">` : '<p class="muted">Photograph the signed sheet flat, filling the frame.</p>'}
      <div class="btns"><button class="btn" data-act="cam" data-sec="signoff">📷 Photograph sheet</button>${A.galBtns('data-act="gal" data-sec="signoff"', 'Choose')}
      <button class="btn blue" data-act="readsignoff" ${so.photoId && s.apiKey ? '' : 'disabled'}>✨ Read with ⁣AI⁣</button></div>
      <p class="muted">${s.apiKey ? 'Needs signal. Check every field afterwards.' : 'Add an AI service in Settings to read the sheet automatically; otherwise type the fields below.'}</p>
      ${so.uncertain && so.uncertain.length ? `<div class="warn warn">⁣AI⁣ was unsure of: <b>${esc([].concat(so.uncertain).join(', '))}</b></div>` : ''}</div>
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
  const PH = (k) => (/^(conclusion|recommendations)$/.test(k) ? 'One point per line – each line prints as a bullet point' : 'Type your notes. Start a line with - (hyphen, space) for a bullet point');
  function stepText() {
    const j = S.job;
    const s = A.settings();
    const hide = (k) => (!j.include.mgps && /mgps/i.test(k)) || (!j.include.iccp && /^(iccpDesc|dockBottom|replacement|cofferdams|undocking|testing|autoMode|manualMode|loadShare|alarm|cellPlot|findingsIccp)/.test(k));
    const ai = A.aiOn(), list = D.TEXT_SECTIONS[j.type].filter(([k]) => !hide(k));
    const filled = (k) => Object.keys(j.text).some((x) => x.split('@')[0] === k && String(j.text[x] || '').trim());
    const sug = RC.suggest(j);
    const sugHtml = (k) => { const xs = (sug[k] || []).filter((x) => !String(j.text[k] || '').includes(x)); return xs.length ? `<div class="sug"><b>From your results</b><span class="muted">Tap a line to add it, then edit it if you need to.</span>${xs.map((x) => `<button type="button" class="chip" data-act="sugg" data-k="${k}" data-t="${esc(x)}">+ ${esc(x)}</button>`).join('')}</div>` : ''; };
    return jumpBar(list.map(([k, l]) => ({ id: 'tx-' + k, label: l.replace(/ – (intro|notes|comments|other comments)$/, (m, w) => (w === 'intro' ? '' : m)).replace('System Description', 'description'), on: filled(k) })), 'Text sections') + `<div class="card"><details class="fmt"><summary><b>Formatting:</b> start a line with <code>-</code> and a space for a bullet point</summary>
      <table class="fmtkey"><tr><td><code>- Panel secure</code></td><td>• bullet point – start the line with a hyphen and a space</td></tr>
      <tr><td><code>## Aft unit</code></td><td>sub-heading</td></tr><tr><td><code>Note: …</code></td><td>highlighted note</td></tr>
      <tr><td><code>1. Isolate panel</code></td><td>numbered step</td></tr><tr><td>anything else</td><td>a normal paragraph</td></tr></table>
      <p class="muted" style="margin:8px 0 0">In Conclusion and Recommendations every line is a bullet point anyway.</p></details>
      ${ai ? '<div class="btns"><button class="btn blue" data-act="polishall">✨ Polish all sections</button></div><p class="muted">Polish turns your notes into report wording and keeps your bullet points. You can undo it.</p>' : ''}</div>` +
      list.map(([k, label, hint]) => {
        const kind = Object.keys(D.UNIT_TEXT).find((kk) => D.UNIT_TEXT[kk].includes(k));
        const units = kind ? (j[kind] || []) : [];
        const chips = (key) => (D.STANDARD_TEXT[k] || []).length ? `<div class="chips">${D.STANDARD_TEXT[k].map((x, xi) => `<button class="chip" data-act="stdtext" data-key="${key}" data-k="${k}" data-i="${xi}">+ ${esc(x.length > 48 ? x.slice(0, 46) + '…' : x)}</button>`).join('')}</div>` : '';
        const polishBtns = (key, lab) => `<button class="btn ghost sm" data-act="bullet" data-k="${key}" title="Start the line with - so it prints as a bullet point">• Bullet</button>${ai ? `<button class="btn ghost sm" data-act="polish" data-k="${key}" data-l="${esc(lab)}">✨ Polish</button>` : ''}${S.polishPrev[key] != null ? `<button class="btn ghost sm" data-act="unpolish" data-k="${key}">↶ Undo polish</button>` : ''}`;
        if (units.length > 1) {
          const split = RC.isSplit(j, k);
          const sys = kind === 'iccpUnits' ? 'ICCP' : 'MGPS';
          const toggle = kind === 'mgpsUnits' && RC.isMixed(j) ? '' : `<label class="f" style="display:flex;gap:8px;align-items:center;margin:4px 0 6px"><input type="checkbox" data-act-change="splittext" data-k="${k}" ${split ? 'checked' : ''} style="width:auto"><span style="margin:0;font-weight:normal;color:var(--text)">Separate box for each ${sys} unit</span></label>`;
          if (!split) return `<div class="card" id="tx-${k}"><h3 style="margin-top:0">${esc(label)}</h3>${hint ? `<p class="muted" style="margin:0 0 5px">${esc(hint)}</p>` : ''}${toggle}<p class="muted" style="margin:0 0 4px">One box for all ${units.length} ${sys} units${/^findings/.test(k) ? ` (printed under one "${sys}" heading)` : ''}.</p>${inp('text.' + k, { area: true, ph: PH(k) })}${chips(k)}<div class="btns">${polishBtns(k, label)}</div></div>`;
          return `<div class="card" id="tx-${k}"><h3 style="margin-top:0">${esc(label)}</h3>${hint ? `<p class="muted" style="margin:0 0 5px">${esc(hint)}</p>` : ''}${toggle}` +
            units.map((u, ui) => { const key = ui ? `${k}@${ui}` : k; return `<div style="border-left:3px solid var(--blue);padding-left:10px;margin:10px 0"><b style="color:var(--navy);font-size:13px">${esc(u.title || 'UNIT ' + (ui + 1))}</b>${inp('text.' + key, { area: true, ph: PH(k) })}${chips(key)}<div class="btns" style="margin-top:4px">${polishBtns(key, label + ' – ' + (u.title || 'unit ' + (ui + 1)))}</div></div>`; }).join('') + '</div>';
        }
        return `<div class="card" id="tx-${k}"><h3 style="margin-top:0">${esc(label)}</h3>${hint ? `<p class="muted" style="margin:0 0 5px">${esc(hint)}</p>` : ''}
        ${inp('text.' + k, { area: true, ph: PH(k) })}${sugHtml(k)}${chips(k)}
        <div class="btns">${polishBtns(k, label)}
        ${k === 'recommendations' ? `${j.type === 'DD' ? `<span class="muted">Leave ICCP off for</span><select data-act-change="weeks" style="width:auto;padding:5px">${[2, 3, 4].map((w) => `<option ${+(j.recWeeks || 4) === w ? 'selected' : ''}>${w}</option>`).join('')}</select><span class="muted">weeks</span>` : ''}${D.STANDARD_RECS(+(j.recWeeks || 4)).map((r, i) => i === 0 && j.type !== 'DD' ? '' : `<button class="chip" data-act="stdrec" data-i="${i}">+ ${esc(['ICCP off after undocking', 'MGPS in use / out of use', 'Refer to manuals'][i])}</button>`).join('')}` : ''}</div></div>`;
      }).join('');
  }

  // ---------- GENERATE ----------
  function stepGenerate() {
    const w = RC.validate(S.job);
    const n = { error: 0, warn: 0, info: 0 }; w.forEach((x) => n[x.level]++);
    const secs = RC.reportSections(S.job), nOff = secs.filter((x) => !RC.sectionOn(S.job, x.key)).length;
    return `<details class="card" ${nOff ? 'open' : ''}><summary><h2>Sections in the report <small>${secs.length - nOff} of ${secs.length}</small></h2></summary>
      <p class="muted" style="margin-top:0">Untick a section to leave it out of the Word report, the PDF and the preview – its photos and checks are left out too. Nothing you have entered is deleted.</p>
      ${RC.ticked(S.job).filter((n) => !RC.afSystems(S.job).includes(n)).map((n) => `<div class="warn">No ${n} system description given, so ${n} is left out of the report. Fill in the ${n} unit details on the Systems page to include it.</div>`).join('')}
      <div class="secpick">${secs.map((x) => `<label class="tick"><input type="checkbox" data-omit="${esc(x.key)}" ${RC.sectionOn(S.job, x.key) ? 'checked' : ''}> ${esc(x.label)}</label>`).join('')}</div></details>
      <div class="card"><h2>Checks</h2><p class="muted">Shown as warnings only – nothing is changed automatically. Tap one to go to it.</p>
      ${w.length ? w.map((x) => (x.go ? `<button type="button" class="warn go ${x.level}" data-go="${esc(JSON.stringify(x.go))}"><span><b>${esc(x.where)}:</b> ${esc(x.msg)}</span><span class="goarrow" aria-hidden="true">›</span></button>` : `<div class="warn ${x.level}"><b>${esc(x.where)}:</b> ${esc(x.msg)}</div>`) +
        (x.act ? `<div class="warnact"><button type="button" class="btn sm" data-act="${esc(x.act.name)}" ${x.act.paths ? `data-paths="${esc(JSON.stringify(x.act.paths))}"` : ''}>${esc(x.act.label)}</button></div>` : '')).join('') : '<div class="warn info">No problems found.</div>'}</div>
      <div class="card"><h2>Report</h2>
      <p>Look through the pages first, then create the report. You get a Word file and a PDF.</p>
      <div class="btns"><button class="btn blue wide" data-pv="open">Preview the report</button></div>
      <div class="btns"><button class="btn" data-act="gendocx">Create report</button><button class="btn ghost" data-act="print">Print</button></div>
      ${A.mil() ? '' : '<label class="tick" style="margin:6px 0"><input type="checkbox" id="updVessel" checked> Update the vessel record with this job\'s system details</label>'}
      <div id="genOut"></div>
      <p class="muted">${n.error ? `${n.error} error(s) above – you can still create the report, but check them first. ` : ''}The Word file is the master copy.</p></div>
      ${A.mil() ? `<div class="card"><h2>When you have finished with this report</h2><p>Once the Word file has been handed over, you can remove the report, its photos and the on-board report from this app. Files you saved are not touched.</p><button class="btn red" data-act="deljob" data-id="${esc(S.job.id)}">Delete this report from the phone</button></div>` : ''}`;
  }
  function genOutHtml() {
    if (!S.lastDocx) return '';
    const row = (x, kind, label, tip) => `<div class="warn info outf"><b>${label}</b> (${Math.round(x.blob.size / 1024)} KB)<br><span class="muted">${esc(x.name)}</span>
      <div class="btns">${A.mil() ? '' : `<button class="btn ${kind === 'pdf' ? 'blue' : 'ghost'}" data-act="share${kind}">📤 ${tip}</button>`}<button class="btn ${A.mil() ? 'blue' : 'ghost'}" data-act="download${kind}">⬇ Save to phone</button></div></div>`;
    return `${S.lastPdf ? row(S.lastPdf, 'pdf', 'PDF', 'Share or email') : '<div class="warn">The PDF could not be made. Use Print and choose Save as PDF.</div>'}${row(S.lastDocx, 'docx', 'Word', 'Share')}
      ${A.mil() ? '<p class="muted">Saved files go to the phone’s Downloads folder. From there it is an ordinary file, so check it isn’t in a folder that syncs to a cloud.</p>' : ''}`;
  }

  window.Views = Object.assign(window.Views || {}, { photos: stepPhotos, tests: stepTests, signoff: stepSignoff, text: stepText, generate: stepGenerate, after: { generate: () => { const o = document.getElementById('genOut'); if (o) o.innerHTML = A.icons(genOutHtml()); } } });
  window.__steps = { unitTests, mgpsTests, curTests, unitKind, normaliseOrder, countFromLabel, buildProposals, proposalsHtml, genOutHtml, sectionsFor };
})();
