/* Voice typing: a microphone in the corner of every text box. The browser's own speech service does the listening (Google's, in Chrome),
   so it needs a connection and is never offered in military mode. */
(function () {
  const A = window.__app, { S, esc } = A, Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const MIC = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>';
  const allowed = () => !!Rec && S.view === 'job' && !!S.job && !A.mil();

  // ---------- turning speech into report text ----------
  const N = '(\\d+(?:[.,]\\d+)?)\\s*';
  const FIX = [
    [/\bi[\s.-]*c[\s.-]*c[\s.-]*p\b\.?/gi, 'ICCP'], [/\bm[\s.-]*g[\s.-]*p[\s.-]*s\b\.?/gi, 'MGPS'], [/\bi[\s.-]*c[\s.-]*a[\s.-]*f\b\.?/gi, 'ICAF'],
    [/\bcath?[ae]?l+co\b|\bcathe?l?\s?elco\b/gi, 'Cathelco'], [/\bcoffer[\s-]dam(s?)\b/gi, 'cofferdam$1'],
    [new RegExp(N + '(?:milli[\\s-]?volts?|mv)\\b', 'gi'), '$1 mV'], [new RegExp(N + 'volts?\\b', 'gi'), '$1 V'], [new RegExp(N + '(?:amps?|amperes?)\\b', 'gi'), '$1 A'],
    [new RegExp(N + '(?:per\\s?cent|%)', 'gi'), '$1 %'], [new RegExp(N + '(?:mega?[\\s-]?ohms?)\\b', 'gi'), '$1 MΩ'], [new RegExp(N + '(?:kilo?[\\s-]?ohms?)\\b', 'gi'), '$1 kΩ'],
  ];
  /** Spoken words to written text; lines: this box can hold more than one line. */
  function tidy(said, lines) {
    let t = ' ' + String(said || '').trim() + ' ';
    t = t.replace(/\s+(?:full stop)(?=\s)/gi, '.').replace(/\s+comma(?=\s)/gi, ',').replace(/\s+question mark(?=\s)/gi, '?');
    t = t.replace(/[.,]?\s+(?:new bullet|next bullet|bullet point)[.,]?\s+/gi, (m) => (/^\./.test(m) ? '.' : '') + (lines ? '\n- ' : ' ')).replace(/([.,]?)\s+(?:new line|next line|new paragraph)[.,]?\s+/gi, (m, p) => (p === '.' ? '.' : '') + (lines ? '\n' : ' '));
    FIX.forEach(([re, to]) => { t = t.replace(re, to); });
    return t.replace(/^ +| +$/g, '');
  }
  /** Join new words on to what is already there: spacing and capital letters. */
  function join(before, add, after) {
    if (!add) return before + after;
    const fresh = !before.trim() || /[.!?]\s*$/.test(before) || /\n(?:\s*[-•*▪]\s*)?$/.test(before) || /^\s*[-•*▪]\s*$/.test(before);
    let t = fresh ? add.replace(/^(\W*)([a-z])/, (m, a, b) => a + b.toUpperCase()) : add;
    t = t.replace(/([.!?]\s+|\n(?:- )?)([a-z])/g, (m, a, b) => a + b.toUpperCase());
    if (!before.trim() && /^\n/.test(t)) t = t.replace(/^\n/, '');
    const gap = before && !/\s$/.test(before) && !/^[\s.,?]/.test(t) ? ' ' : '';
    return before + gap + t + (after && !/^[\s.,?]/.test(after) ? ' ' : '') + after;
  }

  // ---------- the microphone buttons ----------
  const fits = (el) => !el.closest('.vwrap') && !el.readOnly && !el.disabled && (el.tagName === 'TEXTAREA' || (/^(text|)$/.test(el.getAttribute('type') || '') && !el.inputMode && !el.dataset.check && (el.closest('label.f') || /^photos\.\d+\.title$/.test(el.dataset.b || ''))));
  function dress() {
    if (!allowed()) return;
    document.querySelectorAll('#main textarea, #main input, .sheet textarea').forEach((el) => {
      if (!fits(el)) return;
      const w = document.createElement('div'); w.className = 'vwrap' + (el.tagName === 'TEXTAREA' ? '' : ' one'); el.replaceWith(w); w.appendChild(el);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'vmic'; b.innerHTML = MIC; b.setAttribute('aria-label', 'Voice typing'); w.appendChild(b);
    });
  }
  let due = 0; new MutationObserver(() => { if (!due) due = requestAnimationFrame(() => { due = 0; dress(); }); }).observe(document.body, { childList: true, subtree: true });

  // ---------- listening ----------
  let on = null; // { el, btn, rec, heard, snap, quiet, added, stop }
  const WHY = {
    'not-allowed': 'The microphone is blocked. Allow it for this app: tap the icon beside the web address in Chrome, or open the app’s Permissions in your phone’s settings.',
    'service-not-allowed': 'This browser doesn’t allow voice typing here. Use the microphone on your keyboard instead.',
    network: 'Voice typing needs an internet connection. With no signal, try the microphone on your keyboard.',
    'audio-capture': 'No microphone was found, or another app is using it.',
    'language-not-supported': 'Voice typing isn’t available in this language on this phone. Use the microphone on your keyboard instead.',
  };
  const bar = () => document.getElementById('vbar');
  function show() {
    let d = bar(); if (!d) { d = document.createElement('div'); d.id = 'vbar'; d.setAttribute('role', 'status'); d.innerHTML = `<i>${MIC}</i><div><b>Listening…</b><span></span></div><button type="button" class="btn">Stop</button>`; document.body.appendChild(d); }
    d.querySelector('span').textContent = on.heard ? tidy(on.heard, false) : 'Say “full stop”, “comma”, “new line” or “bullet point”. Your browser turns speech into text online.';
  }
  function commit() {
    if (!on || !on.heard) return;
    const el = on.el, said = tidy(on.heard, el.tagName === 'TEXTAREA'); on.heard = ''; if (!said || !el.isConnected) return;
    const a = on.at == null ? el.value.length : on.at, z = on.to == null ? a : on.to, after = el.value.slice(z), v = join(el.value.slice(0, a), said, after);
    el.value = v; on.added = true; on.at = on.at == null ? null : v.length - after.length - (after && !/^[\s.,?]/.test(after) ? 0 : 0); on.to = on.at;
    el.dispatchEvent(new Event('input', { bubbles: true })); // saved the same way as typing
    if (el.tagName === 'TEXTAREA') el.scrollTop = el.scrollHeight;
  }
  function listen() {
    const me = on, r = new Rec(); me.rec = r; r.lang = /^en/i.test(navigator.language || '') || !navigator.language ? (/^en-/i.test(navigator.language || '') ? navigator.language : 'en-GB') : navigator.language;
    r.continuous = false; r.interimResults = true; r.maxAlternatives = 1; // one phrase at a time: long sessions repeat words on Android
    r.onresult = (e) => { if (on !== me) return; me.heard = Array.from(e.results).map((x) => x[0].transcript.trim()).join(' '); me.quiet = 0; show(); };
    r.onerror = (e) => { if (on !== me) return; if (WHY[e.error]) { me.fail = WHY[e.error]; me.stop = true; } };
    r.onend = () => { if (on !== me) return; if (!me.heard) me.quiet++; commit(); if (me.stop || me.quiet > 1 || !me.el.isConnected || !allowed()) finish(); else { try { listen(); show(); } catch (err) { finish(); } } };
    r.start();
  }
  function finish() {
    const me = on; if (!me) return; commit(); on = null;
    try { me.rec.onend = null; me.rec.abort(); } catch (e) { /* already stopped */ }
    me.btn.classList.remove('on'); me.btn.setAttribute('aria-label', 'Voice typing'); const d = bar(); if (d) d.remove();
    if (me.fail) A.toast(me.fail); else if (me.added && me.el.dataset.b && me.el.isConnected) window.__clear.undoToast('Voice text added', me.snap); else if (!me.added && me.quiet > 1) A.toast('Nothing was heard.');
  }
  function start(btn) {
    const el = btn.parentElement.querySelector('textarea,input'); if (!el || !allowed()) return;
    const here = document.activeElement === el; // cursor in the box: put the words there, otherwise at the end
    on = { el, btn, heard: '', quiet: 0, added: false, stop: false, snap: JSON.stringify(S.job), at: here ? el.selectionStart : null, to: here ? el.selectionEnd : null };
    btn.classList.add('on'); btn.setAttribute('aria-label', 'Stop voice typing'); show();
    try { listen(); } catch (e) { on.fail = WHY['service-not-allowed']; finish(); }
  }
  document.addEventListener('pointerdown', (e) => { if (e.target.closest('.vmic')) e.preventDefault(); }); // keep the cursor where it was
  document.addEventListener('mousedown', (e) => { if (e.target.closest('.vmic')) e.preventDefault(); });
  // Any other button ends it first, so the words are in the box before the page changes.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.vmic');
    if (b) { e.preventDefault(); e.stopPropagation(); const same = on && on.btn === b; if (on) finish(); if (!same) start(b); return; }
    if (on && e.target.closest('button, a, select, input[type=checkbox], label.tick')) { const mine = e.target.closest('#vbar'); finish(); if (mine) e.stopPropagation(); }
  }, true);
  document.addEventListener('input', (e) => { if (on && e.isTrusted && e.target === on.el) { on.at = on.to = e.target.selectionStart; } }, true); // typing while it listens
  document.addEventListener('visibilitychange', () => { if (document.hidden && on) finish(); });
  window.addEventListener('popstate', () => { if (on) finish(); });
  window.Voice = { tidy, join, dress };
  dress();
})();
