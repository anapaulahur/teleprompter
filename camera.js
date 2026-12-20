/* The camera behind the teleprompter: your picture full screen, recorded (without the text) while you read.
   const film = createCamera(); film.title = () => name; film.onTake = ({ blob, secs, title }) => {}; prompter.open(text, { film, ... }) */
function createCamera() {
  let stream = null, rec = null, tp = null, facing = 'user', started = 0, timer = 0, asking = null, why = null;
  const view = document.createElement('video'); view.className = 'tp-cam'; view.muted = true; view.autoplay = true; view.playsInline = true; view.setAttribute('playsinline', ''); view.setAttribute('webkit-playsinline', '');
  /* ---- what happened, in short: kept on the phone, sent only when she chooses to ---- */
  const log = (what, more = '') => { try { const l = JSON.parse(localStorage.getItem('tp.log') || '[]'); l.push(`${new Date().toTimeString().slice(0, 8)} ${what} ${more}`.trim()); localStorage.setItem('tp.log', JSON.stringify(l.slice(-150))); } catch {} };
  const sizes = () => `page ${innerWidth}x${innerHeight} screen ${screen.width}x${screen.height} zoom ${(window.visualViewport?.scale || 1).toFixed(2)} camera ${view.videoWidth}x${view.videoHeight} element ${view.clientWidth}x${view.clientHeight}`;
  /* ---- the picture: each camera frame is drawn here, filling the whole screen. Left to itself an iPhone sometimes shows the video whole, small and centred ---- */
  const frame = document.createElement('div'), paper = document.createElement('canvas'), pen = paper.getContext('2d', { alpha: false }); frame.className = 'tp-view'; paper.className = 'tp-paper'; frame.append(view, paper);
  let fw = 0, fh = 0, lastDraw = 0, drawing = 0;
  const onFrame = (now, m) => { if (m.width !== fw || m.height !== fh) { if (fw) log('frame size changed', `${fw}x${fh} to ${m.width}x${m.height}, ${sizes()}`); fw = m.width; fh = m.height; } view.requestVideoFrameCallback(onFrame); };
  if (view.requestVideoFrameCallback) view.requestVideoFrameCallback(onFrame);
  function paint(now) {
    if (!tp) { drawing = 0; return; } drawing = requestAnimationFrame(paint); if (now - lastDraw < 30 || view.readyState < 2) return; lastDraw = now;
    const W = frame.clientWidth, H = frame.clientHeight, w = view.videoWidth, h = view.videoHeight; if (!W || !H || !w || !h) return;
    const d = Math.min(2, devicePixelRatio || 1), cw = Math.round(W * d), ch = Math.round(H * d); if (paper.width !== cw || paper.height !== ch) { paper.width = cw; paper.height = ch; }
    const k = Math.max(cw / w, ch / h), dw = w * k, dh = h * k; pen.setTransform(facing === 'user' ? -1 : 1, 0, 0, 1, facing === 'user' ? cw : 0, 0); pen.drawImage(view, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
  }
  view.addEventListener('resize', () => log('camera size', sizes()));
  addEventListener('resize', () => { if (tp) log('page size', sizes()); }); window.visualViewport?.addEventListener('resize', () => { if (tp && visualViewport.scale !== 1) log('zoomed', sizes()); });
  addEventListener('error', e => log('error', e.message)); addEventListener('unhandledrejection', e => log('error', e.reason?.message || e.reason));
  // the picture never leaves the page as a small floating window, and never stays frozen
  view.disablePictureInPicture = true; view.setAttribute('disablepictureinpicture', ''); view.setAttribute('disableremoteplayback', '');
  view.addEventListener('webkitpresentationmodechanged', () => { log('presentation', view.webkitPresentationMode); if (view.webkitPresentationMode !== 'inline') view.webkitSetPresentationMode('inline'); });
  view.addEventListener('pause', () => { if (tp) log('picture paused'); if (tp && stream && document.visibilityState === 'visible') view.play().catch(() => {}); });
  // phone upright but the camera hands over a sideways picture: ask for a vertical one, so the take is never a small strip
  const upright = () => { const t = stream?.getVideoTracks()[0]; if (t && !t.fixed && !film.on && innerHeight > innerWidth && view.videoWidth > view.videoHeight) t.fixed = log('asked for upright', sizes()) || true, t.applyConstraints({ width: { ideal: 1080 }, height: { ideal: 1920 }, aspectRatio: { ideal: 9 / 16 }, frameRate: { ideal: 30 } }).catch(() => {}); };
  view.addEventListener('loadedmetadata', () => { log('camera on', sizes()); upright(); });
  const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  /* ---- microphone: which one, and how loud ---- */
  const EXTERNAL = /dji|usb|wireless|lav/i; let ctx = null, ears = null, meterRaf = 0, inputs = '';
  const micTrack = () => stream?.getAudioTracks()[0], el = id => tp?.querySelector('#' + id);
  const mics = async () => (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.label);
  const keyOf = list => list.map(d => d.label).sort().join('|');
  const chosen = () => { try { return localStorage.getItem('tp.mic') || ''; } catch { return ''; } };
  // the one she picked, else an external microphone that is plugged in, else the phone's own
  const wanted = list => list.find(d => d.label === chosen()) || (chosen() ? null : list.find(d => EXTERNAL.test(d.label)));
  async function showMics() {
    const list = await mics().catch(() => []); inputs = keyOf(list); const pick = el('tpMicPick'); if (!pick) return;
    const now = micTrack()?.label || ''; pick.replaceChildren(...list.map(d => new Option(d.label, d.label, false, d.label === now)));
    pick.onchange = () => { try { localStorage.setItem('tp.mic', pick.value); } catch {} if (!film.on) open(); };
  }
  function listen() {
    cancelAnimationFrame(meterRaf); ears?.disconnect(); ears = null; const t = micTrack(); if (!t) return;
    try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ears = ctx.createMediaStreamSource(new MediaStream([t])); } catch { return; }
    const an = ctx.createAnalyser(); an.fftSize = 2048; ears.connect(an); ctx.resume().catch(() => {});
    const buf = new Float32Array(an.fftSize); let shown = -60, top = -60, topAt = 0, heard = performance.now(), loud = 0;
    const draw = now => {
      const box = el('tpMic'); if (!box) return; meterRaf = requestAnimationFrame(draw);
      box.classList.toggle('off', ctx.state !== 'running'); if (ctx.state !== 'running') { heard = now; return; }
      an.getFloatTimeDomainData(buf); let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v)); const db = Math.max(-60, 20 * Math.log10(peak || 1e-6));
      shown = Math.max(db, shown - 1); if (db >= top || now - topAt > 1500) { top = db; topAt = now; } if (db > -58) heard = now; if (db > -1.5) loud = now;
      const tooLoud = loud && now - loud < 1500, silent = now - heard > 2500 || t.muted || t.readyState !== 'live';
      box.querySelector('i').style.transform = `scaleX(${(shown + 60) / 60})`; box.querySelector('b').style.left = (top + 60) / 60 * 100 + '%';
      box.classList.toggle('hot', !!tooLoud); box.classList.toggle('silent', silent);
      const name = silent ? 'No sound' : tooLoud ? 'Too loud' : t.label || 'Microphone', n = el('tpMicName'); if (n.textContent !== name) n.textContent = name;
    };
    meterRaf = requestAnimationFrame(draw);
  }
  // a microphone was plugged in or taken out: switch to it, but never in the middle of a take
  let plugT; navigator.mediaDevices?.addEventListener?.('devicechange', () => { clearTimeout(plugT); plugT = setTimeout(async () => { if (!tp || !stream || film.on) return; if (keyOf(await mics().catch(() => [])) !== inputs) open(); }, 600); });
  document.addEventListener('pointerdown', () => { if (tp && ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); });
  const say = (text, retry) => {
    tp?.querySelector('.tp-camoff')?.remove(); if (!text || !tp) return;
    const d = document.createElement('div'); d.className = 'tp-camoff'; d.textContent = text;
    if (retry) { const b = document.createElement('button'); b.textContent = 'Try again'; b.onclick = open; d.append(b); } tp.append(d);
  };
  function close() { cancelAnimationFrame(meterRaf); ears?.disconnect(); ears = null; stream?.getTracks().forEach(t => t.stop()); stream = null; view.srcObject = null; }
  async function open() {
    if (asking) return asking;
    return asking = (async () => {
      close(); say('');
      if (!navigator.mediaDevices?.getUserMedia) return say('This browser cannot use the camera here. Open the page in Safari or Chrome.');
      const size = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 }, facingMode: facing };
      try {
        const sound = { echoCancellation: false, noiseSuppression: false, autoGainControl: true }, ask = audio => navigator.mediaDevices.getUserMedia({ video: size, audio });
        const pre = wanted(await mics().catch(() => []));
        let s = await ask(pre ? { ...sound, deviceId: { ideal: pre.deviceId } } : sound);
        // names are only known once she has allowed the microphone: check again, and swap if another one is wanted
        const want = wanted(await mics().catch(() => []));
        if (want && s.getAudioTracks()[0]?.label !== want.label) { s.getTracks().forEach(t => t.stop()); s = await ask({ ...sound, deviceId: { exact: want.deviceId } }).catch(() => ask(sound)); }
        if (!tp) return s.getTracks().forEach(t => t.stop());
        stream = s; view.srcObject = s; view.classList.toggle('front', facing === 'user'); view.play().catch(() => {}); listen(); showMics();
        for (const t of s.getTracks()) { t.addEventListener('mute', () => log(t.kind + ' muted')); t.addEventListener('unmute', () => log(t.kind + ' back')); t.addEventListener('ended', () => { if (stream === s) { log(t.kind + ' ended by the phone'); film.stop('The iPhone stopped the ' + (t.kind === 'audio' ? 'microphone' : 'camera') + ', so this take ended here.'); say('The camera was interrupted.', true); } }); }
      } catch (e) {
        say(e.name === 'NotAllowedError' ? 'Allow the camera and the microphone for this page, then try again.' : e.name === 'NotReadableError' ? 'Another app is using the camera. Close it, then try again.' : 'No camera was found.', true);
      }
    })().finally(() => { asking = null; });
  }
  const tickClock = () => { const c = tp?.querySelector('#tpClock'); if (c) c.textContent = prompter.clock((performance.now() - started) / 1000); };
  // a small square picture of you, as in the video itself (not mirrored)
  const square = v => { const w = v.videoWidth, h = v.videoHeight, n = Math.min(w, h); if (!n) return ''; const c = document.createElement('canvas'); c.width = c.height = 180; c.getContext('2d').drawImage(v, (w - n) / 2, (h - n) * .3, n, n, 0, 0, 180, 180); return c.toDataURL('image/jpeg', .8); };
  const film = {
    square,
    on: false, get ready() { return !!stream; }, retry: open, title: () => 'Take', onTake: null,
    attach(el) { tp = el; el.classList.add('cam'); el.classList.toggle('rec', film.on); el.prepend(frame); if (!drawing) drawing = requestAnimationFrame(paint); if (!stream) open(); else { view.play().catch(() => {}); listen(); showMics(); } },
    detach() { film.stop(); tp = null; close(); },
    flip() { if (film.on) return; facing = facing === 'user' ? 'environment' : 'user'; open(); },
    start() {
      if (!stream || film.on) return;
      const type = TYPES.find(t => MediaRecorder.isTypeSupported(t)), parts = [], title = film.title();
      try { rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6, audioBitsPerSecond: 192e3 }); } catch { return say('This browser cannot record video.'); }
      const r = rec; let from = performance.now(), cover = ''; const snap = setTimeout(() => { if (view.readyState >= 2) cover = square(view); }, 1200);
      r.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
      r.onerror = e => film.stop('The recording failed (' + (e.error?.name || 'unknown') + '), so this take ended here.'); why = null;
      r.onstop = () => { const secs = (performance.now() - from) / 1000; clearTimeout(snap); const reason = why === null ? 'The iPhone ended this recording by itself.' : why; log('recording stopped', `${secs.toFixed(1)}s ${reason || 'by you'} ${r.mimeType} ${parts.reduce((n, p) => n + p.size, 0)} bytes, ${sizes()}`); ended(); if (!parts.length) say('Nothing was recorded. Close the app completely, open it again and retry.'); else film.onTake?.({ blob: new Blob(parts, { type: r.mimeType || type }), secs, title, cover, why: reason }); };
      try { r.start(1000); } catch { rec = null; return say('The recording did not start. Close the app completely and open it again.'); }
      started = from; film.on = true; log('recording', `${type} ${sizes()}`); tp.classList.add('rec'); tickClock(); timer = setInterval(tickClock, 250);
    },
    stop(reason = '') { if (rec && why === null) why = reason; if (rec && rec.state !== 'inactive') rec.stop(); },
  };
  function ended() { rec = null; film.on = false; clearInterval(timer); tp?.classList.remove('rec'); prompter.hold(); }
  // leaving the app stops the camera: finish the take, so nothing is lost, and wake the camera on return
  document.addEventListener('visibilitychange', () => {
    if (tp) log(document.visibilityState, sizes()); if (document.visibilityState === 'hidden') film.stop('The app was left or the screen went off, so this take ended here.');
    else if (tp && (!stream || stream.getVideoTracks()[0]?.readyState !== 'live')) open(); else if (tp) view.play().catch(() => {});
  });
  return film;
}
