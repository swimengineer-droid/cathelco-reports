/* Service tab on the Tests page, for service and fault-finding visits. Each part is off until ticked, and anything off or empty stays out of the report. */
(function () {
  const A = window.__app, { S, esc, inp, save, render } = A, RC = window.ReportCore, main = document.getElementById('main');
  const TESTS = ['Millivolt generator (mVG) connected to the reference cell inputs', 'Insulation (megger) test of the reference cell cables', 'Insulation (megger) test of the anode cables', 'PCB swapped with one from the other unit', 'Shorting strap test', 'Internal wiring bypassed', 'Hull potential checked with a half-cell over the side', 'Reference cells inspected by divers', 'Fuses and connections checked', 'Thyristors checked', 'MGPS module swapped with a spare'];
  const ALARMS = ['Output fail', 'System fail', 'EL1 BAD', 'EL2 BAD', 'EL1/2 BAD', 'Over protection', 'Under protection', 'MGPS module fault', 'MGPS anode – no output'];
  const FROM = ['Supplied for this attendance', 'Spare on board', 'Taken from the spare unit on board', 'Carried by the engineer'];
  const sel = (p, v, opts) => `<select data-b="${p}">${['', ...opts].map((o) => `<option value="${esc(o)}" ${o === (v || '') ? 'selected' : ''}>${esc(o || 'Choose…')}</option>`).join('')}</select>`;
  const dl = (id, xs) => `<datalist id="${id}">${xs.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;
  const del = (p, i) => `<button type="button" class="btn red sm" data-act="delrow" data-p="${p}" data-i="${i}" aria-label="Remove">✕</button>`;
  const add = (p, tpl, label) => `<button type="button" class="btn ghost sm" data-act="addobj" data-p="${p}" data-tpl='${JSON.stringify(tpl)}'>+ ${label}</button>`;
  const HINT = { fault: 'What the vessel reported and the alarms showing', tests: 'What you tested, the result and what it showed', work: 'Repairs, parts fitted and parts still to be ordered', status: 'Working, partly working or out of service' };

  function html() {
    const j = S.job, sv = j.sv || {}, on = (k) => RC.svOn(j, k), units = RC.svUnits(j);
    let h = `<div class="card" id="svPick"><h2>Service details</h2><p class="muted" style="margin-top:0">All optional. Tick what this job needs. Anything left unticked or empty stays out of the report.</p>
      <div class="svpick">${RC.SV_PARTS.map(([k, l]) => `<label class="tick"><input type="checkbox" data-bc="sv.on.${k}" ${on(k) ? 'checked' : ''}><span><b>${esc(l)}</b><small>${esc(HINT[k])}</small></span></label>`).join('')}</div>
      <p class="muted">Before-and-after readings and “couldn’t be tested” are on each ICCP unit’s tab.</p>${dl('dl-svu', units.map((u) => u[1]).concat('Shaft earthing'))}${dl('dl-svt', TESTS)}${dl('dl-sva', ALARMS)}${dl('dl-svf', FROM)}</div>`;
    if (on('fault')) h += `<div class="card"><h2>Reported fault</h2>${inp('sv.fault', { label: 'What the vessel reported', area: true, ph: 'e.g. Intermittent output fail alarm on the Fwd ICCP system, with high output.' })}
      <h3>Alarms showing</h3>${(sv.alarms || []).map((r, i) => `<div class="svrow two">${inp(`sv.alarms.${i}.u`, { label: 'System', list: 'dl-svu' })}${inp(`sv.alarms.${i}.a`, { label: 'Alarm or message', list: 'dl-sva' })}${del('sv.alarms', i)}</div>`).join('')}
      <div class="btns">${add('sv.alarms', { u: '', a: '' }, 'Alarm')}<button type="button" class="btn ghost sm" data-sv="purpose">Use in Purpose of Attendance</button></div></div>`;
    if (on('tests')) h += `<div class="card"><h2>Fault-finding tests</h2>${(sv.tests || []).map((r, i) => `<div class="svrow">${inp(`sv.tests.${i}.t`, { label: 'Test or check', list: 'dl-svt' })}${inp(`sv.tests.${i}.r`, { label: 'Result', area: true })}
        <div class="svhalf">${inp(`sv.tests.${i}.u`, { label: 'System', list: 'dl-svu' })}<label class="f"><span>Outcome</span>${sel(`sv.tests.${i}.o`, r.o, ['No fault', 'Fault found', 'Inconclusive'])}</label>${del('sv.tests', i)}</div></div>`).join('')}
      <div class="btns">${add('sv.tests', { u: '', t: '', r: '', o: '' }, 'Test')}</div>${inp('sv.testsNote', { label: 'What the tests showed', area: true })}</div>`;
    if (on('work')) h += `<div class="card"><h2>Work carried out</h2>${inp('sv.work', { label: 'Work carried out (start a line with “-” for a bullet)', area: true })}</div>
      <div class="card"><h2>Parts fitted</h2><p class="muted" style="margin-top:0">The same list as Spares used on the Systems page.</p>${(j.spares || []).map((r, i) => `<div class="svrow part">${inp(`spares.${i}.0`, { label: 'Qty' })}${inp(`spares.${i}.1`, { label: 'Part' })}${inp(`spares.${i}.2`, { label: 'Where from', list: 'dl-svf' })}${del('spares', i)}</div>`).join('')}
      <div class="btns"><button type="button" class="btn ghost sm" data-act="addrow" data-p="spares" data-n="3">+ Part fitted</button></div></div>
      <div class="card"><h2>Parts still required</h2>${(sv.need || []).map((r, i) => `<div class="svrow part">${inp(`sv.need.${i}.q`, { label: 'Qty' })}${inp(`sv.need.${i}.p`, { label: 'Part' })}${inp(`sv.need.${i}.f`, { label: 'Needed for', list: 'dl-svu' })}${del('sv.need', i)}</div>`).join('')}
      <div class="btns">${add('sv.need', { q: '', p: '', f: '' }, 'Part required')}</div></div>`;
    if (on('status')) h += `<div class="card"><h2>Final status of each unit</h2><p class="muted" style="margin-top:0">Shown as a table at the top of the Conclusion. Units with no status are left out.</p>${units.map(([id, nm]) => `<div class="svrow two"><label class="f"><span>${esc(nm)}</span>${sel(`sv.status.${id}.s`, ((sv.status || {})[id] || {}).s, ['Working correctly', 'Partly working', 'Out of service', 'Not tested'])}</label>${inp(`sv.status.${id}.n`, { label: 'Notes' })}</div>`).join('')}</div>`;
    return h;
  }

  main.addEventListener('click', (e) => {
    if (!e.target.closest('[data-sv=purpose]')) return;
    const T = S.job.text, f = String((S.job.sv || {}).fault || '').split(/\n+/).map((x) => x.replace(/^[-•*▪]\s+/, '').trim()).filter(Boolean).map((x) => (/[.!?]$/.test(x) ? x : x + '.')).join(' ');
    if (!f) { A.toast('Type what the vessel reported first.'); return; }
    const snap = JSON.stringify(S.job), lead = `The vessel reported the following: ${f} `, cur = String(T.purpose || '');
    const known = /^The vessel (requested a service attendance on|reported the following:)[\s\S]*?(?=The purpose of this attendance)/;
    T.purpose = known.test(cur) ? cur.replace(known, () => lead) : lead.trim() + (cur ? '\n' + cur : '');
    save(); render(); window.__clear.undoToast('Added to Purpose of Attendance', snap);
  });
  window.ServiceTab = { html };
})();
