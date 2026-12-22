/* Print / "Save as PDF" view of the report. Mirrors the .docx layout in HTML so Android's print dialog can save a PDF. */
(function (g) {
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const rich = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<b class="nv">$1</b>').replace(/([\w.+-]+@[\w-]+\.[\w.]+)/g, '<b class="nv">$1</b>');

  const CSS = `
  @page{size:A4;margin:8mm 0 7mm 0;@bottom-right{content:counter(page);color:#3E8ED0;font:10pt Arial;margin-right:12mm}}
  #print,#print *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  #print{font:10pt/1.32 Arial,Helvetica,sans-serif;color:#1E2633}
  #print table.page{width:100%;border-collapse:collapse}
  #print table.page>thead td{vertical-align:top;padding:2.3mm 0 0}
  #print table.page>tfoot td{vertical-align:bottom;padding:0}
  #print .body{padding:0 25.4mm}
  #print h1{font-size:14pt;color:#0B2A5B;border-bottom:1pt solid #3E8ED0;padding-bottom:2pt;margin:12pt 0 8pt;break-after:avoid}
  #print h2{font-size:11pt;color:#3E8ED0;margin:10pt 0 5pt;break-after:avoid}
  #print .pb{break-before:page}
  #print p{margin:0 0 7pt}
  #print ul{margin:0 0 7pt;padding-left:18pt;list-style:none}
  #print li{margin:0 0 4pt;position:relative}
  #print li:before{content:'\\25AA';color:#3E8ED0;position:absolute;left:-12pt}
  #print .nv{color:#0B2A5B}
  #print .title{font-size:24pt;font-weight:bold;color:#0B2A5B;margin:0}
  #print .sub{font-size:10pt;font-weight:bold;color:#3E8ED0;border-bottom:1.5pt solid #0B2A5B;padding-bottom:5pt;margin:0 0 14pt}
  #print h2,#print .kn{break-after:avoid}
  #print .keep{break-inside:avoid}
  #print table.t{width:100%;border-collapse:collapse;margin:0 0 10pt;break-inside:avoid;font-size:9pt}
  #print table.t td,#print table.t th{border:.5pt solid #C9D4E2;padding:3.5pt 6pt;text-align:left;vertical-align:middle}
  #print table.t .bar td{background:#0B2A5B;color:#fff;font-weight:bold;font-size:9.5pt}
  #print table.t th{background:#EEF3F9;color:#0B2A5B;font-size:8.5pt}
  #print table.t td.k{background:#EEF3F9;color:#0B2A5B;font-weight:bold}
  #print table.t .c{text-align:center}
  #print .red{color:#C00000;font-weight:bold}
  #print .ideal{background:#E3F3E6}#print .bad{background:#FBE4E4}
  #print .prow{display:flex;border:.5pt solid #C9D4E2;margin:0 0 10pt;break-inside:avoid}
  #print .prow .ph{width:44%;padding:5pt 6pt;display:flex;align-items:center;justify-content:center;border-right:.5pt solid #C9D4E2}
  #print .prow .ph img{width:51.6mm;height:68.8mm;object-fit:cover}
  #print .prow .cap{flex:1;border-left:2.2pt solid #3E8ED0;padding:8pt 10pt;font-size:9.5pt}
  #print .prow .cap b{display:block;color:#0B2A5B;font-size:10pt;margin-bottom:5pt}
  #print .prow .cap p{margin:0 0 5pt}
  #print .note{background:#EEF3F9;border-left:3pt solid #3E8ED0;padding:7pt 12pt;margin:0 0 10pt;font-size:9.5pt}
  #print .ol{font-style:italic;color:#5F6B7A;font-size:8.5pt;margin:-6pt 0 7pt}
  #print table.idx{width:100%;border-collapse:collapse}
  #print table.idx tr{break-inside:avoid}
  #print table.idx td{width:50%;text-align:center;vertical-align:top;padding:7pt 6pt}
  #print table.idx img{width:59.8mm;height:79.6mm;object-fit:cover}
  #print .lead{font-weight:bold;color:#0B2A5B;margin:6pt 0 3pt;break-after:avoid}
  #print figcaption{font-weight:bold;color:#0B2A5B;font-size:9pt;margin-top:4pt}
  #print figcaption span{color:#3E8ED0}
  #print .cover-img{text-align:center;margin-top:14pt}#print .cover-img img{max-width:159mm;max-height:116mm}`;

  function blocks(text, o = {}) {
    if (!text || !String(text).trim()) return '';
    let out = '', list = [];
    const flush = () => { if (list.length) { out += `<ul>${list.map((l) => `<li>${rich(l)}</li>`).join('')}</ul>`; list = []; } };
    for (const raw of String(text).split(/\r?\n/)) {
      const l = raw.trim(); if (!l) continue;
      if (/^[-•*▪]\s+/.test(l)) { list.push(l.replace(/^[-•*▪]\s+/, '')); continue; }
      if (o.list && !/^##|^note:|^\d+[.)]\s+|^\*\S/i.test(l)) { list.push(l); continue; }
      flush();
      if (/^##\s*/.test(l)) out += `<h2>${esc(l.replace(/^##\s*/, ''))}</h2>`;
      else if (/^note:/i.test(l)) out += o.list ? `<p><b class="nv">Note:</b>&nbsp; ${rich(l.replace(/^note:\s*/i, ''))}</p>` : note(l.replace(/^note:\s*/i, ''));
      else if (/^\d+[.)]\s+/.test(l)) { const m = /^(\d+)[.)]\s+(.*)$/.exec(l); out += `<p style="padding-left:18pt;text-indent:-14pt"><b style="color:#3E8ED0">${m[1]}.</b>&nbsp; ${rich(m[2])}</p>`; }
      else out += `<p>${rich(l)}</p>`;
    }
    flush();
    return out;
  }
  const note = (t) => `<div class="note"><b class="nv">Note:</b>&nbsp; ${rich(t)}</div>`;
  const kv = (title, pairs) => `<table class="t">${title ? `<tr class="bar"><td colspan="2">${esc(title)}</td></tr>` : ''}${pairs.map(([k, v]) => `<tr><td class="k" style="width:${title ? 35 : 29}%">${esc(k)}</td><td>${esc(v || '–')}</td></tr>`).join('')}</table>`;
  function dt(title, headers, rows, o = {}) {
    const n = headers ? headers.length : (rows[0] || []).length;
    const cell = (v, i, tag = 'td') => {
      const x = v && typeof v === 'object' ? v : { t: v };
      const cls = [o.center && o.center.includes(i) ? 'c' : '', x.red ? 'red' : '', x.cls || ''].join(' ');
      return `<${tag} class="${cls}" ${x.b ? 'style="font-weight:bold"' : ''}>${esc(x.t == null || x.t === '' ? '–' : x.t)}</${tag}>`;
    };
    return `<table class="t">${title ? `<tr class="bar"><td colspan="${n}">${esc(title)}</td></tr>` : ''}${headers ? `<tr>${headers.map((h, i) => cell(h, i, 'th')).join('')}</tr>` : ''}${rows.map((r) => `<tr>${r.map((v, i) => cell(v, i)).join('')}</tr>`).join('')}</table>`;
  }

  function html(job0, urls) {
    const R = g.ReportCore;
    const job = R.holdPlates(R.soleSystem(R.applySysName(R.migrate(JSON.parse(JSON.stringify(job0))))));
    job.photos = (job.photos || []).filter((p) => R.afPhotoOn(job, p));
    const ON = (k) => R.sectionOn(job, k); // sections unticked on the Create report page are left out
    const SEC_ORDER = ((g.AppData && g.AppData.PHOTO_SECTIONS && g.AppData.PHOTO_SECTIONS[job.type]) || []).map((x) => x.key);
    job.photos = R.orderPhotos(job, job.photos || [], SEC_ORDER);
    const t = job.text || {}, tests = job.tests || {}, inc = R.effInclude(job), cov = job.cover || {};
    const UNIT_KIND = (sec) => (['iccp_unit', 'dock_bottom', 'replacement', 'cofferdams', 'undocking', 'testing'].includes(sec) ? 'iccpUnits' : ['mgps_unit', 'mgps_inspection', 'mgps_tests'].includes(sec) ? 'mgpsUnits' : null);
    const unitsOf = (sec) => { const k = UNIT_KIND(sec); return k ? (job[k] || []) : []; };
    const unitIdx = (p) => Math.min(p.unit || 0, Math.max(0, unitsOf(p.section).length - 1));
    const unitName = (sec, i) => { if (UNIT_KIND(sec) === 'iccpUnits') return R.iccpLabel(job, i); const u = unitsOf(sec)[i] || {}; const loc = clean(((u.fields || []).find((f) => /location/i.test(f[0])) || [])[1]); return (u.title || 'Unit ' + (i + 1)) + (loc ? ' \u2013 ' + loc : ''); };
    const clean = (v) => String(v == null ? '' : v).trim();
    const ph = (sec) => (job.photos || []).filter((p) => p.section === sec && urls[p.id]);
    const prow = (p, extra) => `<div class="prow"><div class="ph"><img src="${urls[p.id].url}"></div><div class="cap"><b>${esc(p.title)}</b>${String(p.caption || '').split(/\r?\n/).filter((s) => s.trim()).map((s) => `<p>${rich(s)}</p>`).join('')}${String(extra || '').split(/\r?\n/).filter((s) => s.trim()).map((s) => { const l = s.trim().replace(/^#+\s*/, '').replace(/^note:\s*/i, 'Note: '); return /^[-•*▪]\s+/.test(l) ? `<p style="padding-left:10pt;text-indent:-10pt"><span style="color:#3E8ED0">▪</span>&nbsp; ${rich(l.replace(/^[-•*▪]\s+/, ''))}</p>` : `<p>${rich(l)}</p>`; }).join('')}</div></div>`;
    const prows = (sec) => {
      const list = ph(sec), units = unitsOf(sec);
      if (units.length < 2) return list.map((p) => prow(p)).join('');
      return units.map((u, ui) => { const mine = list.filter((p) => unitIdx(p) === ui); return mine.length ? `<h2>${esc(unitName(sec, ui))}</h2>` + mine.map((p) => prow(p)).join('') : ''; }).join('');
    };
    const idxTitle = (p) => (unitsOf(p.section).length > 1 ? `${p.title || p.caption || ''} \u2013 ${UNIT_KIND(p.section) === 'iccpUnits' ? R.iccpPos(job, unitIdx(p)) : unitsOf(p.section)[unitIdx(p)].title || 'Unit ' + (unitIdx(p) + 1)}` : (p.title || p.caption || ''));
    const noteAfter = (k) => (t[k + 'Note'] ? note(t[k + 'Note'].replace(/^note:\s*/i, '')) : '');
    const TX = (key, ui) => (ui ? t[`${key}@${ui}`] : t[key]) || '';
    const isMulti = (kind) => (job[kind] || []).length > 1;
    const uTitle = (kind, ui) => (kind === 'iccpUnits' ? R.iccpLabel(job, ui) : ((job[kind] || [])[ui] || {}).title || 'MGPS UNIT ' + (ui + 1));
    const noteU = (k, ui) => (TX(k + 'Note', ui) ? note(TX(k + 'Note', ui).replace(/^note:\s*/i, '')) : '');
    const hasUnitText = (key, kind) => (job[kind] && job[kind].length ? job[kind] : [{}]).some((_, ui) => String(TX(key, ui)).trim());
    const SPL = (key) => R.isSplit(job, key);
    const unitSection = (key, sec, kind) => {
      if (!isMulti(kind) || !SPL(key)) return blocks(TX(key, 0)) + prows(sec) + noteU(key, 0);
      return job[kind].map((u, ui) => {
        const mine = ph(sec).filter((p) => unitIdx(p) === ui);
        const c = blocks(TX(key, ui)) + mine.map((p) => prow(p)).join('') + noteU(key, ui);
        return c ? `<h2>${esc(unitName(sec, ui))}</h2>` + c : '';
      }).join('');
    };
    const sectionUsed = (key, sec, kind) => hasUnitText(key, kind) || ph(sec).length > 0;
    const res = (label, type, v) => ({ t: R.resistanceText(v), red: !!((R.isEarthRow(label) || /n\/a/i.test(type || '')) ? R.earthProblem(v) : R.insulationProblem(v)) });
    let o = '';
    // Purpose, Findings and the System Descriptions each get pages of their own: new page before them and before whatever follows.
    const SOLO = /^(Purpose of Attendance|Findings on Arrival|ICCP: System Description|MGPS: System Description)$/;
    let brk = false;
    const h1 = (s, pb, join) => { const solo = SOLO.test(s); const b = !join && (!!pb || brk || solo); brk = solo; return `<h1 class="${b ? 'pb' : ''}">${esc(s)}</h1>`; };
    const typeTitle = { DD: 'DRY DOCK ATTENDANCE', RCV: 'RECOMMISSIONING VISIT', INS: 'SERVICE ATTENDANCE' }[job.type];
    const sysTitle = R.sysWords(inc.iccp, inc.mgps ? R.afSystems(job) : []).toUpperCase() || 'MGPS';
    const att = String(cov.attendanceType || '').trim();
    const subtitle = job.subtitle || (job.type === 'INS' ? `SERVICE ATTENDANCE  ·  ${sysTitle} ${att && !/^service/i.test(att) ? att : 'INSPECTION'}` : `${typeTitle}  ·  ${sysTitle}`);
    o += `<p class="title">SERVICE REPORT</p><p class="sub">${esc(subtitle.toUpperCase())}</p>`;
    o += kv(null, [['Vessel', String((job.vessel || {}).name || '').toUpperCase()], ['Customer', cov.customer], ['Systems', R.coverSystems(job)], ['Engineer', cov.engineer], ['Date of visit', R.formatDateRange(job.dateStart, job.dateEnd)], ['Location', cov.location], ['Attendance type', cov.attendanceType], ['Your reference', cov.yourRef], [g.Brand.ref(), cov.caRef]].filter(([, v]) => v && String(v).trim()));
    if (job.vesselPhotoId && urls[job.vesselPhotoId]) o += `<div class="cover-img"><img src="${urls[job.vesselPhotoId].url}"></div>`;

    const keep = (html) => { const i = html.indexOf('</table>'); return i < 0 ? html : `<div class="keep">${html.slice(0, i + 8)}</div>${html.slice(i + 8)}`; };
    /** One block per unit: unit table + its own equipment table (kept together), then its control-unit photos / text. */
    const descUnits = (kind, key, sec, eqTable, intro) => {
      const us = job[kind] || [], multi = us.length > 1, own = !multi || SPL(key);
      us.forEach((u, ui) => {
        o += `<div class="keep">${ui === 0 ? intro : ''}${kv(R.descTitle(job, kind, ui), R.unitFields(u.fields))}${eqTable(u)}</div>`;
        const mine = ph(sec).filter((p) => !multi || unitIdx(p) === ui);
        const txt = own ? TX(key, ui) : '';
        o += blocks(txt); // the unit's notes come straight after its equipment table, then its photos
        if (own) o += noteU(key, ui);
        o += mine.map((p) => prow(p)).join('');
      });
      if (!us.length) o += intro;
      return own;
    };
    const iccpDesc = (pb) => { if (!inc.iccp || !ON('iccpDesc')) return;
      const intro = h1('ICCP: System Description', pb) + `<p>${(job.iccpUnits || []).length > 1 ? 'The ICCP systems comprise' : 'The ICCP system comprises'} the following equipment:</p>`;
      const split = descUnits('iccpUnits', 'iccpDesc', 'iccp_unit', (u) => { const he = (u.hull || []).filter((r) => r[0]); return he.length ? dt('HULL EQUIPMENT', ['Anode / electrode no.', 'Equipment type', 'Size / material'], he.map((r) => r.map((c) => R.tidyUnits(c)))) : ''; }, intro);
      const an = (job.ancillary || []).filter((r) => r[1]); if (an.length) o += dt('ANCILLARY EQUIPMENT', ['Qty', 'Ancillary equipment'], an);
      if (!split) o += blocks(TX('iccpDesc', 0)) + noteU('iccpDesc', 0); };
    /** MGPS and ICAF each get their own sections when the vessel has both. */
    const perSys = (fn) => R.eachSystem(job, fn, (name, run) => { const n = o.length; run(); if (name === 'ICAF') o = o.slice(0, n) + R.toICAF(o.slice(n)); });
    const mgpsDesc = () => { if (!inc.mgps || !ON('mgpsDesc')) return;
      const intro = h1('MGPS: System Description', true) + '<p>The MGPS comprises the following equipment:</p>';
      const split = descUnits('mgpsUnits', 'mgpsDesc', 'mgps_unit', (u) => { const an = (u.anodes || []).filter((r) => r[0]); return an.length ? dt('MGPS ANODES', ['Anode no.', 'Equipment type'], an.map((r) => r.map((c) => R.tidyUnits(c)))) : ''; }, intro);
      if (!split) o += blocks(TX('mgpsDesc', 0)) + noteU('mgpsDesc', 0); };
    const findings = () => { if (!ON('findings')) return; o += h1('Findings on Arrival', false, !!R.svSection(job, 'fault') && ON('svFault')) + blocks(t.findings);
      for (const [on, kind, key, lab] of [[inc.iccp, 'iccpUnits', 'findingsIccp', 'ICCP'], [inc.mgps, 'mgpsUnits', 'findingsMgps', 'MGPS']]) {
        if (!on) continue;
        const one = () => { if (!isMulti(kind) || !SPL(key)) { if (TX(key, 0)) o += `<h2>${lab}</h2>` + blocks(TX(key, 0)); return; }
        job[kind].forEach((u, ui) => { if (String(TX(key, ui)).trim()) o += `<h2>${esc(uTitle(kind, ui))}</h2>` + blocks(TX(key, ui)); }); };
        if (kind === 'mgpsUnits') perSys(one); else one();
      }
      o += blocks(t.findingsOther); };
    /** Manual mode graph (same drawing as the Word report), scaled to the page width. */
    const manualGraph = (tt, ui) => {
      const g2 = R.manualChartSVG(tt.manual, Math.max(1, +tt.refCount || 2), 'Manual mode results' + ((job.iccpUnits || []).length > 1 ? ' \u2013 ' + R.iccpPos(job, ui) + ' ICCP' : ''));
      return g2 ? `<div class="keep" style="margin:6pt 0">${g2.svg.replace('<svg ', '<svg style="width:83%;height:auto;display:block;margin:0 auto" ')}</div>` : '';
    };
    const nzs = (v) => String(v == null ? '' : v).trim() !== '';
    const mgList = () => ((job.mgpsUnits && job.mgpsUnits.length) ? job.mgpsUnits : [{}]);
    const mgpsInspection = (withPhotos) => {
      if (!inc.mgps || !ON('mgpsInspection')) return;
      const mus = mgList(), multi = mus.length > 1, split = multi && SPL('mgpsInspection');
      const units = mus.map((uu, ui) => {
        const insp = (((tests.mgps || [])[ui] || {}).insp) || {};
        return { uu, ui, items: R.MGPS_INSP.filter(([k]) => nzs(insp[k])).map(([k, lab]) => [lab, insp[k]]), txt: split ? TX('mgpsInspection', ui) : '', mine: withPhotos ? ph('mgps_inspection').filter((p) => !multi || unitIdx(p) === ui) : [] };
      });
      const combined = !split ? TX('mgpsInspection', 0) : '';
      if (!units.some((x) => x.items.length || nzs(x.txt) || x.mine.length) && !nzs(combined)) return;
      o += h1('MGPS Inspection');
      units.forEach(({ uu, ui, items, txt, mine }) => {
        if (!items.length && !nzs(txt) && !mine.length) return;
        if (multi) o += `<h2>${esc(uu.title || 'MGPS UNIT ' + (ui + 1))}</h2>`;
        items.forEach(([lab, v]) => { o += (multi ? `<p class="lead">${esc(lab)}</p>` : `<h2>${esc(lab)}</h2>`) + blocks(v); });
        o += blocks(txt) + mine.map((p) => prow(p)).join('');
        if (split) o += noteU('mgpsInspection', ui);
      });
      o += blocks(combined);
      if (!split) o += noteU('mgpsInspection', 0);
    };
    const mgpsTesting = (withPhotos) => {
      if (!inc.mgps || !ON('mgpsTesting')) return;
      const mus = mgList(), multi = mus.length > 1, split = SPL('mgpsTesting');
      const list = mus.map((uu, ui) => ({ uu, ui, m: (tests.mgps || [])[ui] || {}, mine: withPhotos ? ph('mgps_tests').filter((p) => !multi || unitIdx(p) === ui) : [] }))
        .filter(({ m, ui, mine }) => mine.length || nzs(split ? TX('mgpsTesting', ui) : (ui === 0 ? TX('mgpsTesting', 0) : '')) || nzs(m.voltage) || (m.anodes || []).some((r) => [r.set, r.disp, r.meas].some(nzs)));
      if (!list.length) return;
      o += h1('MGPS Output Tests');
      list.forEach(({ uu, ui, m, mine }) => {
        if (multi) o += `<h2>${esc(uu.title || 'MGPS UNIT ' + (ui + 1))}</h2>`;
        const sub = (x) => (multi ? `<p class="lead">${esc(x)}</p>` : `<h2>${esc(x)}</h2>`);
        if (nzs(m.voltage)) o += sub('Output voltage test') + `<p>The anodes were tested in turn to check the output voltage from the control panel. A voltage of ${esc(R.withUnit(m.voltage, 'V'))} was recorded from each anode cable to ground.</p>`;
        const rows = (m.anodes || []).filter((r) => r.n && [r.set, r.disp, r.meas].some(nzs));
        if (rows.length) {
          const off = (r) => { const d = R.parseReading(r.disp).num, x = R.parseReading(r.meas).num; return d != null && x != null && Math.abs(d - x) > 0.5; };
          o += sub('Current output') + '<p class="kn">Each anode terminal within the control panel was tested in turn to check that the current displayed on the panel matches the actual current output.</p>' +
            dt(null, ['Anode', 'Setting', 'Displayed', 'Measured'], rows.map((r) => [r.n, R.withUnit(r.set, 'A'), R.withUnit(r.disp, 'A'), { t: R.withUnit(r.meas, 'A'), red: off(r) }]));
          const bad = rows.filter(off), both = rows.filter((r) => R.parseReading(r.disp).num != null && R.parseReading(r.meas).num != null);
          if (bad.length) o += `<p>The displayed current did not match the measured current (\u00b1 0.5 A) at ${esc(bad.map((r) => r.n).join(', '))}.</p>`;
          else if (both.length) o += '<p>All anodes\u2019 displayed current output matched the measured current output (\u00b1 0.5 A).</p>';
        }
        if (split) o += blocks(TX('mgpsTesting', ui));
        o += mine.map((p) => prow(p)).join('');
      });
      if (!split) o += blocks(TX('mgpsTesting', 0));
    };
    /** Service and fault-finding sections (off unless ticked). */
    const svc = (k, title, key, pb) => {
      const s = R.svSection(job, k); if (!s || (key && !ON(key))) return;
      if (title) o += h1(title, pb);
      s.forEach((x) => { o += x.head ? dt(x.title, x.head, x.rows.map((r) => r.map((c) => (c && c.t != null ? { t: c.t, b: true, red: c.bad } : c)))) : blocks(x.text); });
    };
    const spares = () => {
      svc('work', 'Work Carried Out', 'svWork');
      const sp = (job.spares || []).filter((r) => r[1]), src = R.svOn(job, 'work') && sp.some((r) => nzs(r[2]));
      if (sp.length && ON('spares')) o += h1('Spares Used') + dt('SPARES USED', ['Qty', 'Description', ...(src ? ['Where from'] : [])], sp.map((r) => (src ? [r[0], r[1], r[2]] : r.slice(0, 2))));
      svc('need', 'Parts Required', 'svNeed');
    };
    const closing = (pb) => { if (ON('conclusion')) { o += h1('Conclusion', pb); svc('status'); o += blocks(t.conclusion, { list: true }); } o += (ON('recommendations') ? h1('Recommendations', pb && !ON('conclusion')) + blocks(t.recommendations, { list: true }) : '') + `${g.Brand.get().contact.trim() ? `<p>Please contact ${rich(g.Brand.get().contact.trim())} for any further spares or service.</p>` : ''}`; };

    if (ON('purpose')) o += h1('Purpose of Attendance', true) + blocks(t.purpose);
    if (job.type === 'DD') {
      findings(); iccpDesc(true);
      if (inc.iccp) {
        if (ON('dockBottom') && sectionUsed('dockBottom', 'dock_bottom', 'iccpUnits')) o += h1('Dock Bottom Inspection') + unitSection('dockBottom', 'dock_bottom', 'iccpUnits');
        if (ON('replacement') && sectionUsed('replacement', 'replacement', 'iccpUnits')) o += h1('Hull Equipment Replacement', true) + unitSection('replacement', 'replacement', 'iccpUnits');
        if (ON('cofferdams') && sectionUsed('cofferdams', 'cofferdams', 'iccpUnits')) o += h1(job.cofferdamTitle || 'Cofferdams') + unitSection('cofferdams', 'cofferdams', 'iccpUnits');
        const iccpList = (job.iccpUnits && job.iccpUnits.length) ? job.iccpUnits : [{}];
        const undBy = iccpList.map((uu, ui) => ({ uu, ui, g: ((ui ? ((tests.more || [])[ui - 1] || {}) : tests).undocking || []).filter((x) => (x.rows || []).length) }));
        if (ON('undocking') && (undBy.some((x) => x.g.length) || sectionUsed('undocking', 'undocking', 'iccpUnits'))) {
          o += h1('ICCP: Undocking Tests') + '<p>Electrical undocking tests were carried out on all hull equipment. Results are shown below.</p>';
          undBy.forEach(({ uu, ui, g }) => {
            const multi = iccpList.length > 1;
            const mine = multi ? ph('undocking').filter((p) => unitIdx(p) === ui) : ph('undocking');
            const ut = SPL('undocking') ? TX('undocking', ui) : '';
            if (!g.length && !String(ut).trim() && !mine.length) return;
            if (multi) o += `<h2>${esc(R.iccpLabel(job, ui))}</h2>`;
            g.forEach((gr) => { o += dt(gr.group || 'RESULTS', ['Anode / electrode no.', 'Equipment type', 'Resistance'], gr.rows.map((r) => [r.no, r.type || 'N/A', res(r.no, r.type, r.value)])); });
            if (g.length) o += '<p class="ol">O.L. = reading above meter range.</p>';
            o += blocks(ut) + mine.map((p) => prow(p)).join('');
          });
          if (!SPL('undocking')) o += blocks(TX('undocking', 0));
        }
      }
      perSys(() => mgpsDesc());
      perSys(() => { mgpsInspection(true); mgpsTesting(true); });
      spares(); closing(false);
      const add = ph('additional'); if (add.length && ON('additional')) o += h1('Additional Pictures', true) + add.map((p) => prow(p)).join('');
    } else {
      iccpDesc(false); perSys(() => mgpsDesc()); svc('fault', 'Reported Fault', 'svFault', true); findings(); svc('tests', 'Fault Finding', 'svTests');
      if (inc.iccp) {
        const nz = (v) => String(v == null ? '' : v).trim() !== '';
        const iccpList = (job.iccpUnits && job.iccpUnits.length) ? job.iccpUnits : [{}];
        const TKEYS = ['testing', 'autoMode', 'manualMode', 'loadShare', 'alarm', 'cofferdams'];
        const has = (x) => x && [...(x.mains || []).map((r) => r.v), ...(x.backEmf || []).flatMap((r) => [r.emf, r.res]), ...(x.refCells || []).flatMap((r) => [r.pot, r.res]), ...(x.earth || []).map((r) => r.v), ...(x.checklist || []).map((c) => c.a), ...Object.values(x.auto || {}).flat(), ...(x.manual || []).flatMap((r) => [r.v, r.a, ...(r.refs || [])]), ...(x.loadShare || []).map((r) => r.a), ...(x.auto2On ? Object.values(x.auto2 || {}).flat() : []), ...['auto', 'load', 'alarm'].map((k) => R.naLine(x, k))].some(nz);
        const cand = iccpList.map((uu, ui) => ({ uu, ui, tt: (ui ? (tests.more || [])[ui - 1] : tests) || {} }));
        let shown = cand.filter(({ ui, tt }) => has(tt) || TKEYS.some((k) => SPL(k) && nz(TX(k, ui))));
        if (!shown.length && TKEYS.some((k) => nz(TX(k, 0)))) shown = [cand[0]];
        shown = shown.filter(({ ui }) => ON('iccpTesting@' + ui));
        shown.forEach(({ uu, ui, tt }, si) => {
          const last = si === shown.length - 1;
          const TU = (k) => (SPL(k) ? TX(k, ui) : (last ? TX(k, 0) : ''));
          const sfx = iccpList.length > 1 ? ' \u2013 ' + R.iccpPos(job, ui) : '';
          let started = false;
          const head = (cont) => {
            if (!started) { o += h1('ICCP System Testing' + sfx, si > 0); started = true; }
            else if (cont) o += h1('ICCP System Testing' + sfx + ' (continued)', true);
          };
          const clOn = (tt.checklist || []).some((c) => nz(c.a));
          const mainsOn = (tt.mains || []).some((r) => nz(r.v));
          const emfOn = (tt.backEmf || []).some((r) => nz(r.emf) || nz(r.res));
          const refOn = (tt.refCells || []).some((r) => nz(r.pot) || nz(r.res));
          const earthOn = (tt.earth || []).some((r) => nz(r.v));
          if (clOn || mainsOn || emfOn || refOn || earthOn || nz(TU('testing'))) head(false);
          if (clOn) o += dt('SYSTEM CHECKLIST', ['Check', 'Result'], tt.checklist.map((c, i) => [(R.CHECKLIST[i] || {}).q || c.q, c.a]));
          if (mainsOn || emfOn || refOn) o += '<h2>Unit switched off with cables disconnected</h2>';
          if (mainsOn) { const mr = tt.mains.filter((r) => nz(r.v)), per = Math.min(3, mr.length), rows3 = [];
            for (let k = 0; k < mr.length; k += per) rows3.push(Array.from({ length: per }, (_, c) => mr[k + c]).flatMap((r) => (r ? [r.m, R.withUnit(r.v, 'V')] : ['', ''])));
            o += dt('MAINS INPUT VOLTAGE', Array.from({ length: per }, () => ['Measurement', 'Voltage']).flat(), rows3); }
          if (emfOn) o += dt('ANODE BACK EMF', ['Anode', 'Back EMF', 'Resistance'], tt.backEmf.map((r) => [r.n, R.withUnit(r.emf, 'mV'), res('a', 'x', r.res)]));
          if (refOn) o += dt('MEASURED REFERENCE CELL POTENTIAL' + (tt.refCells.length > 1 ? 'S' : ''), ['Reference cell', 'Potential', 'Resistance'], tt.refCells.map((r) => [r.n, R.withUnit(r.pot, 'mV'), res('r', 'x', r.res)]));
          if (emfOn || refOn) o += '<p class="ol">O.L. = reading above meter range.</p>';
          if (earthOn) o += dt('EARTH CONTINUITY', ['Earth check', 'Result'], tt.earth.filter((r) => nz(r.v)).map((r) => [r.m, { t: R.withUnit(r.v, 'Ω'), red: !!R.earthProblem(r.v) }]));
          o += blocks(TU('testing'));
          const nRef = Math.max(1, +tt.refCount || 2), refH = Array.from({ length: nRef }, (_, i) => `Ref. cell ${i + 1}`);
          const autoS = R.autoSets(tt), autoOn = autoS.length > 0, NA = (k, on) => { const x = on ? '' : R.naLine(tt, k); return x ? `<p>${esc(x)}</p>` : ''; };
          const manRows = (tt.manual || []).filter((r) => [r.v, r.a, ...(r.refs || [])].some(nz));
          const manNA = !manRows.length && R.manualNA(tt);
          const loadRows = (tt.loadShare || []).filter((r) => nz(r.a));
          if (autoOn || manRows.length || manNA || loadRows.length || ['autoMode', 'manualMode', 'loadShare', 'alarm', 'cofferdams'].some((k) => nz(TU(k)))) head(true);
          if (autoOn || NA('auto', autoOn) || nz(TU('autoMode'))) o += '<h2>Automatic mode tests</h2>' + NA('auto', autoOn) + (autoOn ? '<p class="kn">The cables were reconnected, the panel switched on and placed into automatic mode, and the following display results were recorded:</p>' + autoS.map(({ au, cap }) => (nz(cap) ? `<p class="lead">${esc(cap)}:</p>` : '') + dt(null, ['Output', 'Current', 'Voltage', ...refH], [[R.withUnit(au.output, '%'), R.withUnit(au.current, 'A'), R.withUnit(au.voltage, 'V'), ...Array.from({ length: nRef }, (_, i) => R.withUnit((au.refs || [])[i], 'mV'))]])).join('') : '') + blocks(TU('autoMode'));
          if (manRows.length || manNA || nz(TU('manualMode'))) o += '<h2>Manual mode tests</h2>' + (manNA ? `<p>${esc(manNA)}</p>` : '') + (manRows.length ? '<p class="kn">The system was then switched into manual mode to further test its functionality.</p>' + dt(null, ['System %', 'Voltage', 'Current', ...refH], manRows.map((r) => [String(r.pct), R.withUnit(r.v, 'V'), R.withUnit(r.a, 'A'), ...Array.from({ length: nRef }, (_, i) => R.withUnit((r.refs || [])[i], 'mV'))])) : '') + (tt.manualGraph && manRows.length ? `<div class="keep">${manualGraph(tt, ui)}${blocks(TU('manualMode'))}</div>` : blocks(TU('manualMode'))); // graph and its comments stay on one page
          if (loadRows.length || NA('load', loadRows.length) || nz(TU('loadShare'))) o += `<h2>Load share test at ${esc(R.loadPct(tt))} %</h2>` + NA('load', loadRows.length) + (loadRows.length ? `<p class="kn">With the system operating at ${esc(R.loadPct(tt))} %, the following loads were recorded at each anode:</p>` + dt(null, ['Anode', 'Load'], loadRows.map((r) => [r.n, R.withUnit(r.a, 'A')])) : '') + blocks(TU('loadShare'));
          if (nz(TU('alarm')) || NA('alarm', 0)) o += '<h2>System alarm</h2>' + (nz(TU('alarm')) ? blocks(TU('alarm')) : NA('alarm', 0));
          if (nz(TU('cofferdams'))) o += `<h2>${esc(job.cofferdamTitle || 'Cofferdams')}</h2>` + blocks(TU('cofferdams'));
        });
      }
      perSys(() => { mgpsInspection(false); mgpsTesting(false); });
      const cp = tests.cellPlot;
      if (inc.iccp && ON('cellPlot') && cp && (cp.rows || []).some((r) => r.pOff || r.pOn || r.sOff || r.sOn)) {
        const el = cp.electrode || 'Zinc', L = R.CELL_LEVELS[el] || R.CELL_LEVELS.Zinc;
        o += h1('Cell Plot: System OFF / ON', true) + `<p>The following readings were taken using a ${el.toLowerCase()} half-cell. This test maps the effectiveness of the system at various points on the vessel. Recommended levels are shown below for reference:</p>` +
          dt('RECOMMENDED LEVELS', ['Electrode type', 'Ideal protection', 'Under protection', 'Over protection'], [[{ t: el, b: true }, { t: R.withUnit(L.ideal, 'mV'), cls: 'ideal' }, { t: R.withUnit(L.under, 'mV'), cls: 'bad' }, { t: R.withUnit(L.over, 'mV'), cls: 'bad' }]], { center: [1, 2, 3] }) +
          (cp.table === false ? '' : dt(`CELL PLOT RESULTS (${el.toUpperCase()} HALF-CELL)`, ['Position', 'Port OFF', 'Port ON', 'Stbd OFF', 'Stbd ON'], cp.rows.map((r) => [{ t: r.pos, b: true }, ...['pOff', 'pOn', 'sOff', 'sOn'].map((k) => ({ t: R.withUnit(r[k], 'mV'), b: k.endsWith('On') }))]), { center: [1, 2, 3, 4] })) + (cp.diagram !== false && R.vesselPlotSVG(cp) ? `<div class="keep" style="margin:8pt 0">${R.vesselPlotSVG(cp).svg.replace('<svg ', '<svg style="width:100%;height:auto" ')}</div>` : '') + blocks(t.cellPlot);
      }
      spares(); closing(true);
      const idx = (job.photos || []).filter((p) => !['iccp_unit', 'mgps_unit'].includes(p.section) && urls[p.id] && (!R.photoSectionKey(job, p) || ON(R.photoSectionKey(job, p))));
      if (idx.length && ON('photoIndex')) {
        o += h1('Photograph Index', true);
        const fig = (p, n) => `<td><img src="${urls[p.id].url}"><figcaption><span>${n}.</span>&nbsp; ${esc(idxTitle(p))}</figcaption></td>`;
        let rows = '';
        for (let k = 0; k < idx.length; k += 2) rows += `<tr>${fig(idx[k], k + 1)}${idx[k + 1] ? fig(idx[k + 1], k + 2) : '<td></td>'}</tr>`;
        o += `<table class="idx">${rows}</table>`;
      }
    }
    const G = g.Brand.geom();
    return `<style>${CSS}</style><table class="page"><thead><tr><td style="height:${G.top - 8}mm">${g.Brand.headHtml()}</td></tr></thead><tfoot><tr><td style="height:${G.foot}mm">${g.Brand.footHtml()}</td></tr></tfoot><tbody><tr><td><div class="body">${R.nameText(o, job)}</div></td></tr></tbody></table>`;
  }

  g.PrintView = { html };
})(typeof window !== 'undefined' ? window : globalThis);
