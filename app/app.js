/* Service Report app — UI. */
(function () {
  const { Store, savePhoto, rotatePhoto, photoBytes } = AppStore;
  const D = AppData, RC = ReportCore;
  const N = '–';
  const $ = (s, r = document) => r.querySelector(s);
  const main = $('#main');
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const S = { view: 'home', job: null, step: 'job', thumbs: {}, pending: null, lastDocx: null, polishPrev: {}, signoffProposals: null };
  const settings = () => AppStore.settings();
  const saveSettings = (s) => { const x = { ...s }; if (x.apis) { delete x.apiKey; delete x.model; } localStorage.setItem('cr-settings', JSON.stringify(x)); };

  // ---------- path helpers ----------
  function getP(o, p) { return p.split('.').reduce((a, k) => (a == null ? a : a[k]), o); }
  function setP(o, p, v) {
    const ks = p.split('.'); let a = o;
    for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null) a[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; a = a[ks[i]]; }
    a[ks[ks.length - 1]] = v;
  }

  // ---------- feedback ----------
  /** The wording says which service is in use: \u2063AI\u2063 stands for its name. */
  const aiName = (t) => String(t).replace(/\u2063AI\u2063/g, () => esc(window.AI.name()));
  function toast(msg, ms = 2600) {
    document.querySelectorAll('.toast').forEach((x) => x.remove()); // one message at a time
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = aiName(msg); document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }
  // Longer jobs (anything Claude does, building the report) get the little boat; quick ones just a message.
  const BOAT = `<svg class="boat" viewBox="0 0 260 130" aria-hidden="true">
    <g class="puffs"><circle class="pf p1" cx="150" cy="30" r="6"/><circle class="pf p2" cx="150" cy="30" r="6"/><circle class="pf p3" cx="150" cy="30" r="6"/></g>
    <g class="ship">
      <path d="M58 78 L210 78 L198 98 Q196 102 190 102 L76 102 Q70 102 67 98 Z" fill="#0C2340"/>
      <path d="M64 92 L203 92 L198 98 Q196 102 190 102 L76 102 Q70 102 67 98 Z" fill="#A8322D"/>
      <rect x="70" y="72" width="128" height="6" fill="#0C2340"/>
      <rect x="146" y="50" width="40" height="22" rx="2" fill="#fff"/>
      <rect x="152" y="40" width="28" height="10" rx="2" fill="#fff"/>
      <g fill="#2A6FB0"><rect x="150" y="55" width="6" height="5" rx="1"/><rect x="160" y="55" width="6" height="5" rx="1"/><rect x="170" y="55" width="6" height="5" rx="1"/><rect x="156" y="43" width="20" height="4" rx="1"/></g>
      <path d="M142 36 h14 l-2 16 h-10 z" fill="#0C2340"/><rect x="142.6" y="40" width="13" height="4" fill="#A8322D"/>
      <g fill="#F2B705"><rect x="82" y="62" width="16" height="10" rx="1"/><rect x="102" y="62" width="16" height="10" rx="1"/><rect x="122" y="62" width="16" height="10" rx="1"/></g>
      <path d="M78 72 v-14 M78 58 l8 4" stroke="#EDF0F3" stroke-width="2" fill="none"/>
    </g>
    <g class="wv w1"><path d="M-260 100 q16 -9 32 0 t32 0 t32 0 t32 0 t32 0 t32 0 t32 0 t32 0 t32 0 t32 0 t32 0 t32 0 t32 0 t32 0 t32 0 t32 0 t32 0 t32 0 t32 0 V130 H-260 Z"/></g>
    <g class="wv w2"><path d="M-260 108 q20 -8 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 V130 H-260 Z"/></g>
  </svg>`;
  const BOAT_LINES = ['Plotting a course…', 'Checking the reference cells…', 'Taking a sounding…', 'Reading the meters…', 'Inspecting the anodes…', 'Logging the readings…', 'Putting the kettle on…'];
  // Height of the step bar when it sits across the top (narrow screens), so sticky things can sit just under it
  (function trackSteps() {
    const st = document.getElementById('steps'); if (!st) return;
    const set = () => { const cs = getComputedStyle(st); const top = cs.position === 'sticky' && cs.flexDirection !== 'column'; document.documentElement.style.setProperty('--stepsH', (top ? st.offsetHeight : 0) + 'px'); };
    if (window.ResizeObserver) new ResizeObserver(set).observe(st); window.addEventListener('resize', set); set();
  })();
  async function busy(msg, fn) {
    msg = aiName(msg);
    const b = document.createElement('div'); b.className = 'busy';
    let tick;
    if (/ is |testing|models|polish|read|sort|building|laying|frames/i.test(msg)) {
      b.classList.add('voyage');
      b.innerHTML = `<div class="bx">${BOAT}<div class="bmsg"></div><div class="bsub"></div></div>`;
      b.querySelector('.bmsg').textContent = msg;
      const sub = b.querySelector('.bsub'); let i = Math.floor(Math.random() * BOAT_LINES.length);
      const next = () => { sub.textContent = BOAT_LINES[i++ % BOAT_LINES.length]; sub.classList.remove('in'); void sub.offsetWidth; sub.classList.add('in'); };
      next(); tick = setInterval(next, 2600);
    } else b.textContent = msg;
    document.body.appendChild(b);
    try { return await fn(); } catch (e) { console.error(e); alert(aiName(e.message || String(e))); } finally { clearInterval(tick); b.remove(); }
  }

  // ---------- saving ----------
  let saveT;
  function save() {
    if (!S.job) return;
    S.job.updated = new Date().toISOString();
    S.lastDocx = null; // anything changed since: the Word file has to be made again
    clearTimeout(saveT);
    saveT = setTimeout(() => { if (S.job) Store.put('jobs', JSON.parse(JSON.stringify(S.job))); }, 350);
  }
  async function saveNow() { clearTimeout(saveT); if (S.job) await Store.put('jobs', JSON.parse(JSON.stringify(S.job))); }

  // ---------- small renderers ----------
  const RC_pending = (j) => window.ReportCore.pendingChecks(j);
  const need = (p) => S.job && (S.job.unconfirmed || []).includes(p) && RC_pending(S.job).includes(p);
  function inp(p, o = {}) {
    const v = getP(S.job, p);
    const cls = need(p) ? 'chk need' : 'chk';
    const tag = need(p) ? `<button type="button" class="needtag" data-act="confirm" data-p="${p}" title="Confirm this value is right">check me ✓</button>` : '';
    const attrs = `data-b="${p}" ${o.list ? `list="${o.list}"` : ''} ${o.mode ? `inputmode="${o.mode}"` : ''} placeholder="${esc(o.ph || '')}" ${o.type ? `type="${o.type}"` : ''} ${o.check ? `data-check="${o.check}"` : ''}`;
    const field = o.area ? `<textarea ${attrs}>${esc(v)}</textarea>` : `<input ${attrs} value="${esc(v)}">`;
    if (o.label) return `<label class="f ${cls}"><span>${esc(o.label)}${tag}</span>${field}</label>`;
    return `<div class="${cls}">${field}${tag}</div>`;
  }
  function uin(p, unit, o = {}) {
    const v = getP(S.job, p);
    const bad = o.bad || (o.check ? problem(o.check, v) : null), nd = need(p);
    return `<td class="${bad ? 'bad' : ''}${nd ? ' chk need' : ''}" ${bad ? `title="${esc(bad)}"` : ''}><div class="unit"><input data-b="${p}" value="${esc(v)}" ${o.neg ? '' : 'inputmode="decimal"'} ${o.check ? `data-check="${o.check}"` : ''} ${o.list ? `list="${o.list}"` : ''} placeholder="${esc(o.ph || '')}">${o.neg ? `<button class="btn ghost sm" data-act="neg" data-p="${p}" title="Toggle minus">±</button>` : ''}<em>${unit}</em></div>${nd ? `<button type="button" class="needtag" data-act="confirm" data-p="${p}" title="Confirm this reading is right">check me ✓</button>` : ''}</td>`;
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
      <table class="ed">${(u.fields || []).map((f, fi) => `<tr><td style="width:38%">${inp(`${base}.${ui}.fields.${fi}.0`)}</td><td>${inp(`${base}.${ui}.fields.${fi}.1`, { list: `dl-${base === 'iccpUnits' ? 'iccp' : 'mgps'}-` + (f[0] || '').toLowerCase().replace(/[^a-z]/g, '') })}</td>${delBtn(`${base}.${ui}.fields`, fi)}</tr>`).join('')}</table>
      <button class="btn ghost sm" data-act="addfield" data-p="${base}.${ui}.fields">+ Add line</button>
      ${base === 'iccpUnits' ? `<h3 style="margin:12px 0 4px">Hull equipment – ${esc(u.title || 'unit ' + (ui + 1))}</h3>${gridEditor(`${base}.${ui}.hull`, ['Anode / electrode no.', 'Equipment type', 'Size / material'], 3, { lists: ['dl-hullno', 'dl-hulltype', 'dl-hullsize'] })}`
        : base === 'mgpsUnits' ? `<h3 style="margin:12px 0 4px">Anodes – ${esc(u.title || 'unit ' + (ui + 1))}</h3>${gridEditor(`${base}.${ui}.anodes`, ['Anode no.', 'Equipment type'], 2, { lists: ['dl-mgpsno', 'dl-mgpstype'] })}` : ''}</div>`).join('') +
      (base === 'mgpsUnits' ? RC.ticked(S.job) : [label]).map((n) => `<button class="btn ghost sm" data-act="addunit" data-p="${base}" data-label="${n}">+ Add ${n} unit</button>`).join(' ');
  }
  const opts = (id, xs) => `<datalist id="${id}">${xs.map((x) => `<option>${esc(x)}`).join('')}</datalist>`;
  /** Suggestions for each kind of field, so every drop-down fits the box it belongs to. */
  const DATALISTS = [
    opts('dl-iccp-manufacturer', []),
    opts('dl-iccp-panellocation', ['Engine room', 'Engine control room (ECR)', 'Steering gear room', 'Aft thruster room', 'Bow thruster room', 'Switchboard room']),
    opts('dl-iccp-input', ['440 V, 60 Hz, 3 ph', '400 V, 50 Hz, 3 ph', '380 V, 50 Hz, 3 ph', '230 V, 60 Hz, 1 ph', '220 V, 60 Hz, 1 ph']),
    opts('dl-iccp-output', ['24 V, 150 A', '24 V, 200 A', '24 V, 300 A', '12 V, 100 A', '12 V, 150 A']),
    opts('dl-mgps-manufacturer', []),
    opts('dl-mgps-panellocation', ['Engine room', 'Engine control room (ECR)', 'Next to the sea chest', 'Pump room', 'Steering gear room']),
    opts('dl-mgps-input', ['220 V, 60 Hz, 1 ph', '230 V, 50 Hz, 1 ph', '110 V, 60 Hz, 1 ph', '440 V, 60 Hz, 3 ph']),
    opts('dl-mgps-output', ['12 V, 2 A', '12 V, 4 A', '24 V, 2 A', '24 V, 4 A']),
    opts('dl-mgps-paneltype', ['RS/2Q/4W', 'RS/DD/4W', 'SM']),
    opts('dl-hullno', ['Anode 1 – 2', 'Anode 3 – 4', 'Reference electrode 1 – 2', 'Reference electrode 1', 'Dielectric shields']),
    opts('dl-hulltype', ['Large disc', 'C-Max disc', 'Disc', 'Elliptical', 'Loop', 'Linear', 'Push-in', 'Screw-in']),
    opts('dl-hullsize', ['50 A', '100 A', '150 A', '200 A', 'Zinc', 'Silver']),
    opts('dl-mgpsno', ['MG 1 – 2', 'MG 3 – 4', 'TC 1 – 2', 'TC 3 – 4']),
    opts('dl-mgpstype', ['Copper', 'Aluminium', 'Iron']),
    opts('dl-undno', ['Anode 1', 'Anode 2', 'Reference electrode 1', 'Reference electrode 2', 'Enclosure earth']),
    opts('dl-ins', ['O.L.', '> 20 MΩ', '10 MΩ', '1 MΩ']),
    opts('dl-earth', ['< 0.2', '0.1', '0.05']),
    opts('dl-earthm', ['Negative terminal to ground', 'Enclosure earth to ground', 'Reference cell screen to earth', 'Anode cable screen to earth']),
    opts('dl-mainsm', ['A – B', 'A – C', 'B – C', 'A – G', 'B – G', 'C – G', 'L – N', 'L – E', 'N – E']),
    opts('dl-yesno', ['Yes', 'No']),
    opts('dl-att', D.ATTENDANCE_OPTIONS),
    // system checklist: each question gets answers that fit it
    ...RC.CHECKLIST.map((c, i) => opts('dl-cl-' + i, ({
      'System manufacturer': [],
      'System size': ['150 A', '200 A', '300 A', '400 A', '600 A'],
      'System set point': ['200 mV', '220 mV', '250 mV', '−850 mV', '−900 mV'],
      'Type of reference cell': ['Zinc', 'Silver / silver chloride'],
      'Area sailing in': ['Worldwide', 'North Sea', 'Mediterranean', 'Baltic', 'UK coastal waters', 'Tropical waters', 'Fresh / brackish water'],
      'Is the vessel fitted with sacrificial anodes?': ['No', 'Yes – thrusters', 'Yes – sea chests', 'Yes – rudder', 'Yes – thrusters / rudder'],
      'When is the next scheduled dry docking?': ['Not known', '2027', '2028', '2029', '2030'],
      'Serial number': [],
    })[c.q] || ['Yes', 'No'])),
  ].join('');

  // ---------- icons (drawn, so they match on every phone) ----------
  const svg = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    '📷': svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.6"/>'),
    '🖼': svg('<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M4 16l5-5 4 4 2.5-2.5L20 17"/><circle cx="15.5" cy="9" r="1.2"/>'),
    '✨': svg('<path d="M11 4l1.8 5.2L18 11l-5.2 1.8L11 18l-1.8-5.2L4 11l5.2-1.8z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>'),
    '🗑': svg('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10.3 10.5v5.5M13.7 10.5v5.5"/>'),
    '🔎': svg('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>'),
    '📤': svg('<path d="M12 15V4M8 7.5L12 4l4 3.5M5 13v6.5h14V13"/>'),
    '⬇': svg('<path d="M12 4v11M8 11.5l4 3.5 4-3.5M5 19.5h14"/>'),
  };
  /** Swap an emoji that starts a button, link or heading for the drawn icon. Text you typed is never touched. */
  /** Labels name the systems on the vessel. Only the words on show change: never what is typed in a box. */
  const shown = (h, f) => h.replace(/(<textarea[\s\S]*?<\/textarea>)|>([^<]+)(?=<)/g, (m, ta, t) => (ta ? m : '>' + f(t)));
  const asICAF = (h) => shown(h, RC.toICAF);
  const sysName = (h) => (S.view !== 'job' || !S.job ? h : RC.isICAF(S.job) ? asICAF(h) : RC.isMixed(S.job) && S.step !== 'tests' ? shown(h, (t) => t.replace(/(?<!and )MGPS(?= (control unit|inspection|output tests|System Description|Inspection|Output Tests|units and anodes)\b(?! and ICAF))/g, 'MGPS and ICAF').replace(/^Findings – MGPS$/, 'Findings – MGPS and ICAF')) : h);
  const icons = (h) => sysName(aiName(h)).replace(/(<(?:button|a|h2|b)\b[^>]*>)\s*(📷|🖼|✨|🗑|🔎|📤|⬇)\uFE0F?\s*/gu, (m, tag, e) => tag + ICONS[e]);

  // ---------- navigation ----------
  const mil = () => !!(S.job && S.job.military);
  /** Claude buttons: only with a key, and never in military mode. */
  const aiOn = () => !mil() && !!settings().apiKey;
  const STEP_SHORT = { job: 'Job', signoff: 'On-board', generate: 'Create' };
  const STEP_LABEL = { job: 'Job details', systems: 'Systems', photos: 'Photos', tests: 'Tests', signoff: 'On-board report', text: 'Text', generate: 'Create report' };
  /** Step order: jobs written after the visit start from the on-board report. */
  const stepsFor = (j) => (j && j.mode === 'after' ? ['signoff', 'job', 'systems', 'photos', 'tests', 'text', 'generate'] : ['job', 'systems', 'photos', 'tests', 'signoff', 'text', 'generate']);
  const visitLabel = (j) => ((D.VISITS || []).find((v) => v.key === j.visit) || {}).label || (D.JOB_TYPES[j.type] || {}).label || j.type;
  function dateRange(j) {
    try { return RC.formatDateRange ? RC.formatDateRange(j.dateStart, j.dateEnd) : [j.dateStart, j.dateEnd].filter(Boolean).join(' to '); } catch (e) { return j.dateStart || ''; }
  }
  function render() {
    if (window.Military && !window.Military.sync()) return;
    if (S.view === 'job') RC.applySysName(S.job);
    $('#backBtn').hidden = S.view === 'home';
    document.body.dataset.view = S.view;
    const nav = $('#steps'), flow = $('#flow');
    if (S.view === 'job') {
      const nUn = RC_pending(S.job).length;
      const order = stepsFor(S.job);
      if (!order.includes(S.step)) S.step = order[0];
      const at = order.indexOf(S.step);
      nav.hidden = false;
      // the rail doubles as progress: a tick on finished steps, amber where a check still needs a look
      S.job.visited = S.job.visited || {}; S.job.visited[S.step] = true;
      let todo = {}; try { RC.validate(S.job).forEach((x) => { if (x.level !== 'info' && x.go) todo[x.go.step] = (todo[x.go.step] || 0) + 1; }); } catch (e) { todo = {}; }
      nav.innerHTML = order.map((k, i) => {
        const cur = S.step === k, seen = S.job.visited[k] && k !== 'generate', bad = seen && todo[k];
        const say = cur ? '' : bad ? `, ${todo[k]} to check` : seen ? ', done' : '';
        return `<button data-step="${k}" class="${cur ? 'on' : seen ? 'past' : ''}${bad && !cur ? ' look' : ''}" ${cur ? 'aria-current="step"' : ''} aria-label="${i + 1}, ${STEP_LABEL[k]}${say}"><i>${!cur && seen ? (bad ? '!' : '✓') : i + 1}</i><span>${STEP_SHORT[k] || STEP_LABEL[k]}</span>${k === 'systems' && nUn ? `<b class="badge" title="Details to check">${nUn}</b>` : ''}</button>`;
      }).join('');
      const onBtn = nav.querySelector('.on');
      if (onBtn && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = onBtn.offsetLeft - (nav.clientWidth - onBtn.offsetWidth) / 2;
      $('#title').textContent = (S.job.vessel.name || 'New report').toUpperCase();
      $('#kicker').textContent = [visitLabel(S.job), dateRange(S.job)].filter(Boolean).join(', ');
      const prev = order[at - 1], next = order[at + 1];
      flow.hidden = false;
      flow.innerHTML = `${prev ? `<button class="btn ghost" data-step="${prev}">Back</button>` : '<span></span>'}${next ? `<button class="btn" data-step="${next}">Next: ${STEP_LABEL[next]}</button>` : ''}`;
    } else {
      nav.hidden = true; flow.hidden = true;
      $('#title').textContent = S.view === 'settings' ? 'Settings' : S.view === 'start' ? 'New report' : 'Service reports';
      $('#kicker').textContent = S.view === 'home' ? Brand.get().company || 'ICCP and MGPS' : '';
    }
    const V = window.Views;
    const fn = S.view === 'job' ? V[S.step] : V[S.view];
    try {
      main.innerHTML = DATALISTS + (mil() ? window.Military.strip() : '') + icons(fn());
      // never let the browser remember or look up what is typed here
      main.querySelectorAll('input,textarea').forEach((el) => { el.setAttribute('autocomplete', 'off'); if (mil()) { el.spellcheck = false; el.setAttribute('autocorrect', 'off'); } });
      const net = $('#net'); net.classList.toggle('mil', mil()); if (window.__net) window.__net();
    }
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
    S.view = 'job'; S.step = stepsFor(S.job)[0]; S.lastDocx = null; S.signoffProposals = null; S.testTab = null;
    await loadThumbs();
    render(); window.scrollTo(0, 0);
  }
  async function loadThumbs() {
    const ids = [...(S.job.photos || []).map((p) => p.id), S.job.vesselPhotoId, (S.job.signoff || {}).photoId, ...((S.job.signoff || {}).pages || []).filter((p) => p.kind === 'img').map((p) => p.id)].filter(Boolean);
    for (const id of ids) if (!S.thumbs[id]) { const r = await Store.get('photos', id); if (r) S.thumbs[id] = r.thumb; }
  }

  // ---------- HOME ----------
  let homeCache = { jobs: [], vessels: [] };
  async function refreshHome() { homeCache.jobs = (await Store.all('jobs')).sort((a, b) => (b.updated || '').localeCompare(a.updated || '')); homeCache.vessels = await Store.all('vessels'); if (S.view === 'home') render(); }
  function viewHome() {
    const j = (homeCache.jobs || []).filter((x) => x && x.id);
    const vs = homeCache.vessels || [];
    return `${window.BrandSettings.nudge()}<button class="btn start-btn" data-act="newstart"><span>Start a new report</span><small>On board now, or from the on-board report afterwards</small></button>
      <section class="card"><div class="cardhead"><h2>Reports</h2>${j.length > 5 ? '<input id="findJob" type="search" placeholder="Find a vessel" aria-label="Find a vessel">' : ''}</div><div class="jobs">${j.length ? j.map((x) => `<div class="job" data-find="${esc([(x.vessel || {}).name, (x.vessel || {}).imo, (x.cover || {}).caRef, (x.cover || {}).customer, visitLabel(x)].filter(Boolean).join(' ').toLowerCase())}">
        <button class="t" data-act="open" data-id="${x.id}"><b class="vname">${esc(((x.vessel || {}).name || 'Untitled').toUpperCase())}${x.military ? '<i class="tag mil">Military</i>' : ''}${x.madeAt ? `<i class="tag ${(x.updated || '') > x.madeAt ? 'chg' : 'ok'}">${(x.updated || '') > x.madeAt ? 'Changed since created' : 'Report created'}</i>` : ''}</b>
          <span>${esc(visitLabel(x))}${x.dateStart ? ', ' + esc(RC.formatDateRange(x.dateStart, x.dateEnd)) : ''}</span>
          <span class="muted">${(x.photos || []).length} photos${(x.cover || {}).caRef ? `, ${esc(Brand.ref())} ${esc(x.cover.caRef)}` : ''}${x.mode === 'after' ? ', written after the visit' : ''}</span></button>
        <div class="acts"><button class="btn ghost sm" data-act="dupjob" data-id="${x.id}" title="Duplicate for another visit" aria-label="Duplicate">Copy</button><button class="btn red sm" data-act="deljob" data-id="${x.id}" aria-label="Delete report">Delete</button></div></div>`).join('')
        : '<p class="empty">No reports yet. Start one above. It is saved on this phone as you go.</p>'}</div></section>
      <details class="card"><summary><h2>Vessel records <small>${vs.length}</small></h2></summary>${vs.map((v) => `<div class="job"><div class="t"><b class="vname">${esc((v.name || '').toUpperCase())}</b><span class="muted">${[v.imo && 'IMO ' + esc(v.imo), esc(v.customer || ''), 'updated ' + esc((v.updated || '').slice(0, 10))].filter(Boolean).join(', ')}</span></div><div class="acts"><button class="btn red sm" data-act="delvessel" data-key="${esc(v.key)}">Delete</button></div></div>`).join('') || '<p class="empty">Each vessel’s systems are saved here when you create a report, ready for its next visit.</p>'}</details>`;
  }
  /** New report: when is it being written, and what kind of visit. */
  function viewStart() {
    const m = S.startMode;
    const opt = (mode, title, text) => `<button class="choice ${m === mode ? 'on' : ''}" data-act="newmode" data-mode="${mode}" aria-pressed="${m === mode}"><b>${title}</b><span>${text}</span></button>`;
    const ml = !!S.startMil;
    return `<button type="button" class="milpick" data-mil="start" aria-pressed="${ml}"><span class="sw" aria-hidden="true"></span><span><b>Navy or military vessel</b><small>${ml ? 'Military mode is on: no AI, and the report is stored only on this device.' : 'Turns on military mode: no AI, and the report is stored only on this device.'}</small></span></button>
      ${ml ? `<details class="card mild"><summary><h2>What military mode does</h2></summary>${window.Military.details()}</details>` : ''}
      <section class="ask"><h2>When are you writing this report?</h2>
      <div class="choices">${opt('live', 'On board, during the visit', 'Work through it as you go: photos, readings and notes, step by step.')}
      ${opt('after', 'After the visit', ml ? 'Start from the signed on-board service report: attach it, then type in the details.' : 'Start from the signed on-board service report. Photograph it or upload the PDF and the app fills in what it can.')}</div></section>
      ${m ? `<section class="ask" id="visitPick"><h2>What kind of visit ${m === 'after' ? 'was' : 'is'} it?</h2>
      <div class="visits">${D.VISITS.map((v) => `<button class="visit" data-act="newjob" data-visit="${v.key}" data-type="${v.type}" data-mode="${m}"><b>${esc(v.label)}</b><span>${esc(v.hint)}</span></button>`).join('')}</div></section>` : ''}`;
  }

  // ---------- SETTINGS ----------
  function viewSettings() {
    const s = settings();
    return `<div class="card"><h2>Engineer</h2><label class="f"><span>Name on reports</span><input data-s="engineer" value="${esc(s.engineer || '')}"></label></div>
      ${window.BrandSettings.card()}
      ${window.AISettings.card()}
      <details class="card"><summary><h2>Military mode</h2></summary><p>Turn it on when you start a report, or on the Job page of a report you have open.</p>${window.Military.details()}</details>
      <div class="card"><h2>Backup</h2><p class="muted">Exports your reports, vessel records and photos into one .json file (share it to Drive or your PC). Import restores it. Military reports are never included.</p>
      <div class="btns"><button class="btn" data-act="export">Export backup</button><button class="btn ghost" data-act="import">Import backup</button><button class="btn ghost" data-act="sample">Load a sample report</button></div>
      <p class="muted" id="storageInfo"></p></div>
      <div class="card"><h2>About</h2><p class="muted">ICCP and MGPS Service Reports <b>version ${esc(window.APP_VERSION)}</b> · works offline · reports are built on the phone.</p><button class="btn ghost" data-act="checkupdate">Check for updates</button></div>`;
  }

  // ---------- JOB step ----------
  /** Customers and places from earlier reports, offered as you type (never taken from military reports). */
  const past = (k) => [...new Set((homeCache.jobs || []).filter((x) => x && !x.military).map((x) => String((x.cover || {})[k] || '').trim()).filter(Boolean))].slice(0, 40);
  function stepJob() {
    const j = S.job;
    const vp = j.vesselPhotoId && S.thumbs[j.vesselPhotoId];
    const vf = j.vessel.imo ? `https://www.vesselfinder.com/vessels/details/${encodeURIComponent(j.vessel.imo)}` : `https://www.vesselfinder.com/vessels?name=${encodeURIComponent(j.vessel.name || '')}`;
    const cur = j.visit || j.type;
    return `<div class="card"><h2>Visit</h2><label class="f"><span>Kind of visit</span><select id="visitSel" data-act-change="setvisit">${D.VISITS.map((v) => `<option value="${v.key}" ${v.key === cur ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select></label>
      <div class="systems-pick"><span>Systems on board</span><label class="tick"><input type="checkbox" data-bc="include.iccp" ${j.include.iccp ? 'checked' : ''}> ICCP</label>${RC.AF.map((n) => `<label class="tick"><input type="checkbox" data-sys="${n}" ${RC.ticked(j).includes(n) ? 'checked' : ''}> ${n[0]}&#${n.charCodeAt(1)};${n.slice(2)}</label>`).join('')}</div>
      ${mil() ? '' : '<label class="tick milrow"><input type="checkbox" id="milTick"><span><b>Navy or military vessel</b><small>Turns on military mode: no AI, and the report is stored only on this device.</small></span></label>'}</div>
      <div class="card"><h2>Vessel</h2><div class="row">${inp('vessel.name', { label: 'Vessel name', list: 'dl-vessels' })}${inp('vessel.imo', { label: 'IMO', mode: 'numeric' })}</div>
      <datalist id="dl-vessels">${(homeCache.vessels || []).map((v) => `<option value="${esc(v.name)}">`).join('')}</datalist>
      <div id="vesselMatch">${vesselMatchHtml()}</div></div>
      ${opts('dl-customers', past('customer'))}${opts('dl-places', past('location'))}
      <div class="card"><h2>Attendance</h2><div class="row"><label class="f"><span>First day</span><input type="date" data-b="dateStart" value="${esc(j.dateStart)}"></label><label class="f"><span>Last day</span><input type="date" data-b="dateEnd" value="${esc(j.dateEnd)}"></label></div>
      <p class="muted">Report shows: <b id="dateText">${esc(RC.formatDateRange(j.dateStart, j.dateEnd)) || '–'}</b> (${RC.daysInclusive(j.dateStart, j.dateEnd) || 0} day(s))</p>
      <div class="row">${inp('cover.customer', { label: 'Customer', list: 'dl-customers' })}${inp('cover.systems', { label: 'Systems', ph: 'ICCP and MGPS' })}</div>
      <div class="row">${inp('cover.location', { label: 'Location (yard, port, country)', list: 'dl-places' })}${inp('cover.attendanceType', { label: 'Attendance type', list: 'dl-att' })}</div>
      <div class="row">${inp('cover.yourRef', { label: 'Your reference (PO no.)' })}${inp('cover.caRef', { label: Brand.ref() })}</div>
      <div class="row">${inp('cover.engineer', { label: 'Engineer' })}${inp('subtitle', { label: 'Cover subtitle (optional override)', ph: 'e.g. DRY DOCK ATTENDANCE · ICCP AND MGPS' })}</div></div>
      <div class="card"><h2>Vessel photo (cover)</h2>${vp ? `<img class="cover-photo" src="${vp}">` : '<p class="muted">No vessel photo yet.</p>'}
      <div class="btns"><button class="btn" data-act="cam" data-sec="vessel">📷 Take photo</button>${galBtns('data-act="gal" data-sec="vessel"', 'Choose / upload')}${vp ? '<button class="btn red sm" data-act="delvphoto">Remove</button>' : ''}
      ${mil() ? '' : `<a class="btn ghost" href="${vf}" target="_blank" rel="noopener">🔎 Find on VesselFinder</a>`}</div>
      <p class="muted">${mil() ? 'Take it with the app’s camera to keep it out of the gallery. Check the ship is happy to be photographed.' : 'Use your own photo, or one you’re allowed to use. Photos on vessel-tracking sites belong to their photographers.'}</p></div>`;
  }
  function vesselKey(v) { return (v.imo && String(v.imo).trim()) || String(v.name || '').trim().toUpperCase(); }
  function vesselMatchHtml() {
    const v = S.job.vessel;
    const m = homeCache.vessels.find((r) => (v.imo && r.imo === String(v.imo).trim()) || (v.name && r.name.toUpperCase() === v.name.trim().toUpperCase()));
    if (!m) return v.name && !mil() ? '<p class="muted">New vessel. Its systems will be saved to a vessel record when you create the report.</p>' : '';
    return `<div class="warn info"><b>${esc(m.name)}</b> has a saved record (${esc((m.updated || '').slice(0, 10))}). <button class="btn sm blue" data-act="loadvessel" data-key="${esc(m.key)}">Copy system details</button><br><span class="muted">Copied fields are marked "check me" until you confirm them.</span></div>`;
  }

  // ---------- SYSTEMS step ----------
  function stepSystems() {
    const j = S.job;
    const nUn = RC_pending(j).length;
    return `${nUn ? `<div class="warn warn"><b>${nUn} copied field(s) to check.</b> Tap "check me ✓" next to each one once you've checked it (editing a field confirms it too). <button class="btn sm" data-act="confirmall">✓ Mark all as checked</button></div>` : ''}
      ${j.include.iccp ? `<div class="card"><h2>ICCP units and hull equipment</h2><p class="muted" style="margin-top:0">Each unit has its own hull equipment table – it appears directly under that unit in the System Description.</p>${kvEditor('iccpUnits', 'ICCP')}</div>
      <div class="card"><h2>Ancillary equipment</h2>${gridEditor('ancillary', ['Qty', 'Ancillary equipment'], 2)}<p class="muted">e.g. 1 × Shaft earthing assembly, 1 × Rudder stock bonding.</p></div>` : ''}
      ${j.include.mgps ? `<div class="card"><h2>MGPS units and anodes</h2>${kvEditor('mgpsUnits', 'MGPS')}</div>` : ''}
      <div class="card"><h2>Spares used</h2>${gridEditor('spares', ['Qty', 'Description'], 2)}<p class="muted">Leave empty to omit the Spares Used section.</p></div>`;
  }

  window.Views = Object.assign(window.Views || {}, { home: viewHome, start: viewStart, settings: viewSettings, job: stepJob, systems: stepSystems });
  function openPicker(input) { input.value = ''; input.click(); }
  /** The button for choosing existing photos. attrs is what makes it work on its page. */
  const galBtns = (attrs) => `<button class="btn ghost" ${attrs}>🖼 Photos</button>`;
  window.__app = { mil, openPicker, galBtns, asICAF, aiOn, icons, S, render, getP, setP, save, saveNow, toast, busy, openJob, refreshHome, loadThumbs, inp, uin, gridEditor, delBtn, problem, esc, vesselKey, vesselMatchHtml, settings, saveSettings, $ };
})();
