/* Storage (IndexedDB), photo processing (EXIF orientation baked into pixels) and Claude API calls. */
(function (g) {
  // ---------- IndexedDB ----------
  let dbp;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open('cathelco-reports', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('jobs', { keyPath: 'id' });
        d.createObjectStore('vessels', { keyPath: 'key' });
        d.createObjectStore('photos', { keyPath: 'id' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const s = t.objectStore(store);
      let out;
      Promise.resolve(fn(s)).then((v) => { out = v; });
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
    });
  }
  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const Store = {
    get: (store, key) => tx(store, 'readonly', (s) => req(s.get(key))),
    keys: (store) => tx(store, 'readonly', (s) => req(s.getAllKeys())),
    all: (store) => tx(store, 'readonly', (s) => req(s.getAll())),
    put: (store, val) => tx(store, 'readwrite', (s) => req(s.put(val))),
    del: (store, key) => tx(store, 'readwrite', (s) => req(s.delete(key))),
  };

  // ---------- Photos ----------
  const MAX_SIDE = 1600;
  async function decodeUpright(blob) {
    // createImageBitmap applies the EXIF orientation ("from-image") so the bitmap is already upright.
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (e) { /* fall through */ }
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.style.imageOrientation = 'from-image';
      img.src = url;
      await img.decode();
      return img;
    } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
  }
  function canvasToBlob(c, q = 0.86) { return new Promise((res) => c.toBlob(res, 'image/jpeg', q)); }

  /** Draws the image upright onto a canvas (optionally rotated by extra quarter turns) and re-encodes as JPEG.
      The stored JPEG has no EXIF, so Word can never rotate it again. */
  async function processPhoto(blob, quarterTurns = 0, maxSide = MAX_SIDE) {
    const src = await decodeUpright(blob);
    let w = src.width, h = src.height;
    const s = Math.min(1, maxSide / Math.max(w, h));
    w = Math.round(w * s); h = Math.round(h * s);
    const turns = ((quarterTurns % 4) + 4) % 4;
    const c = document.createElement('canvas');
    c.width = turns % 2 ? h : w; c.height = turns % 2 ? w : h;
    const x = c.getContext('2d');
    x.translate(c.width / 2, c.height / 2);
    x.rotate(turns * Math.PI / 2);
    x.drawImage(src, -w / 2, -h / 2, w, h);
    if (src.close) src.close();
    const out = await canvasToBlob(c);
    const t = document.createElement('canvas');
    const ts = 260 / Math.max(c.width, c.height);
    t.width = Math.round(c.width * ts); t.height = Math.round(c.height * ts);
    t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
    return { blob: out, w: c.width, h: c.height, thumb: t.toDataURL('image/jpeg', 0.7) };
  }

  async function savePhoto(file, meta) {
    const p = await processPhoto(file);
    const id = 'ph-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    await Store.put('photos', { id, blob: p.blob, w: p.w, h: p.h, thumb: p.thumb });
    return { id, w: p.w, h: p.h, thumb: p.thumb, ...meta };
  }
  async function rotatePhoto(id, dir) {
    const rec = await Store.get('photos', id);
    const p = await processPhoto(rec.blob, dir, 99999);
    Object.assign(rec, { blob: p.blob, w: p.w, h: p.h, thumb: p.thumb });
    await Store.put('photos', rec);
    return rec;
  }
  async function photoBytes(id) {
    const rec = await Store.get('photos', id);
    if (!rec) return null;
    return { bytes: new Uint8Array(await rec.blob.arrayBuffer()), w: rec.w, h: rec.h, blob: rec.blob };
  }
  /** Draw an SVG onto a canvas and return PNG bytes for the Word report. */
  async function svgPng(svg, w, h) {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
      const im = new Image(); im.src = url; await im.decode();
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h, ext: 'png' };
    } finally { URL.revokeObjectURL(url); }
  }
  function blobToBase64(blob) {
    return new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  }

  // ---------- Claude API ----------
  /** Saved settings, with the AI service in use filled in as apiKey / model. */
  function settings() {
    let s; try { s = JSON.parse(localStorage.getItem('cr-settings') || '{}'); } catch (e) { s = {}; }
    const a = g.AI && g.AI.current();
    if (g.AI) { s.apiKey = a ? a.key || (a.kind === 'other' ? 'none' : '') : ''; s.model = a ? a.model : ''; }
    return s;
  }
  async function claude({ system, content, maxTokens = 2000 }) {
    const M = g.Military, job = g.__app && g.__app.S.job;
    if ((job && job.military) || (M && M.isLocked())) throw new Error('AI is off in military mode.');
    if (job) job.aiUsed = true;
    const a = g.AI.current();
    if (!a) throw new Error('No AI service set up yet (Settings).');
    if (!navigator.onLine) throw new Error('No signal – try again when online.');
    return g.AI.ask(a, { system, content, maxTokens });
  }
  function extractJSON(text) {
    const s = text.indexOf('{'), e = text.lastIndexOf('}');
    if (s < 0 || e < s) throw new Error('Claude did not return JSON');
    return JSON.parse(text.slice(s, e + 1));
  }

  const HOUSE_STYLE = `You write formal service report text for a marine service engineer who services ICCP (impressed current cathodic protection) and MGPS (marine growth prevention, also called ICAF) systems.
House style: British English; formal, concise, factual; first person singular where the engineer acts ("On arrival, I met the Chief Engineer"); no exclamation marks; units with a space ("440 V, 60 Hz, 3 ph", "50 A", "−850 mV", "< 0.2 Ω"); use a proper minus sign; "Stbd" is an accepted short form for Starboard – leave "Stbd" as written, and do not change "Starboard" to "Stbd"; dates like "3 – 5 December 2026"; "2 × disc anodes".
Never invent facts, readings, serial numbers or recommendations that are not in the notes. Keep every fact, number and condition from the notes.
Formatting convention (keep it): one item per line; lines starting "- " are bullets; lines starting "## " are sub-headings; lines starting "Note: " are callouts; other lines are paragraphs. No markdown other than this.
MGPS and ICAF can both be on one vessel and may refer to different visits: keep each name exactly as the notes have it, never swap one for the other.`;

  const BUL = /^\s*[-•*▪–]\s+/;
  const isBulleted = (t) => String(t || '').split(/\r?\n/).filter((l) => BUL.test(l)).length >= 1;
  /** Safety net: if the notes were bullets, the polished text comes back as "- " lines whatever Claude returned. */
  function keepBullets(before, after) {
    let lines = after.split(/\r?\n/).map((l) => l.replace(/^\s*[•*▪–]\s+/, '- '));
    if (!isBulleted(before) || lines.some((l) => /^- /.test(l))) return lines.join('\n');
    const nIn = String(before).split(/\r?\n/).filter((l) => BUL.test(l)).length;
    let parts = lines.map((l) => l.trim()).filter(Boolean);
    if (parts.length < nIn) parts = parts.join(' ').split(/(?<=[.;])\s+(?=[A-Z0-9“"(])/).filter(Boolean); // one sentence per point
    return parts.map((l) => (/^(##|Note:)/i.test(l) ? l : '- ' + l)).join('\n');
  }
  async function polish(sectionLabel, text, context) {
    const out = await claude({
      system: HOUSE_STYLE,
      maxTokens: 1500,
      content: `Report type: ${context.type}. Vessel: ${context.vessel}. Section: "${sectionLabel}".
Rewrite the engineer's notes below into finished report text for this section, in the house style. Return only the section text.${isBulleted(text) ? `
The notes are a bullet list: keep it a bullet list. Every point must stay on its own line starting with "- " (hyphen and space), in the same order, one point per line. Do not merge points into a paragraph and do not use any other bullet character.` : ''}

NOTES:
${text}`,
    });
    return keepBullets(text, out.trim().replace(/^```[a-z]*\n?|```$/g, '').trim());
  }

  async function polishCaption(title, caption) {
    const out = await claude({
      system: HOUSE_STYLE,
      maxTokens: 400,
      content: `Rewrite this photo caption into one or two short report sentences (no title, no bullets). Return only the sentences, one per line.
Photo title: ${title}
Caption notes: ${caption}`,
    });
    return out.trim();
  }

  async function readSignoff(blob) {
    // Downscale to keep the upload small but legible.
    const p = await processPhoto(blob, 0, 2200);
    const b64 = await blobToBase64(p.blob);
    const text = await claude({
      maxTokens: 1500,
      system: 'You transcribe handwritten "Onboard Service Report" sign-off sheets accurately. Never guess: leave a field empty if it is not legible, and list anything uncertain in "uncertain".',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } },
        { type: 'text', text: `Extract the fields from this sign-off sheet and return JSON only, with these string keys:
customer, vessel, yard (yard / address), system, date, poNo, caRef (the service company's own job reference), attendanceTicks (the attendance type boxes that are ticked, comma separated), workUndertaken, comments (comments / recommendations), spares (spares used, one per line as "qty x description"), days (number of days), attendanceDates, customerName, customerRank, uncertain (list of fields you were unsure of).` },
      ],
    });
    return extractJSON(text);
  }

  g.AppStore = { svgPng, Store, savePhoto, rotatePhoto, photoBytes, processPhoto, blobToBase64, claude, polish, polishCaption, readSignoff, settings, HOUSE_STYLE };
})(window);
