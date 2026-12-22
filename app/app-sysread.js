/* Systems page add-on: photograph rating plates / equipment schedules, Claude reads them,
   you tick what to apply. Applied values are marked "check me". Needs signal + API key. */
(function () {
  const A = window.__app;
  const { S, esc, getP, setP } = A;
  const D = AppData;
  const RC = ReportCore;
  const N = '\u2013';
  const R = { photos: [], result: null, props: null, targets: null, unit: null };

  const ICCP_KEYS = ['Manufacturer', 'Panel location', 'Serial no.', 'Dated', 'Input', 'Output'];
  const MGPS_KEYS = ['Panel location', 'Input', 'Output', 'Panel type', 'Serial no.', 'Dated'];

  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*'; input.multiple = true; input.hidden = true;
  document.body.appendChild(input);

  // ---------- card ----------
  function card() {
    const key = !!A.settings().apiKey;
    const thumbs = R.photos.map((p, i) => `<div style="position:relative"><img src="${p.thumb}" style="width:72px;height:96px;object-fit:cover;border-radius:6px"><button class="btn red sm" data-sr="del" data-i="${i}" style="position:absolute;top:2px;right:2px;padding:2px 6px">✕</button></div>`).join('');
    return `<div class="card"><h2>📷 Read system details from photos</h2>
      <p class="muted" style="margin-top:0">For one unit, use <b>📷 Read plate</b> on that unit below. Use this card for the hull-equipment schedule on the drawings, or several plates at once (up to 6 photos). ⁣AI⁣ reads them and you choose what to fill in. Filled values are marked "check me".</p>
      ${R.photos.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">${thumbs}</div>` : ''}
      <div class="btns"><button class="btn" data-sr="cam">📷 Camera</button>${A.galBtns('data-sr="gal"')}
      <button class="btn blue" data-sr="read" ${R.photos.length && key ? '' : 'disabled'}>✨ Read ${R.photos.length || ''} photo${R.photos.length === 1 ? '' : 's'}</button></div>
      ${key ? '' : '<p class="muted">Add an AI service in Settings to use this.</p>'}
      ${R.result && R.result.uncertain && R.result.uncertain.length ? `<div class="warn warn">⁣AI⁣ was unsure of: <b>${esc([].concat(R.result.uncertain).join(', '))}</b></div>` : ''}
      ${R.result && R.result.notes ? `<div class="warn info">${esc(R.result.notes)}</div>` : ''}
      ${R.unit ? '' : propsHtml()}</div>`;
  }
  function propsHtml(unitMode) {
    const P = R.props;
    if (!P) return '';
    const tg = unitMode ? '' : targetsHtml();
    if (!P.length) return tg + '<div class="warn info">Nothing new found to apply.</div>';
    return tg + `<h3>Found – tick what to apply</h3>${P.map((p, i) => `<label class="f" style="display:flex;gap:8px;align-items:flex-start;margin-bottom:6px"><input type="checkbox" data-srp="${i}" ${p.on ? 'checked' : ''} style="width:auto;margin-top:3px"><span style="font-weight:normal;color:inherit"><b>${esc(p.label)}</b>: ${esc(p.show)}${p.current ? `<br><span class="muted">currently "${esc(p.current)}"${p.on ? '' : ' – kept unless ticked'}</span>` : ''}</span></label>`).join('')}
      <div class="btns"><button class="btn blue" data-sr="apply">Apply ticked</button><button class="btn ghost" data-sr="clear">Discard</button></div>`;
  }

  const orig = window.Views.systems;
  window.Views.systems = () => {
    if (A.mil()) return orig();
    let h = card() + orig();
    for (const kind of ['iccpUnits', 'mgpsUnits']) {
      (S.job[kind] || []).forEach((u, ui) => {
        h = h.replace(`<div class="tbar"><input data-b="${kind}.${ui}.title"`,
          `<div class="tbar"><button class="btn blue sm" data-sr="unitcam" data-k="${kind}" data-u="${ui}" title="Read this unit's rating plate" style="white-space:nowrap">📷 Read plate</button><input data-b="${kind}.${ui}.title"`);
        if (R.unit && R.unit.kind === kind && R.unit.ui === ui) {
          const box = `<div style="border:2px solid var(--blue);border-radius:10px;padding:8px 10px;margin:6px 0 10px">${R.result && R.result.uncertain && R.result.uncertain.length ? `<div class="warn warn">⁣AI⁣ was unsure of: <b>${esc([].concat(R.result.uncertain).join(', '))}</b></div>` : ''}${propsHtml(true)}</div>`;
          h = h.replace(`<button class="btn ghost sm" data-act="addfield" data-p="${kind}.${ui}.fields">`, box + `<button class="btn ghost sm" data-act="addfield" data-p="${kind}.${ui}.fields">`);
        }
      });
    }
    return h;
  };
  const origHome = window.Views.home;
  window.Views.home = () => origHome() + `<p class="muted" style="text-align:center">App version ${esc(window.APP_VERSION)}</p>`;

  // ---------- Claude call ----------
  const SYSTEM = 'You read ICCP (impressed current cathodic protection) and MGPS (marine growth prevention) equipment details from photos of rating plates, panel labels, drawings and equipment schedules on ships. Transcribe exactly what is visible. Never guess: leave a value empty if it is not legible or not shown, and list anything uncertain in "uncertain".';
  const ASK = `Return JSON only, in this shape (omit sections that are not shown in the photos):
{
 "vessel": {"name": "", "imo": ""},
 "iccpUnits": [{"Manufacturer": "", "Panel location": "", "Serial no.": "", "Dated": "", "Input": "", "Output": ""}],
 "hullEquipment": [["Anode 1 ${N} 2", "Large disc", "150 A"], ["Reference electrode 1 ${N} 2", "Push-in", "Zinc"]],
 "ancillary": [["1", "Shaft earthing assembly"]],
 "mgpsUnits": [{"Panel location": "", "Input": "", "Output": "", "Panel type": "", "Serial no.": "", "Dated": ""}],
 "mgpsAnodes": [["MG 1 ${N} 2", "Copper"], ["TC 1 ${N} 2", "Aluminium"]],
 "notes": "anything useful that does not fit above, one short sentence",
 "uncertain": ["fields you were unsure of"]
}
Formatting: one entry per ICCP or MGPS panel. Input like "440 V, 60 Hz, 3 ph"; Output like "24 V, 300 A"; Dated as "Month YYYY" when only a month is shown. Group consecutive identical hull equipment as a range with an en dash ("Anode 1 ${N} 4"). Hull equipment columns: number/name, equipment type, size or material. Panel location only if written on the plate or label; otherwise leave it empty and do not list it as uncertain. On many rating plates the "CA" / "CA No." / "Contract No." number IS the serial number: put it in "Serial no." without the "CA" label (e.g. plate "CA No. 97449-3" -> "Serial no.": "97449-3"). MGPS panels: "Panel type" is the MGPS control panel type or model code, for example "RS/2Q/4W/SM" or "CR/1Q/2W", usually labelled Type, Model, Unit type, Panel or Ref; never put it in Serial no. or Output. ICCP panels have no Panel type field: put an ICCP type or model code under the key "Type". Also give every labelled value printed on each plate, exactly as written, in "plateText" on that unit, e.g. "plateText": [["Type", "RS/2Q/4W/SM"], ["Volts", "220"]]. Do not invent a manufacturer: use "Cathelco" only if shown.`;

  // Map Claude's keys (e.g. "CA No.", "Serial number", "Supply") onto the app's field names.
  function normUnit(u, keys) {
    const out = {}, extras = [];
    const keyFor = (k0) => {
      const k = String(k0).toLowerCase().replace(/[^a-z ]/g, ' ').trim();
      if (/serial|^ca\b|^ca no|contract|^c a\b/.test(k)) return 'Serial no.';
      if (/manufact|^make/.test(k)) return 'Manufacturer';
      if (/location|position|fitted/.test(k)) return 'Panel location';
      if (/date|year|built/.test(k)) return 'Dated';
      if (/input|supply|mains/.test(k)) return 'Input';
      if (/output|rating/.test(k)) return 'Output';
      if (/type|model|designation|unit ref|panel ref|^ref|product|^panel$/.test(k)) return 'Panel type';
      return null;
    };
    const norm = (x) => String(x).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const put = (key, v) => {
      if (key === 'Serial no.') v = v.replace(/^(ca|c\.a\.)\s*(no\.?|number)?\s*[:#]?\s*/i, '');
      if (!out[key]) out[key] = RC.tidyField(key, v);
    };
    for (const [k0, v0] of Object.entries(u || {})) {
      if (k0 === 'plateText' || k0 === '_extras') continue;
      const v = String(v0 == null ? '' : v0).trim(); if (!v) continue;
      const key = keyFor(k0);
      if (key && keys.includes(key)) put(key, v);
      else extras.push([String(k0).trim(), v]);
    }
    for (const pr of [].concat(u && u.plateText || [])) {
      const [lab, val] = [].concat(pr).map((x) => String(x == null ? '' : x).trim());
      if (!val) continue;
      const key = keyFor(lab);
      if (key && keys.includes(key)) { put(key, val); continue; } // a plate line for a field we have: fill it, never a duplicate line
      const nv = norm(val);
      if (Object.values(out).some((o) => typeof o === 'string' && (norm(o).includes(nv) || nv.includes(norm(o)))) || extras.some((e) => norm(e[1]) === nv)) continue;
      extras.push([lab || 'Plate', RC.tidyUnits(val)]);
    }
    if (extras.length) out._extras = extras;
    return out;
  }

  async function read(hint) {
    const content = [];
    for (const p of R.photos) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: p.b64 } });
    content.push({ type: 'text', text: (hint === 'mgpsUnits' ? 'These photos show ONE MGPS (marine growth prevention) control panel: return it as the single entry in "mgpsUnits". '
      : hint === 'iccpUnits' ? 'These photos show ONE ICCP control unit: return it as the single entry in "iccpUnits". ' : '') +
      (hint ? 'Fill "hullEquipment" / "mgpsAnodes" only if an equipment list, schedule or drawing is visible in the photos; otherwise return them as empty lists (never copy the example rows). ' : '') + ASK });
    const text = await AppStore.claude({ system: SYSTEM, content, maxTokens: 2500 });
    const s = text.indexOf('{'), e = text.lastIndexOf('}');
    if (s < 0) throw new Error('⁣AI⁣ did not return any details.');
    const r = JSON.parse(text.slice(s, e + 1));
    const ALL = [...new Set([...ICCP_KEYS, ...MGPS_KEYS])];
    r.iccpUnits = (r.iccpUnits || []).map((u) => normUnit(u, ALL));
    r.mgpsUnits = (r.mgpsUnits || []).map((u) => normUnit(u, ALL));
    r.uncertain = [].concat(r.uncertain || []).filter((x) => !/panel location|location/i.test(String(x)));
    return r;
  }

  // ---------- proposals ----------
  const clean = (v) => String(v == null ? '' : v).trim();
  const DEFAULTS = { he: JSON.stringify(D.newHull()), an: JSON.stringify(D.newAnodes()) };
  function isDefaultOrUnconfirmed(path, defJson) {
    const cur = getP(S.job, path) || [];
    const rows = cur.filter((r) => r.some((c) => clean(c)));
    if (!rows.length) return true;
    if (defJson && JSON.stringify(cur) === defJson) return true;
    return (S.job.unconfirmed || []).some((u) => u.startsWith(path + '.'));
  }
  const serialOf = (u) => clean(((u.fields || []).find((f) => /serial/i.test(f[0])) || [])[1]).toUpperCase();
  const isBlank = (u) => (u.fields || []).every((f) => !clean(f[1]) || (/manufacturer/i.test(f[0]) && clean(f[1]) === Brand.get().maker));
  /** Which existing unit each plate goes to: same serial > first empty unit > first unit without a serial > new (-1). */
  function autoTargets(kind, units) {
    const have = S.job[kind] || [], used = new Set();
    return (units || []).map((u) => {
      const sn = clean(u['Serial no.']).toUpperCase();
      let i = sn ? have.findIndex((h, hi) => !used.has(hi) && serialOf(h) === sn) : -1;
      if (i < 0) i = have.findIndex((h, hi) => !used.has(hi) && isBlank(h));
      if (i < 0) i = have.findIndex((h, hi) => !used.has(hi) && !serialOf(h));
      if (i >= 0) used.add(i);
      return i;
    });
  }
  function targetsHtml() {
    const r = R.result; if (!r) return '';
    const rows = [];
    for (const [kind, label] of [['iccpUnits', 'ICCP'], ['mgpsUnits', 'MGPS']]) {
      (r[kind] || []).forEach((u, n) => {
        if (!Object.entries(u).some(([k, v]) => k !== '_extras' && clean(v)) && !(u._extras || []).length) return;
        const opts = (S.job[kind] || []).map((h, hi) => `<option value="${hi}" ${R.targets[kind][n] === hi ? 'selected' : ''}>${esc(h.title || label + ' UNIT ' + (hi + 1))}</option>`).join('') + `<option value="-1" ${R.targets[kind][n] === -1 ? 'selected' : ''}>+ New ${label} unit</option>`;
        rows.push(`<div style="display:flex;gap:8px;align-items:center;margin:4px 0"><span style="flex:1"><b>${label} plate${(r[kind].length > 1 ? ' ' + (n + 1) : '')}</b>${clean(u['Serial no.']) ? ' · ' + esc(clean(u['Serial no.'])) : ''} →</span><select data-srt="${kind}:${n}" style="width:auto;padding:6px">${opts}</select></div>`);
      });
    }
    return rows.length ? `<h3>Put the details into</h3>${rows.join('')}` : '';
  }
  function buildProps(r) {
    const j = S.job, P = [];
    const un = (p) => (j.unconfirmed || []).includes(p);
    const unitProps = (kind, units, keys, label) => {
      const made = {};
      (units || []).forEach((u, n) => {
        const ti = (R.targets[kind] || [])[n];
        const isNew = ti === -1;
        const tgt = isNew ? null : (j[kind] || [])[ti];
        const name = isNew ? `new ${label} unit` : (tgt && tgt.title) || `${label} UNIT ${ti + 1}`;
        const getUnit = () => {
          if (!isNew) { if (!j[kind][ti]) j[kind][ti] = { title: `${label} UNIT ${ti + 1}`, fields: keys.map((kk) => [kk, '']) }; return ti; }
          if (made[n] == null) { j[kind].push({ title: `${label} UNIT ${j[kind].length + 1}`, fields: keys.map((kk) => [kk, kk === 'Manufacturer' ? Brand.get().maker : '']) }); made[n] = j[kind].length - 1; }
          return made[n];
        };
        const ex = [...(u._extras || [])];
        if (kind === 'iccpUnits' && clean(u['Panel type'])) ex.unshift(['Type', clean(u['Panel type'])]);
        const exP = [];
        for (const [lab, val] of ex) {
          const exists = tgt && tgt.fields.some((f) => clean(f[1]).toUpperCase() === val.toUpperCase());
          if (exists) continue;
          exP.push({ label: `${name} – add line "${lab}"`, show: val, on: false, apply: () => { const ui2 = getUnit(); j[kind][ui2].fields.push([lab, val]); mark(`${kind}.${ui2}.fields.${j[kind][ui2].fields.length - 1}.1`); } });
        }
        for (const k of keys) {
          const v = clean(u[k]); if (!v) continue;
          const fi = tgt ? tgt.fields.findIndex((f) => clean(f[0]).toLowerCase() === k.toLowerCase()) : -1;
          const cur = tgt && fi >= 0 ? clean(tgt.fields[fi][1]) : '';
          if (cur.toUpperCase() === v.toUpperCase()) continue;
          const isDef = k === 'Manufacturer' && cur === Brand.get().maker;
          P.push({ label: `${name} – ${k}`, show: v, current: cur, on: !cur || isDef || (k !== 'Serial no.' && tgt && fi >= 0 && un(`${kind}.${ti}.fields.${fi}.1`)), apply: () => {
            const ui = getUnit(); const t = j[kind][ui];
            let i = t.fields.findIndex((f) => clean(f[0]).toLowerCase() === k.toLowerCase());
            if (i < 0) { t.fields.push([k, '']); i = t.fields.length - 1; }
            t.fields[i][1] = v; mark(`${kind}.${ui}.fields.${i}.1`);
          } });
        }
        P.push(...exP);
      });
    };
    if (r.vessel) {
      if (clean(r.vessel.name) && !clean(j.vessel.name)) P.push({ label: 'Vessel name', show: clean(r.vessel.name).toUpperCase(), on: true, apply: () => { j.vessel.name = clean(r.vessel.name).toUpperCase(); mark('vessel.name'); } });
      if (clean(r.vessel.imo) && clean(r.vessel.imo) !== clean(j.vessel.imo)) P.push({ label: 'IMO', show: clean(r.vessel.imo), current: clean(j.vessel.imo), on: !clean(j.vessel.imo), apply: () => { j.vessel.imo = clean(r.vessel.imo); mark('vessel.imo'); } });
    }
    unitProps('iccpUnits', r.iccpUnits, ICCP_KEYS, 'ICCP');
    unitProps('mgpsUnits', r.mgpsUnits, MGPS_KEYS, 'MGPS');
    // Hull equipment / MGPS anodes belong to one unit: the unit this photo was read for, else the unit the first plate goes to.
    const unitOf = (kind) => {
      if (R.unit && R.unit.kind === kind) return R.unit.ui;
      const ti = ((R.targets || {})[kind] || [])[0];
      return ti == null ? 0 : ti; // -1 = the new unit made when the plate lines are applied
    };
    const resolveUnit = (kind) => {
      let i = unitOf(kind);
      j[kind] = j[kind] || [];
      if (i === -1) i = j[kind].length - 1;
      if (i < 0 || !j[kind][i]) { j[kind].push({ title: `${kind === 'iccpUnits' ? 'ICCP' : 'MGPS'} UNIT ${j[kind].length + 1}`, fields: [] }); i = j[kind].length - 1; }
      return i;
    };
    const table = (key, rows, n, label, def, kind, field) => {
      rows = (rows || []).map((x) => [].concat(x).slice(0, n).map(clean)).filter((x) => x.some(Boolean));
      if (!rows.length) return;
      while (rows.some((x) => x.length < n)) rows = rows.map((x) => x.concat(Array(n - x.length).fill('')));
      let path0 = key, uname = '';
      if (kind) {
        const ui = unitOf(kind), u = (j[kind] || [])[ui];
        path0 = u ? `${kind}.${ui}.${field}` : null;
        if ((j[kind] || []).length > 1 || !u) uname = u ? ` – ${u.title || 'unit ' + (ui + 1)}` : ' – new unit';
      }
      const curRows = path0 ? (getP(j, path0) || []).filter((x) => x.some((c) => clean(c))) : [];
      if (JSON.stringify(curRows) === JSON.stringify(rows)) return;
      P.push({ label: `${label}${uname} (replace table)`, show: rows.map((x) => x.filter(Boolean).join(' · ')).join('  |  '), current: curRows.length ? `${curRows.length} row(s)` : '', on: !path0 || isDefaultOrUnconfirmed(path0, def), apply: () => {
        const path = kind ? `${kind}.${resolveUnit(kind)}.${field}` : key;
        j.unconfirmed = (j.unconfirmed || []).filter((u) => !u.startsWith(path + '.'));
        setP(j, path, rows); rows.forEach((x, ri) => x.forEach((c, ci) => mark(`${path}.${ri}.${ci}`)));
      } });
    };
    table(null, r.hullEquipment, 3, 'Hull equipment', DEFAULTS.he, 'iccpUnits', 'hull');
    table('ancillary', r.ancillary, 2, 'Ancillary equipment');
    table(null, r.mgpsAnodes, 2, 'MGPS anodes', DEFAULTS.an, 'mgpsUnits', 'anodes');
    return P;
  }
  function mark(p) { S.job.unconfirmed = S.job.unconfirmed || []; if (!S.job.unconfirmed.includes(p)) S.job.unconfirmed.push(p); }

  // ---------- events ----------
  async function addFiles(files) {
    await A.busy('Preparing photos…', async () => {
      for (const f of files) {
        if (R.photos.length >= 6) break;
        const p = await AppStore.processPhoto(f, 0, 2000);
        R.photos.push({ thumb: p.thumb, b64: await AppStore.blobToBase64(p.blob) });
      }
    });
    A.render();
  }
  async function readUnit(files) {
    const { kind, ui } = R.unit;
    R.photos = [];
    await A.busy('⁣AI⁣ is reading the plate…', async () => {
      for (const f of files.slice(0, 3)) {
        const p = await AppStore.processPhoto(f, 0, 2000);
        R.photos.push({ thumb: p.thumb, b64: await AppStore.blobToBase64(p.blob) });
      }
      const r = await read(kind);
      const other = kind === 'iccpUnits' ? 'mgpsUnits' : 'iccpUnits';
      const keys = kind === 'iccpUnits' ? ICCP_KEYS : MGPS_KEYS;
      const pick = (arr) => (arr || []).find((u) => Object.entries(u).some(([k, v]) => k !== '_extras' && clean(v)) || (u._extras || []).length);
      let u = pick(r[kind]);
      if (!u) { const o = pick(r[other]); if (o) { u = { _extras: o._extras || [] }; for (const k of keys) if (o[k]) u[k] = o[k]; } }
      R.result = { [kind]: u ? [u] : [], uncertain: r.uncertain || [] };
      // this unit's own equipment table, if the photo shows one
      if (kind === 'iccpUnits' && (r.hullEquipment || []).length) R.result.hullEquipment = r.hullEquipment;
      if (kind === 'mgpsUnits' && (r.mgpsAnodes || []).length) R.result.mgpsAnodes = r.mgpsAnodes;
      R.targets = { iccpUnits: [], mgpsUnits: [] }; R.targets[kind] = [ui];
      R.props = buildProps(R.result);
      R.photos = [];
    });
    A.render();
  }
  input.addEventListener('change', () => {
    const files = [...input.files];
    if (R.unit && R.unit.pending) { R.unit.pending = false; readUnit(files); } else addFiles(files);
  });

  document.getElementById('main').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-sr]');
    if (!b || !S.job) return;
    e.preventDefault();
    const a = b.dataset.sr;
    if (a === 'unitcam') {
      if (!A.settings().apiKey) { A.toast('Add an AI service in Settings first.'); return; }
      R.unit = { kind: b.dataset.k, ui: +b.dataset.u, pending: true }; R.props = null; R.result = null;
      input.removeAttribute('capture');
      if (!A.android) { A.openPicker(input); return; }
      const d = document.createElement('div'); d.className = 'sheet'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Photo of the rating plate');
      d.innerHTML = A.icons(`<div class="sheet-in"><h2>Photo of the rating plate</h2><div class="btns pickfrom"><button type="button" class="btn" data-from="cam">📷 Camera</button><button type="button" class="btn ghost" data-from="gal">🖼 Photos</button><button type="button" class="btn ghost" data-from="full">🖼 Gallery / files</button><button type="button" class="btn ghost" data-from="">Cancel</button></div></div>`);
      d.addEventListener('click', (ev) => { const f = ev.target.closest('[data-from]'); if (!f && ev.target !== d) return; d.remove(); const from = f ? f.dataset.from : ''; if (!from) { R.unit = null; return; } if (from === 'cam') input.setAttribute('capture', 'environment'); A.openPicker(input, from === 'full'); });
      document.body.appendChild(d); d.querySelector('[data-from=cam]').focus(); return;
    }
    if (a === 'cam' || a === 'gal') { R.unit = null; if (a === 'cam') input.setAttribute('capture', 'environment'); else input.removeAttribute('capture'); A.openPicker(input, !!b.dataset.full); return; }
    if (a === 'del') { R.photos.splice(+b.dataset.i, 1); A.render(); return; }
    if (a === 'clear') { R.props = null; R.result = null; R.unit = null; A.render(); return; }
    if (a === 'read') {
      R.unit = null;
      await A.busy('⁣AI⁣ is reading the photos…', async () => { R.result = await read(); R.targets = { iccpUnits: autoTargets('iccpUnits', R.result.iccpUnits), mgpsUnits: autoTargets('mgpsUnits', R.result.mgpsUnits) }; R.props = buildProps(R.result); });
      A.render(); return;
    }
    if (a === 'apply') {
      const n = R.props.filter((p) => p.on).length;
      R.props.filter((p) => p.on).forEach((p) => p.apply());
      R.props = null; R.photos = []; R.result = null; R.unit = null;
      A.save(); A.render(); A.toast(`${n} item(s) filled in – marked "check me".`);
    }
  });
  document.getElementById('main').addEventListener('change', (e) => {
    const t = e.target.closest('[data-srt]');
    if (t && R.result) { const [kind, n] = t.dataset.srt.split(':'); R.targets[kind][+n] = +t.value; R.props = buildProps(R.result); A.render(); return; }
    const c = e.target.closest('[data-srp]');
    if (c && R.props) R.props[+c.dataset.srp].on = c.checked;
  });
  // Clear the card when another job is opened.
  const open = A.openJob;
  A.openJob = async (id) => { R.photos = []; R.props = null; R.result = null; R.unit = null; return open(id); };
})();
