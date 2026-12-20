/* Teleprompter. Used by the Cutter (../cutter/index.html) and by the phone page (phone/index.html).
   prompter.open(text, { onSave(text), note, onDraft(text or null), onClose(), film })   film = camera.js: your picture behind the script, recorded while you read
     prompter.key(event)   prompter.estimate(text) */
const prompter = (() => {
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const readable = (t) => String(t || "").replace(/^[ \t]*ON-SCREEN HOOK[^:\n]*:\s*/gim, "").replace(/^[ \t]*(SPOKEN|ON-SCREEN CARDS|ON-SCREEN TEXT)[^\n]*\n?/gm, "").replace(/^[ \t]*\[Sources?:[^\]]*\]\s*$/gim, "").replace(/^[ \t]*\[\d+(\.\d+)?\s*[-–]\s*\d+(\.\d+)?\s*s\]\s*/gm, "").replace(/^[ \t]*\(?\d+(\.\d+)?\s*[-–]\s*\d+(\.\d+)?\s*s\)?[:.]?\s+/gm, "").replace(/^[ \t]*Card\s+\d+[.:]\s*/gim, "").replace(/^[ \t]*Slide\s+\d+[.:]\s*/gim, "").replace(/\n{3,}/g, "\n\n").trim();
const plainScript = (t) => readable(t).replace(/^#{1,3}\s+/gm, "").replace(/^>\s?/gm, "").replace(/^\s*[-•]\s+/gm, "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*(.+?)\*/g, "$1");
const TP = { words: [], i: 0, playing: false, raf: 0, last: 0, acc: 0, wps: 2.7, size: 34, mirror: false, breath: true, scrollLock: false, lastTop: null };
const TP_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>', TP_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/></svg>';
function tpPrefs() { try { return JSON.parse(localStorage.getItem("cutter.teleprompter") || "{}"); } catch { return {}; } }
function tpSave() { try { localStorage.setItem("cutter.teleprompter", JSON.stringify({ wps: TP.wps, size: TP.size, align: TP.align, w: TP.w, x: TP.x, mirror: TP.mirror, breath: TP.breath, shade: TP.shade, h: TP.h })); } catch {} }
function tpLayout() { const tx = $("#tpText"), tp = $("#tp"); if (!tx || !tp) return; tp.style.setProperty("--tps", TP.size + "px"); tp.style.setProperty("--tpw", TP.w + "%"); tp.style.setProperty("--tpx", TP.x + "px"); tp.style.setProperty("--shade", TP.shade / 100); tp.style.setProperty("--tph", TP.h); tx.classList.toggle("center", TP.align === "center"); tx.classList.toggle("mirror", !!TP.mirror); const al = $("#tpAlign"); if (al && TP.opt.film) al.setAttribute("aria-pressed", TP.align === "center"); else if (al) al.innerHTML = TP.align === "center" ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 7h14M8 12h8M6 17h12"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 7h14M5 12h9M5 17h12"/></svg>'; }
function plainBar() { return `<div class="tp-ctrl">
      <div class="tpg"><button class="tpi" id="tpClose" aria-label="Close teleprompter"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button><span class="tp-time" id="tpTime"></span><button class="tpi" id="tpSlow" aria-label="Slower">−</button><span class="val" id="tpPace">${TP.wps.toFixed(1)}×</span><button class="tpi" id="tpFast" aria-label="Faster">+</button></div>
      <div class="tpg"><button class="tpi" id="tpBack" aria-label="Back one sentence"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4"/></svg></button>
        <button class="tp-play" id="tpPlay" aria-label="Play">${TP_PLAY}</button>
        <button class="tpi" id="tpAlign" aria-label="Alignment"></button></div>
      <div class="tpg"><button class="tpi" id="tpSmall" aria-label="Smaller text">A<small>−</small></button><button class="tpi" id="tpBig" aria-label="Larger text">A<small>+</small></button><button class="tpi" id="tpEdit" aria-label="Edit the script" title="Edit without leaving"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/></svg></button><button class="tpi" id="tpMirror" aria-pressed="${TP.mirror}" aria-label="Mirror"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M9 7L4 17h5zM15 7l5 10h-5z"/></svg></button></div>
    </div>`; }
const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
function filmBar() { const sw = (id, on, l) => `<button class="tp-sw" id="${id}" aria-pressed="${!!on}">${l}</button>`; return `<p class="tp-hold" id="tpHold" role="status"></p><div class="tp-ctrl">
      <div class="tp-panel" id="tpPanel" hidden><label>Darker behind the text<input type="range" id="tpShade" min="0" max="100" value="${TP.shade}"></label>
        <div>${sw("tpAlign", TP.align === "center", "Centred")}${sw("tpMirror", TP.mirror, "Mirror text")}${sw("tpBreath", TP.breath, "Natural pauses")}</div></div>
      <div class="tp-r1"><span class="tp-time" id="tpTime"></span><button class="tpi" id="tpSlow" aria-label="Slower">−</button><span class="val" id="tpPace">${TP.wps.toFixed(1)}×</span><button class="tpi" id="tpFast" aria-label="Faster">+</button><button class="tpi" id="tpSmall" aria-label="Smaller text">A<small>−</small></button><button class="tpi" id="tpBig" aria-label="Larger text">A<small>+</small></button></div>
      <div class="tp-r2"><button class="tpi" id="tpClose" aria-label="Close">${ic('<path d="M6 6l12 12M18 6L6 18"/>')}</button><button class="tpi" id="tpEdit" aria-label="Edit the script">${ic('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>')}</button>
        <button class="tp-rec" id="tpPlay" aria-label="Record"><i></i></button>
        <button class="tpi" id="tpFlip" aria-label="Switch camera">${ic('<path d="M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4"/>')}</button><button class="tpi" id="tpMore" aria-expanded="false" aria-label="Text settings">${ic('<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.4"/><circle cx="8" cy="16" r="2.4"/>')}</button></div>
      <span class="tp-clock" id="tpClock"></span></div>`; }
function openTP(text, opt) {
  pauseTP(); TP.opt = opt; TP.raw = text || "";
  const pf = tpPrefs(); TP.wps = pf.wps || 2.7; TP.userScroll = TP.resumeAfter = false; TP.i = 0; TP.acc = 0; TP.playing = false; TP.lastTop = null; TP.size = pf.size || (opt.film ? 28 : 34);   // filming: a short, narrow column under the lens, so the eyes stay on the camera
  TP.align = pf.align || "center"; TP.w = pf.w || (opt.film ? 66 : 78); TP.x = pf.x || 0; TP.mirror = !!pf.mirror; TP.breath = pf.breath !== false; TP.shade = pf.shade ?? 35; TP.h = pf.h || 24; TP.top = opt.film ? 4 : 18; TP.done = false;
  let n = 0; TP.words = [];
  const html = blocks(text).map(b => b.h ? `<p class="h">${esc(b.t)}</p>` : `<p>${b.t.split(/\s+/).map((w, wi, arr) => { TP.words.push({ w, end: wi === arr.length - 1 }); return `<span class="w" data-n="${n++}">${esc(w)}</span>`; }).join(" ")}</p>`).join("");
  $("#layer").innerHTML = `<div class="tp" id="tp" role="dialog" aria-label="Teleprompter">
    <div class="tp-stage"><div class="tp-text" id="tpText">${html}</div><div class="tp-grip" id="tpGrip" title="Drag to move the text · drag the edge to resize"><span></span></div><div class="tp-edge" id="tpEdge" title="Drag to change the width"></div></div>
    ${opt.film ? filmBar() : plainBar()}</div>`;
  opt.film?.attach($("#tp"));
  tpLayout(); paintTP(true); tpTime();
  keepAwake();
  const tx = $("#tpText"); let y0 = null, moved = false, st = null;
  const grab = () => { if (TP.editing) return; if (TP.playing) { TP.resumeAfter = true; pauseTP(); } TP.userScroll = true; clearTimeout(st); };
  const settle = () => { clearTimeout(st); st = setTimeout(() => { if (TP.editing || !$("#tp")) return; TP.userScroll = false; TP.i = wordAtLine(); TP.acc = 0; TP.lastTop = null; paintTP(false); tpTime(); if (TP.resumeAfter) { TP.resumeAfter = false; TP.last = performance.now(); TP.playing = true; paintTP(true); TP.raf = requestAnimationFrame(tick); } }, 650); };
  tx.addEventListener("wheel", () => { grab(); settle(); }, { passive: true });
  tx.addEventListener("touchstart", () => { y0 = null; grab(); }, { passive: true });
  tx.addEventListener("touchend", () => settle(), { passive: true });
  tx.addEventListener("pointerdown", (e) => { if (TP.editing || e.pointerType === "touch") return; y0 = e.clientY; moved = false; TP.was = TP.playing; });
  tx.addEventListener("pointermove", (e) => { if (y0 !== null && Math.abs(e.clientY - y0) > 8 && !moved) { moved = true; grab(); } });
  tx.addEventListener("pointerup", (e) => { if (TP.editing || e.pointerType === "touch") return; if (!moved) { toggleTP(); } else settle(); y0 = null; });
  tx.addEventListener("pointercancel", () => { y0 = null; settle(); });
  let tStart = 0, tY = 0; tx.addEventListener("touchstart", (e) => { tStart = Date.now(); tY = e.touches[0].clientY; }, { passive: true });
  tx.addEventListener("touchend", (e) => { const dy = Math.abs((e.changedTouches[0]?.clientY || tY) - tY); if (Date.now() - tStart < 250 && dy < 8 && !TP.editing) { clearTimeout(st); TP.userScroll = false; if (TP.resumeAfter) TP.resumeAfter = false; else toggleTP(); } }, { passive: true });
  tx.addEventListener("scroll", () => { if (TP.scrollLock || TP.editing) return; if (!TP.userScroll && TP.playing) return; TP.i = wordAtLine(); TP.acc = 0; paintTP(false); tpTime(); settle(); });
  const drag = (el, fn) => { let sx = null, base = null; el.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); el.setPointerCapture(e.pointerId); sx = e.clientX; base = { x: TP.x, w: TP.w, h: TP.h, y: e.clientY }; }); el.addEventListener("pointermove", (e) => { if (sx === null) return; fn(e.clientX - sx, base, e.clientY - base.y); tpLayout(); }); el.addEventListener("pointerup", () => { sx = null; tpSave(); }); el.addEventListener("dblclick", () => { TP.x = 0; TP.w = opt.film ? 66 : 78; TP.h = 24; tpLayout(); tpSave(); }); };
  drag($("#tpGrip"), (dx, b, dy) => { if (opt.film) TP.h = Math.max(14, Math.min(72, b.h + dy / window.innerHeight * 100)); const lim = Math.max(0, window.innerWidth * (1 - TP.w / 100) / 2 - 16); TP.x = Math.max(-lim, Math.min(lim, b.x + dx)); });
  drag($("#tpEdge"), (dx, b) => { TP.w = Math.max(40, Math.min(100, b.w + dx / window.innerWidth * 200)); });
}
function tpEditOpen() {
  if (TP.editing) return; pauseTP(); TP.editing = true; $("#tp").classList.add("editing");
  const ed = document.createElement("textarea"), bar = document.createElement("div");
  ed.id = "tpEd"; ed.className = "tp-ed" + (TP.align === "center" ? " center" : ""); ed.value = TP.raw; ed.placeholder = "Paste or write your script";
  bar.className = "tp-ebar"; bar.innerHTML = '<span id="tpCount"></span><button id="tpEdCancel">Cancel</button><button class="dark" id="tpEdDone">Done</button>';
  $(".tp-stage").appendChild(ed); $("#tp").appendChild(bar);
  const count = () => { const e = estimate(ed.value); $("#tpCount").textContent = e ? e + " · " + TP.opt.note : ""; };
  ed.oninput = () => { count(); TP.opt.onDraft?.(ed.value); }; count();
  // the cursor lands on the sentence you were reading
  let at = 0; for (const w of TP.words.slice(0, TP.i + 1)) { const k = TP.raw.indexOf(w.w, at); if (k >= 0) at = k + w.w.length; }
  ed.focus(); ed.setSelectionRange(at, at); ed.scrollTop = Math.max(0, ed.scrollHeight * (at / (TP.raw.length || 1)) - 120);
}
function tpEditClose(keepText) {
  const ed = $("#tpEd"); if (!ed) return; const text = keepText ? ed.value.trim() : TP.raw, keep = TP.i;
  TP.editing = false; TP.opt.onDraft?.(null); if (text !== TP.raw) TP.opt.onSave(text);
  if (!text) return closeTP();
  openTP(text, TP.opt); TP.i = Math.min(keep, TP.words.length - 1); TP.lastTop = null; paintTP(true); tpTime();
}
function tpTime() { const el = $("#tpTime"); if (!el) return; let t = 0; for (let k = TP.i; k < TP.words.length; k++) t += wordDur(k); el.textContent = clock(t) + " left"; }
function wordAtLine() { const tx = $("#tpText"), line = tx.getBoundingClientRect().top + TP.top; let best = 0, bd = 1e9, bl = 1e9; tx.querySelectorAll(".w").forEach(w => { const r = w.getBoundingClientRect(), d = Math.abs(r.top - line); if (d < bd - 2 || (Math.abs(d - bd) <= 2 && r.left < bl)) { bd = d; bl = r.left; best = +w.dataset.n; } }); return best; }
function paintTP(scroll) {
  const tx = $("#tpText"); if (!tx) return;
  let a = TP.i, z = TP.i; const endS = (k) => !TP.words[k] || TP.words[k].end || /[.!?]["')]*$/.test(TP.words[k].w); while (a > 0 && !endS(a - 1)) a--; while (z < TP.words.length - 1 && !endS(z)) z++;
  tx.querySelectorAll(".w").forEach(w => { const n = +w.dataset.n; w.className = "w" + (n >= a && n <= TP.i ? " now" : n > TP.i && n <= z ? " next" : ""); });
  if (scroll) { const cur = tx.querySelector(`.w[data-n="${TP.i}"]`); if (cur && cur.offsetTop !== TP.lastTop) { TP.lastTop = cur.offsetTop; TP.scrollLock = true; tx.scrollTo({ top: Math.max(0, cur.offsetTop - TP.top), behavior: "smooth" }); setTimeout(() => TP.scrollLock = false, 1000); } }
  const f = TP.opt.film, hold = $("#tpHold"); if (hold) hold.textContent = !f.on || TP.playing ? "" : TP.done ? "End of the script. Tap stop when you are done." : "Script paused. Tap the text to carry on.";
  const pb = $("#tpPlay"); if (pb && !f) { pb.innerHTML = TP.playing ? TP_PAUSE : TP_PLAY; pb.setAttribute("aria-label", TP.playing ? "Pause" : "Play"); } $("#tp").classList.toggle("playing", TP.playing); if (TP.playing && TP.i % 6 === 0) tpTime();
}
function blocks(text) { const all = readable(text).split(/\n+/).map(l => ({ h: /^#{1,3}\s/.test(l), t: plainScript(l).replace(/^CTA:\s*/, "").trim() })).filter(b => b.t && !/^(estimated )?(duration|length)\s*:/i.test(b.t)); return all.some(b => !b.h) ? all : all.map(b => ({ ...b, h: false })); }
const clock = (t) => { t = Math.round(t); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
function estimate(text) { TP.wps = tpPrefs().wps || TP.wps; const ws = blocks(text).filter(b => !b.h).flatMap(b => b.t.split(/\s+/).map((w, i, a) => ({ w, end: i === a.length - 1 }))); return ws.length ? `${ws.length} word${ws.length > 1 ? "s" : ""} · ${clock(ws.reduce((t, w) => t + dur(w), 0))}` : ""; }
function wordDur(k) { return TP.words[k] ? dur(TP.words[k]) : 1; }
function dur(w) { let d = 1 / TP.wps; if (TP.breath) { if (/[.!?]["')]*$/.test(w.w)) d += 0.6; else if (/[,;:]$/.test(w.w)) d += 0.25; if (w.end) d += 0.4; } return d; }
function tick(t) { if (!TP.playing) return; TP.acc += Math.min(0.5, Math.max(0, (t - TP.last) / 1000)); TP.last = t; let mv = false;
  while (TP.acc >= wordDur(TP.i) && TP.i < TP.words.length - 1) { TP.acc -= wordDur(TP.i); TP.i++; mv = true; }
  if (mv) paintTP(true); if (TP.i >= TP.words.length - 1 && TP.acc >= wordDur(TP.i)) { TP.done = true; pauseTP(); return; } TP.raf = requestAnimationFrame(tick); }
// the screen stays on while the teleprompter is open
async function keepAwake(fromTap) {
  if (TP.lock || !$("#tp") || document.visibilityState !== "visible") return;
  try { const l = await navigator.wakeLock.request("screen"); if (!$("#tp") || TP.lock) return l.release(); TP.lock = l; l.addEventListener("release", () => { if (TP.lock === l) TP.lock = null; }); }
  catch { if (fromTap) prompter.awakeFallback?.(true); }
}
document.addEventListener("visibilitychange", () => keepAwake());
function stopCount() { clearInterval(TP.iv); TP.iv = 0; document.querySelector(".tp-count")?.remove(); }
function toggleTP() { if (TP.playing || TP.iv) pauseTP(); else if (!TP.opt.film || TP.opt.film.on) playTP(); }
function record() { const f = TP.opt.film; if (f.on) { pauseTP(); f.stop(); } else if (TP.playing || TP.iv) pauseTP(); else if (!f.ready) f.retry(); else { $("#tpPanel").hidden = true; playTP(true); } }
function playTP(take) { keepAwake(!TP.opt.film); if (TP.playing || TP.iv || !TP.words.length) return; if (TP.i >= TP.words.length - 1) { TP.i = 0; TP.acc = 0; TP.lastTop = null; } TP.done = false; const go = () => { if (take) TP.opt.film.start(); TP.playing = true; TP.last = performance.now(); paintTP(true); TP.raf = requestAnimationFrame(tick); };
  if (take || (TP.i === 0 && TP.acc === 0 && !TP.opt.film?.on)) { const c = document.createElement("div"); c.className = "tp-count"; $("#tp").appendChild(c); let n = 3; c.textContent = n; TP.iv = setInterval(() => { n--; if (n <= 0) { stopCount(); go(); } else c.textContent = n; }, 700); } else go(); }
function pauseTP() { stopCount(); TP.playing = false; cancelAnimationFrame(TP.raf); paintTP(false); }
function closeTP() { pauseTP(); try { TP.lock?.release(); } catch {} TP.lock = null; prompter.awakeFallback?.(false); TP.editing = false; $("#layer").innerHTML = ""; TP.opt.film?.detach(); TP.opt.onClose?.(); }
document.addEventListener("click", (e) => {
  if (!$("#tp")) return; const q = (s) => e.target.closest(s); let el;
  if (q("#tpClose")) { closeTP(); return; }
  if (q("#tpPlay")) { TP.opt.film ? record() : toggleTP(); return; }
  if (q("#tpFlip")) { TP.opt.film.flip(); return; }
  if (el = q("#tpMore")) { const p = $("#tpPanel"); p.hidden = !p.hidden; el.setAttribute("aria-expanded", !p.hidden); return; }
  if (el = q("#tpBreath")) { TP.breath = !TP.breath; el.setAttribute("aria-pressed", TP.breath); tpSave(); tpTime(); return; }
  if (q("#tpSlow") || q("#tpFast")) { TP.wps = Math.max(1.2, Math.min(5, +(TP.wps + (q("#tpFast") ? 0.1 : -0.1)).toFixed(1))); $("#tpPace").textContent = TP.wps.toFixed(1) + "×"; tpSave(); tpTime(); return; }
  if (q("#tpSmall") || q("#tpBig")) { TP.size = Math.max(22, Math.min(72, TP.size + (q("#tpBig") ? 4 : -4))); tpLayout(); tpSave(); TP.lastTop = null; paintTP(true); return; }
  if (el = q("#tpMirror")) { TP.mirror = !TP.mirror; tpLayout(); tpSave(); el.setAttribute("aria-pressed", TP.mirror); return; }
  if (q("#tpEdit")) { tpEditOpen(); return; }
  if (q("#tpEdDone")) { tpEditClose(true); return; }
  if (q("#tpEdCancel")) { tpEditClose(false); return; }
  if (q("#tpAlign")) { TP.align = TP.align === "center" ? "left" : "center"; tpLayout(); tpSave(); return; }
  if (q("#tpBack")) { let k = Math.max(0, TP.i - 2); while (k > 0 && !/[.!?]["')]*$/.test(TP.words[k - 1].w)) k--; TP.i = k; TP.acc = 0; TP.lastTop = null; paintTP(true); tpTime(); return; }
});
document.addEventListener("input", (e) => { if (e.target.id === "tpShade") { TP.shade = +e.target.value; tpLayout(); tpSave(); } });
function jump(n) { TP.i = Math.max(0, Math.min(TP.words.length - 1, TP.i + n)); TP.acc = 0; TP.lastTop = null; paintTP(true); tpTime(); }
return {
  get isOpen() { return !!$("#tp"); },
  open(text, opt) { openTP(text, opt); if (!text || opt.draft != null) { tpEditOpen(); if (opt.draft != null) { $("#tpEd").value = opt.draft; $("#tpEd").oninput(); } } },
  estimate, clock,
  rewind() { TP.i = 0; TP.acc = 0; TP.lastTop = null; TP.done = false; if ($("#tp")) { pauseTP(); paintTP(true); tpTime(); } },
  hold() { if ($("#tp")) pauseTP(); },
  key(e) {
    if (TP.editing) { if (e.key === "Escape") tpEditClose(false); else if ((e.metaKey || e.ctrlKey) && (e.key === "Enter" || e.key.toLowerCase() === "s")) { e.preventDefault(); tpEditClose(true); } return; }
    if (e.metaKey || e.ctrlKey) { if (/^[sbedz]$/i.test(e.key)) e.preventDefault(); return; }
    if (e.key === " ") { e.preventDefault(); if (!e.repeat) TP.opt.film && !TP.opt.film.on ? record() : toggleTP(); }
    else if (e.key === "Escape") TP.opt.film?.on ? record() : closeTP();
    else if (e.key === "ArrowUp") { e.preventDefault(); jump(-8); }
    else if (e.key === "ArrowDown") { e.preventDefault(); jump(8); }
  } };
})();
