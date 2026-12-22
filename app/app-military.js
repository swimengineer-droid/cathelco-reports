/* Military mode: for navy and other military vessels.
   - job.military = true. It stays on for the life of the report.
   - While such a report is open the page adds a Content-Security-Policy that blocks every outgoing connection,
     so nothing in the app (now or in a later version) can send anything. The policy can only be lifted by reloading
     the page, which happens by itself when the report is closed.
   - AppStore.claude() refuses as well, and every AI button is left out of the screens.
   - No share button, no outside links, no vessel record, never in a backup.
   - The camera button uses a camera inside the app, so photos never pass through the phone's gallery. */
(function () {
  const A = window.__app, { S } = A;
  let locked = false;
  const on = () => !!(S.job && S.job.military);

  function lock() {
    if (locked) return;
    const m = document.createElement('meta');
    m.httpEquiv = 'Content-Security-Policy';
    m.content = "connect-src 'none'; form-action 'none'; frame-src 'none'; img-src 'self' blob: data:; media-src blob:";
    document.head.appendChild(m);
    locked = true;
  }
  /** Called on every render: lock when a military report is open, reload to unlock once it is closed. */
  function sync() {
    const mil = on();
    document.body.classList.toggle('mil', mil);
    if (mil) { lock(); return true; }
    if (!locked) return true;
    try { sessionStorage.setItem('cr-view', S.view === 'settings' ? 'settings' : ''); } catch (e) { /* not needed */ }
    A.saveNow().finally(() => location.reload());
    return false; // the page is about to reload
  }

  // ---------- wording ----------
  const strip = () => `<div class="milstrip" role="note"><b>Military mode</b><span>AI is off. This report is stored only on this device.</span><button type="button" data-mil="info">What this means</button></div>`;
  const details = () => `<ul class="ticks">
      <li><b>AI is switched off.</b> Nothing in this report is read, sorted or reworded by any AI service, and the buttons for it are gone.</li>
      <li><b>The app sends nothing.</b> While the report is open the browser blocks every outgoing connection the app could make. It works the same in flight mode.</li>
      <li><b>Voice typing is off.</b> The browser would send your speech to Google to turn it into text, so the microphone buttons are gone.</li>
      <li><b>Stored only in this app, on this device.</b> The readings, notes, photos and on-board report are not uploaded, not added to your vessel records and not included in backups.</li>
      <li><b>Photos stay out of the gallery.</b> The camera button opens a camera inside the app, so gallery backup never sees them.</li>
      <li><b>No sharing or outside links.</b> The finished report can only be saved to this device.</li></ul>
      <h3>What the app can’t control</h3>
      <ul class="dots">
      <li>The Word or PDF file you save is an ordinary file. Keep it out of Drive, OneDrive and Samsung Cloud folders, and pass it on the way the ship or your company tells you to.</li>
      <li>Photos you choose from the gallery may already be in Google Photos or another backup.</li>
      <li>Your keyboard’s microphone button may send speech to Google or Samsung. Type instead.</li>
      <li>The report is protected by the phone’s own screen lock, not a separate password.</li>
      <li>This is the only copy. If the phone is lost or the browser’s data is cleared, the report is gone, so save the Word file before you leave it.</li></ul>`;
  function info() {
    const d = document.createElement('div'); d.className = 'sheet'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Military mode');
    d.innerHTML = `<div class="sheet-in"><h2>Military mode</h2>${details()}<div class="btns"><button type="button" class="btn wide">Got it</button></div></div>`;
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('.btn')) d.remove(); });
    document.body.appendChild(d); d.querySelector('.btn').focus();
  }

  // ---------- switching on ----------
  function turnOn() {
    if (!S.job || on()) return;
    const used = S.job.aiUsed;
    if (!confirm('Turn on military mode for this report?\n\nAI is switched off, nothing is sent from the phone, and it stays on for this report.' + (used ? '\n\nNote: AI has already been used in this report. Details sent before now can’t be taken back.' : ''))) { A.render(); return; }
    S.job.military = true; S.signoffProposals = null; S.polishPrev = {};
    A.save(); A.render(); window.scrollTo(0, 0);
    A.toast('Military mode is on');
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mil]'); if (!b) return;
    if (b.dataset.mil === 'info') info();
    if (b.dataset.mil === 'start') { S.startMil = b.getAttribute('aria-pressed') !== 'true'; A.render(); }
  });
  document.addEventListener('change', (e) => { if (e.target.id === 'milTick') turnOn(); });

  // ---------- in-app camera ----------
  /** Opens a full-screen camera in the page. Each shot goes straight to onShots([File]) and into the app's own storage. */
  async function camera(onShots, multiple = true) {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
    } catch (e) {
      A.toast('The camera didn’t open. Allow camera access for this app in the phone’s settings, then try again.', 7000); return;
    }
    const track = stream.getVideoTracks()[0], caps = track.getCapabilities ? track.getCapabilities() : {};
    const shots = []; let light = false;
    const o = document.createElement('div'); o.className = 'cam';
    o.innerHTML = `<video autoplay playsinline muted></video><div class="cam-top"><span>Photos stay in this app</span>${caps.torch ? '<button type="button" data-c="light" aria-pressed="false">Light</button>' : ''}</div>
      <div class="cam-bar"><button type="button" data-c="cancel">Cancel</button><button type="button" class="shutter" data-c="shot" aria-label="Take photo"></button><button type="button" data-c="done" disabled>Done</button></div>`;
    const v = o.querySelector('video'); v.srcObject = stream; document.body.appendChild(o);
    const close = () => { stream.getTracks().forEach((t) => t.stop()); o.remove(); };
    const finish = async () => { close(); if (shots.length) await onShots(shots); };
    o.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      if (b.dataset.c === 'cancel') { if (!shots.length || confirm(`Throw away ${shots.length} photo${shots.length > 1 ? 's' : ''}?`)) close(); return; }
      if (b.dataset.c === 'done') return finish();
      if (b.dataset.c === 'light') { light = !light; try { await track.applyConstraints({ advanced: [{ torch: light }] }); b.setAttribute('aria-pressed', light); } catch (err) { /* no light */ } return; }
      if (!v.videoWidth) return;
      const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext('2d').drawImage(v, 0, 0);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
      shots.push(new File([blob], `photo-${shots.length + 1}.jpg`, { type: 'image/jpeg' }));
      o.classList.remove('snap'); void o.offsetWidth; o.classList.add('snap');
      if (!multiple) return finish();
      const d = o.querySelector('[data-c=done]'); d.disabled = false; d.textContent = `Done (${shots.length})`;
    });
  }

  window.Military = { on, sync, strip, details, info, camera, isLocked: () => locked };
})();
