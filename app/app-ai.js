/* AI services. Any number can be saved; one is in use at a time. Keys stay in this phone's own storage.
   Loaded straight after app-store.js: it narrows the page's security policy to the saved services' addresses,
   so the app cannot contact anything else. A new address therefore needs one reload, which Save does by itself. */
(function (g) {
  const KINDS = {
    claude: { label: 'Claude (Anthropic)', name: 'Claude', base: 'https://api.anthropic.com/v1', model: 'claude-sonnet-5-5', ph: 'sk-ant-...', api: 'claude' },
    openai: { label: 'ChatGPT (OpenAI)', name: 'ChatGPT', base: 'https://api.openai.com/v1', ph: 'sk-...' },
    gemini: { label: 'Gemini (Google)', name: 'Gemini', base: 'https://generativelanguage.googleapis.com/v1beta', ph: 'AIza...', api: 'gemini' },
    mistral: { label: 'Mistral', name: 'Mistral', base: 'https://api.mistral.ai/v1' },
    xai: { label: 'Grok (xAI)', name: 'Grok', base: 'https://api.x.ai/v1', ph: 'xai-...' },
    groq: { label: 'Groq', name: 'Groq', base: 'https://api.groq.com/openai/v1', ph: 'gsk_...' },
    openrouter: { label: 'OpenRouter (many models, one key)', name: 'OpenRouter', base: 'https://openrouter.ai/api/v1', ph: 'sk-or-...' },
    other: { label: 'Any other service', name: '', base: '' },
  };
  const raw = () => { try { return JSON.parse(localStorage.getItem('cr-settings') || '{}'); } catch (e) { return {}; } };
  const write = (s) => localStorage.setItem('cr-settings', JSON.stringify(s));
  /** Saved services. A key saved before this feature existed shows up as a Claude entry. */
  function list() {
    const s = raw();
    if (s.apis) return s.apis;
    return s.apiKey ? [{ id: 'claude-1', kind: 'claude', name: 'Claude', key: s.apiKey, model: s.model || KINDS.claude.model }] : [];
  }
  const current = () => { const L = list(); return L.find((a) => a.id === raw().api) || L[0] || null; };
  function store(apis, use) { const s = raw(); s.apis = apis; if (use !== undefined) s.api = use; delete s.apiKey; delete s.model; write(s); }
  const baseOf = (a) => (a.kind === 'other' ? a.url : (KINDS[a.kind] || {}).base) || '';
  const originOf = (a) => { try { return new URL(baseOf(a)).origin; } catch (e) { return null; } };
  /** Tidy a typed address: https only, no trailing slash or /chat/completions. */
  function cleanUrl(u) {
    let x = String(u || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
    if (x && !/^https?:\/\//i.test(x)) x = 'https://' + x;
    let p; try { p = new URL(x); } catch (e) { throw new Error('That address doesn’t look right. It should be like https://api.example.com/v1'); }
    if (p.protocol !== 'https:') throw new Error('The address must start with https://');
    if (/[;,\s'"]/.test(p.origin) || p.username || p.search || p.hash) throw new Error('Use just the address, like https://api.example.com/v1');
    return x;
  }

  // ---------- only the saved services can be reached ----------
  const allowed = [...new Set(list().map(originOf).filter(Boolean))];
  const m = document.createElement('meta'); m.httpEquiv = 'Content-Security-Policy'; m.content = `connect-src 'self' ${allowed.join(' ')}`; document.head.appendChild(m);
  const reachable = (a) => allowed.includes(originOf(a));

  // ---------- talking to a service ----------
  async function http(a, path, opt = {}) {
    let r;
    try { r = await fetch(baseOf(a) + path, opt); }
    catch (e) { throw new Error(`Couldn’t reach ${a.name}. Check the signal${a.kind === 'other' ? ' and the address. Some services also don’t allow use from a web app' : ''}.`); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const er = [].concat(j)[0] || {}, msg = (er.error && (er.error.message || (typeof er.error === 'string' && er.error))) || er.message || er.detail;
      throw new Error(`${a.name}: ${typeof msg === 'string' ? msg : r.status === 401 ? 'the key was not accepted' : 'error ' + r.status}`);
    }
    return j;
  }
  function headers(a) {
    const k = KINDS[a.kind].api, h = { 'content-type': 'application/json' };
    if (k === 'claude') Object.assign(h, { 'x-api-key': a.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' });
    else if (k === 'gemini') h['x-goog-api-key'] = a.key;
    else if (a.key) h.authorization = 'Bearer ' + a.key;
    return h;
  }
  /** Same request whichever service: content is text, or blocks of text / image / PDF. */
  async function ask(a, { system, content, maxTokens = 2000 }) {
    if (!a.model) throw new Error(`Choose a model for ${a.name} in Settings.`);
    const kind = KINDS[a.kind].api, H = headers(a), blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : content;
    let out;
    if (kind === 'claude') {
      const j = await http(a, '/messages', { method: 'POST', headers: H, body: JSON.stringify({ model: a.model, max_tokens: maxTokens, system, messages: [{ role: 'user', content }] }) });
      out = (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
    } else if (kind === 'gemini') {
      const parts = blocks.map((b) => (b.type === 'text' ? { text: b.text } : { inline_data: { mime_type: b.source.media_type, data: b.source.data } }));
      const j = await http(a, `/models/${encodeURIComponent(a.model.replace(/^models\//, ''))}:generateContent`, { method: 'POST', headers: H, body: JSON.stringify({ ...(system ? { system_instruction: { parts: [{ text: system }] } } : {}), contents: [{ role: 'user', parts }] }) });
      out = ((((j.candidates || [])[0] || {}).content || {}).parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('');
    } else {
      const user = blocks.every((b) => b.type === 'text') ? blocks.map((b) => b.text).join('\n\n') : blocks.map((b, i) => (b.type === 'text' ? { type: 'text', text: b.text }
        : b.type === 'image' ? { type: 'image_url', image_url: { url: `data:${b.source.media_type};base64,${b.source.data}` } }
          : { type: 'file', file: { filename: `page-${i + 1}.pdf`, file_data: `data:${b.source.media_type};base64,${b.source.data}` } }));
      const body = { model: a.model, messages: [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content: user }] };
      if (a.kind === 'openrouter') body.max_tokens = Math.max(8000, maxTokens * 2); // it reserves credit for the maximum otherwise
      let j;
      try { j = await http(a, '/chat/completions', { method: 'POST', headers: H, body: JSON.stringify(body) }); }
      catch (e) {
        if (blocks.some((b) => b.type === 'document')) e.message += ' (this service or model may not read PDFs – photograph the pages instead)';
        else if (blocks.some((b) => b.type === 'image')) e.message += ' (check the chosen model can read photos)';
        throw e;
      }
      const c = (((j.choices || [])[0] || {}).message || {}).content;
      out = Array.isArray(c) ? c.map((x) => x.text || '').join('') : c;
    }
    if (!String(out || '').trim()) throw new Error(`${a.name} sent back an empty answer. Try again, or choose another model.`);
    return out;
  }
  async function models(a) {
    const j = await http(a, KINDS[a.kind].api === 'gemini' ? '/models?pageSize=200' : KINDS[a.kind].api === 'claude' ? '/models?limit=100' : '/models', { headers: headers(a) });
    const ids = j.models && KINDS[a.kind].api === 'gemini' ? j.models.filter((x) => (x.supportedGenerationMethods || []).includes('generateContent')).map((x) => x.name.replace(/^models\//, '')) : (Array.isArray(j) ? j : j.data || []).map((x) => x.id);
    return ids.filter((x) => x && !/embed|whisper|tts|audio|speech|realtime|transcri|moderation|dall-e|image|sora|veo|lyria|guard|ocr/i.test(x));
  }

  g.AI = { KINDS, list, current, store, cleanUrl, reachable, ask, models, name: () => (current() || {}).name || 'AI' };
})(window);
