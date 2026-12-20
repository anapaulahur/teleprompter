/* The camera behind the teleprompter: your picture full screen, recorded (without the text) while you read.
   const film = createCamera(); film.title = () => name; film.onTake = ({ blob, secs, title }) => {}; prompter.open(text, { film, ... }) */
function createCamera() {
  let stream = null, rec = null, tp = null, facing = 'user', started = 0, timer = 0, asking = null;
  const view = document.createElement('video'); view.className = 'tp-cam'; view.muted = true; view.autoplay = true; view.playsInline = true; view.setAttribute('playsinline', ''); view.setAttribute('webkit-playsinline', '');
  // the picture never leaves the page as a small floating window, and never stays frozen
  view.disablePictureInPicture = true; view.setAttribute('disablepictureinpicture', ''); view.setAttribute('disableremoteplayback', '');
  view.addEventListener('webkitpresentationmodechanged', () => { if (view.webkitPresentationMode !== 'inline') view.webkitSetPresentationMode('inline'); });
  view.addEventListener('pause', () => { if (tp && stream && document.visibilityState === 'visible') view.play().catch(() => {}); });
  // phone upright but the camera hands over a sideways picture: ask for a vertical one, so the take is never a small strip
  const upright = () => { const t = stream?.getVideoTracks()[0]; if (t && !film.on && innerHeight > innerWidth && view.videoWidth > view.videoHeight) t.applyConstraints({ width: { ideal: 1080 }, height: { ideal: 1920 }, aspectRatio: { ideal: 9 / 16 }, frameRate: { ideal: 30 } }).catch(() => {}); };
  view.addEventListener('loadedmetadata', upright); view.addEventListener('resize', upright);
  const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  const say = (text, retry) => {
    tp?.querySelector('.tp-camoff')?.remove(); if (!text || !tp) return;
    const d = document.createElement('div'); d.className = 'tp-camoff'; d.textContent = text;
    if (retry) { const b = document.createElement('button'); b.textContent = 'Try again'; b.onclick = open; d.append(b); } tp.append(d);
  };
  function close() { stream?.getTracks().forEach(t => t.stop()); stream = null; view.srcObject = null; }
  async function open() {
    if (asking) return asking;
    return asking = (async () => {
      close(); say('');
      if (!navigator.mediaDevices?.getUserMedia) return say('This browser cannot use the camera here. Open the page in Safari or Chrome.');
      const size = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 }, facingMode: facing };
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: size, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
        if (!tp) return s.getTracks().forEach(t => t.stop());
        stream = s; view.srcObject = s; view.classList.toggle('front', facing === 'user'); view.play().catch(() => {});
        for (const t of s.getTracks()) t.addEventListener('ended', () => { if (stream === s) { film.stop(); say('The camera was interrupted.', true); } });
      } catch (e) {
        say(e.name === 'NotAllowedError' ? 'Allow the camera and the microphone for this page, then try again.' : e.name === 'NotReadableError' ? 'Another app is using the camera. Close it, then try again.' : 'No camera was found.', true);
      }
    })().finally(() => { asking = null; });
  }
  const tickClock = () => { const c = tp?.querySelector('#tpClock'); if (c) c.textContent = prompter.clock((performance.now() - started) / 1000); };
  const film = {
    on: false, get ready() { return !!stream; }, retry: open, title: () => 'Take', onTake: null,
    attach(el) { tp = el; el.classList.add('cam'); el.classList.toggle('rec', film.on); el.prepend(view); if (!stream) open(); else view.play().catch(() => {}); },
    detach() { film.stop(); tp = null; close(); },
    flip() { if (film.on) return; facing = facing === 'user' ? 'environment' : 'user'; open(); },
    start() {
      if (!stream || film.on) return;
      const type = TYPES.find(t => MediaRecorder.isTypeSupported(t)), parts = [], title = film.title();
      try { rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 14e6, audioBitsPerSecond: 192e3 }); } catch { return say('This browser cannot record video.'); }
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
