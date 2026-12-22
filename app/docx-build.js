/* Builds the service report .docx (WordprocessingML) to match the house-style reports.
   buildDocx(job, images) -> Uint8Array
   images: { [photoId]: { bytes: Uint8Array, w: number, h: number } } (JPEG, pixels already upright) */
(function (g) {
  const C = { navy: '0B2A5B', blue: '3E8ED0', grey: '5F6B7A', fill: 'EEF3F9', rule: 'C9D4E2', text: '1E2633', red: 'C00000', green: 'E3F3E6', pink: 'FBE4E4' };
  const W = 9027; // text width in twips
  const EMU_PX = 9525;
  const RC = () => g.ReportCore;

  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // ---------- runs & paragraphs ----------
  function run(text, o = {}) {
    let rpr = '';
    if (o.b) rpr += '<w:b/><w:bCs/>';
    if (o.b === false) rpr += '<w:b w:val="false"/><w:bCs w:val="false"/>';
    if (o.i) rpr += '<w:i/><w:iCs/>';
    if (o.color) rpr += `<w:color w:val="${o.color}"/>`;
    if (o.sz) rpr += `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>`;
    return `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
  }
  /** Inline markup: **bold** -> bold navy; email addresses -> bold navy. */
  function richRuns(text, o = {}) {
    const parts = String(text).split(/(\*\*[^*]+\*\*|[\w.+-]+@[\w-]+\.[\w.]+)/g);
    return parts.filter((p) => p !== '').map((p) => {
      if (/^\*\*.*\*\*$/.test(p)) return run(p.slice(2, -2), { ...o, b: true, color: C.navy });
      if (/@/.test(p) && /^[\w.+-]+@/.test(p)) return run(p, { ...o, b: true, color: C.navy });
      return run(p, o);
    }).join('');
  }
  function para(inner, o = {}) {
    let ppr = '';
    if (o.style) ppr += `<w:pStyle w:val="${o.style}"/>`;
    if (o.keepNext === true) ppr += '<w:keepNext/>';
    if (o.keepNext === false) ppr += '<w:keepNext w:val="false"/>';
    if (o.pageBreakBefore) ppr += '<w:pageBreakBefore/>';
    if (o.numId) ppr += `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${o.numId}"/></w:numPr>`;
    if (o.border) ppr += o.border;
    if (o.after != null || o.before != null) ppr += `<w:spacing w:after="${o.after ?? 0}" w:before="${o.before ?? 0}"/>`;
    if (o.ind) ppr += o.ind;
    if (o.jc) ppr += `<w:jc w:val="${o.jc}"/>`;
    return `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${inner}</w:p>`;
  }
  const H1 = (t, pb) => para(run(t), { style: 'Heading1', keepNext: true, pageBreakBefore: !!pb });
  const h2 = (t) => para(run(t), { style: 'Heading2', keepNext: true });
  const body = (t, o = {}) => para(richRuns(t), { after: 140, before: o.before || 0, keepNext: o.keepNext });
  const bullet = (t) => para(richRuns(t), { style: 'ListParagraph', numId: 2, after: 80, before: 0 });
  const olNote = () => para(run('O.L. = reading above meter range.', { i: true, color: C.grey, sz: 17 }), { after: 140, before: 60 });
  const spacer = (after = 160) => para('', { after });
  const pageBreak = () => '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';

  /** Text convention: "- " bullet, "## " sub-heading, "Note: " callout, "1. " numbered step, other lines paragraphs. */
  /** o.list: every plain line becomes a bullet and "Note:" lines are plain text, not the shaded callout (Conclusion / Recommendations). */
  function blocks(text, keepLast, o = {}) {
    if (!text || !String(text).trim()) return '';
    const out = [];
    const lines = String(text).split(/\r?\n/).filter((l) => l.trim());
    let li = 0;
    for (const raw of lines) {
      const l = raw.trim();
      const isLast = ++li === lines.length;
      if (/^[-•*▪]\s+/.test(l)) out.push(bullet(l.replace(/^[-•*▪]\s+/, '')));
      else if (/^##\s*/.test(l)) out.push(h2(l.replace(/^##\s*/, '')));
      else if (/^note:/i.test(l)) out.push(o.list ? para(run('Note:  ', { b: true, color: C.navy }) + richRuns(l.replace(/^note:\s*/i, '')), { after: 140, before: 60 }) : note(l.replace(/^note:\s*/i, '')));
      else if (/^\d+[.)]\s+/.test(l)) {
        const m = /^(\d+)[.)]\s+(.*)$/.exec(l);
        out.push(para(run(m[1] + '.', { b: true, color: C.blue }) + run('\t') + richRuns(m[2]), { after: 80, ind: '<w:ind w:left="500" w:hanging="300"/>' }));
      } else out.push(o.list && !/^\*\S/.test(l) ? bullet(l) : body(l, { keepNext: keepLast && isLast ? true : undefined }));
    }
    return out.join('');
  }

  // ---------- tables ----------
  const B = (c = C.rule, sz = 4) => `<w:top w:val="single" w:color="${c}" w:sz="${sz}"/><w:left w:val="single" w:color="${c}" w:sz="${sz}"/><w:bottom w:val="single" w:color="${c}" w:sz="${sz}"/><w:right w:val="single" w:color="${c}" w:sz="${sz}"/>`;
  const TBL_BORDERS = '<w:tblBorders><w:top w:val="single" w:color="auto" w:sz="4"/><w:left w:val="single" w:color="auto" w:sz="4"/><w:bottom w:val="single" w:color="auto" w:sz="4"/><w:right w:val="single" w:color="auto" w:sz="4"/><w:insideH w:val="single" w:color="auto" w:sz="4"/><w:insideV w:val="single" w:color="auto" w:sz="4"/></w:tblBorders>';
  function tbl(widths, rows, o = {}) {
    return `<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="${W}"/>${o.noBorders ? '' : TBL_BORDERS}<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.join('')}</w:tbl>`;
  }
  function cell(w, content, o = {}) {
    const mar = o.mar || [70, 120, 70, 120];
    return `<w:tc><w:tcPr><w:tcW w:type="dxa" w:w="${w}"/>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ''}<w:tcBorders>${o.borders || B()}</w:tcBorders>${o.fill ? `<w:shd w:fill="${o.fill}" w:color="auto" w:val="clear"/>` : ''}<w:tcMar><w:top w:type="dxa" w:w="${mar[0]}"/><w:left w:type="dxa" w:w="${mar[1]}"/><w:bottom w:type="dxa" w:w="${mar[2]}"/><w:right w:type="dxa" w:w="${mar[3]}"/></w:tcMar><w:vAlign w:val="${o.valign || 'center'}"/></w:tcPr>${content}</w:tc>`;
  }
  const row = (cells, o = {}) => `<w:tr>${o.noTrPr ? '' : `<w:trPr><w:cantSplit/>${o.header ? '<w:tblHeader/>' : ''}</w:trPr>`}${cells.join('')}</w:tr>`;
  const cellPara = (text, ro, keep, jc) => para(run(text, ro), { keepNext: keep, after: 0, before: 0, jc });

  function split(widths) { return widths; }
  /** Navy title bar + light-blue header row + data rows. Kept together (keepNext on all but last row). */
  function dataTable(title, headers, rows, widths, o = {}) {
    const n = widths.length;
    const out = [];
    if (title) out.push(row([cell(W, cellPara(title, { b: true, color: 'FFFFFF', sz: 19 }, true), { span: n, fill: C.navy })], { noTrPr: !headers }));
    if (headers) out.push(row(headers.map((h, i) => cell(widths[i], cellPara(h, { b: true, color: C.navy, sz: 17 }, true, o.center && o.center.includes(i) ? 'center' : null), { fill: C.fill })), { header: true }));
    rows.forEach((r, ri) => {
      const last = ri === rows.length - 1;
      if (r.group) { // sub-group bar spanning the table
        out.push(row([cell(W, cellPara(r.group, { b: true, color: 'FFFFFF', sz: 19 }, true), { span: n, fill: C.navy })]));
        return;
      }
      const cells = (r.cells || r).map((v, i) => {
        const val = typeof v === 'object' && v !== null ? v : { t: v };
        const ro = { sz: 18 };
        if (i === 0 && o.firstBold) { ro.b = true; ro.color = val.color; }
        else if (o.boldCols && o.boldCols.includes(i)) ro.b = true; else if (i > 0) ro.b = false;
        if (val.color) ro.color = val.color;
        if (val.b) ro.b = true;
        return cell(widths[i], cellPara(val.t == null || val.t === '' ? NDASH() : val.t, ro, !last, o.center && o.center.includes(i) ? 'center' : null), { fill: val.fill || (i === 0 && o.firstFill ? C.fill : null) });
      });
      out.push(row(cells));
    });
    return tbl(widths, out) + spacer(200);
  }
  const NDASH = () => '–';
  const NO_B = '<w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/>';

  /** Key/value table (cover + unit tables): label column light fill, bold navy. */
  function kvTable(title, pairs, widths) {
    const rows = [];
    if (title) rows.push(row([cell(W, cellPara(title, { b: true, color: 'FFFFFF', sz: 19 }, true), { span: 2, fill: C.navy })], { noTrPr: true }));
    pairs.forEach(([k, v], i) => {
      const last = i === pairs.length - 1;
      rows.push(row([
        cell(widths[0], cellPara(k, { b: true, color: C.navy, sz: 18 }, title ? !last : true), { fill: C.fill }),
        cell(widths[1], cellPara(v || NDASH(), { sz: 18 }, title ? !last : true)),
      ]));
    });
    return tbl(widths, rows);
  }

  function note(text) {
    const borders = '<w:top w:val="none" w:color="FFFFFF" w:sz="0"/><w:left w:val="single" w:color="3E8ED0" w:sz="24"/><w:bottom w:val="none" w:color="FFFFFF" w:sz="0"/><w:right w:val="none" w:color="FFFFFF" w:sz="0"/>';
    const p = para(run('Note:  ', { b: true, color: C.navy, sz: 19 }) + richRuns(text, { sz: 19 }), { after: 0, before: 0 });
    return tbl([W], [`<w:tr>${cell(W, p, { borders, fill: C.fill, mar: [140, 240, 140, 120] })}</w:tr>`]) + spacer(200);
  }

  // ---------- images ----------
  function makeImages() {
    const media = [];
    let docPr = 1;
    return {
      media,
      /** frame=true: crop the photo to fill exactly maxW × maxH (every photo the same size and shape). */
      drawing(photoId, img, maxW, maxH, frame) {
        let { w, h } = img;
        const s = Math.min(maxW / w, maxH / h);
        let cx = Math.round(w * s * EMU_PX), cy = Math.round(h * s * EMU_PX), src = '<a:srcRect/>';
        if (frame) {
          const c = RC().cropTo(w, h, maxW / maxH), f = (x) => Math.round(x * 100000);
          cx = Math.round(maxW * EMU_PX); cy = Math.round(maxH * EMU_PX);
          if (c.l || c.t) src = `<a:srcRect l="${f(c.l)}" t="${f(c.t)}" r="${f(c.r)}" b="${f(c.b)}"/>`;
        }
        let m = media.find((x) => x.photoId === photoId);
        if (!m) { m = { photoId, rId: 'rIdImg' + (media.length + 1), name: `img${media.length + 1}.${img.ext || 'jpg'}`, bytes: img.bytes }; media.push(m); }
        const id = docPr++;
        return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent t="0" r="0" b="0" l="0"/><wp:docPr id="${id}" name="Picture ${id}" descr=""/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="${m.name}" descr=""/><pic:cNvPicPr><a:picLocks noChangeAspect="1" noChangeArrowheads="1"/></pic:cNvPicPr></pic:nvPicPr><pic:blipFill><a:blip r:embed="${m.rId}" cstate="none"/>${src}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr bwMode="auto"><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
      },
    };
  }

  function build(job0, images) {
    const R = RC();
    const job = R.holdPlates(R.applySysName(R.migrate(JSON.parse(JSON.stringify(job0)))));
    R.soleSystem(job);
    job.photos = (job.photos || []).filter((p) => R.afPhotoOn(job, p));
    const ON = (k) => R.sectionOn(job, k); // sections unticked on the Create report page are left out
    // Purpose, Findings and the System Descriptions each get pages of their own: new page before them and before whatever follows.
    const SOLO = /^(Purpose of Attendance|Findings on Arrival|ICCP: System Description|MGPS: System Description)$/;
    let brk = false;
    const h1 = (t2, pb, join) => { const solo = SOLO.test(t2); const b = !join && (!!pb || brk || solo); brk = solo; return H1(t2, b); };
    const SEC_ORDER = ((g.AppData && g.AppData.PHOTO_SECTIONS && g.AppData.PHOTO_SECTIONS[job.type]) || []).map((x) => x.key);
    job.photos = R.orderPhotos(job, job.photos || [], SEC_ORDER);
    const I = makeImages();
    const t = job.text || {};
    const tests = job.tests || {};
    const inc = R.effInclude(job); // MGPS drops out when no MGPS system description was given
    const UNIT_KIND = (sec) => (['iccp_unit', 'dock_bottom', 'replacement', 'cofferdams', 'undocking', 'testing'].includes(sec) ? 'iccpUnits' : ['mgps_unit', 'mgps_inspection', 'mgps_tests'].includes(sec) ? 'mgpsUnits' : null);
    const unitsOf = (sec) => { const k = UNIT_KIND(sec); return k ? (job[k] || []) : []; };
    const unitIdx = (p) => Math.min(p.unit || 0, Math.max(0, unitsOf(p.section).length - 1));
    // Unit numbers only appear in the System Description; elsewhere ICCP units are named by position (unit 1 = Aft, unit 2 = Forward).
    const unitName = (sec, i) => { if (UNIT_KIND(sec) === 'iccpUnits') return R.iccpLabel(job, i); const u = unitsOf(sec)[i] || {}; const loc = clean(((u.fields || []).find((f) => /location/i.test(f[0])) || [])[1]); return (u.title || 'Unit ' + (i + 1)) + (loc ? ' \u2013 ' + loc : ''); };
    const clean = (v) => String(v == null ? '' : v).trim();
    const photosIn = (sec) => (job.photos || []).filter((p) => p.section === sec && images[p.id]);
    const out = [];

    // Photo row: photo left (portrait ~195×260 px), caption right with bold navy title and blue left border.
    /** extra: notes shown inside the caption box under the photo's own caption (System Description). */
    function photoRow(p, extra) {
      const img = images[p.id];
      const pic = para(I.drawing(p.id, img, 195, 260, true), { after: 0, before: 0, jc: 'center' });
      const capParas = [para(run(p.title || '', { b: true, color: C.navy }), { after: 100, before: 0 })]
        .concat(String(p.caption || '').split(/\r?\n/).filter((s) => s.trim()).map((s) => para(richRuns(s.trim(), { sz: 19 }), { after: 100, before: 0 })))
        .concat(String(extra || '').split(/\r?\n/).filter((s) => s.trim()).map((s) => { const l = s.trim().replace(/^#+\s*/, '').replace(/^note:\s*/i, 'Note: ');
          return /^[-•*▪]\s+/.test(l) ? para(run('▪  ', { color: C.blue, sz: 19 }) + richRuns(l.replace(/^[-•*▪]\s+/, ''), { sz: 19 }), { after: 80, before: 0, ind: '<w:ind w:left="240" w:hanging="240"/>' }) : para(richRuns(l, { sz: 19 }), { after: 100, before: 0 }); }));
      const capBorders = `<w:top w:val="single" w:color="${C.rule}" w:sz="4"/><w:left w:val="single" w:color="${C.blue}" w:sz="18"/><w:bottom w:val="single" w:color="${C.rule}" w:sz="4"/><w:right w:val="single" w:color="${C.rule}" w:sz="4"/>`;
      return tbl([4000, 5027], [row([
        cell(4000, pic, { mar: [100, 120, 100, 120] }),
        cell(5027, capParas.join(''), { borders: capBorders, mar: [160, 200, 70, 120], valign: 'top' }),
      ])]) + spacer(200);
    }
    const noteAfter = (k) => (t[k + 'Note'] ? note(t[k + 'Note'].replace(/^note:\s*/i, '')) : '');
    // Per-unit text: unit 1 uses the plain key, unit n uses "key@n-1".
    const TX = (key, ui) => (ui ? t[`${key}@${ui}`] : t[key]) || '';
    const isMulti = (kind) => (job[kind] || []).length > 1;
    const uTitle = (kind, ui) => (kind === 'iccpUnits' ? R.iccpLabel(job, ui) : ((job[kind] || [])[ui] || {}).title || 'MGPS UNIT ' + (ui + 1));
    const noteU = (k, ui) => (TX(k + 'Note', ui) ? note(TX(k + 'Note', ui).replace(/^note:\s*/i, '')) : '');
    const hasUnitText = (key, kind) => (job[kind] && job[kind].length ? job[kind] : [{}]).some((_, ui) => String(TX(key, ui)).trim());
    /** Text + photos (+ Note) of one report section, split by unit when the job has several units. */
    const SPL = (key) => R.isSplit(job, key);
    const unitSection = (key, sec, kind) => {
      if (!isMulti(kind) || !SPL(key)) return blocks(TX(key, 0), photosIn(sec).length > 0) + photoRows(sec) + noteU(key, 0);
      return job[kind].map((u, ui) => {
        const ph = photosIn(sec).filter((p) => unitIdx(p) === ui);
        const c = blocks(TX(key, ui), ph.length > 0) + ph.map((p) => photoRow(p)).join('') + noteU(key, ui);
        return c ? h2(unitName(sec, ui)) + c : '';
      }).join('');
    };
    const sectionUsed = (key, sec, kind) => hasUnitText(key, kind) || photosIn(sec).length > 0;
    const photoRows = (sec) => {
      const list = photosIn(sec), units = unitsOf(sec);
      if (units.length < 2) return list.map((p) => photoRow(p)).join('');
      return units.map((u, ui) => { const mine = list.filter((p) => unitIdx(p) === ui); return mine.length ? h2(unitName(sec, ui)) + mine.map((p) => photoRow(p)).join('') : ''; }).join('');
    };
    const idxTitle = (p) => (unitsOf(p.section).length > 1 ? `${p.title || p.caption || ''} \u2013 ${UNIT_KIND(p.section) === 'iccpUnits' ? R.iccpPos(job, unitIdx(p)) : unitsOf(p.section)[unitIdx(p)].title || 'Unit ' + (unitIdx(p) + 1)}` : (p.title || p.caption || ''));

    /** Photograph Index: 2 columns, every photo the same portrait size, rows flow onto pages (a row never splits). */
    function photoIndex(list) {
      const capCell = (p, w, idx) => cell(w,
        para(I.drawing(p.id, images[p.id], 226, 301, true), { after: 80, before: 0, jc: 'center' }) +
        para(run(idx + '.  ', { b: true, color: C.blue, sz: 18 }) + run(idxTitle(p), { b: true, color: C.navy, sz: 18 }), { after: 0, before: 0, jc: 'center' }),
        { borders: NO_B, mar: [140, 120, 140, 120] });
      const rws = [];
      for (let k = 0; k < list.length; k += 2) {
        const a = list[k], b = list[k + 1];
        rws.push(row([capCell(a, 4513, k + 1), b ? capCell(b, 4514, k + 2) : cell(4514, para('', {}), { borders: NO_B })]));
      }
      return rws.length ? tbl([4513, 4514], rws, { noBorders: true }) : '';
    }

    function unitTables(units) {
      return (units || []).map((u) => kvTable(u.title, R.unitFields(u.fields), [3200, 5827]) + spacer(200)).join('');
    }

    // ---------- Cover ----------
    const cov = job.cover || {};
    const typeTitle = { DD: 'DRY DOCK ATTENDANCE', RCV: 'RECOMMISSIONING VISIT', INS: 'SERVICE ATTENDANCE' }[job.type] || 'SERVICE ATTENDANCE';
    const sysTitle = R.sysWords(inc.iccp, inc.mgps ? R.afSystems(job) : []).toUpperCase() || 'MGPS';
    const att = String(cov.attendanceType || '').trim();
    const subtitle = (job.subtitle || (job.type === 'INS' ? `SERVICE ATTENDANCE  ·  ${sysTitle} ${att && !/^service/i.test(att) ? att : 'INSPECTION'}` : `${typeTitle}  ·  ${sysTitle}`)).toUpperCase();
    out.push(para(run('SERVICE REPORT', { b: true, color: C.navy, sz: 48 }), { after: 0, before: 0 }));
    out.push(para(run(subtitle, { b: true, color: C.blue, sz: 20 }), { after: 120, border: `<w:pBdr><w:bottom w:val="single" w:color="${C.navy}" w:sz="12" w:space="6"/></w:pBdr>` }));
    out.push(spacer(160));
    const coverPairs = [
      ['Vessel', String((job.vessel || {}).name || '').toUpperCase()],
      ['Customer', cov.customer],
      ['Systems', R.coverSystems(job)],
      ['Engineer', cov.engineer],
      ['Date of visit', R.formatDateRange(job.dateStart, job.dateEnd)],
      ['Location', cov.location],
      ['Attendance type', cov.attendanceType],
      ['Your reference', cov.yourRef],
      [g.Brand.ref(), cov.caRef],
    ].filter(([, v]) => v && String(v).trim());
    out.push(kvTable(null, coverPairs, [2600, 6427]));
    out.push(spacer(240));
    if (job.vesselPhotoId && images[job.vesselPhotoId]) out.push(para(I.drawing(job.vesselPhotoId, images[job.vesselPhotoId], 602, 440), { after: 0, before: 0, jc: 'center' }));

    // ---------- Shared sections ----------
    /** One block per unit: unit table, that unit's equipment table directly underneath, then its control-unit photos / text. */
    const descUnits = (kind, key, sec, eqTable) => {
      const us = (job[kind] || []);
      const multi = us.length > 1, split = multi && SPL(key);
      const own = !multi || split; // this unit has its own notes (single unit, or one box per unit)
      us.forEach((u, ui) => {
        out.push(kvTable(R.descTitle(job, kind, ui), R.unitFields(u.fields), [3200, 5827]) + spacer(120));
        const eq = eqTable(u);
        if (eq) out.push(eq);
        const ph = photosIn(sec).filter((p) => !multi || unitIdx(p) === ui);
        const txt = own ? TX(key, ui) : '';
        // notes sit inside the unit's photo box, under the caption; with no photo they stay as paragraphs
        if (ph.length) out.push(ph.map((p, k) => photoRow(p, k === 0 ? txt : '')).join(''));
        else out.push(blocks(txt));
        if (own) out.push(noteU(key, ui));
      });
      return own;
    };
    const iccpDesc = (pb) => {
      if (!inc.iccp || !ON('iccpDesc')) return;
      out.push(h1('ICCP: System Description', pb));
      out.push(body((job.iccpUnits || []).length > 1 ? 'The ICCP systems comprise the following equipment:' : 'The ICCP system comprises the following equipment:', { keepNext: true }));
      const split = descUnits('iccpUnits', 'iccpDesc', 'iccp_unit', (u) => {
        const he = (u.hull || []).filter((r) => r[0]);
        return he.length ? dataTable('HULL EQUIPMENT', ['Anode / electrode no.', 'Equipment type', 'Size / material'], he.map((r) => r.map((c) => R.tidyUnits(c))), [3600, 2700, 2727]) : '';
      });
      const anc = (job.ancillary || []).filter((r) => r[1]);
      if (anc.length) out.push(dataTable('ANCILLARY EQUIPMENT', ['Qty', 'Ancillary equipment'], anc, [1400, 7627]));
      if (!split) { out.push(blocks(TX('iccpDesc', 0))); out.push(noteU('iccpDesc', 0)); }
    };
    /** MGPS and ICAF each get their own sections when the vessel has both. */
    const perSys = (fn) => R.eachSystem(job, fn, (name, run) => { const n = out.length; run(); if (name === 'ICAF') for (let i = n; i < out.length; i++) out[i] = R.toICAF(out[i]); });
    const mgpsDesc = (pb) => {
      if (!inc.mgps || !ON('mgpsDesc')) return;
      out.push(h1('MGPS: System Description', pb));
      out.push(body('The MGPS comprises the following equipment:', { keepNext: true }));
      const split = descUnits('mgpsUnits', 'mgpsDesc', 'mgps_unit', (u) => {
        const an = (u.anodes || []).filter((r) => r[0]);
        return an.length ? dataTable('MGPS ANODES', ['Anode no.', 'Equipment type'], an.map((r) => r.map((c) => R.tidyUnits(c))), [4513, 4514]) : '';
      });
      if (!split) { out.push(blocks(TX('mgpsDesc', 0))); out.push(noteU('mgpsDesc', 0)); }
    };
    const findings = () => {
      if (!ON('findings')) return;
      out.push(h1('Findings on Arrival', false, !!R.svSection(job, 'fault') && ON('svFault')));
      out.push(blocks(t.findings));
      for (const [on, kind, key, lab] of [[inc.iccp, 'iccpUnits', 'findingsIccp', 'ICCP'], [inc.mgps, 'mgpsUnits', 'findingsMgps', 'MGPS']]) {
        if (!on) continue;
        const one = () => { if (!isMulti(kind) || !SPL(key)) { if (TX(key, 0)) { out.push(h2(lab)); out.push(blocks(TX(key, 0))); } return; }
        job[kind].forEach((u, ui) => { if (String(TX(key, ui)).trim()) { out.push(h2(uTitle(kind, ui))); out.push(blocks(TX(key, ui))); } }); };
        if (kind === 'mgpsUnits') perSys(one); else one();
      }
      if (t.findingsOther) out.push(blocks(t.findingsOther));
    };
    const nzs = (v) => String(v == null ? '' : v).trim() !== '';
    const mgList = () => ((job.mgpsUnits && job.mgpsUnits.length) ? job.mgpsUnits : [{}]);
    const lead = (t2) => para(run(t2, { b: true, color: C.navy }), { after: 60, before: 60, keepNext: true });
    /** MGPS Inspection: per unit the four inspection items (Tests page), the comments box and – on dry-dock reports – the photos. */
    const mgpsInspection = (withPhotos) => {
      if (!inc.mgps || !ON('mgpsInspection')) return;
      const mus = mgList(), multi = mus.length > 1, split = multi && SPL('mgpsInspection');
      const units = mus.map((uu, ui) => {
        const insp = (((tests.mgps || [])[ui] || {}).insp) || {};
        const items = R.MGPS_INSP.filter(([k]) => nzs(insp[k])).map(([k, lab]) => [lab, insp[k]]);
        const txt = split ? TX('mgpsInspection', ui) : '';
        const ph = withPhotos ? photosIn('mgps_inspection').filter((p) => !multi || unitIdx(p) === ui) : [];
        return { uu, ui, items, txt, ph };
      });
      const combined = !split ? TX('mgpsInspection', 0) : '';
      if (!units.some((x) => x.items.length || nzs(x.txt) || x.ph.length) && !nzs(combined)) return;
      out.push(h1('MGPS Inspection'));
      units.forEach(({ uu, ui, items, txt, ph }) => {
        if (!items.length && !nzs(txt) && !ph.length) return;
        if (multi) out.push(h2(uu.title || 'MGPS UNIT ' + (ui + 1)));
        items.forEach(([lab, v]) => { out.push(multi ? lead(lab) : h2(lab)); out.push(blocks(v)); });
        if (nzs(txt)) out.push(blocks(txt, ph.length > 0));
        out.push(ph.map((p) => photoRow(p)).join(''));
        if (split) out.push(noteU('mgpsInspection', ui));
      });
      if (nzs(combined)) out.push(blocks(combined));
      if (!split) out.push(noteU('mgpsInspection', 0));
    };
    /** MGPS Output Tests: output voltage and current output per unit (+ dry-dock photos). */
    const mgpsTesting = (withPhotos) => {
      if (!inc.mgps || !ON('mgpsTesting')) return;
      const mus = mgList(), multi = mus.length > 1, split = SPL('mgpsTesting');
      const list = mus.map((uu, ui) => ({ uu, ui, m: ((tests.mgps || [])[ui]) || {}, ph: withPhotos ? photosIn('mgps_tests').filter((p) => !multi || unitIdx(p) === ui) : [] }))
        .filter(({ m, ui, ph }) => ph.length || nzs(split ? TX('mgpsTesting', ui) : (ui === 0 ? TX('mgpsTesting', 0) : '')) || nzs(m.voltage) || (m.anodes || []).some((r) => [r.set, r.disp, r.meas].some(nzs)));
      if (!list.length) return;
      out.push(h1('MGPS Output Tests'));
      list.forEach(({ uu, ui, m, ph }) => {
        if (multi) out.push(h2(uu.title || 'MGPS UNIT ' + (ui + 1)));
        const sub = (x) => out.push(multi ? lead(x) : h2(x));
        if (nzs(m.voltage)) {
          sub('Output voltage test');
          out.push(body(`The anodes were tested in turn to check the output voltage from the control panel. A voltage of ${R.withUnit(m.voltage, 'V')} was recorded from each anode cable to ground.`));
        }
        const rows = (m.anodes || []).filter((r) => r.n && [r.set, r.disp, r.meas].some(nzs));
        if (rows.length) {
          sub('Current output');
          out.push(body('Each anode terminal within the control panel was tested in turn to check that the current displayed on the panel matches the actual current output.', { keepNext: true }));
          const off = (r) => { const d = R.parseReading(r.disp).num, x = R.parseReading(r.meas).num; return d != null && x != null && Math.abs(d - x) > 0.5; };
          out.push(dataTable(null, ['Anode', 'Setting', 'Displayed', 'Measured'], rows.map((r) => [r.n, R.withUnit(r.set, 'A'), R.withUnit(r.disp, 'A'), { t: R.withUnit(r.meas, 'A'), color: off(r) ? C.red : null }]), [2256, 2257, 2257, 2257]));
          const bad = rows.filter(off);
          const both = rows.filter((r) => R.parseReading(r.disp).num != null && R.parseReading(r.meas).num != null);
          if (bad.length) out.push(body(`The displayed current did not match the measured current (\u00b1 0.5 A) at ${bad.map((r) => r.n).join(', ')}.`));
          else if (both.length) out.push(body('All anodes\u2019 displayed current output matched the measured current output (\u00b1 0.5 A).'));
        }
        if (split) out.push(blocks(TX('mgpsTesting', ui), ph.length > 0));
        out.push(ph.map((p) => photoRow(p)).join(''));
      });
      if (!split) out.push(blocks(TX('mgpsTesting', 0)));
    };
    /** Service and fault-finding sections (off unless ticked). */
    const svc = (k, title, key, pb) => {
      const s = R.svSection(job, k); if (!s || (key && !ON(key))) return;
      if (title) out.push(h1(title, pb));
      s.forEach((x) => out.push(x.head ? dataTable(x.title, x.head, x.rows.map((r) => r.map((c) => (c && c.t != null ? { t: c.t, b: true, color: c.bad ? C.red : null } : c))), x.w) : blocks(x.text)));
    };
    const spares = () => {
      svc('work', 'Work Carried Out', 'svWork'); sparesTable(); svc('need', 'Parts Required', 'svNeed');
    };
    const sparesTable = () => {
      const sp = (job.spares || []).filter((r) => r[1]);
      if (!sp.length || !ON('spares')) return;
      out.push(h1('Spares Used'));
      if (R.svOn(job, 'work') && sp.some((r) => nzs(r[2]))) out.push(dataTable('SPARES USED', ['Qty', 'Description', 'Where from'], sp.map((r) => [r[0], r[1], r[2] || '\u2013']), [1100, 4927, 3000]));
      else out.push(dataTable('SPARES USED', ['Qty', 'Description'], sp.map((r) => r.slice(0, 2)), [1400, 7627]));
    };
    const closing = (pbConclusion) => {
      if (ON('conclusion')) { out.push(h1('Conclusion', pbConclusion)); svc('status'); out.push(blocks(t.conclusion, false, { list: true })); }
      if (ON('recommendations')) { out.push(h1('Recommendations', pbConclusion && !ON('conclusion'))); out.push(blocks(t.recommendations, false, { list: true })); }
      if (g.Brand.get().contact.trim()) out.push(body(`Please contact ${g.Brand.get().contact.trim()} for any further spares or service.`, { before: 120 }));
    };
    const resColour = (label, type, v) => {
      const bad = (R.isEarthRow(label) || /n\/a/i.test(type || '')) ? R.earthProblem(v) : R.insulationProblem(v);
      return { t: R.resistanceText(v), color: bad ? C.red : null };
    };

    if (job.type === 'DD') {
      if (ON('purpose')) { out.push(h1('Purpose of Attendance', true)); out.push(blocks(t.purpose)); }
      findings();
      iccpDesc(true);
      if (inc.iccp) {
        if (ON('dockBottom') && sectionUsed('dockBottom', 'dock_bottom', 'iccpUnits')) { out.push(h1('Dock Bottom Inspection')); out.push(unitSection('dockBottom', 'dock_bottom', 'iccpUnits')); }
        if (ON('replacement') && sectionUsed('replacement', 'replacement', 'iccpUnits')) { out.push(h1('Hull Equipment Replacement', true)); out.push(unitSection('replacement', 'replacement', 'iccpUnits')); }
        if (ON('cofferdams') && sectionUsed('cofferdams', 'cofferdams', 'iccpUnits')) { out.push(h1(job.cofferdamTitle || 'Cofferdams')); out.push(unitSection('cofferdams', 'cofferdams', 'iccpUnits')); }
        const iccpList = (job.iccpUnits && job.iccpUnits.length) ? job.iccpUnits : [{}];
        const undByUnit = iccpList.map((uu, ui) => ({ uu, ui, groups: ((ui ? ((tests.more || [])[ui - 1] || {}) : tests).undocking || []).filter((g2) => (g2.rows || []).length) }));
        if (ON('undocking') && (undByUnit.some((x) => x.groups.length) || sectionUsed('undocking', 'undocking', 'iccpUnits'))) {
          out.push(h1('ICCP: Undocking Tests'));
          out.push(body('Electrical undocking tests were carried out on all hull equipment. Results are shown below.'));
          undByUnit.forEach(({ uu, ui, groups }) => {
            const multi = iccpList.length > 1;
            const ph = multi ? photosIn('undocking').filter((p) => unitIdx(p) === ui) : photosIn('undocking');
            const ut = SPL('undocking') ? TX('undocking', ui) : '';
            if (!groups.length && !String(ut).trim() && !ph.length) return;
            if (multi) out.push(h2(R.iccpLabel(job, ui)));
            groups.forEach((grp, gi) => {
              const tb = dataTable(grp.group || 'RESULTS', ['Anode / electrode no.', 'Equipment type', 'Resistance'],
                grp.rows.map((r) => [r.no, { t: r.type || 'N/A' }, resColour(r.no, r.type, r.value)]), [4000, 2700, 2327]);
              out.push(gi === groups.length - 1 ? tb.replace(/<w:p><w:pPr><w:spacing w:after="200" w:before="0"\/><\/w:pPr><\/w:p>$/, '') : tb);
            });
            if (groups.length) out.push(olNote());
            out.push(blocks(ut, ph.length > 0));
            out.push(ph.map((p) => photoRow(p)).join(''));
          });
          if (!SPL('undocking')) out.push(blocks(TX('undocking', 0)));
        }
      }
      perSys(() => mgpsDesc(true));
      perSys(() => { mgpsInspection(true); mgpsTesting(true); });
      spares();
      closing(false);
      const add = photosIn('additional');
      if (add.length && ON('additional')) { out.push(h1('Additional Pictures', true)); add.forEach((p) => out.push(photoRow(p))); }
    } else {
      // RCV / Inspection
      if (ON('purpose')) { out.push(h1('Purpose of Attendance', true)); out.push(blocks(t.purpose)); }
      iccpDesc(false);
      perSys(() => mgpsDesc(true));
      svc('fault', 'Reported Fault', 'svFault', true);
      findings();
      svc('tests', 'Fault Finding', 'svTests');
      if (inc.iccp) {
        const nz = (v) => String(v == null ? '' : v).trim() !== '';
        const iccpList = (job.iccpUnits && job.iccpUnits.length) ? job.iccpUnits : [{}];
        const TKEYS = ['testing', 'autoMode', 'manualMode', 'loadShare', 'alarm', 'cofferdams'];
        const has = (x) => x && [...(x.mains || []).map((r) => r.v), ...(x.backEmf || []).flatMap((r) => [r.emf, r.res]), ...(x.refCells || []).flatMap((r) => [r.pot, r.res]), ...(x.earth || []).map((r) => r.v), ...(x.checklist || []).map((c) => c.a), ...Object.values(x.auto || {}).flat(), ...(x.manual || []).flatMap((r) => [r.v, r.a, ...(r.refs || [])]), ...(x.loadShare || []).map((r) => r.a), ...(x.auto2On ? Object.values(x.auto2 || {}).flat() : []), ...['auto', 'load', 'alarm'].map((k) => R.naLine(x, k))].some(nz);
        const cand = iccpList.map((uu, ui) => ({ uu, ui, tt: (ui ? (tests.more || [])[ui - 1] : tests) || {} }));
        let shown = cand.filter(({ ui, tt }) => has(tt) || TKEYS.some((k) => R.isSplit(job, k) && nz(TX(k, ui))));
        if (!shown.length && TKEYS.some((k) => nz(TX(k, 0)))) shown = [cand[0]];
        shown = shown.filter(({ ui }) => ON('iccpTesting@' + ui));
        shown.forEach(({ uu, ui, tt }, si) => {
          const last = si === shown.length - 1;
          const TU = (k) => (R.isSplit(job, k) ? TX(k, ui) : (last ? TX(k, 0) : ''));
          const sfx = iccpList.length > 1 ? ' \u2013 ' + R.iccpPos(job, ui) : '';
          let started = false;
          const head = (cont) => {
            if (!started) { out.push(h1('ICCP System Testing' + sfx, si > 0)); started = true; }
            else if (cont) out.push(h1('ICCP System Testing' + sfx + ' (continued)', true));
          };
          // --- unit switched off ---
          const clOn = (tt.checklist || []).some((c) => nz(c.a));
          const mainsOn = (tt.mains || []).some((r) => nz(r.v));
          const emfOn = (tt.backEmf || []).some((r) => nz(r.emf) || nz(r.res));
          const refOn = (tt.refCells || []).some((r) => nz(r.pot) || nz(r.res));
          const earthOn = (tt.earth || []).some((r) => nz(r.v));
          if (clOn || mainsOn || emfOn || refOn || earthOn || nz(TU('testing'))) head(false);
          if (clOn) out.push(dataTable('SYSTEM CHECKLIST', ['Check', 'Result'], tt.checklist.map((c, i) => [(R.CHECKLIST[i] || {}).q || c.q, c.a]), [5800, 3227]));
          if (mainsOn || emfOn || refOn) out.push(h2('Unit switched off with cables disconnected'));
          if (mainsOn) { // compact: three readings across each row
            const mr = tt.mains.filter((r) => nz(r.v)), per = Math.min(3, mr.length), rows3 = [];
            for (let k = 0; k < mr.length; k += per) rows3.push(Array.from({ length: per }, (_, c) => mr[k + c]).flatMap((r) => (r ? [r.m, R.withUnit(r.v, 'V')] : ['', ''])));
            const cwm = Array.from({ length: per * 2 }, (_, c) => (c % 2 ? 1100 : 1909));
            const tot = cwm.reduce((a, b) => a + b, 0); cwm[cwm.length - 1] += W - tot;
            out.push(dataTable('MAINS INPUT VOLTAGE', Array.from({ length: per }, () => ['Measurement', 'Voltage']).flat(), rows3, cwm));
          }
          if (emfOn) out.push(dataTable('ANODE BACK EMF', ['Anode', 'Back EMF', 'Resistance'], tt.backEmf.map((r) => [r.n, R.withUnit(r.emf, 'mV'), resColour('anode', 'x', r.res)]), [3009, 3009, 3009]));
          if (refOn) out.push(dataTable('MEASURED REFERENCE CELL POTENTIAL' + (tt.refCells.length > 1 ? 'S' : ''), ['Reference cell', 'Potential', 'Resistance'], tt.refCells.map((r) => [r.n, R.withUnit(r.pot, 'mV'), resColour('ref', 'x', r.res)]), [3009, 3009, 3009]).replace(/<w:p><w:pPr><w:spacing w:after="200" w:before="0"\/><\/w:pPr><\/w:p>$/, ''));
          if (emfOn || refOn) out.push(olNote());
          if (earthOn) out.push(dataTable('EARTH CONTINUITY', ['Earth check', 'Result'], tt.earth.filter((r) => nz(r.v)).map((r) => [r.m, { t: R.withUnit(r.v, 'Ω'), color: R.earthProblem(r.v) ? C.red : null }]), [5800, 3227]));
          out.push(blocks(TU('testing')));
          // --- running tests ---
          const nRef = Math.max(1, +tt.refCount || 2);
          const refHdr = Array.from({ length: nRef }, (_, i) => `Ref. cell ${i + 1}`);
          const cw = (n) => { const w = Math.floor(W / n); return Array.from({ length: n }, (_, i) => (i === n - 1 ? W - w * (n - 1) : w)); };
          const autoS = R.autoSets(tt), autoOn = autoS.length > 0, NA = (k, on) => (on ? '' : R.naLine(tt, k)); // "not applicable" only where there are no results
          const manRows = (tt.manual || []).filter((r) => [r.v, r.a, ...(r.refs || [])].some(nz));
          const manNA = !manRows.length && R.manualNA(tt);
          const loadRows = (tt.loadShare || []).filter((r) => nz(r.a));
          const runOn = autoOn || manRows.length || manNA || loadRows.length || ['autoMode', 'manualMode', 'loadShare', 'alarm', 'cofferdams'].some((k) => nz(TU(k)));
          if (runOn) head(true);
          if (autoOn || NA('auto', autoOn) || nz(TU('autoMode'))) {
            out.push(h2('Automatic mode tests'));
            if (NA('auto', autoOn)) out.push(body(NA('auto', autoOn)));
            if (autoOn) {
              out.push(body('The cables were reconnected, the panel switched on and placed into automatic mode, and the following display results were recorded:', { keepNext: true }));
              autoS.forEach(({ au, cap }) => { if (nz(cap)) out.push(body('**' + cap.trim() + ':**', { keepNext: true })); out.push(dataTable(null, ['Output', 'Current', 'Voltage', ...refHdr], [[R.withUnit(au.output, '%'), R.withUnit(au.current, 'A'), R.withUnit(au.voltage, 'V'), ...Array.from({ length: nRef }, (_, i) => R.withUnit((au.refs || [])[i], 'mV'))]], cw(3 + nRef))); });
            }
            out.push(blocks(TU('autoMode')));
          }
          if (manRows.length || manNA || nz(TU('manualMode'))) {
            out.push(h2('Manual mode tests'));
            if (manNA) out.push(body(manNA));
            if (manRows.length) {
              out.push(body('The system was then switched into manual mode to further test its functionality.', { keepNext: true }));
              out.push(dataTable(null, ['System %', 'Voltage', 'Current', ...refHdr], manRows.map((r) => [String(r.pct), R.withUnit(r.v, 'V'), R.withUnit(r.a, 'A'), ...Array.from({ length: nRef }, (_, i) => R.withUnit((r.refs || [])[i], 'mV'))]), cw(3 + nRef)));
              const gid = 'chart-manual-' + ui;
              if (tt.manualGraph && images[gid]) out.push(para(I.drawing(gid, images[gid], 500, 300), { jc: 'center', before: 100, after: 120, keepNext: !!nz(TU('manualMode')) }));
            }
            out.push(blocks(TU('manualMode')));
          }
          if (loadRows.length || NA('load', loadRows.length) || nz(TU('loadShare'))) {
            out.push(h2(`Load share test at ${R.loadPct(tt)} %`));
            if (NA('load', loadRows.length)) out.push(body(NA('load', loadRows.length)));
            if (loadRows.length) {
              out.push(body(`With the system operating at ${R.loadPct(tt)} %, the following loads were recorded at each anode:`, { keepNext: true }));
              out.push(dataTable(null, ['Anode', 'Load'], loadRows.map((r) => [r.n, R.withUnit(r.a, 'A')]), [4513, 4514]));
            }
            out.push(blocks(TU('loadShare')));
          }
          if (nz(TU('alarm')) || R.naLine(tt, 'alarm')) { out.push(h2('System alarm')); out.push(nz(TU('alarm')) ? blocks(TU('alarm')) : body(R.naLine(tt, 'alarm'))); }
          if (nz(TU('cofferdams'))) { out.push(h2(job.cofferdamTitle || 'Cofferdams')); out.push(blocks(TU('cofferdams'))); }
        });
      }
      perSys(() => { mgpsInspection(false); mgpsTesting(false); });
      const cp = tests.cellPlot;
      if (inc.iccp && ON('cellPlot') && cp && (cp.rows || []).some((r) => r.pOff || r.pOn || r.sOff || r.sOn)) {
        const el = cp.electrode || 'Zinc';
        const L = R.CELL_LEVELS[el] || R.CELL_LEVELS.Zinc;
        out.push(h1('Cell Plot: System OFF / ON', true));
        out.push(body(`The following readings were taken using a ${el.toLowerCase()} half-cell. This test maps the effectiveness of the system at various points on the vessel. Recommended levels are shown below for reference:`, { keepNext: true }));
        out.push(dataTable('RECOMMENDED LEVELS', ['Electrode type', 'Ideal protection', 'Under protection', 'Over protection'],
          [[{ t: el, b: true }, { t: R.withUnit(L.ideal, 'mV'), fill: C.green }, { t: R.withUnit(L.under, 'mV'), fill: C.pink }, { t: R.withUnit(L.over, 'mV'), fill: C.pink }]],
          [2256, 2257, 2257, 2257], { center: [1, 2, 3] }));
        if (cp.table !== false) out.push(dataTable(`CELL PLOT RESULTS (${el.toUpperCase()} HALF-CELL)`, ['Position', 'Port OFF', 'Port ON', 'Stbd OFF', 'Stbd ON'],
          cp.rows.map((r) => [{ t: r.pos, b: true }, ...['pOff', 'pOn', 'sOff', 'sOn'].map((k) => ({ t: R.withUnit(r[k], 'mV'), b: k.endsWith('On') }))]),
          [2256, 1692, 1693, 1693, 1693], { center: [1, 2, 3, 4] }));
        if (cp.diagram !== false && images['chart-cellplot']) out.push(para(I.drawing('chart-cellplot', images['chart-cellplot'], 602, 520), { jc: 'center', before: 120, after: 160, keepNext: false }));
        out.push(blocks(t.cellPlot));
      }
      spares();
      closing(true);
      const idx = (job.photos || []).filter((p) => !['iccp_unit', 'mgps_unit', 'vessel', 'signoff'].includes(p.section) && images[p.id] && (!R.photoSectionKey(job, p) || ON(R.photoSectionKey(job, p))));
      if (idx.length && ON('photoIndex')) { out.push(h1('Photograph Index', true)); out.push(photoIndex(idx)); }
    }

    // ---------- package ----------
    const T = g.REPORT_TEMPLATE, BR = g.Brand.docx();
    const sect = '<w:sectPr><w:headerReference w:type="default" r:id="rId6"/><w:headerReference w:type="first" r:id="rId7"/><w:footerReference w:type="default" r:id="rId8"/><w:footerReference w:type="first" r:id="rId9"/><w:pgSz w:w="11907" w:h="16840" w:orient="portrait"/>' + BR.pgMar + '<w:pgNumType/><w:titlePg/><w:docGrid w:linePitch="360"/></w:sectPr>';
    // Word needs a paragraph after a final table; keep it 1 pt high so a full last page can't spill onto a blank one
    const endPara = '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>';
    const documentXml = T.docRoot + '<w:body>' + R.nameText(out.join(''), job) + (/<\/w:tbl>\s*$/.test(out.join('')) ? endPara : '') + sect + '</w:body></w:document>';
    const relBase = [
      ['rId1', 'styles', 'styles.xml'], ['rId2', 'numbering', 'numbering.xml'], ['rId3', 'footnotes', 'footnotes.xml'], ['rId4', 'endnotes', 'endnotes.xml'],
      ['rId5', 'settings', 'settings.xml'], ['rId6', 'header', 'header1.xml'], ['rId7', 'header', 'header2.xml'], ['rId8', 'footer', 'footer1.xml'],
      ['rId9', 'footer', 'footer2.xml'], ['rId10', 'theme', 'theme/theme1.xml'], ['rId24', 'fontTable', 'fontTable.xml'],
    ];
    const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      relBase.map(([id, ty, tg]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${ty}" Target="${tg}"/>`).join('') +
      I.media.map((m) => `<Relationship Id="${m.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.name}"/>`).join('') +
      '</Relationships>';
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const title = R.nameText(`Service Report – ${(job.vessel || {}).name || ''} – ${typeTitle.replace(' ATTENDANCE', '').replace(' VISIT', '')}`, job);
    const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>${esc(cov.engineer || '')}</dc:creator><cp:lastModifiedBy>${esc(cov.engineer || '')}</cp:lastModifiedBy><cp:revision>1</cp:revision><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
    const b64 = (s) => (typeof atob === 'function' ? Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) : new Uint8Array(Buffer.from(s, 'base64')));
    const files = [];
    const order = ['[Content_Types].xml', '_rels/.rels'];
    for (const k of order) files.push({ name: k, data: b64(T.parts[k]) });
    files.push({ name: 'docProps/core.xml', data: core });
    for (const [k, v] of Object.entries(T.parts)) if (!order.includes(k)) files.push({ name: k, data: b64(v) });
    files.push(...BR.files);
    files.push({ name: 'word/document.xml', data: documentXml });
    files.push({ name: 'word/_rels/document.xml.rels', data: rels });
    for (const m of I.media) files.push({ name: 'word/media/' + m.name, data: m.bytes });
    return g.MiniZip.makeZip(files);
  }

  /** e.g. "GOOD_LUCK_ICCP_MGPS_SV- Service report Dec 26": vessel, systems, attendance code (DD / RCV / PDI / DVC / SV), month and year. */
  function attendanceCode(job) {
    const a = String((job.cover || {}).attendanceType || '').toLowerCase();
    if (/diver/.test(a)) return 'DVC';
    if (/pre.?dock/.test(a)) return 'PDI';
    if (/commission/.test(a)) return 'RCV';
    if (/dry.?dock|installation/.test(a)) return 'DD';
    if (a) return 'SV';
    return { DD: 'DD', RCV: 'RCV' }[job.type] || 'SV';
  }
  function fileName(job) {
    const R = RC();
    const v = ((job.vessel || {}).name || 'VESSEL').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim().replace(/[\s-]+/g, '_');
    const inc = R.effInclude(job);
    const sys = [inc.iccp && 'ICCP', ...(inc.mgps ? R.afSystems(job) : [])].filter(Boolean).join('_');
    const d = R.parseISO(job.dateStart);
    const when = d ? `${R.MONTHS[d.getUTCMonth()].slice(0, 3)} ${String(d.getUTCFullYear()).slice(2)}` : '';
    return `${[v, sys, attendanceCode(job)].filter(Boolean).join('_')}- Service report ${when}`.trim();
  }

  g.DocxReport = { build, fileName, attendanceCode, COLOURS: C };
})(typeof window !== 'undefined' ? window : globalThis);
