/* Makes a real PDF file on the phone from the preview's page sheets (same pages, selectable text, working links).
   Needed because Android lets a web app attach a PDF to an email, but not a Word file. Nothing leaves the phone. */
(function (g) {
  const PW = 595.28, PH = 841.89;
  // letter widths of the standard PDF fonts (codes 32-255), used to fit each line to its measured width
  const WR = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,350,556,350,222,556,333,1000,556,556,333,1000,667,333,1000,350,611,350,350,222,222,333,333,350,556,1000,333,1000,500,333,944,350,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500], WB = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,350,556,350,278,556,500,1000,556,556,333,1000,667,333,1000,350,611,350,350,278,278,500,500,350,556,1000,333,1000,556,333,944,350,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556];
  const HI = { 0x20AC: 128, 0x201A: 130, 0x0192: 131, 0x201E: 132, 0x2026: 133, 0x2020: 134, 0x2021: 135, 0x02C6: 136, 0x2030: 137, 0x0160: 138, 0x2039: 139, 0x0152: 140, 0x017D: 142, 0x2018: 145, 0x2019: 146, 0x201C: 147, 0x201D: 148, 0x2022: 149, 0x2013: 150, 0x2014: 151, 0x02DC: 152, 0x2122: 153, 0x0161: 154, 0x203A: 155, 0x0153: 156, 0x017E: 158, 0x0178: 159 };
  const code = (c) => { const n = c.codePointAt(0); return n === 0xA0 ? 32 : (n >= 32 && n < 127) || (n > 160 && n < 256 && n !== 173) ? n : HI[n] || 0; };
  const plain = (s) => s.normalize('NFC').replace(/[\u2010\u2011]/g, '-').replace(/\u2212/g, '\u2013').replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, '');
  const n2 = (v) => String(Math.round(v * 100) / 100);
  const enc = new TextEncoder();
  const u16 = (s) => { let h = 'FEFF'; for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).padStart(4, '0'); return `<${h}>`; };
  const rgb = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null; const v = m[1].split(/[ ,/]+/).map(Number); return v.length > 3 && v[3] === 0 ? null : v.slice(0, 3).map((x) => n2(x / 255)).join(' '); };
  async function zip(bytes) {
    if (typeof CompressionStream === 'undefined') return null;
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  }

  async function build(sheets, meta) {
    const objs = []; // each: array of Uint8Array/strings
    const add = (...parts) => { objs.push(parts); return objs.length; };
    const stream = async (dict, bytes) => { const z = await zip(bytes); const b = z || bytes; return add(`<<${dict}/Length ${b.length}${z ? '/Filter/FlateDecode' : ''}>>\nstream\n`, b, '\nendstream'); };
    const catalog = add(''), pagesObj = add('');
    const fonts = ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'].map((f) => add(`<</Type/Font/Subtype/Type1/BaseFont/${f}/Encoding/WinAnsiEncoding>>`));
    const seen = new Map(), kids = [], cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    const mc = document.createElement('canvas').getContext('2d');

    async function picture(el, r, key) { // returns an image object number; photos as JPEG, drawings and logos without loss
      if (seen.has(key)) return seen.get(key);
      let src = el;
      if (el.tagName !== 'IMG') {
        const c = el.cloneNode(true), vb = el.viewBox && el.viewBox.baseVal, k = 3; // about 290 dpi
        c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.removeAttribute('style'); c.setAttribute('width', r.width * k); c.setAttribute('height', r.height * k);
        if (!vb || !vb.width) c.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
        src = new Image(); src.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c)); await src.decode();
      }
      const nw = src.naturalWidth, nh = src.naturalHeight; if (!nw || !nh) return 0;
      const photo = el.tagName === 'IMG' && !/^data:image\/(png|svg)/.test(el.currentSrc || el.src);
      let sx = 0, sy = 0, sw = nw, sh = nh;
      if (getComputedStyle(el).objectFit === 'cover') { const a = r.width / r.height; if (nw / nh > a) { sw = nh * a; sx = (nw - sw) / 2; } else { sh = nw / a; sy = (nh - sh) / 2; } }
      const k = Math.min(1, (r.width * 2.6) / sw, photo ? 1 : 9) , kk = photo ? k : Math.min(1, (r.width * 4) / sw);
      const w = Math.max(1, Math.round(sw * kk)), h = Math.max(1, Math.round(sh * kk));
      cv.width = w; cv.height = h; cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.imageSmoothingQuality = 'high'; cx.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
      const dict = `/Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8`;
      let id;
      if (photo || typeof CompressionStream === 'undefined') {
        const b = new Uint8Array(await (await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', photo ? 0.85 : 0.93))).arrayBuffer());
        id = add(`<<${dict}/Filter/DCTDecode/Length ${b.length}>>\nstream\n`, b, '\nendstream');
      } else {
        const d = cx.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h * 3); for (let i = 0, j = 0; i < d.length; i += 4) { o[j++] = d[i]; o[j++] = d[i + 1]; o[j++] = d[i + 2]; }
        id = await stream(dict, o);
      }
      seen.set(key, id); return id;
    }
    async function stencil(text, font, w, h, base) { // a word with a sign the standard fonts lack (Ω, ≥, ✓…): drawn as a sharp stencil
      const key = `s|${text}|${font}|${n2(w)}`; if (seen.has(key)) return seen.get(key);
      const k = 6, cw = Math.max(8, Math.ceil(w * k)), ch = Math.max(1, Math.ceil(h * k)); cv.width = cw; cv.height = ch; cx.setTransform(k, 0, 0, k, 0, 0); cx.fillStyle = '#000'; cx.font = font; cx.textBaseline = 'alphabetic'; cx.fillText(text, 0, base); cx.setTransform(1, 0, 0, 1, 0, 0);
      const d = cx.getImageData(0, 0, cw, ch).data, row = Math.ceil(cw / 8), o = new Uint8Array(row * ch).fill(255);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (d[(y * cw + x) * 4 + 3] > 110) o[y * row + (x >> 3)] &= ~(128 >> (x & 7));
      const id = await stream(`/Type/XObject/Subtype/Image/ImageMask true/Width ${cw}/Height ${ch}/BitsPerComponent 1`, o); seen.set(key, id); return id;
    }

    for (const sheet of sheets) {
      const R0 = sheet.getBoundingClientRect(), S = PW / R0.width, X = (x) => (x - R0.left) * S, Y = (y) => PH - (y - R0.top) * S;
      const out = [], use = new Set(), links = [];
      const box = (x, y, w, h, c) => { if (w > 0 && h > 0) out.push(`${c} rg ${n2(X(x))} ${n2(Y(y + h))} ${n2(w * S)} ${n2(h * S)} re f`); };
      const put = (id, r) => { use.add(id); out.push(`q ${n2(r.width * S)} 0 0 ${n2(r.height * S)} ${n2(X(r.left))} ${n2(Y(r.top + r.height))} cm /I${id} Do Q`); };

      async function text(node) {
        const cs = getComputedStyle(node.parentElement), col = rgb(cs.color) || '0 0 0', fs = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 600, it = cs.fontStyle !== 'normal';
        const font = `${it ? 'italic ' : ''}${bold ? 700 : 400} ${fs}px ${cs.fontFamily}`; mc.font = font;
        const t = node.nodeValue, rg = document.createRange(), runs = [];
        const piece = (a, b) => {
          rg.setStart(node, a); rg.setEnd(node, b); const rs = [...rg.getClientRects()].filter((r) => r.width > 0); if (!rs.length) return;
          if (rs.length > 1 && b - a > 1 && Math.abs(rs[0].top - rs[rs.length - 1].top) > 2) { for (let i = a; i < b; i++) piece(i, i + 1); return; } // a long word broken over lines
          const r = rs[0], right = rs[rs.length - 1].right, s = plain(t.slice(a, b)), ok = [...s].every(code), p = runs[runs.length - 1];
          if (p && ok && p.ok && Math.abs(p.top - r.top) < 1 && r.left >= p.right - 1) { p.s += (p.b === a ? '' : ' ') + s; p.right = right; p.b = b; } else runs.push({ s, ok, top: r.top, h: r.height, left: r.left, right, b });
        };
        for (const m of t.matchAll(/[^\s\u00A0]+/g)) piece(m.index, m.index + m[0].length);
        const mt = mc.measureText('Hg'), asc = mt.fontBoundingBoxAscent || fs * 0.905, desc = mt.fontBoundingBoxDescent || fs * 0.212;
        for (const r of runs) {
          const base = r.top + (r.h - asc - desc) / 2 + asc, w = r.right - r.left;
          if (/^[\u25AA\u25A0]$/.test(r.s)) { const q = fs * 0.34; box(r.left + (w - q) / 2, base - fs * 0.36 - q / 2, q, q, col); continue; }
          if (!r.ok) { const h = r.h + 4; const id = await stencil(r.s, font, w + 2, h, base - r.top + 2); out.push(`${col} rg`); put(id, { left: r.left, top: r.top - 2, width: Math.max(8, Math.ceil((w + 2) * 6)) / 6, height: Math.ceil(h * 6) / 6 }); continue; }
          let hex = '', sum = 0; for (const c of r.s) { const n = code(c); hex += n.toString(16).padStart(2, '0'); sum += (bold ? WB : WR)[n - 32]; }
          const tz = sum ? (w / (sum / 1000 * fs)) * 100 : 100;
          out.push(`BT ${col} rg /F${(bold ? 1 : 0) + (it ? 2 : 0)} ${n2(fs * S)} Tf ${n2(tz)} Tz ${n2(X(r.left))} ${n2(Y(base))} Td <${hex}> Tj ET`);
          if (/underline/.test(cs.textDecorationLine)) box(r.left, base + fs * 0.1, w, Math.max(0.6, fs * 0.06), col);
        }
      }
      async function walk(el) {
        const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return;
        const r = el.getBoundingClientRect();
        if (el !== sheet) {
          const tag = el.tagName.toLowerCase();
          if (tag === 'img' || tag === 'svg') { if (r.width && r.height) { const id = await picture(el, r, tag === 'img' ? `${el.currentSrc || el.src}|${Math.round(r.width)}x${Math.round(r.height)}` : el); if (id) put(id, r); } return; }
          if (cs.display !== 'inline') {
            const bg = rgb(cs.backgroundColor); if (bg) box(r.left, r.top, r.width, r.height, bg);
          }
        }
        for (const c of el.childNodes) { if (c.nodeType === 3) { if (c.nodeValue.trim()) await text(c); } else if (c.nodeType === 1 && c.tagName !== 'STYLE') await walk(c); }
        if (el === sheet) return;
        const half = cs.borderCollapse === 'collapse' && /^T[DH]$/.test(el.tagName) ? 0.5 : 0; // shared table lines sit on the cell edge
        const bw = (k) => (cs[`border${k}Style`] === 'none' || cs[`border${k}Style`] === 'hidden' ? 0 : parseFloat(cs[`border${k}Width`]) || 0);
        const t = bw('Top'), b = bw('Bottom'), l = bw('Left'), q = bw('Right');
        if (t) box(r.left, r.top - t * half, r.width, t, rgb(cs.borderTopColor) || '0 0 0');
        if (b) box(r.left, r.bottom - b * (1 - half), r.width, b, rgb(cs.borderBottomColor) || '0 0 0');
        if (l) box(r.left - l * half, r.top, l, r.height, rgb(cs.borderLeftColor) || '0 0 0');
        if (q) box(r.right - q * (1 - half), r.top, q, r.height, rgb(cs.borderRightColor) || '0 0 0');
        if (el.tagName === 'LI') { const p = getComputedStyle(el, '::before'); if (/\u25AA/.test(p.content)) { const f = parseFloat(p.fontSize), s = f * 0.34, lh = parseFloat(cs.lineHeight) || f * 1.32; box(r.left + (parseFloat(p.left) || -16) + 1, r.top + lh / 2 - s / 2, s, s, rgb(p.color) || '0 0 0'); } }
        if (el.tagName === 'A' && /^(https?|mailto):/.test(el.href)) for (const k of el.getClientRects()) links.push(add(`<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[${n2(X(k.left))} ${n2(Y(k.bottom))} ${n2(X(k.right))} ${n2(Y(k.top))}]/A<</S/URI/URI(${el.href.replace(/[()\\]/g, '\\$&').replace(/[^\x20-\x7e]/g, encodeURIComponent)})>>>>`));
      }
      await walk(sheet);
      const c = await stream('', enc.encode(out.join('\n')));
      kids.push(add(`<</Type/Page/Parent ${pagesObj} 0 R/MediaBox[0 0 ${PW} ${PH}]/Contents ${c} 0 R/Resources<</Font<<${fonts.map((f, i) => `/F${i} ${f} 0 R`).join('')}>>/XObject<<${[...use].map((i) => `/I${i} ${i} 0 R`).join('')}>>>>${links.length ? `/Annots[${links.map((i) => i + ' 0 R').join(' ')}]` : ''}>>`));
      await new Promise((ok) => setTimeout(ok)); // let the loading picture keep moving
    }
    objs[catalog - 1] = [`<</Type/Catalog/Pages ${pagesObj} 0 R/Lang(en-GB)/ViewerPreferences<</DisplayDocTitle true>>>>`];
    objs[pagesObj - 1] = [`<</Type/Pages/Count ${kids.length}/Kids[${kids.map((k) => k + ' 0 R').join(' ')}]>>`];
    const info = add(`<</Title${u16(meta.title || 'Service report')}${meta.author ? `/Author${u16(meta.author)}` : ''}>>`);
    const parts = [], at = []; let len = 0;
    const w = (p) => { const b = typeof p === 'string' ? enc.encode(p) : p; parts.push(b); len += b.length; };
    w('%PDF-1.4\n'); w(new Uint8Array([37, 226, 227, 207, 211, 10]));
    objs.forEach((o, i) => { at.push(len); w(`${i + 1} 0 obj\n`); o.forEach(w); w('\nendobj\n'); });
    const x = len;
    w(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${objs.length + 1}/Root ${catalog} 0 R/Info ${info} 0 R>>\nstartxref\n${x}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }
  g.PdfFile = { build };
})(window);
