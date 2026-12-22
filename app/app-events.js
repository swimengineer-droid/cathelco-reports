/* Service Report app — events, actions and start-up. */
(function () {
  const A = window.__app, ST = window.__steps;
  const { S, render, getP, setP, save, saveNow, toast, busy, $ } = A;
  const { Store, savePhoto, rotatePhoto, photoBytes } = AppStore;
  const D = AppData, RC = ReportCore;
  const N = '–';
  const main = $('#main');

  function remember() { if (S.view === 'job' && S.job) localStorage.setItem('cr-last', JSON.stringify({ id: S.job.id, step: S.step })); else localStorage.removeItem('cr-last'); }
  function go(step) { S.step = step; remember(); render(); window.scrollTo(0, 0); }
  window.__goStep = go;

  // ---------- unconfirmed ("check me") bookkeeping ----------
  function confirmPath(p) { const u = S.job.unconfirmed || []; const i = u.indexOf(p); if (i >= 0) { u.splice(i, 1); return true; } return false; }
  function reindexUnconfirmed(arrPath, removed) {
    const pre = arrPath + '.';
    S.job.unconfirmed = (S.job.unconfirmed || []).flatMap((p) => {
      if (!p.startsWith(pre)) return [p];
      const rest = p.slice(pre.length).split('.');
      const k = +rest[0];
      if (k === removed) return [];
      if (k > removed) rest[0] = String(k - 1);
      return [pre + rest.join('.')];
    });
  }
  function copiedPaths(j) {
    return ['iccpUnits', 'hullEquipment', 'ancillary', 'mgpsUnits', 'mgpsAnodes'].flatMap((k) => leafPaths(j[k], k))
      .filter((p) => !/\.title$/.test(p) && !/^(iccpUnits|mgpsUnits)\.\d+\.fields\.\d+\.0$/.test(p));
  }
  const DEF_MANUAL = [0, 5, 10, 15, 20];
  function leafPaths(obj, base) {
    if (obj == null || typeof obj !== 'object') return [base];
    return Object.keys(obj).flatMap((k) => leafPaths(obj[k], `${base}.${k}`));
  }

  // ---------- input binding ----------
  main.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.s != null) { const s = A.settings(); s[el.dataset.s] = el.value.trim(); A.saveSettings(s); return; }
    const p = el.dataset.b;
    if (!p || !S.job) return;
    setP(S.job, p, el.value);
    if (confirmPath(p)) { const w = el.closest('.chk'); if (w) { w.classList.remove('need'); const t = w.querySelector('.needtag'); if (t) t.remove(); } updateBadge(); }
    if (el.dataset.check) {
      const bad = A.problem(el.dataset.check, el.value);
      const td = el.closest('td'); if (td) { td.classList.toggle('bad', !!bad); td.title = bad || ''; }
    }
    const mg = /^tests\.mgps\.(\d+)\.anodes\.(\d+)\.(disp|meas)$/.exec(p);
    if (mg) {
      const r = S.job.tests.mgps[+mg[1]].anodes[+mg[2]];
      const d = RC.parseReading(r.disp).num, x = RC.parseReading(r.meas).num;
      const cell = main.querySelector(`[data-b="tests.mgps.${mg[1]}.anodes.${mg[2]}.meas"]`);
      if (cell) cell.closest('td').classList.toggle('bad', d != null && x != null && Math.abs(d - x) > 0.5);
    }
    if (p === 'dateStart' || p === 'dateEnd') { const d = $('#dateText'); if (d) d.textContent = RC.formatDateRange(S.job.dateStart, S.job.dateEnd) || '–'; }
    if (p === 'vessel.name' || p === 'vessel.imo') { const m = $('#vesselMatch'); if (m) m.innerHTML = A.vesselMatchHtml(); $('#title').textContent = (S.job.vessel.name || 'New report').toUpperCase(); }
    save();
  });
  // Tap a check on the Create report page: open that page (and test tab), scroll to the box and flash it
  main.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]'); if (!g) return;
    let go; try { go = JSON.parse(g.dataset.go); } catch (er) { return; }
    if (go.tab) S.testTab = go.tab;
    window.__goStep(go.step); // same as tapping the step, so Back still works
    const find = () => { for (const sel of String(go.sel || '').split(/,\s*(?![^[]*\])/)) { try { const el = sel && main.querySelector(sel); if (el) return el; } catch (er) { /* bad selector */ } } return null; };
    setTimeout(() => {
      const el = find();
      if (!el) { window.scrollTo(0, 0); return; }
      for (let d = el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true;
      if (go.checks && window.__checkbar) { window.__checkbar.goTo(el); return; }
      const box = el.closest('.pc, label.f, tr, .cpos') || el;
      box.scrollIntoView({ block: 'center' });
      box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash');
      setTimeout(() => box.classList.remove('flash'), 2400);
      if (/^(INPUT|TEXTAREA)$/.test(el.tagName) && !el.value) el.focus({ preventScroll: true });
    }, 60);
  });
  main.addEventListener('click', (e) => {
    const b = e.target.closest('[data-jump]'); if (!b) return;
    const t = document.getElementById(b.dataset.jump); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  main.addEventListener('input', (e) => {
    if (e.target.id !== 'findJob') return;
    const q = e.target.value.trim().toLowerCase();
    main.querySelectorAll('.job[data-find]').forEach((d) => { d.hidden = !!q && !d.dataset.find.includes(q); });
  });
  main.addEventListener('change', async (e) => {
    const el = e.target;
    if (el.dataset.omit) {
      S.job.omit = S.job.omit || {};
      if (el.checked) delete S.job.omit[el.dataset.omit]; else S.job.omit[el.dataset.omit] = true;
      save(); render(); return;
    }
    if (el.dataset.b && el.dataset.b.startsWith('tests.cellPlot.')) setTimeout(() => {
      const g2 = ReportCore.vesselPlotSVG(S.job.tests.cellPlot); document.querySelectorAll('.vplot').forEach((d) => { if (g2) d.innerHTML = g2.svg; });
    }, 50);
    if (el.dataset.sys) { setSystem(el.dataset.sys, el.checked); return; }
    if (el.dataset.bc) {
      const coverWas = S.job.cover.systems;
      setP(S.job, el.dataset.bc, el.checked);
      const inc = S.job.include;
      if (/^include\./.test(el.dataset.bc)) followSystems(S.job, coverWas);
      save(); render(); return;
    }
    if (el.dataset.prop != null) { S.signoffProposals[+el.dataset.prop].on = el.checked; return; }
    const act = el.dataset.actChange;
    if (!act) return;
    if (act === 'setvisit') {
      const v = D.VISITS.find((x) => x.key === el.value); if (!v) return;
      const j = S.job, oldVisit = D.VISITS.find((x) => x.key === (j.visit || j.type));
      // Purpose and attendance type follow the visit unless you've already changed them
      if (!oldVisit || j.cover.attendanceType === oldVisit.attendance || j.cover.attendanceType === (D.JOB_TYPES[j.type] || {}).attendance) j.cover.attendanceType = v.attendance;
      if (v.type !== j.type) { ACT.settype({ dataset: { type: v.type } }); if (S.job.type !== v.type) { el.value = j.visit || j.type; return; } }
      S.job.visit = v.key; if (!S.job.text.purpose) S.job.text.purpose = RC.defaultFor(D.defaultText(v.type, S.job.include, v.key).purpose, S.job); freshDefaults(S.job); save(); render(); return;
    }
    const t = ST.curTests();
    if (act === 'moveunit') { S.job.photos[+el.dataset.i].unit = +el.value; ST.normaliseOrder(S.job); }
    if (act === 'movesec') { S.job.photos[+el.dataset.i].section = el.value; ST.normaliseOrder(S.job); }
    if (act === 'refcount') {
      const n = +el.value; t.refCount = n;
      const fit = (a) => { a = a || []; while (a.length < n) a.push(''); return a.slice(0, n); };
      t.auto.refs = fit(t.auto.refs); t.manual.forEach((r) => { r.refs = fit(r.refs); });
    }
    if (act === 'electrode') S.job.tests.cellPlot.electrode = el.value;
    if (act === 'splittext') {
      const k = el.dataset.k, kind = Object.keys(D.UNIT_TEXT).find((kk) => D.UNIT_TEXT[kk].includes(k));
      const n = (S.job[kind] || []).length, TXT = S.job.text;
      S.job.textSplit = S.job.textSplit || {};
      S.job.textSplit[k] = el.checked;
      if (!el.checked) {
        // Merge the per-unit boxes into one, each under its unit name, so nothing is lost.
        for (const kk of [k, k + 'Note']) {
          const parts = Array.from({ length: n }, (_, ui) => [S.job[kind][ui].title || 'UNIT ' + (ui + 1), String(TXT[ui ? `${kk}@${ui}` : kk] || '').trim()]);
          if (parts.filter((p) => p[1]).length > 1) TXT[kk] = parts.filter((p) => p[1]).map(([t, v]) => `## ${t}\n${v}`).join('\n');
          for (let ui = 1; ui < n; ui++) delete TXT[`${kk}@${ui}`];
        }
      }
    }
    if (act === 'weeks') { S.job.recWeeks = +el.value; const T = S.job.text; T.recommendations = String(T.recommendations || '').replace(/(switched off for )\d+( weeks after undocking)/, `$1${+el.value}$2`); }
    save(); render();
  });
  function updateBadge() { const b = document.querySelector('.steps button[data-step="systems"] .badge'); const n = ReportCore.pendingChecks(S.job).length; if (b) { if (n) b.textContent = n; else b.remove(); } }

  /** Ready-made wording you haven't changed follows the systems and visit now chosen. Anything edited or cleared is left alone. */
  function freshDefaults(j) {
    const now = D.defaultText(j.type, j.include, j.visit || j.type), sets = [];
    for (const [t, v] of [...D.VISITS.map((x) => [x.type, x.key]), [j.type, j.type]]) for (const iccp of [true, false]) for (const mgps of [true, false]) sets.push(D.defaultText(t, { iccp, mgps }, v));
    for (const k of Object.keys(now)) {
      const cur = String(j.text[k] || '').trim(); if (!cur || typeof now[k] !== 'string') continue;
      if (sets.some((d) => typeof d[k] === 'string' && [d[k], RC.toICAF(d[k]), RC.toBoth(d[k])].some((x) => x.trim() === cur))) j.text[k] = RC.defaultFor(now[k], j);
    }
  }
  function followSystems(j, coverWas) { if (!coverWas || RC.isAutoSys(coverWas)) j.cover.systems = RC.jobSystems(j); freshDefaults(j); }
  /** Tick or untick MGPS or ICAF. Each keeps its own units; swapping one for the other keeps what was filled in. */
  function setSystem(name, on) {
    const j = S.job, snap = JSON.stringify(j), other = name === 'ICAF' ? 'MGPS' : 'ICAF', us = (j.mgpsUnits = j.mgpsUnits || []), coverWas = j.cover.systems, onlyICAF = RC.isICAF(j), hadICAF = RC.afHas(j, 'ICAF');
    us.forEach((u) => { u.sys = RC.sysOf(u); }); const was = new Map(us.map((u) => [u, u.sys])); let swapped = false;
    const used = (n) => us.some((u, i) => u.sys === n && (RC.described(j, i) || (j.photos || []).some((p) => ST.unitKind(p.section) === 'mgpsUnits' && Math.min(p.unit || 0, us.length - 1) === i) || Object.values((((j.tests.mgps || [])[i]) || {}).insp || {}).some((x) => String(x || '').trim())));
    const drop = (n) => { for (let i = us.length - 1; i >= 0; i--) if (us[i].sys === n) ACT.delrow({ dataset: { p: 'mgpsUnits', i } }); };
    let msg = '';
    if (on && !j.include.mgps) { j.include.mgps = true; us.forEach((u) => { u.sys = name; }); if (!us.length) ACT.addunit({ dataset: { p: 'mgpsUnits', label: name } }); }
    else if (on) { if (!RC.afHas(j, name)) ACT.addunit({ dataset: { p: 'mgpsUnits', label: name } }); }
    else if (!RC.afHas(j, other)) j.include.mgps = false;
    else if (used(name) && !used(other)) { drop(other); us.forEach((u) => { u.sys = other; }); swapped = true; msg = `Details filled in for ${name} are now under ${other}`; }
    else { if (used(name)) msg = `${name} units removed`; drop(name); }
    us.forEach((u, i) => { if (was.get(u) !== u.sys) RC.nameUnit(j, i); }); // only a unit that has just changed system
    const n = {}; us.forEach((u) => { n[u.sys] = (n[u.sys] || 0) + 1; if (/^(MGPS|ICAF) UNIT \d+$/i.test(u.title || '')) u.title = `${u.sys} UNIT ${n[u.sys]}`; });
    if ((onlyICAF && !RC.afHas(j, 'ICAF')) || (RC.isICAF(j) && (!hadICAF || swapped)) || (swapped && !RC.afHas(j, 'ICAF'))) RC.renameSystem(j);
    followSystems(j, coverWas); S.testTab = null; save(); render();
    if (msg) window.__clear.undoToast(msg, snap);
  }

  // ---------- header ----------
  async function goHome() {
    try { await saveNow(); } catch (e) { console.error(e); }
    S.view = 'home'; S.job = null; remember();
    try { await A.refreshHome(); } catch (e) { console.error(e); }
    render(); window.scrollTo(0, 0);
  }
  $('#backBtn').onclick = goHome;
  $('#settingsBtn').onclick = async () => { try { await saveNow(); } catch (e) { console.error(e); } S.view = 'settings'; S.job = null; remember(); render(); try { storageInfo(); } catch (e) {} };
  window.addEventListener('error', (e) => toast('Error: ' + (e.message || e.error), 6000));
  window.addEventListener('unhandledrejection', (e) => toast('Error: ' + ((e.reason && e.reason.message) || e.reason), 6000));
  $('#steps').addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b && S.view === 'job' && S.job) go(b.dataset.step); });
  $('#flow').addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b && S.view === 'job' && S.job) go(b.dataset.step); });

  // ---------- file inputs ----------
  function pick(sec, camera, unit) { S.pending = sec; S.pendingUnit = +unit || 0; if (camera && A.mil()) { window.Military.camera(onFiles, sec !== 'vessel' && sec !== 'signoff'); return; } if (!camera) { A.openPicker($('#galInput')); return; } const i = $('#camInput'); i.value = ''; i.click(); }
  async function onFiles(files) {
    const sec = S.pending; if (!sec || !files.length || !S.job) return;
    await busy(`Saving ${files.length} photo(s)…`, async () => {
      for (const f of files) {
        const ph = await savePhoto(f, {});
        S.thumbs[ph.id] = ph.thumb;
        if (sec === 'vessel') S.job.vesselPhotoId = ph.id;
        else if (sec === 'signoff') { S.job.signoff = S.job.signoff || {}; S.job.signoff.photoId = ph.id; }
        else {
          const def = (D.PHOTO_SECTIONS[S.job.type].find((s) => s.key === sec) || { titles: [] }).titles;
          const same = S.job.photos.filter((p) => p.section === sec && (p.unit || 0) === (S.pendingUnit || 0)).length;
          S.job.photos.push({ id: ph.id, section: sec, unit: S.pendingUnit || 0, title: def.length === 1 || (sec.endsWith('_unit') && same === 0) ? RC.readyText(def[0] || '', S.job, /^mgps/.test(sec) ? S.pendingUnit || 0 : null) : '', caption: '', w: ph.w, h: ph.h });
        }
      }
      ST.normaliseOrder(S.job);
      await saveNow();
    });
    render();
  }
  $('#camInput').onchange = (e) => onFiles([...e.target.files]);
  $('#galInput').onchange = (e) => onFiles([...e.target.files]);
  $('#importInput').onchange = (e) => e.target.files[0] && importBackup(e.target.files[0]);

  // ---------- helpers for test pre-fill ----------
  const heRows = () => { const [k, i] = (S.testTab || 'iccp:0').split(':'); const u = (S.job.iccpUnits || [])[k === 'iccp' ? +i : 0] || {}; return (u.hull || []).filter((r) => r[0]); };
  const isRef = (l) => /ref|electrode|cell/i.test(l || '');
  function anodeNums() { return heRows().filter((r) => !isRef(r[0]) && /anode/i.test(r[0])).flatMap((r) => ST.countFromLabel(r[0])); }
  function refNums() { return heRows().filter((r) => isRef(r[0])).flatMap((r) => ST.countFromLabel(r[0])); }

  function fillChecklist(t, u, onlyEmpty) {
    const f = (re) => ((u.fields.find((x) => re.test(x[0])) || [])[1] || '');
    const set = (q, v) => { const i = RC.CHECKLIST.findIndex((c) => c.q === q); if (i >= 0 && v && t.checklist[i] && !(onlyEmpty && String(t.checklist[i].a || '').trim())) t.checklist[i].a = v; };
    set('System manufacturer', f(/manufacturer/i));
    set('Serial number', f(/serial/i));
    const amps = /(\d+)\s*A\b/.exec(f(/output/i)); if (amps) set('System size', amps[1] + ' A');
    const refMat = (heRows().find((r) => isRef(r[0])) || [])[2]; if (refMat) set('Type of reference cell', refMat);
  }
  function fillAnodes(t) {
    const an = anodeNums(), rf = refNums();
    if (an.length) { t.backEmf = an.map((n) => ({ n: String(n), emf: '', res: '' })); t.loadShare = an.map((n) => ({ n: 'Anode ' + n, a: '' })); }
    if (rf.length) { t.refCells = rf.map((n) => ({ n: String(n), pot: '', res: '' })); t.refCount = Math.min(4, rf.length); const fit = (a) => { a = a || []; while (a.length < t.refCount) a.push(''); return a.slice(0, t.refCount); }; t.auto.refs = fit(t.auto.refs); t.manual.forEach((r) => { r.refs = fit(r.refs); }); }
  }
  function newFromType(type, visit, mode) {
    const job = D.newJob(type, A.settings(), visit, mode);
    return job;
  }

  /** Remove stored photos and pages that no report or vessel record uses any more, so deleted really means deleted. */
  async function sweepPhotos() {
    const all = await Store.keys('photos');
    const used = new Set();
    for (const j of await Store.all('jobs')) jobPhotoIds(j).forEach((id) => used.add(id));
    for (const v of await Store.all('vessels')) if (v.vesselPhotoId) used.add(v.vesselPhotoId);
    if (S.job) jobPhotoIds(S.job).forEach((id) => used.add(id));
    for (const id of all) if (!used.has(id)) await Store.del('photos', id);
  }
  const jobPhotoIds = (j) => [...(j.photos || []).map((p) => p.id), j.vesselPhotoId, (j.signoff || {}).photoId, ...((j.signoff || {}).pages || []).map((p) => p.id)].filter(Boolean);

  /** First visit to a unit's Tests page: carry over what the Systems page already says. Only ever fills empty boxes. */
  window.__autofill = () => {
    if (!S.job || S.job.type === 'DD') return;
    const t = ST.curTests(); if (!t || !t.checklist) return;
    const u = (S.job.iccpUnits || [])[+String(S.testTab || 'iccp:0').split(':')[1] || 0]; if (!u) return;
    const sig = JSON.stringify([u.fields, u.hull]); if (t.autoSig === sig) return;
    t.autoSig = sig;
    fillChecklist(t, u, true);
    const has = (rows, ks) => (rows || []).some((r) => ks.some((k) => [].concat(r[k] || []).some((x) => String(x || '').trim())));
    if (!has(t.backEmf, ['emf', 'res']) && !has(t.refCells, ['pot', 'res']) && !has(t.loadShare, ['a']) && !has([t.auto], ['refs']) && !has(t.manual, ['refs'])) fillAnodes(t);
    save();
  };

  // ---------- click actions ----------
  const ACT = {
    async newjob(b) {
      const v = D.VISITS.find((x) => x.key === b.dataset.visit);
      const mode = b.dataset.mode || S.startMode || 'live';
      const j = newFromType(v ? v.type : b.dataset.type, v ? v.key : null, mode);
      if (S.startMil) j.military = true;
      S.startMil = false;
      await Store.put('jobs', j); S.startMode = null; await A.openJob(j.id); remember();
    },
    newstart() { S.view = 'start'; S.startMode = null; S.startMil = false; render(); window.scrollTo(0, 0); },
    newmode(b) { S.startMode = b.dataset.mode; render(); const t = document.getElementById('visitPick'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    async open(b) { await A.openJob(b.dataset.id); remember(); },
    async dupjob(b) {
      const src = await Store.get('jobs', b.dataset.id);
      const j = JSON.parse(JSON.stringify(src));
      j.id = 'job-' + Date.now().toString(36); j.created = j.updated = new Date().toISOString();
      j.dateStart = new Date().toISOString().slice(0, 10); j.dateEnd = '';
      j.photos = []; j.signoff = {}; j.cover.caRef = ''; j.cover.yourRef = '';
      j.tests = D.newTests(j.type); delete j.sv; delete j.madeAt; delete j.status; delete j.visited; delete j.aiUsed;
      j.unconfirmed = copiedPaths(j).concat(['cover.location', 'cover.customer']);
      await Store.put('jobs', j); toast('Copied – system details marked "check me", photos, tests, dates and references cleared.'); await A.openJob(j.id);
    },
    async deljob(b) {
      const j = await Store.get('jobs', b.dataset.id); if (!j) return;
      const nm = String((j.vessel || {}).name || 'Untitled').toUpperCase(), n = (j.photos || []).length;
      if (!confirm(`Delete the ${nm} report${n ? ` and its ${n} photo${n > 1 ? 's' : ''}` : ''} from this phone? This can't be undone.`)) return;
      if (S.job && S.job.id === j.id) { S.job = null; }
      await Store.del('jobs', j.id); await sweepPhotos();
      if (S.view === 'job') { toast('Report deleted'); await goHome(); } else await A.refreshHome();
    },
    async delvessel(b) { if (confirm('Delete this vessel record?')) { await Store.del('vessels', b.dataset.key); await A.refreshHome(); } },
    settype(b) {
      const t = b.dataset.type; if (t === S.job.type) return;
      const fam = (x) => (x === 'DD' ? 'DD' : 'R');
      if (fam(t) !== fam(S.job.type)) {
        if (!confirm('Change the report layout? The test forms will be reset (text and photos are kept).')) return;
        S.job.tests = D.newTests(t);
        const def = D.defaultText(t, S.job.include);
        for (const k of Object.keys(def)) if (S.job.text[k] == null) S.job.text[k] = RC.readyText(def[k], S.job, /mgps/i.test(k) ? 0 : null);
        const keys = D.PHOTO_SECTIONS[t].map((s) => s.key);
        S.job.photos.forEach((p) => { if (!keys.includes(p.section)) p.section = t === 'DD' ? 'additional' : 'testing'; });
      }
      if (S.job.cover.attendanceType === D.JOB_TYPES[S.job.type].attendance) S.job.cover.attendanceType = D.JOB_TYPES[t].attendance;
      S.job.type = t; ST.normaliseOrder(S.job); save(); render();
    },
    async loadvessel(b) {
      const v = await Store.get('vessels', b.dataset.key); const j = S.job;
      const keys = ['iccpUnits', 'hullEquipment', 'ancillary', 'mgpsUnits', 'mgpsAnodes'];
      const before = j.mgpsUnits;
      for (const k of keys) j[k] = JSON.parse(JSON.stringify(v[k] || []));
      j.include = { ...(v.include || j.include) };
      const wasICAF = RC.isICAF({ mgpsUnits: before });
      if (v.mgpsName) j.mgpsName = v.mgpsName; // records saved by version 4.5
      RC.applySysName(j); if (wasICAF !== RC.isICAF(j) && !RC.isMixed(j)) RC.renameSystem(j); followSystems(j, j.cover.systems);
      ReportCore.migrate(j);
      const un = copiedPaths(j);
      if (!j.vessel.imo && v.imo) { j.vessel.imo = v.imo; un.push('vessel.imo'); }
      if (!j.cover.customer && v.customer) { j.cover.customer = v.customer; un.push('cover.customer'); }
      if (!j.cover.systems && v.systems) j.cover.systems = v.systems;
      if (!j.vesselPhotoId && v.vesselPhotoId && await Store.get('photos', v.vesselPhotoId)) { j.vesselPhotoId = v.vesselPhotoId; await A.loadThumbs(); }
      j.unconfirmed = [...new Set([...(j.unconfirmed || []).filter((p) => !keys.some((k) => p.startsWith(k + '.'))), ...un])];
      save(); toast('System details copied – confirm each "check me" field on the Systems page.'); render();
    },
    confirm(b) { confirmPath(b.dataset.p); save(); render(); },
    confirmsome(b) { // mark a set of "check me" fields as checked, with Undo
      let paths = []; try { paths = JSON.parse(b.dataset.paths || '[]'); } catch (e) { /* */ }
      if (!paths.length) return;
      const snap = JSON.stringify(S.job);
      S.job.unconfirmed = (S.job.unconfirmed || []).filter((p) => !paths.includes(p)); save(); render();
      if (window.__clear) window.__clear.undoToast(`${paths.length} marked as checked`, snap);
    },
    confirmall() { // no pop-up: done at once, with Undo
      const snap = JSON.stringify(S.job), n = ReportCore.pendingChecks(S.job).length;
      S.job.unconfirmed = []; save(); render();
      if (window.__clear) window.__clear.undoToast(`${n} field(s) marked as checked`, snap); else toast('All marked as checked');
    },
    manclear(b) { // reset the manual mode table to the standard empty rows, with Undo
      const p = b.dataset.p, t = getP(S.job, p.replace(/\.manual$/, '')) || {}, nRef = Math.max(1, +t.refCount || 2);
      const snap = JSON.stringify(S.job);
      setP(S.job, p, DEF_MANUAL.map((pct) => ({ pct, v: '', a: '', refs: Array(nRef).fill('') })));
      S.job.unconfirmed = (S.job.unconfirmed || []).filter((x) => !x.startsWith(p + '.'));
      save(); render();
      if (window.__clear) window.__clear.undoToast('Manual mode table cleared', snap);
    },
    manadd(b) { // add a row at the typed %, in order
      const v = parseFloat(String(($('#manPct') || {}).value || '').replace(',', '.'));
      if (!isFinite(v) || v < 0 || v > 100) { toast('Type a % from 0 to 100 first'); return; }
      const p = b.dataset.p, arr = getP(S.job, p) || [];
      if (arr.some((r) => +r.pct === v)) { toast(`There is already a ${v} % row`); return; }
      const t = getP(S.job, p.replace(/\.manual$/, '')) || {}, nRef = Math.max(1, +t.refCount || 2);
      let at = arr.findIndex((r) => +r.pct > v); if (at < 0) at = arr.length;
      arr.splice(at, 0, { pct: v, v: '', a: '', refs: Array(nRef).fill('') }); setP(S.job, p, arr);
      const re = new RegExp('^' + p.replace(/\./g, '\\.') + '\\.(\\d+)(\\..*)$');
      S.job.unconfirmed = (S.job.unconfirmed || []).map((x) => { const m = re.exec(x); return m && +m[1] >= at ? `${p}.${+m[1] + 1}${m[2]}` : x; });
      save(); render();
    },
    addrow(b) { const a = getP(S.job, b.dataset.p) || []; a.push(Array(+b.dataset.n).fill('')); setP(S.job, b.dataset.p, a); save(); render(); },
    addobj(b) { const a = getP(S.job, b.dataset.p) || []; a.push(JSON.parse(b.dataset.tpl)); setP(S.job, b.dataset.p, a); save(); render(); },
    moverow(b) {
      const a = getP(S.job, b.dataset.p), i = +b.dataset.i, k = i + +b.dataset.d;
      if (!a || k < 0 || k >= a.length) return;
      [a[i], a[k]] = [a[k], a[i]]; save(); render();
    },
    delrow(b) {
      const a = getP(S.job, b.dataset.p); const i = +b.dataset.i; a.splice(i, 1); reindexUnconfirmed(b.dataset.p, i);
      if (b.dataset.p === 'iccpUnits' || b.dataset.p === 'mgpsUnits') {
        const st = (S.job.sv || {}).status, kd = b.dataset.p.slice(0, 4); // a unit's final status moves with it
        if (st) for (let u = i; u <= a.length; u++) { if (st[kd + (u + 1)]) st[kd + u] = st[kd + (u + 1)]; else delete st[kd + u]; }
        S.job.photos.forEach((p) => { if (ST.unitKind(p.section) !== b.dataset.p) return; const u = p.unit || 0; if (u === i) p.unit = 0; else if (u > i) p.unit = u - 1; });
        ST.normaliseOrder(S.job);
        const TXT = S.job.text, n0 = a.length + 1;
        for (const k of D.UNIT_TEXT[b.dataset.p] || []) {
          const vals = Array.from({ length: n0 }, (_, ui) => TXT[ui ? `${k}@${ui}` : k] || '');
          vals.splice(i, 1);
          for (let ui = 0; ui < n0; ui++) { const key = ui ? `${k}@${ui}` : k; if (ui < vals.length) TXT[key] = vals[ui]; else delete TXT[key]; }
        }
        const T = S.job.tests;
        if (b.dataset.p === 'iccpUnits') {
          T.more = T.more || [];
          if (i === 0) { const nxt = T.more.shift(); if (nxt) { const cp = T.cellPlot, mg = T.mgps, mo = T.more; Object.keys(T).forEach((k) => delete T[k]); Object.assign(T, nxt, { cellPlot: cp, mgps: mg, more: mo }); } }
          else T.more.splice(i - 1, 1);
        } else if (T.mgps) T.mgps.splice(i, 1);
      }
      save(); render();
    },
    addfield(b) { getP(S.job, b.dataset.p).push(['', '']); save(); render(); },
    addunit(b) {
      const a = getP(S.job, b.dataset.p);
      const iccp = b.dataset.label === 'ICCP';
      const sys = iccp ? null : b.dataset.label; if (sys) a.forEach((u) => { u.sys = RC.sysOf(u); });
      a.push({ title: `${b.dataset.label} UNIT ${(sys ? a.filter((u) => u.sys === sys) : a).length + 1}`, ...(sys ? { sys } : {}), fields: iccp ? [['Manufacturer', Brand.get().maker], ['Panel location', ''], ['Serial no.', ''], ['Dated', ''], ['Input', ''], ['Output', '']] : [['Panel location', ''], ['Input', ''], ['Output', ''], ['Panel type', ''], ['Serial no.', ''], ['Dated', '']], ...(iccp ? { hull: D.newHull() } : { anodes: D.newAnodes() }) });
      save(); render();
    },
    testtab(b) { S.testTab = b.dataset.tab; render(); },
    cam(b) { pick(b.dataset.sec, true, b.dataset.unit); },
    gal(b) { pick(b.dataset.sec, false, b.dataset.unit); },
    delvphoto() { S.job.vesselPhotoId = null; save(); render(); },
    qc(b) {
      const p = S.job.photos[+b.dataset.i];
      let q = D.quickCaptions((S.job.photos[+b.dataset.i] || {}).section)[+b.dataset.q]; q = q.charAt(0).toUpperCase() + q.slice(1) + (/[.!?]$/.test(q) ? '' : '.');
      if (/^mgps/.test(p.section)) q = RC.readyText(q, S.job, p.unit || 0);
      p.caption = (p.caption && p.caption.trim() ? p.caption.trim() + '\n' : '') + q; save(); render();
    },
    async rot(b) {
      const p = S.job.photos[+b.dataset.i];
      await busy('Rotating…', async () => { const r = await rotatePhoto(p.id, +b.dataset.d); S.thumbs[p.id] = r.thumb; p.w = r.w; p.h = r.h; });
      save(); render();
    },
    mv(b) {
      const i = +b.dataset.i, d = +b.dataset.d, ph = S.job.photos;
      let k = i + d; while (k >= 0 && k < ph.length && (ph[k].section !== ph[i].section || (ph[k].unit || 0) !== (ph[i].unit || 0))) k += d;
      if (k < 0 || k >= ph.length) return;
      [ph[i], ph[k]] = [ph[k], ph[i]]; save(); render();
    },
    async polishcap(b) {
      const p = S.job.photos[+b.dataset.i];
      if (!(p.caption || '').trim()) return toast('Write a short note first.');
      await busy('Polishing caption…', async () => { p.caption = await AppStore.polishCaption(p.title, p.caption); });
      save(); render();
    },
    sugg(b) {
      const k = b.dataset.k, cur = String(S.job.text[k] || '').trim();
      S.job.text[k] = (cur ? cur + '\n' : '') + '- ' + RC.readyText(b.dataset.t, S.job); save(); render();
    },
    async viewphoto(b) { // tap a photo to see it full size
      const r = await Store.get('photos', b.dataset.id); if (!r) return;
      const o = document.createElement('div'); o.className = 'viewer'; const url = URL.createObjectURL(r.blob);
      o.innerHTML = '<img alt=""><button type="button" class="btn ghost">Close</button>'; o.firstChild.src = url;
      o.onclick = (e) => { if (e.target.tagName === 'IMG') { o.classList.toggle('full'); return; } URL.revokeObjectURL(url); o.remove(); };
      document.body.appendChild(o);
    },
    delphoto(b) { if (confirm('Remove this photo?')) { const [p] = S.job.photos.splice(+b.dataset.i, 1); Store.del('photos', p.id); save(); render(); } },
    neg(b) {
      const p = b.dataset.p; let v = String(getP(S.job, p) || '').trim();
      v = /^[-−]/.test(v) ? v.replace(/^[-−]\s*/, '') : '-' + v;
      setP(S.job, p, v); const inpEl = b.parentElement.querySelector('input'); inpEl.value = v; inpEl.dispatchEvent(new Event('input', { bubbles: true }));
    },
    filltests() {
      const g = ST.curTests().undocking[0];
      if (g.rows.length && !confirm('Replace the rows in the first group?')) return;
      const rows = [];
      for (const r of heRows()) for (const n of ST.countFromLabel(r[0])) {
        const ref = isRef(r[0]);
        rows.push({ no: (ref ? 'Reference electrode ' : 'Anode ') + n, type: ref ? (r[2] || r[1] || '') : (r[1] || '').replace(/^(large|small|c-max)\s+/i, '').replace(/^./, (c) => c.toUpperCase()), value: '' });
      }
      rows.push({ no: 'Enclosure earths', type: 'N/A', value: '' });
      g.rows = rows; save(); render();
    },
    fillchecklist() {
      const u = (S.job.iccpUnits || [])[+String(S.testTab || 'iccp:0').split(':')[1] || 0]; if (!u) return;
      fillChecklist(ST.curTests(), u); save(); render();
    },
    fillanodes() { fillAnodes(ST.curTests()); save(); render(); },
    async readsignoff() {
      const rec = await Store.get('photos', S.job.signoff.photoId);
      await busy('Reading the sign-off sheet with ⁣AI⁣…', async () => {
        const r = await AppStore.readSignoff(rec.blob);
        for (const [k] of D.SIGNOFF_FIELDS) if (r[k] != null && String(r[k]).trim()) S.job.signoff[k] = String(r[k]).trim();
        S.job.signoff.uncertain = r.uncertain || [];
        S.signoffProposals = ST.buildProposals();
      });
      save(); render();
    },
    proposesignoff() { S.signoffProposals = ST.buildProposals(); $('#proposals').innerHTML = ST.proposalsHtml(); },
    applysignoff() {
      for (const p of S.signoffProposals.filter((x) => x.on)) {
        if (p.path) { setP(S.job, p.path, p.value); confirmPath(p.path); }
        else if (p.spares) S.job.spares = p.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => { const m = /^(\d+)\s*(?:x|×)\s*(.+)$/i.exec(l); return m ? [m[1], m[2]] : ['', l]; });
        else if (p.append) setP(S.job, p.append, ((getP(S.job, p.append) || '').trim() + '\n' + p.value).trim());
      }
      S.signoffProposals = null; save(); toast('Applied.'); render();
    },
    async polish(b) {
      const k = b.dataset.k, txt = S.job.text[k];
      if (!(txt || '').trim()) return toast('Nothing to polish yet.');
      await busy('Polishing…', async () => { const out = await AppStore.polish(b.dataset.l, txt, ctx()); S.polishPrev[k] = txt; S.job.text[k] = out; });
      save(); render();
    },
    async polishall() {
      const list = D.TEXT_SECTIONS[S.job.type].flatMap(([k, l]) => { const kind = Object.keys(D.UNIT_TEXT).find((kk) => D.UNIT_TEXT[kk].includes(k)); const n = kind ? Math.max(1, (S.job[kind] || []).length) : 1; return Array.from({ length: n }, (_, ui) => [ui ? `${k}@${ui}` : k, l]); }).filter(([k]) => (S.job.text[k] || '').trim());
      await busy(`Polishing ${list.length} sections…`, async () => {
        for (const [k, l] of list) { const out = await AppStore.polish(l, S.job.text[k], ctx()); S.polishPrev[k] = S.job.text[k]; S.job.text[k] = out; await saveNow(); }
      });
      render();
    },
    bullet(b) { // put "- " at the start of the line(s) under the cursor, or take it off again
      const ta = main.querySelector(`textarea[data-b="text.${b.dataset.k}"]`); if (!ta) return;
      const v = ta.value, s0 = ta.selectionStart ?? v.length, s1 = ta.selectionEnd ?? s0;
      const a = v.lastIndexOf('\n', s0 - 1) + 1, e0 = v.indexOf('\n', Math.max(s1 - (s1 > s0 && v[s1 - 1] === '\n' ? 1 : 0), a)), e = e0 < 0 ? v.length : e0;
      const lines = v.slice(a, e).split('\n'), on = lines.every((l) => /^- /.test(l));
      const nl = lines.map((l) => (on ? l.replace(/^- /, '') : '- ' + l.replace(/^\s*[-•*▪]\s*/, ''))).join('\n');
      ta.value = v.slice(0, a) + nl + v.slice(e);
      setP(S.job, 'text.' + b.dataset.k, ta.value); save();
      ta.focus(); ta.setSelectionRange(a + nl.length, a + nl.length);
    },
    unpolish(b) { const k = b.dataset.k; S.job.text[k] = S.polishPrev[k]; delete S.polishPrev[k]; save(); render(); },
    stdtext(b) {
      const key = b.dataset.key, x = RC.readyText(D.STANDARD_TEXT[b.dataset.k][+b.dataset.i], S.job, /mgps/i.test(key) ? +(key.split('@')[1] || 0) : null);
      const cur = String(S.job.text[key] || '').trim();
      if (cur.includes(x)) return toast('Already in the text.');
      S.job.text[key] = (cur ? cur + '\n' : '') + x; save(); render();
    },
    insptext(b) {
      const p = b.dataset.p, x = RC.readyText(D.MGPS_INSP_TEXT[b.dataset.k][+b.dataset.i], S.job, +((/mgps\.(\d+)/.exec(p) || [])[1] || 0));
      const cur = String(getP(S.job, p) || '').trim();
      if (cur.includes(x)) return toast('Already in the text.');
      setP(S.job, p, (cur ? cur + '\n' : '') + x); save(); render();
    },
    setval(b) { setP(S.job, b.dataset.p, b.dataset.v); confirmPath(b.dataset.p); save(); render(); },
    stdrec(b) {
      const r = RC.readyText(D.STANDARD_RECS(+(S.job.recWeeks || 4))[+b.dataset.i], S.job);
      const cur = S.job.text.recommendations || '';
      if (cur.includes(r.slice(0, 30))) return toast('Already included.');
      S.job.text.recommendations = (cur.trim() + '\n- ' + r).trim(); save(); render();
    },
    async gendocx() {
      await busy('Building the report…', async () => {
        const images = await gatherImages();
        const bytes = DocxReport.build(S.job, images);
        const name = DocxReport.fileName(S.job) + '.docx';
        S.lastPdf = null;
        S.lastDocx = { name, blob: new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }) };
        // made now, not on Share: Android only opens the share list straight after a tap
        try { S.lastPdf = { name: DocxReport.fileName(S.job) + '.pdf', blob: await ReportPreview.pdf(DocxReport.fileName(S.job), (S.job.cover || {}).engineer) }; } catch (e) { console.warn('PDF not made', e); }
        if ($('#updVessel') && $('#updVessel').checked) await saveVesselRecord();
        S.job.status = 'generated'; S.job.madeAt = new Date().toISOString(); await saveNow();
      });
      const o = $('#genOut'); if (o) { o.innerHTML = A.icons(ST.genOutHtml()); o.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    },
    async sharedocx() { if (A.mil()) return; if (!(await shareBlob(S.lastDocx.blob, S.lastDocx.name))) savedSheet(S.lastDocx.name, true); },
    async sharepdf() { if (A.mil() || !S.lastPdf) return; if (!(await shareBlob(S.lastPdf.blob, S.lastPdf.name))) savedSheet(S.lastPdf.name, false); },
    downloadpdf() { if (S.lastPdf) download(S.lastPdf.blob, S.lastPdf.name); },
    downloaddocx() { download(S.lastDocx.blob, S.lastDocx.name); },
    async print() {
      await busy('Preparing print view…', async () => {
        const urls = {};
        for (const id of usedPhotoIds()) { const r = await Store.get('photos', id); if (r) urls[id] = { url: URL.createObjectURL(r.blob), w: r.w, h: r.h }; }
        const host = $('#print');
        host.innerHTML = PrintView.html(S.job, urls);
        await Promise.all([...host.querySelectorAll('img')].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))));
      });
      // the page title becomes the PDF's name, but it also goes in browser history, which can sync – so not for military reports
      document.title = A.mil() ? 'Service report' : DocxReport.fileName(S.job);
      window.print();
      setTimeout(() => { document.title = 'Service Reports'; }, 1500);
    },
    gohome() { goHome(); },
    async checkupdate() {
      if (!navigator.onLine) return toast('No signal – try again when online.');
      const r = await navigator.serviceWorker.getRegistration();
      if (!r) return toast('Updates work once the app is installed from the website.');
      await r.update();
      if (r.installing || r.waiting) toast('Downloading the new version – the app will reload by itself.');
      else toast(`You have the latest version (${window.APP_VERSION}).`);
    },
    async export() {
      await busy('Exporting…', async () => {
        // military reports, their photos and any record of the same vessel never leave the phone
        const all = await Store.all('jobs'), milJobs = all.filter((j) => j.military), jobs = all.filter((j) => !j.military);
        const name = (v) => String((v && v.name) || '').trim().toUpperCase();
        const milNames = new Set(milJobs.map((j) => name(j.vessel)).filter(Boolean)), milImo = new Set(milJobs.map((j) => String((j.vessel || {}).imo || '').trim()).filter(Boolean));
        const vessels = (await Store.all('vessels')).filter((v) => !milNames.has(name(v)) && !(v.imo && milImo.has(String(v.imo).trim())));
        const milIds = new Set(milJobs.flatMap(jobPhotoIds)), ids = new Set([...jobs.flatMap(jobPhotoIds), ...vessels.map((v) => v.vesselPhotoId).filter(Boolean)].filter((id) => !milIds.has(id)));
        const photos = [];
        for (const id of ids) { const p = await Store.get('photos', id); if (p) photos.push({ id: p.id, w: p.w, h: p.h, thumb: p.thumb, pdf: p.pdf, name: p.name, data: await AppStore.blobToBase64(p.blob) }); }
        const data = { app: 'service-reports', version: 2, company: Brand.state(), exported: new Date().toISOString(), jobs, vessels, photos };
        await shareBlob(new Blob([JSON.stringify(data)], { type: 'application/json' }), `Service_reports_backup_${new Date().toISOString().slice(0, 10)}.json`);
        if (milJobs.length) toast(`${milJobs.length} military report${milJobs.length > 1 ? 's were' : ' was'} left out of the backup.`, 5000);
      });
    },
    import() { $('#importInput').click(); },
    async sample() {
      const j = await (await fetch('sample.json')).json();
      j.id = 'job-sample-' + Date.now().toString(36); j.created = j.updated = new Date().toISOString();
      j.photos = []; j.vesselPhotoId = null;
      await Store.put('jobs', j); toast('Sample report added (made-up vessel, no photos).'); S.view = 'home'; await A.refreshHome(); render();
    },
  };
  main.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'SELECT') return;
    const f = ACT[b.dataset.act];
    if (f) { e.preventDefault(); try { await f(b); } catch (err) { console.error(err); alert(err.message || String(err)); } }
  });

  function ctx() { return { type: D.JOB_TYPES[S.job.type].label, vessel: S.job.vessel.name }; }
  function usedPhotoIds() { return [...S.job.photos.map((p) => p.id), S.job.vesselPhotoId].filter(Boolean); }
  async function gatherImages() {
    const images = {};
    for (const id of usedPhotoIds()) { const r = await photoBytes(id); if (r) images[id] = r; }
    // manual mode graphs, one per ICCP unit that asked for one
    const j = S.job, RCc = ReportCore;
    if (j.type !== 'DD' && j.include.iccp) (j.iccpUnits || [{}]).forEach((u, ui) => { images['chart-manual-' + ui] = null; });
    for (const ui of Object.keys(images).filter((k) => k.startsWith('chart-manual-')).map((k) => +k.slice(14))) {
      delete images['chart-manual-' + ui];
      const tt = ui === 0 ? j.tests : ((j.tests.more || [])[ui - 1] || {});
      if (!tt || !tt.manualGraph) continue;
      const g2 = RCc.manualChartSVG(tt.manual, Math.max(1, +tt.refCount || 2), 'Manual mode results' + ((j.iccpUnits || []).length > 1 ? ' – ' + RCc.iccpPos(j, ui) + ' ICCP' : ''));
      if (g2) { try { images['chart-manual-' + ui] = await AppStore.svgPng(g2.svg, g2.w, g2.h); } catch (e) { console.error(e); } }
    }
    const cpl = j.tests && j.tests.cellPlot;
    if (j.type !== 'DD' && j.include.iccp && cpl && cpl.diagram !== false) {
      const g3 = RCc.vesselPlotSVG(cpl);
      if (g3) { try { images['chart-cellplot'] = await AppStore.svgPng(g3.svg, g3.w, g3.h); } catch (e) { console.error(e); } }
    }
    return images;
  }
  async function saveVesselRecord() {
    const j = S.job; if (j.military) return;
    const key = A.vesselKey(j.vessel); if (!key) return;
    const old = (await Store.get('vessels', key)) || {};
    await Store.put('vessels', { ...old, key, name: j.vessel.name.trim().toUpperCase(), imo: String(j.vessel.imo || '').trim(), customer: j.cover.customer, systems: j.cover.systems, mgpsName: undefined, include: j.include, iccpUnits: j.iccpUnits, hullEquipment: j.hullEquipment, ancillary: j.ancillary, mgpsUnits: j.mgpsUnits, mgpsAnodes: j.mgpsAnodes, vesselPhotoId: j.vesselPhotoId || old.vesselPhotoId || null, updated: new Date().toISOString(), lastJob: j.id });
  }
  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  async function shareBlob(blob, name) {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name.replace(/\.(docx|pdf)$/, '') }); return true; } catch (e) { if (e.name === 'AbortError') return true; }
    }
    download(blob, name);
    return false; // saved instead
  }
  /** Android won't let a web app hand over a Word file, so say where it went and how to attach it. */
  function savedSheet(name, word) {
    const d = document.createElement('div'); d.className = 'sheet'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Attach the file');
    d.innerHTML = `<div class="sheet-in"><h2>${word ? 'Word report saved' : 'PDF saved'}</h2><p>${word ? 'Your phone doesn’t let this app attach Word files to an email, so it has been saved instead.' : 'This browser can’t share files, so it has been saved instead.'}</p><p><b>${A.esc(name)}</b> is in your Downloads folder.</p><p>To send it, start an email in Outlook, tap the paperclip, choose files and pick it from Downloads.</p>${word && S.lastPdf ? '<p>The PDF can be attached straight from here.</p>' : ''}<div class="btns">${word && S.lastPdf ? '<button type="button" class="btn blue" data-act="sharepdf">Share the PDF instead</button>' : ''}<button type="button" class="btn ghost" data-close>Close</button></div></div>`;
    d.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.dataset.act === 'sharepdf') ACT.sharepdf(); if (b || e.target === d) d.remove(); });
    document.body.appendChild(d); d.querySelector('[data-close]').focus();
  }
  window.__shareBlob = shareBlob;
  async function importBackup(file) {
    await busy('Importing…', async () => {
      const d = JSON.parse(await file.text());
      if (!/^(service|cathelco)-reports$/.test(d.app)) throw new Error('Not a backup file from this app.');
      if (d.company && !Brand.chosen()) { if (d.company.own) { Brand.set(Brand.clean(d.company.own)); Brand.use(d.company.use); } else Brand.set(Brand.clean(d.company)); }
      for (const p of d.photos || []) {
        const bin = Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0));
        await Store.put('photos', { id: p.id, w: p.w, h: p.h, thumb: p.thumb, ...(p.pdf ? { pdf: true, name: p.name } : {}), blob: new Blob([bin], { type: p.pdf ? 'application/pdf' : 'image/jpeg' }) });
      }
      for (const j of d.jobs || []) await Store.put('jobs', ReportCore.migrate(j));
      for (const v of d.vessels || []) await Store.put('vessels', v);
      toast(`Imported ${(d.jobs || []).length} job(s).`);
    });
    S.view = 'home'; await A.refreshHome(); render();
  }
  async function storageInfo() {
    if (!navigator.storage || !navigator.storage.estimate) return;
    const e = await navigator.storage.estimate(); const p = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    const el = $('#storageInfo'); if (el) el.textContent = `Using ${(e.usage / 1048576).toFixed(1)} MB of ${(e.quota / 1073741824).toFixed(1)} GB available · storage ${p ? 'protected from automatic clearing' : 'not yet marked persistent'}.`;
  }

  // ---------- start-up ----------
  function net() { const n = $('#net'), m = A.mil(); n.textContent = m ? 'AI off' : navigator.onLine ? 'online' : 'offline'; n.classList.toggle('off', !m && !navigator.onLine); }
  window.__net = net;
  window.addEventListener('online', net); window.addEventListener('offline', net); net();
  window.addEventListener('pagehide', () => { saveNow(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    // When a new version takes over, reload once so it shows straight away.
    navigator.serviceWorker.addEventListener('controllerchange', async () => {
      if (!hadController || reloading) return;
      reloading = true; await saveNow(); location.reload();
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  (async () => {
    if (!Brand.chosen() && Brand.PRE.cathelco && (await Store.all('jobs')).some((j) => j.created < '2026-12-22T00')) Brand.use('cathelco'); // reports made before the choice existed always had this one
    await A.refreshHome();
    try { if (sessionStorage.getItem('cr-view') === 'settings') { S.view = 'settings'; render(); storageInfo(); window.AISettings.resume(); } sessionStorage.removeItem('cr-view'); if (S.view === 'settings') { sweepPhotos().catch(() => {}); return; } } catch (e) { /* ignore */ }
    try {
      const last = JSON.parse(localStorage.getItem('cr-last') || 'null');
      sweepPhotos().catch((e) => console.error(e));
      if (last && await Store.get('jobs', last.id)) { await A.openJob(last.id); S.step = last.step || 'job'; render(); return; }
    } catch (e) { /* ignore */ }
    render();
  })();
})();
