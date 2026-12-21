/* Settings card for the AI services: add, edit, choose, test, remove. */
(function () {
  const A = window.__app, { S, esc } = A, AI = window.AI;
  let ed = null, found = {}; // ed = the service being added or edited
  const main = document.getElementById('main');
  const redraw = () => { if (S.view === 'settings') A.render(); };

  function form() {
    const K = AI.KINDS[ed.kind], other = ed.kind === 'other', xs = found[ed.id] || [];
    return `<div class="aiform"><h3>${ed.isNew ? 'Add an AI service' : 'Edit ' + esc(ed.name)}</h3>
      <label class="f"><span>Service</span><select data-ai-f="kind" ${ed.isNew ? '' : 'disabled'}>${Object.entries(AI.KINDS).map(([k, v]) => `<option value="${k}" ${k === ed.kind ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select></label>
      ${other ? `<label class="f"><span>Name</span><input data-ai-f="name" value="${esc(ed.name)}" placeholder="What to call it"></label>
        <label class="f"><span>Address</span><input data-ai-f="url" inputmode="url" autocapitalize="none" spellcheck="false" value="${esc(ed.url)}" placeholder="https://api.example.com/v1"></label>
        <p class="muted">It needs to be “OpenAI-compatible”, which most services are. Their help pages call this the base URL.</p>` : ''}
      <label class="f"><span>API key</span><input data-ai-f="key" type="password" autocapitalize="none" value="${esc(ed.key)}" placeholder="${esc(K.ph || 'Paste the key')}"></label>
      <label class="f"><span>Model</span><input data-ai-f="model" list="dl-aimodels" autocapitalize="none" spellcheck="false" value="${esc(ed.model)}" placeholder="${ed.isNew ? 'Leave empty to choose from a list after saving' : 'Choose or type a model'}"></label>
      <datalist id="dl-aimodels">${xs.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      ${xs.length ? `<p class="muted">Pick one that can read photos. Tap a name to use it:</p><div class="chips aimodels">${xs.map((x) => `<button type="button" class="chip ${x === ed.model ? 'on' : ''}" data-ai="model" data-m="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
      ${ed.err ? `<div class="warn error">${esc(ed.err)}</div>` : ''}
      <div class="btns"><button type="button" class="btn" data-ai="save">Save</button>${ed.isNew ? '' : '<button type="button" class="btn ghost" data-ai="models">Show models</button>'}<button type="button" class="btn ghost" data-ai="cancel">Cancel</button></div></div>`;
  }
  function card() {
    const L = AI.list(), cur = AI.current();
    return `<div class="card" id="aiCard"><h2>AI services (optional)</h2>
      <p>For reading rating plates, test photos and the on-board report, and polishing text. Add as many as you like and choose which one the app uses. Everything else works without one.</p>
      ${L.map((a) => `<div class="aisvc ${a === cur || a.id === cur.id ? 'on' : ''}"><label class="tick"><input type="radio" name="aiuse" data-ai-use="${esc(a.id)}" ${a.id === cur.id ? 'checked' : ''}><span><b>${esc(a.name)}</b><small>${esc(a.model || 'No model chosen yet')}</small></span></label>
        <div class="acts"><button type="button" class="btn ghost sm" data-ai="test" data-id="${esc(a.id)}">Test</button><button type="button" class="btn ghost sm" data-ai="edit" data-id="${esc(a.id)}">Edit</button><button type="button" class="btn red sm" data-ai="del" data-id="${esc(a.id)}">Remove</button></div></div>`).join('')}
      ${ed ? form() : `<button type="button" class="btn ${L.length ? 'ghost' : 'blue'}" data-ai="add">+ Add an AI service</button>`}
      <p class="muted" style="margin-top:12px">Keys are kept on this phone only and never go in a backup. What you ask it to read goes to the service you chose, under that company’s terms and prices. None of them is used in military mode.</p></div>`;
  }
  async function loadModels(a) {
    await A.busy('Getting the list of models…', async () => {
      try { found[a.id] = await AI.models(a); if (!found[a.id].length) ed.err = 'The service gave no list. Type the model name from its website.'; else ed.err = ''; }
      catch (e) { ed.err = e.message + ' You can still type the model name.'; }
    });
    redraw();
  }
  function save() {
    const K = AI.KINDS[ed.kind];
    try {
      ed.key = ed.key.trim(); ed.model = ed.model.trim();
      if (ed.kind === 'other') { ed.url = AI.cleanUrl(ed.url); ed.name = ed.name.trim() || new URL(ed.url).hostname; } else { ed.name = ed.name || K.name; if (!ed.key) throw new Error('Paste the API key first.'); }
    } catch (e) { ed.err = e.message; redraw(); return; }
    const { isNew, err, ...a } = ed, L = AI.list().filter((x) => x.id !== a.id), was = AI.list().findIndex((x) => x.id === a.id);
    L.splice(was < 0 ? L.length : was, 0, a);
    const c = AI.current(); AI.store(L, isNew || !c ? a.id : c.id);
    if (!AI.reachable(a)) { // the page has to restart before it may contact a new address
      sessionStorage.setItem('cr-view', 'settings'); sessionStorage.setItem('cr-ai', a.id); location.reload(); return;
    }
    after(a);
  }
  function after(a) {
    if (a.model) { ed = null; redraw(); test(a); return; }
    ed = { ...a, isNew: false, err: '' }; redraw(); loadModels(a);
  }
  async function test(a) {
    let msg;
    await A.busy(`Testing ${a.name}…`, async () => { try { await AI.ask(a, { content: 'Reply with the single word OK.', maxTokens: 200 }); msg = `${a.name} is working`; } catch (e) { msg = e.message; } });
    A.toast(msg, 6000);
  }
  main.addEventListener('input', (e) => { const f = e.target.dataset.aiF; if (f && ed) ed[f] = e.target.value; });
  main.addEventListener('change', (e) => {
    if (e.target.dataset.aiF === 'kind') { ed.kind = e.target.value; const K = AI.KINDS[ed.kind]; ed.name = K.name; ed.model = K.model || ''; ed.err = ''; redraw(); }
    if (e.target.dataset.aiUse) { AI.store(AI.list(), e.target.dataset.aiUse); redraw(); A.toast(`Using ${AI.name()}`); }
  });
  main.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ai]'); if (!b) return;
    const a = AI.list().find((x) => x.id === b.dataset.id);
    ({
      add() { ed = { id: 'ai-' + Date.now().toString(36), isNew: true, kind: AI.list().some((x) => x.kind === 'claude') ? 'openai' : 'claude', name: '', key: '', model: '', url: '', err: '' }; ed.name = AI.KINDS[ed.kind].name; ed.model = AI.KINDS[ed.kind].model || ''; redraw(); },
      edit() { ed = { url: '', ...a, isNew: false, err: '' }; redraw(); },
      cancel() { ed = null; redraw(); },
      save, models() { loadModels(ed); }, test() { test(a); },
      model() { ed.model = b.dataset.m; redraw(); },
      del() { if (!confirm(`Remove ${a.name} and its key from this phone?`)) return; const L = AI.list().filter((x) => x.id !== a.id), c = AI.current(); AI.store(L, c.id === a.id ? (L[0] || {}).id : c.id); if (ed && ed.id === a.id) ed = null; redraw(); },
    })[b.dataset.ai]();
  });
  window.AISettings = { card, resume() { const id = sessionStorage.getItem('cr-ai'); sessionStorage.removeItem('cr-ai'); const a = AI.list().find((x) => x.id === id); if (a) after(a); } };
})();
