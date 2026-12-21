/* Text page add-on: notes typed under photos that go to the Photograph Index (which shows titles only)
   are sorted into the right report sections. Claude rewrites them in report style and picks the section;
   without signal they can be added as written. Nothing is added until you tick and press "Add". */
(function () {
  const A = window.__app;
  const { S, esc } = A;
  const D = AppData;
  const RC = ReportCore;
  const PN = { items: null, skip: [], err: '', job: null };

  // ---------- which photos, which sections ----------
  const ICCP_ONLY = /^(iccpDesc|dockBottom|replacement|cofferdams|undocking|testing|autoMode|manualMode|loadShare|alarm|cellPlot|findingsIccp)/;
  const kindOf = (key) => (D.UNIT_TEXT.iccpUnits.includes(key) ? 'iccpUnits' : D.UNIT_TEXT.mgpsUnits.includes(key) ? 'mgpsUnits' : null);
  const inc = (j) => j.include || { iccp: true, mgps: true };
  const secLabel = (j, key) => ((D.PHOTO_SECTIONS[j.type] || []).find((s) => s.key === key) || {}).label || key;
  const unitName = (j, kind, ui) => (kind === 'iccpUnits' ? RC.iccpPos(j, ui) + ' ICCP' : ((j[kind] || [])[ui] || {}).title || 'MGPS UNIT ' + (ui + 1));

  /** Photos whose notes don't reach the report: every Photograph Index photo (inspection / RCV) with a note not yet sorted. */
  function pending(j) {
    if (j.type === 'DD') return [];
    return (j.photos || []).filter((p) => !['iccp_unit', 'mgps_unit'].includes(p.section) && String(p.caption || '').trim() && p.noteDone !== String(p.caption).trim());
  }

  /** Report sections a note can go to: { id, label, get(), add(text) }. */
  function targets(j) {
    const out = [], I = inc(j);
    j.text = j.text || {};
    for (const [key, label] of D.TEXT_SECTIONS[j.type] || []) {
      if (/^(purpose|conclusion|recommendations)$/.test(key) || /Note$/.test(key)) continue;
      if ((!I.mgps && /mgps/i.test(key)) || (!I.iccp && ICCP_ONLY.test(key))) continue;
      const kind = kindOf(key), us = kind ? j[kind] || [] : [];
      const perUnit = us.length > 1 && RC.isSplit(j, key);
      (perUnit ? us.map((u, ui) => ui) : [0]).forEach((ui) => {
        const sk = ui ? `${key}@${ui}` : key;
        out.push({ id: perUnit ? `${key}@${ui}` : key, label: perUnit ? `${label} (${unitName(j, kind, ui)})` : label, get: () => j.text[sk] || '', add: (t) => { j.text[sk] = join(j.text[sk], t); } });
      });
    }
    if (I.mgps) {
      const mus = (j.mgpsUnits && j.mgpsUnits.length) ? j.mgpsUnits : [{}];
      mus.forEach((u, ui) => RC.MGPS_INSP.forEach(([k, lab]) => {
        const m = () => { j.tests = j.tests || {}; j.tests.mgps = j.tests.mgps || []; j.tests.mgps[ui] = j.tests.mgps[ui] || { insp: {}, voltage: '', anodes: [] }; j.tests.mgps[ui].insp = j.tests.mgps[ui].insp || {}; return j.tests.mgps[ui].insp; };
        out.push({ id: `insp.${k}@${ui}`, label: `MGPS inspection – ${lab}${mus.length > 1 ? ` (${unitName(j, 'mgpsUnits', ui)})` : ''}`, get: () => ((((j.tests || {}).mgps || [])[ui] || {}).insp || {})[k] || '', add: (t) => { const o = m(); o[k] = join(o[k], t); } });
      }));
    }
    return out;
  }
  function join(cur, t) {
    cur = String(cur || '').trim(); t = String(t || '').trim();
    if (!t || cur.includes(t)) return cur;
    return cur ? cur + '\n' + t : t;
  }

  /** Without Claude: pick the section from the photo section and words in the title / note. */
  function ruleTarget(j, p, T) {
    const has = (id) => T.some((t) => t.id === id);
    const u = p.unit || 0;
    const pick = (key, kind) => { const id = has(`${key}@${u}`) ? `${key}@${u}` : key; return has(id) ? id : null; };
    const txt = `${p.title || ''} ${p.caption || ''}`.toLowerCase();
    if (/^mgps/.test(p.section) || (!inc(j).iccp && /anode/.test(txt))) {
      if (p.section === 'mgps_tests') return pick('mgpsTesting');
      const k = /safety cap|flange/.test(txt) ? 'caps' : /junction/.test(txt) ? 'jbox' : /panel|control unit|display/.test(txt) ? 'panel' : /anode/.test(txt) ? 'anodes' : null;
      if (k && has(`insp.${k}@${u}`)) return `insp.${k}@${u}`;
      return pick('mgpsInspection');
    }
    if (p.section === 'testing') return pick(/auto/.test(txt) ? 'autoMode' : /manual/.test(txt) ? 'manualMode' : /load/.test(txt) ? 'loadShare' : /alarm/.test(txt) ? 'alarm' : 'testing');
    if (p.section === 'cofferdams') return pick('cofferdams');
    if (p.section === 'cellplot') return pick('cellPlot') || pick('findingsOther');
    return pick('findingsOther') || pick('findings');
  }

  // ---------- Claude ----------
  async function sortWithClaude() {
    const j = S.job, P = pending(j), T = targets(j);
    const data = {
      vessel: (j.vessel || {}).name || '', systems: [inc(j).iccp && 'ICCP', inc(j).mgps && 'MGPS'].filter(Boolean),
      photoNotes: P.map((p) => ({ photo: p.id, photoSection: secLabel(j, p.section), unit: p.unit ? unitName(j, /^mgps/.test(p.section) ? 'mgpsUnits' : 'iccpUnits', p.unit) : undefined, title: p.title || '', note: String(p.caption).trim() })),
      reportSections: T.map((t) => ({ id: t.id, label: t.label, currentText: t.get() })),
    };
    const system = AppStore.HOUSE_STYLE + `

TASK: the engineer typed notes under photos. Those photos only appear in the Photograph Index (titles only), so the notes must go into the report text.
For each photo note choose the ONE best report section (by "id" from reportSections) and rewrite the note as report text in house style (usually 1–2 sentences).
- Keep every fact, reading and value the engineer gave; never invent anything. Don't mention "the photograph" or "the picture".
- If several notes belong in the same section, merge them into one item (list all their photo ids) without repeating the same point.
- Don't repeat what that section's currentText already says; if a note adds nothing new, put it in "skip" with a short reason.
- MGPS inspection items: control panel, junction boxes, safety caps, anodes have their own sections – use them.
Return JSON only: {"items":[{"photos":["<photo id>"],"target":"<section id>","text":"<report text>"}],"skip":[{"photo":"<photo id>","why":"<short reason>"}]}`;
    const out = await AppStore.claude({ system, content: [{ type: 'text', text: JSON.stringify(data, null, 1) }], maxTokens: 3000 });
    const s = out.indexOf('{'), e = out.lastIndexOf('}');
    if (s < 0) throw new Error('Claude did not return the sorted notes.');
    const r = JSON.parse(out.slice(s, e + 1));
    const ids = new Set(P.map((p) => p.id)), tids = new Set(T.map((t) => t.id));
    const items = (r.items || []).map((x) => ({ photos: [].concat(x.photos || x.photo || []).filter((id) => ids.has(id)), target: tids.has(x.target) ? x.target : null, text: String(x.text || '').trim(), on: true }))
      .filter((x) => x.photos.length && x.text);
    items.forEach((x) => { if (!x.target) x.target = ruleTarget(j, P.find((p) => p.id === x.photos[0]), T); });
    const covered = new Set(items.flatMap((x) => x.photos)), skip = (r.skip || []).filter((x) => ids.has(x.photo) && !covered.has(x.photo));
    skip.forEach((x) => covered.add(x.photo));
    // anything Claude left out is offered as written, so no note is lost
    P.filter((p) => !covered.has(p.id)).forEach((p) => items.push({ photos: [p.id], target: ruleTarget(j, p, T), text: String(p.caption).trim(), on: true, asWritten: true }));
    PN.items = items; PN.skip = skip; PN.err = '';
  }
  function asWritten() {
    const j = S.job, T = targets(j);
    PN.items = pending(j).map((p) => ({ photos: [p.id], target: ruleTarget(j, p, T), text: String(p.caption).trim(), on: true, asWritten: true }));
    PN.skip = []; PN.err = '';
  }
  function markDone(ids) {
    const set = new Set(ids);
    (S.job.photos || []).forEach((p) => { if (set.has(p.id)) p.noteDone = String(p.caption || '').trim(); });
  }
  function apply() {
    const j = S.job, T = targets(j);
    let n = 0;
    const done = [];
    for (const x of PN.items || []) {
      if (!x.on) continue;
      const t = T.find((tt) => tt.id === x.target);
      if (!t) continue;
      t.add(x.text); n++; done.push(...x.photos);
    }
    done.push(...PN.skip.map((x) => x.photo));
    markDone(done);
    PN.items = null; PN.skip = [];
    A.save(); A.render();
    A.toast(n ? `Added ${n} note${n > 1 ? 's' : ''} to the report text.` : 'Nothing added.');
  }

  // ---------- view ----------
  function card() {
    const j = S.job;
    if (PN.job !== j.id) { PN.items = null; PN.skip = []; PN.err = ''; PN.job = j.id; }
    const P = pending(j);
    if (!PN.items && !P.length) return '';
    const s = A.settings(), T = targets(j);
    const title = (id) => { const p = (j.photos || []).find((x) => x.id === id); return p ? p.title || secLabel(j, p.section) : 'photo'; };
    let h = `<div class="card" id="photoNotesCard" style="border:2px solid var(--blue)"><h2 style="margin-top:0">📷 Photo notes</h2>`;
    if (!PN.items) {
      h += `<p style="margin-top:0">${P.length} photo note${P.length > 1 ? 's are' : ' is'} not in the report yet – the Photograph Index only shows photo titles. Sort them into the report sections:</p>
        <ul class="muted" style="margin:0 0 8px 18px;padding:0">${P.slice(0, 6).map((p) => `<li><b>${esc(p.title || secLabel(j, p.section))}</b> – ${esc(String(p.caption).trim().slice(0, 70))}${String(p.caption).trim().length > 70 ? '…' : ''}</li>`).join('')}${P.length > 6 ? `<li>…and ${P.length - 6} more</li>` : ''}</ul>
        ${PN.err ? `<div class="warn">${esc(PN.err)}</div>` : ''}
        <div class="btns">${A.mil() ? '<button class="btn blue" data-pn="raw">Sort into report</button>' : `<button class="btn blue" data-pn="claude" ${s.apiKey ? '' : 'disabled'}>✨ Sort into report (Claude)</button>
        <button class="btn ghost" data-pn="raw">Add as written</button>`}
        <button class="btn ghost" data-pn="dismiss">Leave out</button></div>
        ${s.apiKey || A.mil() ? '' : '<p class="muted">Add your Claude API key in Settings to have the notes reworded and sorted. "Add as written" works offline.</p>'}`;
    } else {
      h += `<p style="margin-top:0">Check each note and where it goes, then press <b>Add ticked notes</b>. Notes are added under any text already in that section.</p>`;
      PN.items.forEach((x, i) => {
        h += `<div style="border:1px solid var(--line,#d6deea);border-radius:10px;padding:8px 10px;margin:0 0 8px">
          <label style="display:flex;gap:10px;align-items:flex-start;justify-content:flex-start;text-align:left;font-weight:600;margin:0"><input type="checkbox" data-pnc="${i}" ${x.on ? 'checked' : ''} style="width:22px;height:22px;flex:none;margin:2px 0 0"><span>From: ${esc(x.photos.map(title).join(', '))}${x.asWritten ? ' <span class="pill">as written</span>' : ''}</span></label>
          <label class="f" style="margin:6px 0"><span>Goes into</span><select data-pns="${i}">${T.map((t) => `<option value="${esc(t.id)}" ${t.id === x.target ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}${x.target ? '' : '<option value="" selected>– choose a section –</option>'}</select></label>
          <textarea data-pnt="${i}" rows="3" style="width:100%">${esc(x.text)}</textarea></div>`;
      });
      if (PN.skip.length) h += `<p class="muted" style="margin:4px 0">Left out (already covered): ${PN.skip.map((x) => `<b>${esc(title(x.photo))}</b> – ${esc(x.why || '')}`).join('; ')}</p>`;
      h += `<div class="btns"><button class="btn blue" data-pn="apply">Add ticked notes</button><button class="btn ghost" data-pn="cancel">Cancel</button></div>`;
    }
    return h + '</div>';
  }

  const orig = window.Views.text;
  window.Views.text = () => { const h = orig(), k = h.indexOf('</nav>'); return k < 0 ? card() + h : h.slice(0, k + 6) + card() + h.slice(k + 6); }; // under the section links

  // ---------- events ----------
  const main = document.getElementById('main');
  main.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pn]');
    if (!b || !S.job) return;
    const a = b.dataset.pn;
    if (a === 'claude') {
      try { await A.busy('Claude is sorting the photo notes…', sortWithClaude); }
      catch (err) { PN.items = null; PN.err = 'Could not sort the notes: ' + err.message + ' – you can use "Add as written" instead.'; }
      A.render(); return;
    }
    if (a === 'raw') { asWritten(); A.render(); return; }
    if (a === 'dismiss') {
      if (!confirm('Leave these photo notes out of the report text? (They stay on the photos; edit a note to be asked again.)')) return;
      markDone(pending(S.job).map((p) => p.id)); A.save(); A.render(); return;
    }
    if (a === 'cancel') { PN.items = null; PN.skip = []; A.render(); return; }
    if (a === 'apply') apply();
  });
  main.addEventListener('input', (e) => { const t = e.target.closest('[data-pnt]'); if (t && PN.items) PN.items[+t.dataset.pnt].text = t.value; });
  main.addEventListener('change', (e) => {
    const c = e.target.closest('[data-pnc]'); if (c && PN.items) PN.items[+c.dataset.pnc].on = c.checked;
    const s = e.target.closest('[data-pns]'); if (s && PN.items) PN.items[+s.dataset.pns].target = s.value;
  });

  window.PhotoNotes = { pending, targets, ruleTarget };
})();
