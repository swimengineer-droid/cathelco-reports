/* The company on the reports: logo, footer, wording. Set in Settings, kept on this phone, and used by the
   Word report, the PDF and the preview. With nothing set, reports carry only a page number. */
(function (g) {
  const DEF = { company: '', logo: '', logoW: 44, logoR: 0.32, pos: 'left', text: '', img: '', imgW: 52, imgR: 0.25, refLabel: 'Job reference', contact: '', maker: '' };
  const KEY = 'cr-company';
  let mem = null;
  const IMG = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
  const num = (v, lo, hi, d) => { const n = parseFloat(v); return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  /** Only known fields, of the right kind and size. */
  function clean(o) {
    const x = o || {}, s = (k, n) => (typeof x[k] === 'string' ? x[k].slice(0, n) : DEF[k]);
    return { company: s('company', 120), text: s('text', 1200), refLabel: s('refLabel', 40).trim() || DEF.refLabel, contact: s('contact', 200), maker: s('maker', 60),
      pos: ['left', 'centre', 'right'].includes(x.pos) ? x.pos : 'left', logo: IMG.test(x.logo || '') ? x.logo : '', img: IMG.test(x.img || '') ? x.img : '',
      logoW: num(x.logoW, 15, 120, 44), logoR: num(x.logoR, 0.02, 3, 0.32), imgW: num(x.imgW, 10, 160, 52), imgR: num(x.imgR, 0.02, 3, 0.25) };
  }
  // Saved as { use, own }: use is 'none', 'own' or a built-in one; your own set-up is kept whichever is in use.
  const PRE = g.BRAND_PRESETS || {}, LS = typeof localStorage !== 'undefined' ? localStorage : null;
  function state() {
    if (mem) return mem;
    let o = null; try { o = JSON.parse((LS && LS.getItem(KEY)) || 'null'); } catch (e) { /* none yet */ }
    if (!o) mem = { use: 'none', own: clean({}) };
    else if (!o.own) mem = { use: 'own', own: clean(o) }; // saved by version 4.0
    else mem = { use: PRE[o.use] || o.use === 'own' ? o.use : 'none', own: clean(o.own) };
    return mem;
  }
  const keep = () => { cur = null; if (LS) LS.setItem(KEY, JSON.stringify(state())); };
  let cur = null;
  const get = () => cur || (cur = state().use === 'own' ? state().own : clean(PRE[state().use] || {}));
  const using = () => state().use;
  const chosen = () => !!(LS && LS.getItem(KEY));
  function use(id) { state().use = PRE[id] || id === 'own' ? id : 'none'; keep(); }
  /** Change your own set-up and use it. */
  function set(o) { const st = state(); st.own = clean({ ...st.own, ...o }); st.use = 'own'; keep(); return st.own; }
  const isSet = () => { const b = get(); return !!(b.logo || b.company.trim() || b.text.trim() || b.img); };

  // ---------- layout, in mm, shared by Word, PDF and preview ----------
  const TOP = 10.3, FOOT = 7, SIDE = 5.4;
  const lines = (b) => b.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  function geom() {
    const b = get(), L = lines(b);
    // a tall logo is held to 32 mm so it can't take over the page
    const logoH0 = b.logo ? b.logoW * b.logoR : 0, k = logoH0 > 32 ? 32 / logoH0 : 1, logoH = logoH0 ? logoH0 * k : b.company.trim() ? 7 : 0;
    const imgH0 = b.img ? b.imgW * b.imgR : 0, ki = imgH0 > 25 ? 25 / imgH0 : 1, imgH = imgH0 * ki;
    const textH = L.reduce((a, l, i) => a + (i < 2 ? 4 : 3.6), 0);
    const foot = Math.max(8, textH + (imgH ? imgH + 1 : 0) + 1);
    const top = logoH ? Math.max(20, TOP + logoH + 5) : 20;
    return { top, foot, bottom: FOOT + foot, body: 297 - top - FOOT - foot, logoW: b.logoW * k, logoH, imgW: b.imgW * ki, imgH };
  }

  // ---------- footer wording: **bold**, web addresses, | dividers ----------
  function tokens(l) {
    return l.split(/(\*\*[^*]+\*\*|https?:\/\/[^\s|]+|www\.[^\s|]+|\|)/).filter(Boolean).map((t) => (/^\*\*/.test(t) ? { t: t.slice(2, -2), b: true }
      : /^(https?:|www\.)/.test(t) ? { t, link: /^www/.test(t) ? 'https://' + t : t } : t === '|' ? { t, sep: true } : { t }));
  }
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // ---------- PDF and preview ----------
  function headHtml() {
    const b = get(), G = geom(), al = { left: 'left', centre: 'center', right: 'right' }[b.pos];
    const inner = b.logo ? `<img src="${b.logo}" alt="${esc(b.company || 'Logo')}" style="width:${G.logoW}mm;height:${G.logoH}mm;display:inline-block;vertical-align:top">` : b.company.trim() ? `<b style="font:bold 16pt Arial;color:#0B2A5B">${esc(b.company)}</b>` : '';
    return `<div style="text-align:${al};padding:0 ${b.logo ? SIDE : 25.4}mm;line-height:1">${inner}</div>`;
  }
  function footHtml() {
    const b = get(), G = geom();
    return `<div style="text-align:center;font-family:Calibri,Carlito,Arial,sans-serif;color:#002060">${lines(b).map((l, i) => `<div style="font-size:${i < 2 ? 9 : 8}pt;line-height:${i < 2 ? 4 : 3.6}mm;height:${i < 2 ? 4 : 3.6}mm;white-space:nowrap">${tokens(l).map((t) => (t.b ? `<b>${esc(t.t)}</b>` : t.link ? `<span style="color:#0563C1;text-decoration:underline">${esc(t.t)}</span>` : t.sep ? '<span style="color:#8496B0">|</span>' : esc(t.t))).join('')}</div>`).join('')}${b.img ? `<img src="${b.img}" alt="" style="width:${G.imgW}mm;height:${G.imgH}mm;margin-top:1mm;display:inline-block;vertical-align:bottom">` : ''}</div>`;
  }

  // ---------- Word ----------
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const EMU = (mm) => Math.round(mm * 36000), TW = (mm) => Math.round(mm * 56.693);
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const pic = (rid, w, h, name) => `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${EMU(w)}" cy="${EMU(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
  const run = (t, o = {}) => `<w:r><w:rPr>${o.font || '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>'}${o.b ? '<w:b/>' : ''}<w:color w:val="${o.c || '002060'}"/><w:sz w:val="${o.sz || 18}"/><w:szCs w:val="${o.sz || 18}"/>${o.u ? '<w:u w:val="single"/>' : ''}</w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
  const relsXml = (xs) => `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${xs.map((x) => `<Relationship Id="${x.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${x.type}" Target="${esc(x.to)}"${x.type === 'hyperlink' ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
  const bytes = (d) => { const s = d.split(',')[1]; return typeof atob === 'function' ? Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) : new Uint8Array(Buffer.from(s, 'base64')); };
  const ext = (d) => (/^data:image\/png/.test(d) ? 'png' : 'jpg');
  /** The header and footer parts of the .docx, as [{ name, data }], plus the page margins. */
  function docx() {
    const b = get(), G = geom(), files = [];
    let head = '<w:p><w:pPr><w:pStyle w:val="Header"/></w:pPr></w:p>';
    if (b.logo) {
      const x = b.pos === 'left' ? `<wp:posOffset>${EMU(SIDE)}</wp:posOffset>` : b.pos === 'right' ? `<wp:posOffset>${EMU(210 - SIDE - G.logoW)}</wp:posOffset>` : '<wp:align>center</wp:align>';
      head = `<w:p><w:pPr><w:pStyle w:val="Header"/></w:pPr><w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="2" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page">${x}</wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${EMU(TOP)}</wp:posOffset></wp:positionV><wp:extent cx="${EMU(G.logoW)}" cy="${EMU(G.logoH)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="9001" name="Logo" descr="${esc(b.company || 'Company logo')}"/><wp:cNvGraphicFramePr/>${pic('rId1', G.logoW, G.logoH, 'logo')}</wp:anchor></w:drawing></w:r></w:p>`;
      files.push({ name: `word/media/company-logo.${ext(b.logo)}`, data: bytes(b.logo) });
      for (const n of [1, 2]) files.push({ name: `word/_rels/header${n}.xml.rels`, data: relsXml([{ id: 'rId1', type: 'image', to: `media/company-logo.${ext(b.logo)}` }]) });
    } else if (b.company.trim()) head = `<w:p><w:pPr><w:pStyle w:val="Header"/><w:jc w:val="${{ left: 'left', centre: 'center', right: 'right' }[b.pos]}"/></w:pPr>${run(b.company, { b: true, c: '0B2A5B', sz: 32, font: '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>' })}</w:p>`;
    for (const n of [1, 2]) files.push({ name: `word/header${n}.xml`, data: `${X}<w:hdr ${NS}>${head}</w:hdr>` });
    const rel = [], link = (u) => { let r = rel.find((x) => x.to === u); if (!r) { r = { id: 'rId' + (rel.length + 1), type: 'hyperlink', to: u }; rel.push(r); } return r.id; };
    const para = (inner, mm) => `<w:p><w:pPr><w:pStyle w:val="Footer"/><w:spacing w:before="0" w:after="0"${mm ? ` w:line="${TW(mm)}" w:lineRule="exact"` : ''}/><w:jc w:val="center"/></w:pPr>${inner}</w:p>`;
    let foot = lines(b).map((l, i) => { const sz = i < 2 ? 18 : 16; return para(tokens(l).map((t) => (t.link ? `<w:hyperlink r:id="${link(t.link)}">${run(t.t, { sz, c: '0563C1', u: true })}</w:hyperlink>` : run(t.t, { sz, b: t.b, c: t.sep ? '8496B0' : undefined }))).join(''), i < 2 ? 4 : 3.6); }).join('');
    if (b.img) {
      const id = 'rId' + (rel.length + 1); rel.push({ id, type: 'image', to: `media/company-footer.${ext(b.img)}` });
      foot += `<w:p><w:pPr><w:pStyle w:val="Footer"/><w:spacing w:before="${TW(1)}" w:after="0"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${EMU(G.imgW)}" cy="${EMU(G.imgH)}"/><wp:docPr id="9002" name="Footer picture" descr=""/><wp:cNvGraphicFramePr/>${pic(id, G.imgW, G.imgH, 'footer')}</wp:inline></w:drawing></w:r></w:p>`;
      files.push({ name: `word/media/company-footer.${ext(b.img)}`, data: bytes(b.img) });
    }
    if (!foot) foot = para('');
    const f = (x) => `<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:color w:val="2F5496"/><w:sz w:val="22"/></w:rPr>${x}</w:r>`;
    const pageNo = `<w:p><w:pPr><w:pStyle w:val="Footer"/><w:framePr w:wrap="around" w:vAnchor="text" w:hAnchor="page" w:x="10669" w:y="1"/></w:pPr>${f('<w:fldChar w:fldCharType="begin"/>')}${f('<w:instrText xml:space="preserve"> PAGE </w:instrText>')}${f('<w:fldChar w:fldCharType="separate"/>')}${f('<w:t>2</w:t>')}${f('<w:fldChar w:fldCharType="end"/>')}</w:p>`;
    files.push({ name: 'word/footer1.xml', data: `${X}<w:ftr ${NS}>${pageNo}${foot}</w:ftr>` }, { name: 'word/footer2.xml', data: `${X}<w:ftr ${NS}>${foot}</w:ftr>` });
    if (rel.length) for (const n of [1, 2]) files.push({ name: `word/_rels/footer${n}.xml.rels`, data: relsXml(rel) });
    return { files, pgMar: `<w:pgMar w:top="${TW(G.top - 0.6)}" w:right="1440" w:bottom="${TW(G.bottom)}" w:left="1440" w:header="720" w:footer="${TW(FOOT)}" w:gutter="0"/>` };
  }
  g.Brand = { DEF, PRE, use, using, chosen, state, get, set, clean, isSet, geom, headHtml, footHtml, docx, lines, ref: () => get().refLabel };
})(typeof window !== 'undefined' ? window : globalThis);
