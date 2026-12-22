/* Shared report logic: value formatting, dates, checklist definitions, range checks and warnings.
   Runs in the browser and in Node (for testing). */
(function (g) {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const NDASH = '–';
  const MINUS = '−';

  // ---------- Dates ----------
  function parseISO(s) {
    if (!s) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  }
  /** "3 – 5 December 2026", "30 September – 2 October 2026", "28 December 2026 – 2 January 2027" */
  function formatDateRange(start, end) {
    const a = parseISO(start), b = parseISO(end) || a;
    if (!a) return '';
    const d = (x) => x.getUTCDate(), mo = (x) => MONTHS[x.getUTCMonth()], y = (x) => x.getUTCFullYear();
    if (+a === +b) return `${d(a)} ${mo(a)} ${y(a)}`;
    if (y(a) !== y(b)) return `${d(a)} ${mo(a)} ${y(a)} ${NDASH} ${d(b)} ${mo(b)} ${y(b)}`;
    if (a.getUTCMonth() !== b.getUTCMonth()) return `${d(a)} ${mo(a)} ${NDASH} ${d(b)} ${mo(b)} ${y(b)}`;
    return `${d(a)} ${NDASH} ${d(b)} ${mo(a)} ${y(a)}`;
  }
  function daysInclusive(start, end) {
    const a = parseISO(start), b = parseISO(end) || a;
    if (!a) return null;
    return Math.round((b - a) / 86400000) + 1;
  }
  function monthYear(start) {
    const a = parseISO(start);
    return a ? `${MONTHS[a.getUTCMonth()].slice(0, 3)} ${a.getUTCFullYear()}` : '';
  }

  // ---------- Values and units ----------
  function cleanNum(s) { return String(s == null ? '' : s).trim(); }
  /** Parses a reading into {num, op, ol} — num in base unit of the given unit system. */
  function parseReading(v) {
    const s = cleanNum(v).replace(/−/g, '-').replace(/,/g, '.');
    if (!s) return { empty: true };
    if (/^o\.?\s*l\.?$/i.test(s) || /open/i.test(s)) return { ol: true };
    const m = /^([<>≤≥]?)\s*(-?\d*\.?\d+)\s*(k|M|m)?\s*(Ω|ohms?|V|A|mV|%)?/i.exec(s);
    if (!m) return { text: s };
    let num = parseFloat(m[2]);
    const pre = m[3];
    if (pre === 'k') num *= 1e3; else if (pre === 'M') num *= 1e6;
    return { op: m[1] || '', num, raw: s };
  }
  /** Adds the unit with a space and a proper minus sign: ("-850","mV") -> "−850 mV". Leaves text and O.L. alone. */
  function withUnit(v, unit) {
    let s = cleanNum(v);
    if (!s) return '';
    if (/^o\.?\s*l\.?$/i.test(s)) return 'O.L.';
    s = s.replace(/^-/, MINUS).replace(/^([<>])\s*/, '$1 ');
    if (/^[<>]?\s*[−-]?\d*\.?\d+$/.test(s)) return unit ? `${s} ${unit}` : s;
    // number already followed by unit without space, e.g. "440V"
    s = s.replace(/^([<>]\s)?([−-]?\d*\.?\d+)\s*(kΩ|MΩ|Ω|mV|V|A|%)$/i, (all, op, n, u) => `${op || ''}${n} ${u}`);
    return s;
  }
  function resistanceText(v) { return withUnit(v, 'Ω'); }

  // ---------- Tidy values in equipment tables ----------
  const MON = { JAN: 'January', FEB: 'February', MAR: 'March', APR: 'April', MAY: 'May', JUN: 'June', JUL: 'July', AUG: 'August', SEP: 'September', SEPT: 'September', OCT: 'October', NOV: 'November', DEC: 'December' };
  /** "150Amp" -> "150 A", "12V" -> "12 V", "1PH" -> "1 ph", "50HZ" -> "50 Hz". */
  function tidyUnits(v) {
    let s = String(v == null ? '' : v);
    if (!s.trim()) return s;
    return s.replace(/(\d)\s*(amps?)\b/gi, '$1 A')
      .replace(/(\d)\s*(ph|phase)\b/gi, '$1 ph')
      .replace(/(\d)\s*hz\b/gi, '$1 Hz')
      .replace(/(\d)\s*mv\b/gi, '$1 mV')
      .replace(/(\d)\s*(k|M)?(Ω|ohms?)\b/g, (a, n, k) => `${n} ${k || ''}Ω`)
      .replace(/(\d)(V|A)\b/g, '$1 $2');
  }
  /** Electrical ratings in house style: "AC 220V 1PH" -> "220 V, 1 ph"; "DC 12V 2A" -> "12 V, 2 A". */
  function tidyRating(v) {
    const raw = String(v == null ? '' : v).trim();
    if (!raw) return raw;
    const u = raw.toUpperCase();
    const V = /(\d+(?:\.\d+)?)\s*V(?:OLTS?)?\b/.exec(u), HZ = /(\d+(?:\/\d+)?)\s*HZ/.exec(u), PH = /(\d)\s*(?:PH|PHASE)\b/.exec(u), A = /(\d+(?:\.\d+)?)\s*(?:A|AMPS?)\b/.exec(u);
    const parts = [V && `${V[1]} V`, HZ && `${HZ[1]} Hz`, PH && `${PH[1]} ph`, A && `${A[1]} A`].filter(Boolean);
    return parts.length >= 2 ? parts.join(', ') : tidyUnits(raw);
  }
  /** "FEB 2012" -> "February 2012". */
  function tidyDate(v) {
    const raw = String(v == null ? '' : v).trim();
    const m = /^([A-Za-z]{3,9})\.?\s*[-/ ]?\s*(\d{4})$/.exec(raw);
    if (!m) return raw;
    const full = MON[m[1].toUpperCase().slice(0, 4)] || MON[m[1].toUpperCase().slice(0, 3)];
    return full ? `${full} ${m[2]}` : raw;
  }
  /** Tidy one field of a unit table by its label (serials, type codes and locations are left alone). */
  function tidyField(label, v) {
    if (/serial|type|ref|location|manufacturer/i.test(label || '')) return v;
    if (/input|output|supply|rating/i.test(label || '')) return tidyRating(v);
    if (/date|built/i.test(label || '')) return tidyDate(v);
    return tidyUnits(v);
  }
  /** Unit table lines ready to print: tidied, empty labels and exact repeats removed. */
  function unitFields(fields) {
    const seen = new Set();
    return (fields || []).filter((f) => f[0]).map(([k, v]) => [k, tidyField(k, v)]).filter(([k, v]) => {
      const key = String(k).toLowerCase().replace(/[^a-z]/g, '') + '|' + String(v).toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (seen.has(key)) return false; seen.add(key); return true;
    });
  }
  /** Per-unit text option. Findings default to one box for all units, other sections to one box per unit. */

  // ---------- per-unit equipment, unit names, photo order ----------
  /** MGPS inspection items (Tests page → MGPS): key, report sub-heading. */
  const MGPS_INSP = [['panel', 'Control panel'], ['jbox', 'Junction boxes'], ['caps', 'Safety caps'], ['anodes', 'Anodes']];
  const rowsOn = (rows) => (rows || []).some((r) => [].concat(r).some((c) => String(c == null ? '' : c).trim()));
  /** Older jobs kept one hull-equipment / MGPS-anode table for the whole ship: move it into unit 1. Safe to run repeatedly. */
  function migrate(job) {
    if (!job) return job;
    const move = (kind, key, field, title) => {
      if (!rowsOn(job[key])) { if (job[key]) job[key] = []; return; }
      job[kind] = job[kind] || [];
      if (!job[kind].length) job[kind].push({ title, fields: [] });
      if (!rowsOn(job[kind][0][field])) job[kind][0][field] = job[key];
      job[key] = [];
    };
    move('iccpUnits', 'hullEquipment', 'hull', 'ICCP UNIT 1');
    move('mgpsUnits', 'mgpsAnodes', 'anodes', 'MGPS UNIT 1');
    (job.iccpUnits || []).forEach((u) => { if (!Array.isArray(u.hull)) u.hull = []; });
    (job.mgpsUnits || []).forEach((u) => { if (!Array.isArray(u.anodes)) u.anodes = []; });
    return job;
  }
  /** Position of an ICCP unit outside the System Description: from its title/location if it says, else unit 1 = Aft, unit 2 = Forward. */
  function iccpPos(job, ui) {
    const u = (job.iccpUnits || [])[ui] || {};
    const loc = ((u.fields || []).find((f) => /location/i.test(f[0])) || [])[1] || '';
    const s = `${u.title || ''}`.toUpperCase();
    if (/\b(FWD|FORWARD|FORE|BOW)\b/.test(s)) return 'Forward';
    if (/\bAFT\b|\bSTERN\b/.test(s)) return 'Aft';
    if (/\bbow\b|forward|\bfwd\b/i.test(loc)) return 'Forward';
    return ui === 0 ? 'Aft' : ui === 1 ? 'Forward' : `Unit ${ui + 1}`;
  }
  /** "Aft ICCP" / "Forward ICCP" when the ship has several ICCP units, else "ICCP". */
  const iccpLabel = (job, ui) => ((job.iccpUnits || []).length > 1 ? `${iccpPos(job, ui)} ICCP` : 'ICCP');
  /** Unit table title in the System Description: "ICCP UNIT 1 – AFT" (position added when several units and not already in the title). */
  function descTitle(job, kind, ui) {
    const u = (job[kind] || [])[ui] || {};
    const t = u.title || (kind === 'iccpUnits' ? 'ICCP' : 'MGPS') + ' UNIT ' + (ui + 1);
    if (kind !== 'iccpUnits' || (job.iccpUnits || []).length < 2 || /\b(AFT|FWD|FORWARD|FORE|BOW|STERN)\b/i.test(t)) return t;
    return `${t} ${NDASH} ${iccpPos(job, ui).toUpperCase()}`;
  }
  /** Photo order inside a section follows the report (e.g. mains → back EMF → reference cells → … → alarm). Untitled-match photos stay after the photo taken before them. */
  const RANKS = {
    testing: [[/load/i, 7], [/alarm/i, 8], [/auto/i, 5], [/manual/i, 6], [/mains|input volt|supply/i, 0], [/earth|continuity/i, 4], [/resist|insulation|megger/i, 3], [/ref/i, 2], [/emf|anode/i, 1]],
    undocking: [[/resist|insulation|megger/i, 0], [/earth|continuity/i, 1]],
    mgps_tests: [[/volt/i, 0], [/current|amp|display|setting/i, 1]],
    cellplot: [[/\boff\b/i, 0], [/\bon\b/i, 1]],
  };
  function orderPhotos(job, list, secOrder) {
    const order = secOrder || [];
    const last = {};
    const ranked = (list || []).map((p, i) => {
      const k = p.section + ':' + (p.unit || 0);
      const rules = RANKS[p.section];
      const txt = `${p.title || ''} ${p.caption || ''}`;
      let r = rules ? (rules.find(([re]) => re.test(txt)) || [])[1] : 0;
      if (r == null) r = k in last ? last[k] : -1;
      last[k] = r;
      return { p, i, r };
    });
    const si = (s) => { const x = order.indexOf(s); return x < 0 ? 999 : x; };
    return ranked.sort((a, b) => (si(a.p.section) - si(b.p.section)) || ((a.p.unit || 0) - (b.p.unit || 0)) || (a.r - b.r) || (a.i - b.i)).map((x) => x.p);
  }
  /** Where to crop a photo so every photo fills the same portrait 3:4 frame (fractions cut from each side). */
  function cropTo(w, h, aspect = 3 / 4) {
    const r = w / h;
    if (Math.abs(r - aspect) < 0.01) return { l: 0, t: 0, r: 0, b: 0 };
    if (r > aspect) { const c = (1 - aspect / r) / 2; return { l: c, r: c, t: 0, b: 0 }; }
    const c = (1 - r / aspect) / 2; return { l: 0, r: 0, t: c, b: c };
  }



  // ---------- cell plot on a vessel outline ----------
  /** Plan view of the hull (bow to the right, port side along the top), each position's OFF / ON readings beside a
      marker coloured by the ON reading: ideal, under or over protection. Rows are placed bow to stern in table order. */
  function vesselPlotSVG(cp) {
    const rows = ((cp && cp.rows) || []).filter((r) => r && (String(r.pos || '').trim() || ['pOff', 'pOn', 'sOff', 'sOn'].some((k) => String(r[k] || '').trim())));
    if (!rows.some((r) => ['pOff', 'pOn', 'sOff', 'sOn'].some((k) => String(r[k] || '').trim()))) return null;
    const el = cp.electrode || 'Zinc';
    const n = rows.length, stagger = n > 5, bh = 150;
    const t0 = 110, t1 = t0 + bh + 34, yTop0 = (stagger ? t1 : t0) + bh + 90, yBot0 = yTop0 + 260;
    const s0 = yBot0 + 90, s1 = s0 + bh + 34;
    const W = 1800, H = (stagger ? s1 : s0) + bh + 110, F = 'Arial, Helvetica, sans-serif';
    const NAVY = '#0C2340', INK = '#17212E', MUTED = '#5A6676', HULL = '#E9EEF4', EDGE = '#0C2340';
    const COL = { ok: '#2E7D4F', under: '#B87800', over: '#A8322D' }, NAME = { ok: 'Ideal protection', under: 'Under protection', over: 'Over protection' };
    const esc = (t) => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const val = (v) => { const t = String(v == null ? '' : v).trim(); return t ? withUnit(t, 'mV') : '–'; };
    // hull: stern (transom) on the left, bow on the right
    const x0 = 230, x1 = 1570, yTop = yTop0, yBot = yBot0, mid = (yTop + yBot) / 2, half = (yBot - yTop) / 2;
    const bowStart = x1 - 330;
    const edgeY = (x, side) => { // hull edge at x (side -1 port/top, +1 starboard/bottom)
      if (x <= bowStart) return mid + side * half;
      const t = (x - bowStart) / (x1 - bowStart); return mid + side * half * Math.sqrt(Math.max(0, 1 - t * t));
    };
    let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${F}"><rect width="${W}" height="${H}" fill="#fff"/>`;
    o += `<text x="80" y="70" font-size="40" font-weight="700" fill="${NAVY}">Cell plot results \u2013 ${esc(el.toLowerCase())} half-cell</text>`;
    const path = `M ${x0} ${yTop + 30} Q ${x0} ${yTop} ${x0 + 30} ${yTop} L ${bowStart} ${yTop} C ${bowStart + 200} ${yTop} ${x1 - 40} ${mid - 60} ${x1} ${mid} C ${x1 - 40} ${mid + 60} ${bowStart + 200} ${yBot} ${bowStart} ${yBot} L ${x0 + 30} ${yBot} Q ${x0} ${yBot} ${x0} ${yBot - 30} Z`;
    o += `<path d="${path}" fill="${HULL}" stroke="${EDGE}" stroke-width="5"/>`;
    o += `<line x1="${x0 + 40}" x2="${x1 - 60}" y1="${mid}" y2="${mid}" stroke="#B9C6D5" stroke-width="3" stroke-dasharray="16 12"/>`;
    o += `<text x="${x1 + 30}" y="${mid + 12}" font-size="30" font-weight="700" fill="${NAVY}">Bow</text><text x="${x0 - 30}" y="${mid + 12}" font-size="30" font-weight="700" fill="${NAVY}" text-anchor="end">Stern</text>`;
    o += `<text x="${(x0 + bowStart) / 2}" y="${mid - 16}" font-size="30" font-weight="700" fill="${MUTED}" text-anchor="middle">Port</text><text x="${(x0 + bowStart) / 2}" y="${mid + 44}" font-size="30" font-weight="700" fill="${MUTED}" text-anchor="middle">Starboard</text>`;
    // positions, bow (first row) to stern (last row)
    // Rows are normally listed bow first; if the names say they run stern first, place them that way round
    const fwdness = (t) => (/\b(bow|fwd|forward|fore|forepeak)\b/i.test(t) ? 1 : /\b(stern|aft|rudder|engine|er|transom|poop)\b/i.test(t) ? -1 : 0);
    const mi = (n - 1) / 2, trend = rows.reduce((a, r, i) => a + fwdness(String(r.pos || '')) * (i - mi), 0);
    const px0 = (i) => (n === 1 ? (x0 + x1) / 2 : x1 - 170 - (i * (x1 - 170 - (x0 + 90))) / (n - 1));
    const px = trend > 0 ? (i) => px0(n - 1 - i) : px0;
    const gap = n > 1 ? (x1 - 170 - (x0 + 90)) / (n - 1) : 600;
    const bw = Math.min(270, stagger ? 2 * gap - 40 : gap - 24), fs = bw < 180 ? 21 : bw < 220 ? 24 : 28;
    rows.forEach((r, i) => {
      const x = px(i);
      [[-1, 'pOff', 'pOn'], [1, 'sOff', 'sOn']].forEach(([side, kOff, kOn]) => {
        if (!String(r[kOff] || '').trim() && !String(r[kOn] || '').trim()) return;
        const cls = classifyPotential(r[kOn], el) || classifyPotential(r[kOff], el);
        const c = COL[cls] || MUTED, ey = edgeY(x, side);
        const tier = stagger && i % 2 === 1;
        const by = side < 0 ? (tier ? t1 : t0) : (tier ? s1 : s0);
        o += `<line x1="${x}" x2="${x}" y1="${ey}" y2="${side < 0 ? by + bh : by}" stroke="${c}" stroke-width="3"/>`;
        o += `<circle cx="${x}" cy="${ey}" r="17" fill="${c}" stroke="#fff" stroke-width="5"/>`;
        o += `<rect x="${x - bw / 2}" y="${by}" width="${bw}" height="${bh}" rx="12" fill="#fff" stroke="${c}" stroke-width="4"/>`;
        o += `<text x="${x}" y="${by + 40}" font-size="${fs}" font-weight="700" fill="${INK}" text-anchor="middle">${esc(r.pos || 'Position ' + (i + 1))}</text>`;
        o += `<text x="${x}" y="${by + 40 + fs + 12}" font-size="${fs}" fill="${MUTED}" text-anchor="middle">OFF  ${esc(val(r[kOff]))}</text>`;
        o += `<text x="${x}" y="${by + 40 + 2 * (fs + 12)}" font-size="${fs}" font-weight="700" fill="${c}" text-anchor="middle">ON  ${esc(val(r[kOn]))}</text>`;
      });
    });
    // key
    const L = CELL_LEVELS[el] || CELL_LEVELS.Zinc;
    const keys = [['ok', `Ideal (about ${withUnit(L.ideal, 'mV')})`], ['under', `Under (${el === 'Silver' ? 'above' : 'from'} ${withUnit(L.under, 'mV')})`], ['over', `Over (${el === 'Silver' ? 'below' : 'from'} ${withUnit(L.over, 'mV')})`]];
    let kx = 80;
    o += `<text x="${kx}" y="${H - 40}" font-size="27" fill="${MUTED}">Colour shows the system ON reading:</text>`;
    kx += 520;
    keys.forEach(([k, t]) => { o += `<circle cx="${kx}" cy="${H - 49}" r="13" fill="${COL[k]}"/><text x="${kx + 24}" y="${H - 40}" font-size="27" fill="${INK}">${esc(t)}</text>`; kx += 24 + t.length * 14.5 + 50; });
    return { svg: o + '</svg>', w: W, h: H };
  }

  // ---------- manual mode graph ----------
  /** SVG graph of the manual mode results: output current and voltage against system %, and the reference cell
      potentials below on the same % scale. Returns null when there are fewer than two steps with readings. */
  function manualChartSVG(rows, nRef, title) {
    const num = (x) => { const r = parseReading(x); return r && r.num != null && isFinite(r.num) ? r.num : null; };
    const pts = (rows || []).map((r) => ({ x: Number(r.pct), a: num(r.a), v: num(r.v), refs: Array.from({ length: nRef }, (_, i) => num((r.refs || [])[i])) }))
      .filter((p) => isFinite(p.x) && (p.a != null || p.v != null || p.refs.some((y) => y != null)));
    if (pts.length < 2) return null;
    const W = 1800, H = 1080, F = 'Arial, Helvetica, sans-serif';
    const NAVY = '#0C2340', SEA = '#2A6FB0', GRID = '#D9E0E8', INK = '#17212E', MUTED = '#5A6676';
    const REFC = [NAVY, SEA, '#7A8796', '#A8322D'];
    const L = 150, R = 150, xs = pts.map((p) => p.x), x0 = Math.min(...xs), x1 = Math.max(...xs);
    const X = (x) => L + ((x - x0) / ((x1 - x0) || 1)) * (W - L - R);
    const nice = (lo, hi, n = 5) => {
      if (lo === hi) { lo -= 1; hi += 1; }
      const raw = (hi - lo) / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), st = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw) || raw;
      return { lo: Math.floor(lo / st) * st, hi: Math.ceil(hi / st) * st, st };
    };
    const fmt = (v) => (Math.abs(v) >= 100 || Number.isInteger(v) ? String(Math.round(v)) : String(+v.toFixed(1)));
    let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${F}"><rect width="${W}" height="${H}" fill="#fff"/>`;
    const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    o += `<text x="${L}" y="58" font-size="40" font-weight="700" fill="${NAVY}">${esc(title || 'Manual mode results')}</text>`;
    const panel = (top, bot, series, axisL, axisR, head) => {
      o += `<text x="${L}" y="${top - 26}" font-size="30" font-weight="700" fill="${INK}">${esc(head)}</text>`;
      // key, right-aligned on the panel title line
      let kx = W - R;
      [...series].reverse().forEach((sr) => {
        if (!sr.ys.some((y) => y != null)) return;
        const tw = sr.name.length * 14.5;
        kx -= tw; o += `<text x="${kx}" y="${top - 26}" font-size="27" fill="${INK}">${esc(sr.name)}</text>`;
        kx -= 62; o += `<line x1="${kx}" x2="${kx + 48}" y1="${top - 35}" y2="${top - 35}" stroke="${sr.color}" stroke-width="6" ${sr.dash ? 'stroke-dasharray="14 8"' : ''}/><circle cx="${kx + 24}" cy="${top - 35}" r="7" fill="#fff" stroke="${sr.color}" stroke-width="4"/>`;
        kx -= 36;
      });
      const sides = [axisL, axisR].filter(Boolean);
      let steps = 0;
      const scales = sides.map((ax) => {
        const vals = series.filter((sr) => sr.axis === ax.key).flatMap((sr) => sr.ys.filter((y) => y != null));
        if (!vals.length) return null;
        let n = nice(Math.min(...vals, ax.zero ? 0 : Infinity), Math.max(...vals, ax.zero ? 0 : -Infinity));
        if (!steps) steps = Math.round((n.hi - n.lo) / n.st);
        else { // second axis: same number of steps so its ticks sit on the same gridlines
          const raw = (n.hi - n.lo) / steps, mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
          const st = [1, 2, 2.5, 5, 10, 20].map((m) => m * mag).find((m) => n.lo + m * steps >= Math.max(...vals)) || raw;
          n = { lo: n.lo, hi: n.lo + st * steps, st };
        }
        return { ...ax, ...n, Y: (y) => bot - ((y - n.lo) / ((n.hi - n.lo) || 1)) * (bot - top) };
      });
      const main = scales[0] || scales[1];
      if (!main) return;
      for (let y = main.lo; y <= main.hi + 1e-9; y += main.st) {
        o += `<line x1="${L}" x2="${W - R}" y1="${main.Y(y)}" y2="${main.Y(y)}" stroke="${GRID}" stroke-width="2"/>`;
      }
      scales.forEach((sc, si) => {
        if (!sc) return;
        const xT = si === 0 ? L - 18 : W - R + 18, anc = si === 0 ? 'end' : 'start';
        for (let y = sc.lo; y <= sc.hi + 1e-9; y += sc.st) o += `<text x="${xT}" y="${sc.Y(y) + 10}" font-size="27" fill="${sc.color || MUTED}" text-anchor="${anc}">${fmt(y)}</text>`;
        o += `<text transform="translate(${si === 0 ? 38 : W - 38},${(top + bot) / 2}) rotate(${si === 0 ? -90 : 90})" font-size="28" font-weight="700" fill="${sc.color || MUTED}" text-anchor="middle">${esc(sc.label)}</text>`;
      });
      o += `<line x1="${L}" x2="${W - R}" y1="${bot}" y2="${bot}" stroke="${MUTED}" stroke-width="2.5"/>`;
      series.forEach((sr) => {
        const sc = scales.find((x) => x && x.key === sr.axis); if (!sc) return;
        const p = pts.map((pt, i) => (sr.ys[i] == null ? null : [X(pt.x), sc.Y(sr.ys[i])])).filter(Boolean);
        if (!p.length) return;
        o += `<polyline points="${p.map((q) => q.join(',')).join(' ')}" fill="none" stroke="${sr.color}" stroke-width="6" ${sr.dash ? 'stroke-dasharray="18 12"' : ''} stroke-linejoin="round"/>`;
        p.forEach((q) => { o += `<circle cx="${q[0]}" cy="${q[1]}" r="9" fill="#fff" stroke="${sr.color}" stroke-width="5"/>`; });
      });
    };
    const hasAV = pts.some((p) => p.a != null || p.v != null), hasRef = pts.some((p) => p.refs.some((y) => y != null));
    const top1 = 140, split = hasAV && hasRef, bot1 = split ? 520 : 940, top2 = split ? 640 : 140, bot2 = 940;
    if (hasAV) panel(top1, bot1, [
      { name: 'Current', axis: 'a', color: NAVY, ys: pts.map((p) => p.a) },
      { name: 'Voltage', axis: 'v', color: SEA, dash: true, ys: pts.map((p) => p.v) },
    ], { key: 'a', label: 'Current (A)', color: NAVY, zero: true }, { key: 'v', label: 'Voltage (V)', color: SEA, zero: true }, 'Output current and voltage');
    if (hasRef) panel(top2, bot2, Array.from({ length: nRef }, (_, i) => ({ name: `Ref. cell ${i + 1}`, axis: 'r', color: REFC[i % 4], ys: pts.map((p) => p.refs[i]) })),
      { key: 'r', label: 'Potential (mV)', color: MUTED }, null, 'Reference cell potentials');
    pts.forEach((p) => { o += `<text x="${X(p.x)}" y="${bot2 + 46}" font-size="28" fill="${INK}" text-anchor="middle">${fmt(p.x)} %</text>`; });
    o += `<text x="${(L + W - R) / 2}" y="${H - 24}" font-size="28" font-weight="700" fill="${MUTED}" text-anchor="middle">System output (manual mode)</text>`;
    return { svg: o + '</svg>', w: W, h: H };
  }


  // ---------- which sections go in the report ----------
  /** True unless the section was unticked on the Create report page. */
  /** True when any MGPS unit has its details filled in (panel location, input, output, type, serial…) or a control unit photo. */
  const MANUAL_NA = 'Manual mode tests N/A due to output failure.';
  /** What the report says when the manual mode table is empty ('' = say nothing). */
  const manualNA = (tt) => (tt && tt.manualNA != null ? String(tt.manualNA).trim() : MANUAL_NA);
  function mgpsGiven(job) {
    const units = (job && job.mgpsUnits) || [];
    return units.some((u) => (u.fields || []).some((f) => String(f[1] || '').trim())) || ((job && job.photos) || []).some((p) => p.section === 'mgps_unit');
  }
  /** Systems that actually go in the report: MGPS is left out when no MGPS system description was given. */
  function effInclude(job) {
    const inc = (job && job.include) || { iccp: true, mgps: true };
    return { ...inc, iccp: !!inc.iccp, mgps: !!inc.mgps && mgpsGiven(job) };
  }
  /** Cover "Systems" line, without a system that is left out of the report. */
  function coverSystems(job) {
    const inc = effInclude(job), v = String(((job && job.cover) || {}).systems || '').trim();
    if (!v || isAutoSys(v)) return sysWords(inc.iccp, inc.mgps ? afSystems(job) : []) || v;
    let out = v;
    if (!inc.mgps) out = out.replace(/\s*(and|&|\+|,)\s*(MGPS|ICAF)\b|\b(MGPS|ICAF)\s*(and|&|\+|,)\s*/i, '').trim();
    if (!inc.iccp) out = out.replace(/\s*(and|&|\+|,)\s*ICCP\b|\bICCP\s*(and|&|\+|,)\s*/i, '').trim();
    return out || v;
  }
  const sectionOn = (job, key) => !((job && job.omit) || {})[key] && !(/^mgps/.test(key) && !effInclude(job).mgps);
  /** The report's sections in order, for the tick list: { key, label }. ICCP testing is listed per unit. */
  // ---------- MGPS and ICAF: each antifouling unit (job.mgpsUnits) is one or the other; a vessel can have both ----------
  const AF = ['MGPS', 'ICAF'];
  const AF_SEC = /^(mgps_unit|mgps_inspection|mgps_tests)$/, AF_TEXT = /^(findingsMgps|mgpsDesc|mgpsDescNote|mgpsInspection|mgpsInspectionNote|mgpsTesting|mgpsTestingNote)$/;
  const sysOf = (u) => (u && u.sys === 'ICAF' ? 'ICAF' : 'MGPS');
  const afUnits = (job) => (job && job.mgpsUnits) || [];
  const afHas = (job, name) => afUnits(job).some((u) => sysOf(u) === name);
  const isICAF = (job) => afHas(job, 'ICAF') && !afHas(job, 'MGPS');
  const isMixed = (job) => afHas(job, 'ICAF') && afHas(job, 'MGPS');
  const afUnitOf = (job, p) => Math.min(p.unit || 0, Math.max(0, afUnits(job).length - 1));
  const described = (job, i) => (((afUnits(job)[i] || {}).fields) || []).some((f) => String(f[1] || '').trim()) || ((job && job.photos) || []).some((p) => p.section === 'mgps_unit' && afUnitOf(job, p) === i);
  /** The antifouling systems that go in the report: those with something in their system description. */
  const afSystems = (job) => AF.filter((n) => afUnits(job).some((u, i) => sysOf(u) === n && described(job, i)));
  /** Photos of a system left out of the report are left out too. */
  const afPhotoOn = (job, p) => !AF_SEC.test(p.section) || !isMixed(job) || afSystems(job).includes(sysOf(afUnits(job)[afUnitOf(job, p)]));
  const listWords = (xs) => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1] : xs[0] || '');
  /** "ICCP, MGPS and ICAF". */
  const sysWords = (iccp, af) => listWords([...(iccp ? ['ICCP'] : []), ...af]);
  const AUTO_SYS = [true, false].flatMap((i) => [[], ['MGPS'], ['ICAF'], ['MGPS', 'ICAF']].map((x) => sysWords(i, x)));
  const isAutoSys = (v) => AUTO_SYS.includes(String(v || '').trim());
  const ticked = (job) => ((job.include || {}).mgps ? AF.filter((n) => (afUnits(job).length ? afHas(job, n) : n === 'MGPS')) : []);
  const jobSystems = (job) => sysWords((job.include || {}).iccp, ticked(job));
  /** Name of one unit away from the System Description: "ICAF", or its title when there are several of that system. */
  const afName = (job, i) => { const n = sysOf(afUnits(job)[i]); return afUnits(job).filter((u) => sysOf(u) === n).length > 1 ? afUnits(job)[i].title || `${n} unit ${i + 1}` : n; };
  const HOLD = '\uE000'; // sits inside plate details, so what is typed there is never reworded
  const toICAF = (s) => String(s).replace(/(?<![A-Za-z])MGPS?(?= systems?\b)/g, 'ICAF').replace(/(?<![A-Za-z])MGPS(?![A-Za-z])/g, 'ICAF');
  const toMGPS = (s) => String(s).replace(/(?<![A-Za-z])ICAF(?= systems?\b)/g, 'MGP').replace(/(?<![A-Za-z])ICAF(?![A-Za-z])/g, 'MGPS');
  /** Ready-made wording for a vessel with both. */
  const toBoth = (s) => String(s).replace(/the MGP system output/g, 'the MGPS and ICAF system outputs').replace(/the MGP system\b/g, 'the MGPS and ICAF systems').replace(/MGPS anodes and control unit\b/g, 'MGPS and ICAF anodes and control units').replace(/MGPS control unit and/g, 'MGPS and ICAF control units and').replace(/the MGPS (?=“)/g, 'the MGPS and ICAF ');
  /** Both are ticked but only one goes in the report: ready-made wording names that one. */
  function soleSystem(job) {
    const on = afSystems(job); if (!isMixed(job) || on.length !== 1) return job;
    const f = (v) => { const x = v.replace(/the MGPS and ICAF system outputs/g, 'the MGP system output').replace(/the MGPS and ICAF systems/g, 'the MGP system').replace(/MGPS and ICAF anodes and control units/g, 'MGPS anodes and control unit').replace(/MGPS and ICAF control units and/g, 'MGPS control unit and').replace(/the MGPS and ICAF (?=“)/g, 'the MGPS '); return x === v || on[0] === 'MGPS' ? x : toICAF(x); };
    Object.keys(job.text || {}).forEach((k) => { if (typeof job.text[k] === 'string') job.text[k] = job.text[k].split('\n').map(f).join('\n'); });
    return job;
  }
  const defaultFor = (s, job) => (isMixed(job) ? toBoth(s) : isICAF(job) ? toICAF(s) : s);
  /** Fixed wording in the name this report uses. */
  const nameText = (s, job) => (isICAF(job) ? toICAF(s) : String(s)).split(HOLD).join('');
  /** On a copy used to build a report: protect details that must print exactly as typed. */
  function holdPlates(job) {
    if (!afHas(job, 'ICAF')) return job;
    const h = (v) => (typeof v === 'string' ? v.replace(/M(?=GP)/g, 'M' + HOLD) : Array.isArray(v) ? v.map(h) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, h(x)])) : v);
    for (const k of ['iccpUnits', 'mgpsUnits']) (job[k] || []).forEach((u) => { u.fields = h(u.fields); u.hull = h(u.hull); u.anodes = h(u.anodes); });
    job.vessel = h(job.vessel); job.spares = h(job.spares); job.ancillary = h(job.ancillary);
    if (job.sv) { job.sv.need = h(job.sv.need); job.sv.alarms = h(job.sv.alarms); }
    if (job.cover) for (const k of Object.keys(job.cover)) if (k !== 'systems' || !isAutoSys(job.cover[k])) job.cover[k] = h(job.cover[k]);
    // everything written in a box: the engineer may well mean the other system
    job.text = h(job.text); job.subtitle = h(job.subtitle); (job.mgpsUnits || []).forEach((u) => { u.title = h(u.title); });
    (job.photos || []).forEach((p) => { p.title = h(p.title); p.caption = h(p.caption); });
    ((job.tests || {}).mgps || []).forEach((m) => { if (m) m.insp = h(m.insp); });
    if (job.sv) ['fault', 'testsNote', 'work', 'tests', 'status'].forEach((k) => { job.sv[k] = h(job.sv[k]); });
    return job;
  }
  /** Build one system's sections: for the length of fn the job holds that system's units, readings, text and photos only. */
  function withSystem(job, name, fn) {
    const idx = afUnits(job).map((u, i) => i).filter((i) => sysOf(job.mgpsUnits[i]) === name), T = job.text || {}, tests = job.tests || {};
    const was = { units: job.mgpsUnits, mgps: tests.mgps, photos: job.photos, split: job.textSplit, text: { ...T } }, keys = [...new Set(Object.keys(T).map((k) => k.split('@')[0]).filter((k) => AF_TEXT.test(k)))];
    const at = (k, i) => was.text[i ? `${k}@${i}` : k];
    job.mgpsUnits = idx.map((i) => was.units[i]); tests.mgps = idx.map((i) => (was.mgps || [])[i]);
    Object.keys(T).forEach((k) => { if (AF_TEXT.test(k.split('@')[0])) delete T[k]; });
    keys.forEach((k) => idx.forEach((i, n) => { if (at(k, i) != null) T[n ? `${k}@${n}` : k] = at(k, i); }));
    job.photos = (was.photos || []).filter((p) => !AF_SEC.test(p.section) || idx.includes(Math.min(p.unit || 0, was.units.length - 1))).map((p) => (AF_SEC.test(p.section) ? { ...p, unit: idx.indexOf(Math.min(p.unit || 0, was.units.length - 1)) } : p));
    job.textSplit = { ...was.split, findingsMgps: true, mgpsDesc: true, mgpsInspection: true, mgpsTesting: true };
    try { fn(); } finally {
      job.mgpsUnits = was.units; tests.mgps = was.mgps; job.photos = was.photos; job.textSplit = was.split;
      Object.keys(T).forEach((k) => delete T[k]); Object.assign(T, was.text);
    }
  }
  /** Run fn once for the job, or once per system when the vessel has both; wrap(name, run) lets the caller reword what was written. */
  function eachSystem(job, fn, wrap) {
    if (!isMixed(job)) { fn(); return; }
    afSystems(job).forEach((n) => wrap(n, () => withSystem(job, n, fn)));
  }
  const reword = (o, k, f) => { if (o && typeof o[k] === 'string') o[k] = f(o[k]); };
  /** One unit's own words follow its system: title, inspection text, its text boxes and its photos. */
  function nameUnit(job, i) {
    const f = sysOf(job.mgpsUnits[i]) === 'ICAF' ? toICAF : toMGPS, T = job.text || {};
    reword(job.mgpsUnits[i], 'title', f);
    const m = ((job.tests || {}).mgps || [])[i]; Object.keys((m && m.insp) || {}).forEach((k) => reword(m.insp, k, f));
    Object.keys(T).forEach((k) => { const [b2, n] = k.split('@'); if (AF_TEXT.test(b2) && (+n || 0) === i) reword(T, k, f); });
    (job.photos || []).forEach((p) => { if (AF_SEC.test(p.section) && afUnitOf(job, p) === i) ['title', 'caption', 'noteDone'].forEach((k) => reword(p, k, f)); });
  }
  /** Settle which system each unit is. Typed words are left alone, except the once when a job turns out to be ICAF only. */
  function applySysName(job) {
    if (!job) return job;
    const us = afUnits(job);
    if (job.mgpsName === 'ICAF') us.forEach((u) => { u.sys = 'ICAF'; }); // chosen in version 4.5
    delete job.mgpsName;
    const cs = String((job.cover || {}).systems || '');
    const found = /(?<![A-Za-z])ICAF(?![A-Za-z])/.test(cs) && !/MGPS/.test(cs) && us.length > 0 && !us.some((u) => u.sys);
    if (found) us.forEach((u) => { u.sys = 'ICAF'; });
    if (us.some((u) => u.sys)) { const only = us.filter((u) => u.sys).every((u) => u.sys === 'ICAF') ? 'ICAF' : 'MGPS'; us.forEach((u) => { if (!u.sys) u.sys = only; }); }
    us.forEach((u) => { if (sysOf(u) === 'ICAF' && /^MGPS UNIT \d+$/i.test(u.title || '')) u.title = toICAF(u.title); });
    return found ? renameSystem(job) : job;
  }
  /** The one time existing words change: when the job is switched between MGPS only and ICAF only. */
  function renameSystem(job) {
    const f = isICAF(job) ? (v) => toICAF(v.replace(/MGPS and ICAF/g, 'ICAF')) : toMGPS;
    Object.keys(job.text || {}).forEach((k) => reword(job.text, k, f));
    reword(job.cover, 'systems', f); reword(job, 'subtitle', f);
    afUnits(job).forEach((u, i) => nameUnit(job, i));
    (job.photos || []).forEach((p) => ['title', 'caption', 'noteDone'].forEach((k) => reword(p, k, f)));
    if (job.sv) { ['fault', 'testsNote', 'work'].forEach((k) => reword(job.sv, k, f)); (job.sv.tests || []).forEach((r) => ['u', 't', 'r'].forEach((k) => reword(r, k, f))); }
    return job;
  }
  /** Ready-made wording, named for this job (or for one antifouling unit) as it is added. */
  const readyText = (s, job, unit) => (isMixed(job) && unit != null ? (sysOf(afUnits(job)[unit]) === 'ICAF' ? toICAF(s) : s) : defaultFor(s, job));

  // ---------- service and fault-finding extras: every one is off until ticked ----------
  const SV_PARTS = [['fault', 'Reported fault and alarms'], ['tests', 'Fault-finding tests'], ['work', 'Work carried out and parts'], ['status', 'Final status of each unit']];
  const isService = (job) => !!job && job.type !== 'DD' && (job.visit === 'SV' || SV_PARTS.some(([k]) => (((job.sv || {}).on) || {})[k]));
  const svOn = (job, k) => isService(job) && !!(((job.sv || {}).on) || {})[k];
  const svTxt = (v) => String(v == null ? '' : v).trim();
  /** Units on this job, for the status table: [key, name]. */
  function svUnits(job) {
    const inc = effInclude(job);
    return [...(inc.iccp ? (job.iccpUnits || []).map((u, i) => ['iccp' + i, (job.iccpUnits.length > 1 ? iccpPos(job, i) + ' ' : '') + 'ICCP']) : []), ...(inc.mgps ? afUnits(job).map((u, i) => ['mgps' + i, afName(job, i)]).filter((x, i) => afSystems(job).includes(sysOf(afUnits(job)[i]))) : [])];
  }
  /** What a service section holds, in one form used by the Word report, the PDF and the preview. Null when off or empty. */
  function svSection(job, k) {
    const sv = (job && job.sv) || {}, out = [];
    const on = svOn(job, k === 'need' ? 'work' : k); if (!on) return null;
    const text = (v) => { if (svTxt(v)) out.push({ text: v }); };
    const table = (title, head, rows, w) => { if (!rows.length) return; const keep = head.map((h, i) => i > 1 || rows.some((r) => svTxt(r[i] && r[i].t != null ? r[i].t : r[i]))); const W0 = w.filter((x, i) => keep[i]).reduce((a, b) => a + b, 0); const ws = w.filter((x, i) => keep[i]).map((x) => Math.floor(x * 9027 / W0)); ws[ws.length - 1] += 9027 - ws.reduce((a, b) => a + b, 0); out.push({ title, head: head.filter((x, i) => keep[i]), rows: rows.map((r) => r.filter((x, i) => keep[i])), w: ws }); };
    if (k === 'fault') {
      text(sv.fault);
      table('ALARMS PRESENT', ['System', 'Alarm or message'], (sv.alarms || []).filter((r) => svTxt(r.a)).map((r) => [r.u, r.a]), [2600, 6427]);
    } else if (k === 'tests') {
      table('FAULT-FINDING TESTS', ['System', 'Test or check', 'Result', 'Outcome'], (sv.tests || []).filter((r) => svTxt(r.t) || svTxt(r.r)).map((r) => [r.u, r.t, r.r || '\u2013', { t: r.o || '\u2013', bad: r.o === 'Fault found' }]), [1500, 3000, 3127, 1400]);
      text(sv.testsNote);
    } else if (k === 'work') text(sv.work);
    else if (k === 'need') table('PARTS REQUIRED', ['Qty', 'Part', 'Needed for'], (sv.need || []).filter((r) => svTxt(r.p)).map((r) => [r.q, r.p, r.f || '\u2013']), [1100, 4427, 3500]);
    else if (k === 'status') table('SYSTEM STATUS ON DEPARTURE', ['System', 'Status', 'Notes'], svUnits(job).map(([id, nm]) => [nm, (sv.status || {})[id] || {}]).filter((r) => svTxt(r[1].s)).map(([nm, s]) => [nm, { t: s.s, bad: s.s === 'Out of service' }, s.n || '\u2013']), [2200, 2400, 4427]);
    return out.length ? out : null;
  }
  /** Automatic mode readings: one set, or two with captions when "before and after" is ticked. */
  function autoSets(tt) {
    const full = (a) => a && [a.output, a.current, a.voltage, ...(a.refs || [])].some((v) => svTxt(v));
    const sets = [{ au: tt.auto || {}, cap: tt.auto1Cap == null ? 'As found' : tt.auto1Cap }, ...(tt.auto2On ? [{ au: tt.auto2 || {}, cap: tt.auto2Cap == null ? 'After repair or adjustment' : tt.auto2Cap }] : [])].filter((x) => full(x.au));
    return tt.auto2On ? sets : sets.map((x) => ({ au: x.au, cap: '' }));
  }
  /** The output the load share test was run at: 20 % unless changed. */
  const loadPct = (tt) => String((tt && tt.loadPct) == null ? '' : tt.loadPct).replace(/%/g, '').trim() || '20';
  const NA_TEXT = 'Not applicable due to the system being in fault.';
  /** The "not applicable" line for auto, load or alarm, when ticked. */
  const naLine = (tt, k) => (tt && tt.na && tt.na[k] ? svTxt(tt.naText == null ? NA_TEXT : tt.naText) || NA_TEXT : '');
  function reportSections(job) {
    const inc = effInclude(job), af = isMixed(job) ? listWords(afSystems(job)) : 'MGPS', out = [], add = (key, label, ok = true) => { if (ok) out.push({ key, label }); };
    add('purpose', 'Purpose of Attendance');
    const iccpUnits = (job.iccpUnits && job.iccpUnits.length) ? job.iccpUnits : [{}];
    if (job.type === 'DD') {
      add('findings', 'Findings on Arrival');
      add('iccpDesc', 'ICCP System Description', inc.iccp);
      add('dockBottom', 'Dock Bottom Inspection', inc.iccp); add('replacement', 'Hull Equipment Replacement', inc.iccp);
      add('cofferdams', job.cofferdamTitle || 'Cofferdams', inc.iccp); add('undocking', 'ICCP Undocking Tests', inc.iccp);
      add('mgpsDesc', af + ' System Description', inc.mgps);
    } else {
      add('iccpDesc', 'ICCP System Description', inc.iccp);
      add('mgpsDesc', af + ' System Description', inc.mgps);
      if (svOn(job, 'fault')) add('svFault', 'Reported Fault');
      add('findings', 'Findings on Arrival');
      if (svOn(job, 'tests')) add('svTests', 'Fault Finding');
      if (inc.iccp) iccpUnits.forEach((u, ui) => add('iccpTesting@' + ui, 'ICCP System Testing' + (iccpUnits.length > 1 ? ' \u2013 ' + iccpPos(job, ui) : '')));
    }
    add('mgpsInspection', af + ' Inspection', inc.mgps); add('mgpsTesting', af + ' Output Tests', inc.mgps);
    if (job.type !== 'DD') add('cellPlot', 'Cell Plot', inc.iccp);
    if (svOn(job, 'work')) add('svWork', 'Work Carried Out');
    add('spares', 'Spares Used'); if (svOn(job, 'work')) add('svNeed', 'Parts Required');
    add('conclusion', 'Conclusion'); add('recommendations', 'Recommendations');
    add(job.type === 'DD' ? 'additional' : 'photoIndex', job.type === 'DD' ? 'Additional Pictures' : 'Photograph Index');
    return out;
  }
  /** The report section a photo belongs to (so photos of a left-out section leave the Photograph Index too). */
  function photoSectionKey(job, p) {
    const m = { iccp_unit: 'iccpDesc', mgps_unit: 'mgpsDesc', mgps_inspection: 'mgpsInspection', mgps_tests: 'mgpsTesting', cellplot: 'cellPlot',
      dock_bottom: 'dockBottom', replacement: 'replacement', undocking: 'undocking', additional: job.type === 'DD' ? 'additional' : null };
    if (job.type !== 'DD' && (p.section === 'testing' || p.section === 'cofferdams')) return 'iccpTesting@' + (p.unit || 0);
    if (p.section === 'cofferdams') return 'cofferdams';
    return m[p.section] || null;
  }

  function isSplit(job, key) {
    if (isMixed(job) && AF_TEXT.test(key)) return true; // MGPS and ICAF never share a box
    const o = job.textSplit || {};
    return key in o ? !!o[key] : !/^findings/.test(key);
  }

  // ---------- RCV / Inspection checklist (17 questions) ----------
  const CHECKLIST = [
    { q: 'System manufacturer', def: '' },
    { q: 'Serial number', def: '' },
    { q: 'System size', def: '' },
    { q: 'System set point', def: '' },
    { q: 'Type of reference cell', def: '' },
    { q: 'Area sailing in', def: '' },
    { q: 'Is the vessel fitted with sacrificial anodes?', def: '' },
    { q: 'Have any repairs or modifications been carried out?', def: '', bad: /^yes/i },
    { q: 'When is the next scheduled dry docking?', def: '' },
    { q: 'Is the panel secure?', def: '', bad: /^no/i },
    { q: 'Is the panel damaged in any way?', def: '', bad: /^yes/i },
    { q: 'Check fuses ' + NDASH + ' have any fuses blown?', def: '', bad: /^yes/i },
    { q: 'Are there any loose connections in internal wiring?', def: '', bad: /^yes/i },
    { q: 'Are the mains input connections secure?', def: '', bad: /^no/i },
    { q: 'Are the anode connections secure?', def: '', bad: /^no/i },
    { q: 'Are the reference cell connections secure?', def: '', bad: /^no/i },
    { q: 'Is there evidence of water ingress in cofferdams?', def: '', bad: /^yes/i },
  ];

  const CELL_LEVELS = {
    Zinc: { ideal: 220, under: 400, over: -50 },
    Silver: { ideal: -850, under: -650, over: -1150 },
  };
  /** 'ideal' | 'under' | 'over' | null */
  function classifyPotential(v, electrode) {
    const L = CELL_LEVELS[electrode] || CELL_LEVELS.Zinc;
    const r = parseReading(v);
    if (r.num == null) return null;
    if (r.num >= L.under) return 'under';
    if (r.num <= L.over) return 'over';
    return 'ok';
  }

  // ---------- Range checks used both for warnings and red text ----------
  /** Earth / negative terminal / screen continuity should be < 0.2 Ω. Returns null if OK, else message. */
  function earthProblem(v) {
    const s = cleanNum(v);
    if (!s) return null;
    if (s.includes('>')) return `"${s}" entered ${NDASH} earth continuity should read < 0.2 Ω (did you mean "<"?)`;
    const r = parseReading(s);
    if (r.ol) return 'O.L. on an earth continuity check means no earth path';
    if (r.num != null && r.op !== '<' && r.num >= 0.2) return `${s} Ω is not below 0.2 Ω`;
    return null;
  }
  /** Anode / reference cell cable insulation: O.L. is good; below 1 MΩ is suspicious. */
  function insulationProblem(v) {
    const s = cleanNum(v);
    if (!s) return null;
    const r = parseReading(s);
    if (r.ol) return null;
    if (r.num != null && r.num < 1e6) return `${s} is a low insulation reading (O.L. or MΩ expected) ${NDASH} possible grounded cable`;
    return null;
  }
  function isEarthRow(label) { return /earth|ground|screen|negative terminal/i.test(label || ''); }

  function nominalVoltage(job) {
    const u = (job.iccpUnits || [])[0];
    if (!u) return null;
    const row = (u.fields || []).find((f) => /^input/i.test(f[0]));
    const m = row && /(\d{3})\s*V/.exec(row[1] || '');
    return m ? +m[1] : null;
  }

  // ---------- Text lint ----------
  function lintText(name, text, out0, go) {
    if (!text) return;
    const out = go ? { push: (w) => out0.push({ ...w, go }) } : out0;
    if (text.includes('!')) out.push({ level: 'warn', where: name, msg: 'Contains an exclamation mark' });
    const noSpace = text.match(/\b\d+(?:\.\d+)?(?:V|A|Hz|mV|ph|Ω|MΩ|kΩ)\b/g);
    if (noSpace) out.push({ level: 'warn', where: name, msg: `Units without a space: ${[...new Set(noSpace)].slice(0, 4).join(', ')}` });
    const abbr = text.match(/\b(stb|s\/b|p\/s|ps)\b/gi); // "Stbd" is an accepted short form
    if (abbr) out.push({ level: 'warn', where: name, msg: `Write Starboard / Port in full (found "${abbr[0]}")` });
    const us = text.match(/\b(color|colored|analyze|analyzed|organize|organized|meter[s]? long|aluminum|gray|realize|realized)\b/gi);
    if (us) out.push({ level: 'warn', where: name, msg: `American spelling: ${us[0]}` });
  }

  /** Returns a list of {level:'error'|'warn'|'info', where, msg}. Never changes the job. */
  /** Where a data path is edited in the app: { step, tab, sel } – used to jump from a check to the box. */
  /** "check me" fields that still matter: the value exists and isn't blank, and its system is shown in the job. */
  function pendingChecks(job) {
    const inc = (job && job.include) || {};
    const val = (p) => p.split('.').reduce((o, k) => (o == null ? o : o[k]), job);
    return ((job && job.unconfirmed) || []).filter((p) => {
      if (/^mgps/i.test(p) && !inc.mgps) return false;
      if (/^(iccpUnits|hullEquipment|ancillary)\b/.test(p) && !inc.iccp) return false;
      const v = val(p); return v != null && String(v).trim() !== '';
    });
  }
  function goTo(path) {
    const sel = `[data-b="${path}"]`;
    let m;
    if ((m = /^tests\.more\.(\d+)\./.exec(path))) return { step: 'tests', tab: 'iccp:' + (+m[1] + 1), sel };
    if ((m = /^tests\.mgps\.(\d+)\./.exec(path))) return { step: 'tests', tab: 'mgps:' + m[1], sel };
    if (/^sv\./.test(path)) return { step: 'tests', tab: 'sv:0', sel: `${sel}, #svPick` };
    if (/^tests\.cellPlot/.test(path)) return { step: 'tests', tab: 'iccp:0', sel: `${sel}, .cposes` };
    if (/^tests\./.test(path)) return { step: 'tests', tab: 'iccp:0', sel };
    if (/^(iccpUnits|mgpsUnits)\./.test(path)) return { step: 'systems', sel };
    if (/^signoff\./.test(path)) return { step: 'signoff', sel };
    if (/^text\./.test(path)) return { step: 'text', sel };
    if (/^photos\./.test(path)) return { step: 'photos', sel };
    return { step: 'job', sel };
  }
  /** Sentences the recorded results support, for the Conclusion and Recommendations. Worked out on the phone from the
      readings alone; each one states what was measured, and nothing is added until it is tapped. */
  function suggest(job) {
    const con = [], rec = [], T = job.tests || {}, inc = effInclude(job), has = (v) => String(v == null ? '' : v).trim() !== '';
    const lowIns = (what, v) => { con.push(`Low insulation resistance was recorded on ${what} (${resistanceText(v)}).`); rec.push(`Investigate and rectify the low insulation resistance on ${what}.`); };
    const uns = (job.iccpUnits && job.iccpUnits.length) ? job.iccpUnits : [{}];
    if (inc.iccp) uns.forEach((u, ui) => {
      const t = ui ? (T.more || [])[ui - 1] : T; if (!t) return;
      if (!sectionOn(job, job.type === 'DD' ? 'undocking' : 'iccpTesting@' + ui)) return;
      const L = iccpLabel(job, ui);
      if (job.type === 'DD') {
        const rows = (t.undocking || []).flatMap((x) => (x.rows || []).map((r) => ({ ...r, group: x.group }))).filter((r) => has(r.value));
        const bad = rows.filter((r) => (isEarthRow(r.no) || /n\/a/i.test(r.type || '') ? earthProblem(r.value) : insulationProblem(r.value)));
        if (rows.length && !bad.length) con.push(`All ${L} hull equipment tested before undocking showed good resistance values.`);
        bad.filter((r) => !isEarthRow(r.no) && !/n\/a/i.test(r.type || '')).forEach((r) => lowIns(`${L} ${String(r.no).toLowerCase()}`, r.value));
        return;
      }
      const sets = autoSets(t), a = (sets[sets.length - 1] || {}).au || {}, bits = [has(a.output) && `${withUnit(a.output, '%')} output`, has(a.current) && withUnit(a.current, 'A'), has(a.voltage) && withUnit(a.voltage, 'V')].filter(Boolean);
      if (bits.length > 1) con.push(`The ${L} system was tested in automatic mode at ${bits.length > 2 ? bits.slice(0, -1).join(', ') + ' and ' + bits[bits.length - 1] : bits.join(' and ')}.`);
      const ins = [...(t.backEmf || []).map((r) => [`${L} anode ${r.n}`, r.res]), ...(t.refCells || []).map((r) => [`${L} reference cell ${r.n}`, r.res])].filter((x) => has(x[1]));
      const badI = ins.filter((x) => insulationProblem(x[1]));
      if (ins.length && !badI.length) con.push(`All ${L} anode and reference cell circuits tested showed good insulation resistance.`);
      badI.forEach((x) => lowIns(x[0], x[1]));
      const ea = (t.earth || []).filter((r) => has(r.v)), badE = ea.filter((r) => earthProblem(r.v));
      if (ea.length && !badE.length) con.push(`All ${L} earth continuity checks were below 0.2 Ω.`);
      badE.forEach((r) => { con.push(`The ${L} earth continuity check “${r.m}” was outside the 0.2 Ω limit (${withUnit(r.v, 'Ω')}).`); rec.push(`Clean and remake the ${L} earth connection “${r.m}” so that it measures below 0.2 Ω.`); });
      const man = (t.manual || []).filter((r) => (r.refs || []).some(has));
      if (man.length > 1) {
        const f = man[0], l = man[man.length - 1], ps = (f.refs || []).map((x, i) => [parseReading(x).num, parseReading((l.refs || [])[i]).num]).filter((p) => p[0] != null && p[1] != null);
        if (ps.length && ps.every((p) => p[1] < p[0])) con.push(`The ${L} reference cells responded correctly to the output current in manual mode.`);
      }
      const ls = (t.loadShare || []).map((r) => parseReading(r.a).num).filter((n) => n != null && n > 0);
      if (ls.length > 1) {
        const mx = Math.max(...ls), mn = Math.min(...ls);
        con.push((mx - mn) / mx <= 0.3 ? `The load is shared evenly between the ${L} anodes.` : `The load is not shared evenly between the ${L} anodes (${mn} A to ${mx} A).`);
      }
      const wi = CHECKLIST.findIndex((c) => /water ingress/i.test(c.q));
      if (/^yes/i.test(((t.checklist || [])[wi] || {}).a || '')) { con.push(`Evidence of water ingress was found in the ${L} cofferdams.`); rec.push(`Renew the ${L} cofferdam gaskets and check that the cofferdams stay dry.`); }
    });
    if (inc.iccp && job.type !== 'DD' && T.cellPlot && sectionOn(job, 'cellPlot')) {
      const pts = (T.cellPlot.rows || []).flatMap((r) => [[r.pos, 'Port', r.pOn], [r.pos, 'Stbd', r.sOn]]).map((x) => [`${x[0]} ${x[1]}`, classifyPotential(x[2], T.cellPlot.electrode)]).filter((x) => x[1]);
      const lvl = (k) => pts.filter((x) => x[1] === k).map((x) => x[0]);
      if (pts.length && !lvl('under').length && !lvl('over').length) con.push('With the ICCP system ON, the cell plot shows the hull is within the recommended protection levels.');
      for (const k of ['under', 'over']) if (lvl(k).length) { con.push(`With the ICCP system ON, the cell plot shows ${k}-protection at: ${lvl(k).join(', ')}.`); rec.push(`Repeat the cell plot to confirm the ${k}-protection readings once the ICCP system has been running and the hull potential has settled.`); }
    }
    if (inc.mgps && sectionOn(job, 'mgpsTesting')) (T.mgps || []).forEach((m, mi) => {
      if (!m || mi >= (job.mgpsUnits || []).length) return;
      if (isMixed(job) && !afSystems(job).includes(sysOf(afUnits(job)[mi]))) return;
      const nm = afName(job, mi);
      const rs = (m.anodes || []).map((r) => [r.n, parseReading(r.disp).num, parseReading(r.meas).num]).filter((r) => r[1] != null && r[2] != null), bad = rs.filter((r) => Math.abs(r[1] - r[2]) > 0.5);
      if (rs.length && !bad.length) con.push(`The displayed and measured currents agree on all ${nm} anodes tested.`);
      bad.forEach((r) => { con.push(`${nm} anode ${r[0]} displayed ${r[1]} A but measured ${r[2]} A.`); rec.push(`Investigate the output of ${nm} anode ${r[0]}, where the displayed and measured currents do not agree.`); });
    });
    if (svOn(job, 'work') && sectionOn(job, 'svNeed')) ((job.sv || {}).need || []).forEach((r) => { if (has(r.p)) rec.push(`Supply and fit ${has(r.q) ? r.q + ' × ' : ''}${String(r.p).trim()}${has(r.f) ? ` for the ${String(r.f).trim()}` : ''}.`); });
    return { conclusion: con, recommendations: rec };
  }
  const REF = () => (g.Brand ? g.Brand.ref() : 'Job reference');
  function validate(job) {
    const out = [];
    const t = job.tests || {};
    const v = job.vessel || {};
    if (!v.name) out.push({ level: 'error', where: 'Job', msg: 'Vessel name missing', go: goTo('vessel.name') });
    if (v.imo && !/^\d{7}$/.test(String(v.imo).trim())) out.push({ level: 'warn', where: 'Job', msg: `IMO "${v.imo}" is not 7 digits`, go: goTo('vessel.imo') });
    if (!String((job.cover || {}).engineer || '').trim()) out.push({ level: 'warn', where: 'Job', msg: 'Engineer’s name missing', go: goTo('cover.engineer') });
    if (g.Brand && !g.Brand.isSet()) out.push({ level: 'info', where: 'Header and footer', msg: 'No company header or footer chosen. Pick one in Settings (the cog)' });
    if (!job.dateStart) out.push({ level: 'error', where: 'Job', msg: 'Attendance dates missing', go: goTo('dateStart') });
    if (job.dateEnd && job.dateStart && job.dateEnd < job.dateStart) out.push({ level: 'error', where: 'Job', msg: 'End date is before start date', go: goTo('dateEnd') });
    if (!(job.cover || {}).caRef) out.push({ level: 'warn', where: 'Job', msg: `${REF()} missing`, go: goTo('cover.caRef') });
    for (const [k, lab] of [['caRef', REF()], ['yourRef', 'Your reference']]) if (/^\s*(tbc|tba|tbd|\?+|n\/?a)\s*$/i.test((job.cover || {})[k] || '')) out.push({ level: 'warn', where: 'Job', msg: `${lab} is still "${job.cover[k]}"`, go: goTo('cover.' + k) });
    if (!String((job.cover || {}).customer || '').trim()) out.push({ level: 'warn', where: 'Job', msg: 'Customer missing (the cover has no Customer row)', go: goTo('cover.customer') });
    const seen = {};
    for (const [k, val] of Object.entries(job.text || {})) for (const line of String(val || '').split(/\r?\n/)) {
      const n = line.replace(/^[-•*▪]\s*|^\d+[.)]\s*/, '').replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase();
      if (n.length < 40) continue;
      if (seen[n] && seen[n] !== 'reported') { out.push({ level: 'warn', where: 'Text', msg: `The same paragraph appears twice ("${line.trim().slice(0, 60)}…")`, go: goTo('text.' + k) }); seen[n] = 'reported'; }
      else if (!seen[n]) seen[n] = k;
    }

    // Empty sections print as a bare heading
    const anyText = (re) => Object.entries(job.text || {}).some(([k, val]) => re.test(k.split('@')[0]) && String(val || '').trim());
    SV_PARTS.forEach(([k, lab]) => { if (svOn(job, k) && !svSection(job, k) && !(k === 'work' && (svSection(job, 'need') || (job.spares || []).some((r) => r[1])))) out.push({ level: 'info', where: 'Service details', msg: `${lab} is ticked but empty, so it is left out`, go: goTo('sv.' + k) }); });
    if (sectionOn(job, 'findings') && !anyText(/^findings/)) out.push({ level: 'warn', where: 'Findings on Arrival', msg: 'Nothing written yet', go: goTo('text.findings') });
    if (sectionOn(job, 'conclusion') && !anyText(/^conclusion$/)) out.push({ level: 'warn', where: 'Conclusion', msg: 'Nothing written yet. Suggestions from your results are under the box', go: goTo('text.conclusion') });
    if (sectionOn(job, 'recommendations') && !anyText(/^recommendations$/)) out.push({ level: 'warn', where: 'Recommendations', msg: 'Nothing written yet', go: goTo('text.recommendations') });
    // A bad result the text never mentions
    const allText = Object.entries(job.text || {}).filter(([k]) => /^(findings|conclusion|recommendations|testing|undocking)/.test(k)).map((x) => x[1]).join(' ');
    if (suggest(job).conclusion.some((x) => /^Low insulation/.test(x)) && !/insulation|megger|low resist|ground(ed|ing)? cable|MΩ|kΩ/i.test(allText)) out.push({ level: 'warn', where: 'Conclusion', msg: 'A low insulation reading was recorded but the text doesn’t mention it', go: goTo('text.conclusion') });
    // System description gaps
    if (effInclude(job).iccp && sectionOn(job, 'iccpDesc')) (job.iccpUnits || []).forEach((u, ui) => {
      const gaps = (u.fields || []).map((f, fi) => [f, fi]).filter(([f]) => /serial|input|output/i.test(f[0] || '') && !String(f[1] || '').trim());
      if (gaps.length) out.push({ level: 'warn', where: `Systems (${u.title || 'ICCP UNIT ' + (ui + 1)})`, msg: `${gaps.map(([f]) => f[0]).join(', ')} not filled in`, go: goTo(`iccpUnits.${ui}.fields.${gaps[0][1]}.1`) });
    });
    if (!((job.signoff || {}).photoId || ((job.signoff || {}).pages || []).length)) out.push({ level: 'info', where: 'On-board report', msg: 'The signed on-board report is not attached', go: { step: 'signoff', sel: '[data-ob="cam"]' } });

    // Copied fields not yet confirmed
    // "check me" fields, one warning per page (and per unit on the Tests page), in the order they appear
    const groups = new Map();
    for (const p of pendingChecks(job)) {
      const g = goTo(p), k = g.step + '|' + (g.tab || '');
      if (!groups.has(k)) groups.set(k, { g, paths: [] });
      groups.get(k).paths.push(p);
    }
    for (const { g, paths } of groups.values()) {
      const tabName = !g.tab ? '' : /^mgps/.test(g.tab) ? (((job.mgpsUnits || [])[+g.tab.split(':')[1]] || {}).title || 'MGPS')
        : (((job.iccpUnits || [])[+g.tab.split(':')[1]] || {}).title || 'ICCP UNIT ' + (+g.tab.split(':')[1] + 1));
      const where = { job: 'Job details', systems: 'Systems', tests: 'Tests', signoff: 'On-board report', text: 'Text', photos: 'Photos' }[g.step] + ((job.iccpUnits || []).length > 1 || /^mgps/.test(g.tab || '') ? (tabName ? ` (${tabName})` : '') : '');
      const n = paths.length, what = job.military ? 'copied field(s)' : g.step === 'tests' ? 'reading(s) filled in from photos' : 'field(s) copied or read by ⁣AI⁣';
      out.push({ level: 'warn', where, msg: `${n} ${what} not confirmed yet (marked "check me"). Tap › to go through them one by one.`,
        go: { ...g, sel: '.chk.need, ' + g.sel, checks: true }, act: { name: 'confirmsome', label: `✓ Mark these ${n} as checked`, paths } });
    }

    // Same serial on ICCP and MGPS
    const serialOf = (units) => (units || []).map((u) => ((u.fields || []).find((f) => /serial/i.test(f[0])) || [])[1]).filter(Boolean).map((s) => s.trim().toUpperCase());
    const iS = serialOf(job.iccpUnits), mS = serialOf(job.mgpsUnits);
    ticked(job).filter((n) => !afSystems(job).includes(n)).forEach((n) => { const at = Math.max(0, afUnits(job).findIndex((u) => sysOf(u) === n));
      out.push({ level: 'info', where: 'Systems', msg: `No ${n} system description given, so ${n} is left out of the report (description, inspection, output tests and the ${n} findings). Fill in the ${n} unit details to include it.`, go: { step: 'systems', sel: `[data-b^="mgpsUnits.${at}.fields"]` } }); });
    if (job.include?.iccp && job.include?.mgps) for (const s of iS) if (mS.includes(s)) out.push({ level: 'warn', where: 'Systems', msg: `Same serial number "${s}" on ICCP and MGPS units ${NDASH} check (copied template?)`, go: { step: 'systems', sel: '[data-b^="mgpsUnits.0.fields"]' } });

    // Days billed vs attendance dates
    const days = daysInclusive(job.dateStart, job.dateEnd);
    const so = job.signoff || {};
    if (so.days && days && +so.days !== days) out.push({ level: 'warn', where: 'Sign-off', msg: `Sign-off sheet says ${so.days} day(s) but the attendance dates cover ${days} day(s)`, go: goTo('signoff.days') });
    if (so.attendanceDates && job.dateStart) {
      const nums = (so.attendanceDates.match(/\d{1,2}/g) || []).map(Number);
      const a = parseISO(job.dateStart), b = parseISO(job.dateEnd) || a;
      if (nums.length && !nums.includes(a.getUTCDate())) out.push({ level: 'warn', where: 'Sign-off', msg: `Sign-off attendance dates "${so.attendanceDates}" do not include the start day ${a.getUTCDate()}`, go: goTo('signoff.attendanceDates') });
      else if (nums.length > 1 && !nums.includes(b.getUTCDate())) out.push({ level: 'warn', where: 'Sign-off', msg: `Sign-off attendance dates "${so.attendanceDates}" do not include the end day ${b.getUTCDate()}`, go: goTo('signoff.attendanceDates') });
    }
    if (so.vessel && v.name && so.vessel.trim().toUpperCase() !== v.name.trim().toUpperCase()) out.push({ level: 'warn', where: 'Sign-off', msg: `Sign-off vessel "${so.vessel}" differs from job vessel "${v.name}"`, go: goTo('signoff.vessel') });
    if (so.caRef && job.cover?.caRef && so.caRef.replace(/\D/g, '') !== String(job.cover.caRef).replace(/\D/g, '')) out.push({ level: 'warn', where: 'Sign-off', msg: `Sign-off reference "${so.caRef}" differs from the report’s "${job.cover.caRef}"`, go: goTo('signoff.caRef') });

    // Per-unit ICCP tests (unit 1 lives in job.tests, further units in job.tests.more)
    const iccpUnits = (job.iccpUnits && job.iccpUnits.length) ? job.iccpUnits : [{}];
    iccpUnits.forEach((uu, ui) => {
      const t = ui ? ((job.tests || {}).more || [])[ui - 1] : (job.tests || {});
      if (!t) return;
      if (!sectionOn(job, job.type === 'DD' ? 'undocking' : 'iccpTesting@' + ui)) return; // left out of the report
      const W = (w) => (iccpUnits.length > 1 ? `${w} (${uu.title || 'ICCP UNIT ' + (ui + 1)})` : w);
      const nomU = nominalVoltage({ iccpUnits: [iccpUnits[ui]] });
      const B = ui ? `tests.more.${ui - 1}` : 'tests', G = (p) => ({ step: 'tests', tab: 'iccp:' + ui, sel: p.endsWith('*') ? `[data-b^="${B}.${p.slice(0, -1)}"]` : `[data-b="${B}.${p}"]` });
    // Undocking tests
    (t.undocking || []).forEach((grp, gi) => (grp.rows || []).forEach((r, ri) => {
      const p = isEarthRow(r.no) || /n\/a/i.test(r.type || '') ? earthProblem(r.value) : insulationProblem(r.value);
      if (p) out.push({ level: 'error', where: W('Undocking tests'), msg: `${r.no}: ${p}`, go: G(`undocking.${gi}.rows.${ri}.value`) });
    }));
    // RCV tests
    (t.earth || []).forEach((r, i) => { const p = earthProblem(r.v); if (p) out.push({ level: 'error', where: W('Earth continuity'), msg: `${r.m}: ${p}`, go: G(`earth.${i}.v`) }); });
    (t.backEmf || []).forEach((r, i) => { const p = insulationProblem(r.res); if (p) out.push({ level: 'error', where: W('Anode back EMF'), msg: `Anode ${r.n}: ${p}`, go: G(`backEmf.${i}.res`) }); });
    (t.refCells || []).forEach((r, i) => { const p = insulationProblem(r.res); if (p) out.push({ level: 'error', where: W('Reference cells'), msg: `Ref. cell ${r.n}: ${p}`, go: G(`refCells.${i}.res`) }); });
    const nom = nomU;
    if (nom) (t.mains || []).forEach((r, i) => {
      if (/g$/i.test((r.m || '').trim())) return;
      const n = parseReading(r.v).num;
      if (n != null && Math.abs(n - nom) / nom > 0.1) out.push({ level: 'warn', where: W('Mains input'), msg: `${r.m} = ${n} V is more than 10 % from the ${nom} V nominal input`, go: G(`mains.${i}.v`) });
    });
    if ((t.manual || []).length >= 2) {
      const first = t.manual[0], last = t.manual[t.manual.length - 1];
      (first.refs || []).forEach((x, i) => {
        const a = parseReading(x).num, b = parseReading((last.refs || [])[i]).num;
        if (a != null && b != null && b >= a) out.push({ level: 'warn', where: W('Manual mode'), msg: `Ref. cell ${i + 1} did not fall as output increased (${x} → ${last.refs[i]} mV)`, go: G('manual.*') });
      });
    }
    const loads = (t.loadShare || []).map((r) => parseReading(r.a).num).filter((n) => n != null && n > 0);
    if (loads.length > 1) {
      const mx = Math.max(...loads), mn = Math.min(...loads);
      if ((mx - mn) / mx > 0.3) out.push({ level: 'info', where: W('Load share'), msg: 'Load share differs by more than 30 % between anodes ' + NDASH + ' mention it in the findings', go: G('loadShare.*') });
    }
    if (job.type !== 'DD' && (job.include || {}).iccp) {
      const vals = [...(t.mains || []).map((r) => r.v), ...(t.backEmf || []).map((r) => r.emf), ...(t.refCells || []).map((r) => r.pot), ...Object.values(t.auto || {}).flat(), ...(t.manual || []).flatMap((r) => [r.v, r.a]), ...(t.loadShare || []).map((r) => r.a)];
      if (!vals.some((v) => String(v || '').trim())) out.push({ level: 'info', where: W('Testing'), msg: 'No test readings entered – the report shows comments only for this unit', go: G('mains.*') });
      const un = (t.checklist || []).filter((c) => !String(c.a || '').trim()).length;
      if (un && un < (t.checklist || []).length) out.push({ level: 'warn', where: W('Checklist'), msg: `${un} checklist question(s) not answered`, go: G(`checklist.${(t.checklist || []).findIndex((c) => !String(c.a || '').trim())}.a`) });
    }
    (t.checklist || []).forEach((c, i) => {
      const d = CHECKLIST[i];
      if (d && d.bad && d.bad.test(c.a || '')) out.push({ level: 'info', where: W('Checklist'), msg: `"${d.q}" answered "${c.a}" ${NDASH} make sure the findings explain this`, go: G(`checklist.${i}.a`) });
    });

    });
    // MGPS tests: displayed v measured current (± 0.5 A)
    ((job.tests || {}).mgps || []).forEach((m, mi) => {
      if (!m || !sectionOn(job, 'mgpsTesting')) return;
      const name = (job.mgpsUnits || []).length > 1 ? ` (${((job.mgpsUnits || [])[mi] || {}).title || 'MGPS UNIT ' + (mi + 1)})` : '';
      (m.anodes || []).forEach((r, ai) => {
        const dd = parseReading(r.disp).num, mm = parseReading(r.meas).num;
        if (dd != null && mm != null && Math.abs(dd - mm) > 0.5) out.push({ level: 'warn', where: 'MGPS current' + name, msg: `${r.n}: displayed ${dd} A but measured ${mm} A (more than 0.5 A apart)`, go: goTo(`tests.mgps.${mi}.anodes.${ai}.meas`) });
      });
    });
    const cp = (job.tests || {}).cellPlot;
    if (cp && cp.rows && sectionOn(job, 'cellPlot')) {
      const hits = { under: [], over: [] };
      for (const r of cp.rows) for (const k of ['pOff', 'pOn', 'sOff', 'sOn']) {
        const c = classifyPotential(r[k], cp.electrode);
        if (c === 'under' || c === 'over') hits[c].push(`${r.pos} ${k.startsWith('p') ? 'Port' : 'Stbd'} ${k.endsWith('On') ? 'ON' : 'OFF'} ${r[k]} mV`);
      }
      for (const c of ['under', 'over']) if (hits[c].length) out.push({ level: 'info', where: 'Cell plot', msg: `${hits[c].length} reading(s) show ${c}-protection: ${hits[c].join(', ')}`, go: { step: 'tests', tab: 'iccp:0', sel: '.cposes' } });
    }
    // Photos
    const photos = job.photos || [];
    if (!photos.length) out.push({ level: 'warn', where: 'Photos', msg: 'No photos taken yet', go: { step: 'photos' } });
    const secLabel = (k) => ((((g.AppData || {}).PHOTO_SECTIONS || {})[job.type] || []).find((x) => x.key === k) || {}).label || k;
    photos.forEach((p, i) => { if (!p.title && !p.caption) out.push({ level: 'warn', where: 'Photos', msg: `A photo in "${secLabel(p.section)}" has no title or caption`, go: goTo(`photos.${i}.title`) }); });
    if (!job.vesselPhotoId) out.push({ level: 'warn', where: 'Vessel photo', msg: 'No vessel photo on the cover', go: { step: 'job', sel: '[data-sec="vessel"]' } });

    // Text
    const secName = (key) => {
      const [k, n] = String(key).split('@');
      const list = (g.AppData && g.AppData.TEXT_SECTIONS && g.AppData.TEXT_SECTIONS[job.type]) || [];
      const lab = (list.find((x) => x[0] === k) || [])[1] || k;
      if (n == null) return lab;
      const kind = /mgps/i.test(k) ? 'mgpsUnits' : 'iccpUnits';
      return `${lab} (${((job[kind] || [])[+n] || {}).title || 'unit ' + (+n + 1)})`;
    };
    for (const [k, val] of Object.entries(job.text || {})) lintText(secName(k), val, out, goTo('text.' + k));
    photos.forEach((p, i) => { // jump to whichever box holds the problem
      const inTitle = []; lintText('', p.title || '', inTitle);
      lintText(p.title ? `Photo "${p.title}"` : `Photo in ${secLabel(p.section)}`, (p.title || '') + ' ' + (p.caption || ''), out, goTo(inTitle.length ? `photos.${i}.title` : `photos.${i}.caption`));
    });
    // notes under Photograph Index photos never print – they must be sorted into the text first
    if (job.type !== 'DD') {
      const lost = photos.filter((p) => !['iccp_unit', 'mgps_unit'].includes(p.section) && String(p.caption || '').trim() && p.noteDone !== String(p.caption).trim() && (!photoSectionKey(job, p) || sectionOn(job, photoSectionKey(job, p))));
      if (lost.length) out.push({ level: 'warn', where: 'Text', msg: `${lost.length} photo note${lost.length > 1 ? 's are' : ' is'} not in the report (the Photograph Index shows titles only) – use "Photo notes" at the top of the Text page`, go: { step: 'text', sel: '#photoNotesCard' } });
    }
    return out;
  }

  g.ReportCore = {
    MONTHS, NDASH, MINUS, CHECKLIST, CELL_LEVELS,
    formatDateRange, daysInclusive, monthYear, parseISO, tidyUnits, tidyRating, tidyDate, tidyField, unitFields, isSplit, goTo, coverSystems, pendingChecks, sectionOn, AF, sysOf, isICAF, isMixed, afHas, afSystems, afPhotoOn, afName, ticked, jobSystems, isAutoSys, sysWords, described, defaultFor, soleSystem, toICAF, toMGPS, toBoth, nameUnit, eachSystem, nameText, holdPlates, applySysName, renameSystem, readyText, SV_PARTS, isService, svOn, svUnits, svSection, autoSets, naLine, loadPct, NA_TEXT, mgpsGiven, MANUAL_NA, manualNA, effInclude, reportSections, photoSectionKey, manualChartSVG, vesselPlotSVG, MGPS_INSP, migrate, iccpPos, iccpLabel, descTitle, orderPhotos, cropTo,
    parseReading, withUnit, resistanceText, classifyPotential,
    earthProblem, insulationProblem, isEarthRow, validate, suggest, lintText,
  };
})(typeof window !== 'undefined' ? window : globalThis);
