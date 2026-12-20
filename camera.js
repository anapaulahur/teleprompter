/* The camera behind the teleprompter: your picture full screen, recorded (without the text) while you read.
   const film = createCamera(); film.title = () => name; film.onTake = ({ blob, secs, title }) => {}; prompter.open(text, { film, ... }) */
function createCamera() {
  let stream = null, rec = null, tp = null, facing = 'user', started = 0, timer = 0, asking = null;
  const view = document.createElement('video'); view.className = 'tp-cam'; view.muted = true; view.autoplay = true; view.playsInline = true; view.setAttribute('playsinline', ''); view.setAttribute('webkit-playsinline', '');
  // the picture always covers the whole screen. Its size is worked out here, not left to the browser, and checked all the time
  const frame = document.createElement('div'); frame.className = 'tp-view'; frame.append(view);
  function cover() {
    const W = frame.clientWidth, H = frame.clientHeight, w = view.videoWidth, h = view.videoHeight; if (!W || !H || !w || !h) return;
    const k = Math.max(W / w, H / h), px = [w * k, h * k, (W - w * k) / 2, (H - h * k) / 2].map(n => Math.round(n) + 'px'); ['width', 'height', 'left', 'top'].forEach((n, i) => { if (view.style[n] !== px[i]) view.style[n] = px[i]; });
  }
  for (const e of ['loadedmetadata', 'resize', 'playing']) view.addEventListener(e, cover); addEventListener('resize', cover); setInterval(() => { if (tp) cover(); }, 500);
  // the picture never leaves the page as a small floating window, and never stays frozen
  view.disablePictureInPicture = true; view.setAttribute('disablepictureinpicture', ''); view.setAttribute('disableremoteplayback', '');
  view.addEventListener('webkitpresentationmodechanged', () => { if (view.webkitPresentationMode !== 'inline') view.webkitSetPresentationMode('inline'); });
  view.addEventListener('pause', () => { if (tp && stream && document.visibilityState === 'visible') view.play().catch(() => {}); });
  // phone upright but the camera hands over a sideways picture: ask for a vertical one, so the take is never a small strip
  const upright = () => { const t = stream?.getVideoTracks()[0]; if (t && !film.on && innerHeight > innerWidth && view.videoWidth > view.videoHeight) t.applyConstraints({ width: { ideal: 1080 }, height: { ideal: 1920 }, aspectRatio: { ideal: 9 / 16 }, frameRate: { ideal: 30 } }).catch(() => {}); };
  view.addEventListener('loadedmetadata', upright); view.addEventListener('resize', upright);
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
        for (const t of s.getTracks()) t.addEventListener('ended', () => { if (stream === s) { film.stop(); say('The camera was interrupted.', true); } });
      } catch (e) {
        say(e.name === 'NotAllowedError' ? 'Allow the camera and the microphone for this page, then try again.' : e.name === 'NotReadableError' ? 'Another app is using the camera. Close it, then try again.' : 'No camera was found.', true);
      }
    })().finally(() => { asking = null; });
  }
  const tickClock = () => { const c = tp?.querySelector('#tpClock'); if (c) c.textContent = prompter.clock((performance.now() - started) / 1000); };
  const film = {
    on: false, get ready() { return !!stream; }, retry: open, title: () => 'Take', onTake: null,
    attach(el) { tp = el; el.classList.add('cam'); el.classList.toggle('rec', film.on); el.prepend(frame); cover(); if (!stream) open(); else { view.play().catch(() => {}); listen(); showMics(); } },
    detach() { film.stop(); tp = null; close(); },
    flip() { if (film.on) return; facing = facing === 'user' ? 'environment' : 'user'; open(); },
    start() {
      if (!stream || film.on) return;
      const type = TYPES.find(t => MediaRecorder.isTypeSupported(t)), parts = [], title = film.title();
      try { rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6, audioBitsPerSecond: 192e3 }); } catch { return say('This browser cannot record video.'); }
      const r = rec; let from = performance.now();
      r.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
      r.onerror = () => film.stop();
      r.onstop = () => { const secs = (performance.now() - from) / 1000; ended(); if (!parts.length) say('Nothing was recorded. Close the app completely, open it again and retry.'); else film.onTake?.({ blob: new Blob(parts, { type: r.mimeType || type }), secs, title }); };
      try { r.start(1000); } catch { rec = null; return say('The recording did not start. Close the app completely and open it again.'); }
      started = from; film.on = true; tp.classList.add('rec'); tickClock(); timer = setInterval(tickClock, 250);
    },
    stop() { if (rec && rec.state !== 'inactive') rec.stop(); },
  };
  function ended() { rec = null; film.on = false; clearInterval(timer); tp?.classList.remove('rec'); prompter.hold(); }
  // leaving the app stops the camera: finish the take, so nothing is lost, and wake the camera on return
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') film.stop();
    else if (tp && (!stream || stream.getVideoTracks()[0]?.readyState !== 'live')) open(); else if (tp) view.play().catch(() => {});
  });
  return film;
}
