/* Teleprompter. Used by the Cutter (../cutter/index.html) and by the phone page (phone/index.html).
   prompter.open(text, { onSave(text), note, onDraft(text or null), onClose(), film })   film = camera.js: your picture behind the script, recorded while you read
     prompter.key(event)   prompter.estimate(text) */
const prompter = (() => {
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const readable = (t) => String(t || "").replace(/^[ \t]*ON-SCREEN HOOK[^:\n]*:\s*/gim, "").replace(/^[ \t]*(SPOKEN|ON-SCREEN CARDS|ON-SCREEN TEXT)[^\n]*\n?/gm, "").replace(/^[ \t]*\[Sources?:[^\]]*\]\s*$/gim, "").replace(/^[ \t]*\[\d+(\.\d+)?\s*[-–]\s*\d+(\.\d+)?\s*s\]\s*/gm, "").replace(/^[ \t]*\(?\d+(\.\d+)?\s*[-–]\s*\d+(\.\d+)?\s*s\)?[:.]?\s+/gm, "").replace(/^[ \t]*Card\s+\d+[.:]\s*/gim, "").replace(/^[ \t]*Slide\s+\d+[.:]\s*/gim, "").replace(/\n{3,}/g, "\n\n").trim();
const plainScript = (t) => readable(t).replace(/^#{1,3}\s+/gm, "").replace(/^>\s?/gm, "").replace(/^\s*[-•]\s+/gm, "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*(.+?)\*/g, "$1");
const TP = { words: [], i: 0, playing: false, raf: 0, last: 0, acc: 0, wps: 2.7, size: 34, mirror: false, breath: true, scrollLock: false };
const TP_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>', TP_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/></svg>';
function tpPrefs() { try { return JSON.parse(localStorage.getItem("cutter.teleprompter") || "{}"); } catch { return {}; } }
function tpSave() { try { localStorage.setItem("cutter.teleprompter", JSON.stringify({ wps: TP.wps, size: TP.size, align: TP.align, w: TP.w, x: TP.x, mirror: TP.mirror, breath: TP.breath, shade: TP.shade, h: TP.h, top: TP.top })); } catch {} }
function tpLayout() { const tx = $("#tpText"), tp = $("#tp"); if (!tx || !tp) return; if (TP.opt.film) TP.w = Math.min(86, TP.w); const room = Math.max(0, innerWidth * (1 - TP.w / 100) / 2 - (TP.opt.film ? 4 : 16)); TP.x = Math.max(-room, Math.min(room, TP.x)); tp.style.setProperty("--tps", TP.size + "px"); tp.style.setProperty("--tpw", TP.w + "%"); tp.style.setProperty("--tpx", TP.x + "px"); tp.style.setProperty("--shade", TP.shade / 100); tp.style.setProperty("--tph", TP.h); TP.lines = null; fitLead(); placeBox(); tx.classList.toggle("center", TP.align === "center"); tx.classList.toggle("mirror", !!TP.mirror); const al = $("#tpAlign"); if (al && TP.opt.film) al.setAttribute("aria-pressed", TP.align === "center"); else if (al) al.innerHTML = TP.align === "center" ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 7h14M8 12h8M6 17h12"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 7h14M5 12h9M5 17h12"/></svg>'; }
function plainBar() { return `<div class="tp-ctrl">
      <div class="tpg"><button class="tpi" id="tpClose" aria-label="Close teleprompter"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button><span class="tp-time" id="tpTime"></span><button class="tpi" id="tpSlow" aria-label="Slower">−</button><span class="val" id="tpPace">${TP.wps.toFixed(1)}×</span><button class="tpi" id="tpFast" aria-label="Faster">+</button></div>
      <div class="tpg"><button class="tpi" id="tpBack" aria-label="Back one sentence"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4"/></svg></button>
        <button class="tp-play" id="tpPlay" aria-label="Play">${TP_PLAY}</button>
        <button class="tpi" id="tpAlign" aria-label="Alignment"></button></div>
      <div class="tpg"><button class="tpi" id="tpSmall" aria-label="Smaller text">A<small>−</small></button><button class="tpi" id="tpBig" aria-label="Larger text">A<small>+</small></button><button class="tpi" id="tpEdit" aria-label="Edit the script" title="Edit without leaving"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/></svg></button><button class="tpi" id="tpMirror" aria-pressed="${TP.mirror}" aria-label="Mirror"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M9 7L4 17h5zM15 7l5 10h-5z"/></svg></button></div>
    </div>`; }
const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
function filmBar() { const sw = (id, on, l) => `<button class="tp-sw" id="${id}" aria-pressed="${!!on}">${l}</button>`; return `<p class="tp-hold" id="tpHold" role="status"></p><div class="tp-ctrl">
      <div class="tp-panel" id="tpPanel" hidden><label>Microphone<select id="tpMicPick"></select></label><label>Speed<input type="range" id="tpSpeed" min="1.2" max="5" step="0.1" value="${TP.wps}"></label><label>Darker behind the text<input type="range" id="tpShade" min="0" max="100" value="${TP.shade}"></label>
        <div>${sw("tpAlign", TP.align === "center", "Centred")}${sw("tpMirror", TP.mirror, "Mirror text")}${sw("tpBreath", TP.breath, "Natural pauses")}</div></div>
      <div class="tp-mic" id="tpMic">${ic('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>')}<span class="tp-bar" role="meter" aria-label="Microphone level"><i></i><b></b></span><span id="tpMicName"></span></div>
      <div class="tp-r1"><span class="tp-time" id="tpTime"></span><button class="tpi" id="tpSlow" aria-label="Slower">−</button><span class="val" id="tpPace">${TP.wps.toFixed(1)}×</span><button class="tpi" id="tpFast" aria-label="Faster">+</button><button class="tpi" id="tpSmall" aria-label="Smaller text">A<small>−</small></button><button class="tpi" id="tpBig" aria-label="Larger text">A<small>+</small></button></div>
      <div class="tp-r2"><button class="tpi" id="tpClose" aria-label="Close">${ic('<path d="M6 6l12 12M18 6L6 18"/>')}</button><button class="tpi" id="tpEdit" aria-label="Edit the script">${ic('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>')}</button>
        <button class="tp-rec" id="tpPlay" aria-label="Record"><i></i></button>
        <button class="tpi" id="tpFlip" aria-label="Switch camera">${ic('<path d="M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4"/>')}</button><button class="tpi" id="tpMore" aria-expanded="false" aria-label="Text settings">${ic('<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.4"/><circle cx="8" cy="16" r="2.4"/>')}</button></div>
      <span class="tp-clock" id="tpClock"></span></div>`; }
function openTP(text, opt) {
  pauseTP(); TP.opt = opt; TP.raw = text || "";
  const pf = tpPrefs(); TP.wps = pf.wps || 2.7; TP.userScroll = TP.resumeAfter = false; TP.i = 0; TP.acc = 0; TP.playing = false; TP.size = pf.size || (opt.film ? 28 : 34);   // filming: a short, narrow column under the lens, so the eyes stay on the camera
  TP.align = pf.align || "center"; TP.w = pf.w || (opt.film ? 66 : 78); TP.x = pf.x || 0; TP.mirror = !!pf.mirror; TP.breath = pf.breath !== false; TP.shade = pf.shade ?? 35; TP.h = pf.h || 24; TP.top = pf.top || 0; TP.done = false;
  let n = 0; const bs = blocks(text); TP.words = wordsOf(bs); let lead = true;
  const html = bs.map(b => { if (b.gap) return `<p class="gap${lead ? " lead" : ""}"></p>`; if (b.h) return `<p class="h">${esc(b.t)}</p>`; lead = false; return `<p>${b.t.split(/\s+/).map(w => `<span class="w" data-n="${n++}">${esc(w)}</span>`).join(" ")}</p>`; }).join("");
  $("#layer").innerHTML = `<div class="tp" id="tp" role="dialog" aria-label="Teleprompter">
    <div class="tp-stage"><div class="tp-text" id="tpText"><div class="tp-flow" id="tpFlow">${html}</div></div><div class="tp-grip" id="tpGrip" title="Drag to move the text · drag the edge to resize"><span></span>${opt.film ? ic('<path d="M12 3v18M3 12h18M9.5 5.5 12 3l2.5 2.5M9.5 18.5 12 21l2.5-2.5M5.5 9.5 3 12l2.5 2.5M18.5 9.5 21 12l-2.5 2.5"/>') : ""}</div>${opt.film ? `<div class="tp-corner" id="tpCorner" role="button" aria-label="Resize the text box">${ic('<path d="M20 9v11H9"/>')}</div>` : ""}<div class="tp-edge" id="tpEdge" title="Drag to change the width"></div></div>
    ${opt.film ? filmBar() : plainBar()}</div>`;
  opt.film?.attach($("#tp"));
  TP.els = [...document.querySelectorAll("#tpFlow .w")]; TP.painted = -1;
  tpLayout(); paintTP(true); tpTime();
  keepAwake();
  const tx = $("#tpText"); let y0 = null, moved = false, st = null;
  const grab = () => { if (TP.editing) return; if (TP.playing) { TP.resumeAfter = true; pauseTP(); } TP.userScroll = true; clearTimeout(st); };
  const settle = () => { clearTimeout(st); st = setTimeout(() => { if (TP.editing || !$("#tp")) return; if (wind) return settle(); TP.userScroll = false; TP.rehearsed = false; TP.i = wordAtLine(); TP.acc = 0; paintTP(false); tpTime(); if (TP.resumeAfter) { TP.resumeAfter = false; startFlow(); } }, 650); };
  tx.addEventListener("wheel", () => { grab(); settle(); }, { passive: true });
  tx.addEventListener("touchstart", () => { y0 = null; grab(); }, { passive: true });
  tx.addEventListener("touchend", () => settle(), { passive: true });
  tx.addEventListener("pointerdown", (e) => { if (TP.editing || e.pointerType === "touch") return; y0 = e.clientY; moved = false; TP.was = TP.playing; });
  tx.addEventListener("pointermove", (e) => { if (y0 !== null && Math.abs(e.clientY - y0) > 8 && !moved) { moved = true; grab(); } });
  tx.addEventListener("pointerup", (e) => { if (TP.editing || e.pointerType === "touch") return; if (!moved) { toggleTP(); } else settle(); y0 = null; });
  tx.addEventListener("pointercancel", () => { y0 = null; settle(); });
  // a swipe on the text always winds the script back or forward, with a little glide; while filming it works anywhere on the picture and the recording goes on
  let wind = null, glide = 0; const all = $("#tp");   // anywhere on the picture
  all.addEventListener("pointerdown", (e) => { cancelAnimationFrame(glide); wind = opt.film && !TP.editing && (opt.film.on ? !e.target.closest(".tp-ctrl, .tp-grip, .tp-corner") : e.target.closest(".tp-text, .tp-edge")) ? { x: e.clientX, side: !!e.target.closest(".tp-edge"), y: e.clientY, at: e.timeStamp, last: e.clientY, v: 0, from: null } : null; });
  all.addEventListener("pointermove", (e) => { if (!wind) return; if (wind.from === null) { const up = Math.abs(e.clientY - wind.y); if (wind.side && Math.abs(e.clientX - wind.x) >= Math.max(8, up)) { wind = null; return; } if (up < 8) return; grab(); wind.from = tx.scrollTop; wind.y = e.clientY; } const ms = e.timeStamp - wind.at; if (ms > 0) wind.v = .6 * wind.v + .4 * (wind.last - e.clientY) / ms; wind.last = e.clientY; wind.at = e.timeStamp; TP.scrollLock = false; tx.scrollTop = wind.from + wind.y - e.clientY; });
  const letGo = (e) => { if (!wind) return; if (wind.from !== null) settle(); let v = wind.from === null || e.timeStamp - wind.at > 80 ? 0 : Math.max(-2.5, Math.min(2.5, wind.v)), t0 = performance.now(), pos = tx.scrollTop; wind = null; if (Math.abs(v) < .05) return; const go = (t) => { const ms = Math.min(40, Math.max(0, t - t0)); t0 = t; pos += v * ms; v *= Math.exp(-ms / 180); tx.scrollTop = pos; if (Math.abs(v) > .03 && $("#tp")) glide = requestAnimationFrame(go); }; glide = requestAnimationFrame(go); };
  all.addEventListener("pointerup", letGo); all.addEventListener("pointercancel", letGo);
  let tStart = 0, tY = 0, tX = 0; tx.addEventListener("touchstart", (e) => { tStart = Date.now(); tY = e.touches[0].clientY; tX = e.touches[0].clientX; }, { passive: true });
  tx.addEventListener("touchend", (e) => { const dy = Math.abs((e.changedTouches[0]?.clientY || tY) - tY); if (Date.now() - tStart < 350 && dy < 8 && Math.abs((e.changedTouches[0]?.clientX ?? tX) - tX) < 8 && !TP.editing) { clearTimeout(st); TP.userScroll = false; if (TP.resumeAfter) { TP.resumeAfter = false; paintTP(false); } else toggleTP(); } }, { passive: true });
  tx.addEventListener("scroll", () => { if (TP.scrollLock || TP.editing) return; if (!TP.userScroll && TP.playing) return; TP.i = wordAtLine(); TP.acc = 0; paintTP(false); tpTime(); settle(); });
  const drag = (el, fn) => { let sx = null, base = null, way = ""; const side = opt.film && el.id === "tpEdge";   // on the line at the right, sideways resizes and up or down still scrolls
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); if (!side) e.stopPropagation(); way = ""; el.setPointerCapture(e.pointerId); sx = e.clientX; base = { x: TP.x, w: TP.w, h: TP.h, top: TP.top, y: e.clientY }; }); el.addEventListener("pointermove", (e) => { if (sx === null) return; if (side && !way) { const a = Math.abs(e.clientX - sx), b = Math.abs(e.clientY - base.y); if (Math.max(a, b) < 8) return; way = a > b ? "x" : "y"; } if (way === "y") return; fn(e.clientX - sx, base, e.clientY - base.y); tpLayout(); if (!TP.playing && el.id !== "tpGrip") keepLine(); }); const drop = () => { if (sx !== null) { sx = null; tpSave(); } }; el.addEventListener("pointerup", drop); el.addEventListener("pointercancel", drop); el.addEventListener("dblclick", () => { TP.x = 0; TP.w = opt.film ? 66 : 78; TP.h = 24; TP.top = 0; tpLayout(); tpSave(); }); };
  drag($("#tpGrip"), (dx, b, dy) => { if (opt.film) { TP.x = Math.abs(b.x + dx) < 8 ? 0 : b.x + dx; const t = b.top + dy / window.innerHeight * 100; TP.top = t < 2.5 ? 0 : t; return; } const lim = Math.max(0, window.innerWidth * (1 - TP.w / 100) / 2 - 16); TP.x = Math.max(-lim, Math.min(lim, b.x + dx)); });
  if (opt.film) drag($("#tpCorner"), (dx, b, dy) => { TP.w = Math.max(40, Math.min(86, b.w + dx / window.innerWidth * 200)); TP.h = Math.max(12, Math.min(60, b.h + dy / window.innerHeight * 100)); });
  drag($("#tpEdge"), (dx, b) => { TP.w = Math.max(40, Math.min(100, b.w + dx / window.innerWidth * 200)); });
}
function tpEditOpen() {
  if (TP.editing) return; pauseTP(); TP.editing = true; $("#tp").classList.add("editing");
  const ed = document.createElement("textarea"), bar = document.createElement("div");
  ed.id = "tpEd"; ed.className = "tp-ed" + (TP.align === "center" ? " center" : ""); ed.value = TP.raw; ed.placeholder = "Paste or write your script";
  bar.className = "tp-ebar"; const auto = TP.opt.auto;   // saves while typing, with a title of its own
  bar.innerHTML = auto ? '<input id="tpTitle" type="text" aria-label="Title" placeholder="Title" maxlength="120" autocomplete="off" enterkeyhint="next"><button class="dark" id="tpEdDone">Done</button><span id="tpCount"></span>' : '<span id="tpCount"></span><button id="tpEdCancel">Cancel</button><button class="dark" id="tpEdDone">Done</button>';
  if (auto) bar.classList.add("auto");
  $(".tp-stage").appendChild(ed); $("#tp").appendChild(bar); const ti = $("#tpTitle"); if (ti) { ti.value = TP.opt.title(); ti.oninput = () => { TP.opt.onSave(ed.value, ti.value); count(); }; ti.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); ed.focus(); } }; }
  const count = () => { const e = estimate(ed.value); $("#tpCount").textContent = [e, typeof TP.opt.note === "function" ? TP.opt.note() : e && TP.opt.note].filter(Boolean).join(" · "); };
  ed.oninput = () => { if (auto) TP.opt.onSave(ed.value, ti.value); count(); TP.opt.onDraft?.(ed.value); }; count();
  // the cursor lands on the sentence you were reading
  let at = 0; for (const w of TP.words.slice(0, TP.i + 1)) { const k = TP.raw.indexOf(w.w, at); if (k >= 0) at = k + w.w.length; }
  ed.focus(); ed.setSelectionRange(at, at); ed.scrollTop = Math.max(0, ed.scrollHeight * (at / (TP.raw.length || 1)) - 120);
}
function tpEditClose(keepText) {
  const ed = $("#tpEd"); if (!ed) return; const auto = TP.opt.auto; if (auto) keepText = true; const text = keepText ? (ed.value.trim() ? ed.value.trimEnd() : "") : TP.raw, keep = TP.i;
  TP.editing = false; TP.opt.onDraft?.(null); if (!auto && text !== TP.raw) TP.opt.onSave(text);
  if (!text) return closeTP();
  openTP(text, TP.opt); TP.i = Math.min(keep, TP.words.length - 1); paintTP(true); tpTime();
}
function tpTime() { const el = $("#tpTime"); if (!el) return; let t = 0; for (let k = TP.i; k < TP.words.length; k++) t += wordDur(k); el.textContent = clock(t) + " left"; }
// how far down the box may go: it never covers the buttons
function placeBox() {
  if (!TP.opt.film || TP.editing) return; const tp = $("#tp"), st = $(".tp-stage"), H = tp.clientHeight || innerHeight; tp.style.setProperty("--tpy", "0px");
  const room = $(".tp-mic").getBoundingClientRect().top - tp.getBoundingClientRect().top - 44 - 34 - st.offsetTop;   // the handle, and the recording clock that appears above the microphone
  st.style.maxHeight = Math.max(60, room) + "px";
  const least = Math.min(st.offsetHeight, H * .24); TP.top = Math.max(0, Math.min((room - least) / H * 100, TP.top));   // a tall box gets shorter as it goes down, and tall again on the way up
  st.style.maxHeight = Math.max(60, room - TP.top * H / 100) + "px";
  tp.style.setProperty("--tpy", TP.top * H / 100 + "px"); tp.classList.toggle("moved", TP.top > 0);
}
const lineH = () => parseFloat(getComputedStyle($("#tpText")).lineHeight) || TP.size * 1.3;
// blank lines at the start: the band grows to hold them, and the first words always stay in sight
function fitLead() {
  const flow = $("#tpFlow"), stage = $(".tp-stage"), gaps = flow?.querySelectorAll(".gap.lead") || []; if (!flow) return;
  const L = lineH(), max = innerHeight * .6 - 3 * L, h = gaps.length ? Math.min(L, max / gaps.length) : 0;
  gaps.forEach(g => { g.style.height = h + "px"; }); if (TP.opt.film) stage.style.minHeight = gaps.length ? h * gaps.length + 3 * L + "px" : "";
}
// each line of text as it wraps on this screen, with when it starts and how long it takes to say
function lines() {
  if (TP.lines) return TP.lines; const pad = $("#tpFlow").offsetTop, ls = []; let t = 0; TP.at = [];
  TP.els.forEach((el, k) => { const top = el.offsetTop; let l = ls[ls.length - 1]; if (!l || Math.abs(l.y - top) > 4) ls.push(l = { y: top, top: top + pad, start: t, secs: 0 }); TP.at[k] = t; t += wordDur(k); l.secs = TP.at[k] + speak(TP.words[k]) - l.start; });
  ls.total = t; return TP.lines = ls;
}
// where the text is at a moment: the spoken line slides from the second row to the first while it is said, then on to the next
function placeAt(ls, t) {
  if (t <= 0) return 0; let a = 0, z = ls.length - 1; while (a < z) { const m = (a + z + 1) >> 1; if (ls[m].start <= t) a = m; else z = m - 1; }
  const l = ls[a], n = ls[a + 1], H = lineH.px, said = Math.min(1, (t - l.start) / l.secs), up = Math.min(n ? n.top : l.top, l.top + H); let y = l.top + (up - l.top) * said;
  if (n && t > l.start + l.secs) y = up + (n.top - up) * Math.min(1, (t - l.start - l.secs) / Math.max(.01, n.start - l.start - l.secs)); return Math.max(0, y - 1.35 * H);
}
// averaged over the second and a half around now: one steady pace, so short lines don't rush and pauses don't brake
function flowTo(steady) {
  const ls = lines(); if (!ls.length) return 0; lineH.px = lineH(); const t = TP.at[TP.i] + TP.acc; if (t <= 0) return 0; if (!steady) return placeAt(ls, t);
  let y = 0; for (let k = -10; k <= 10; k++) y += placeAt(ls, Math.min(ls.total, t + k * .14)); return y / 21;
}
function keepLine() { TP.scrollLock = true; clearTimeout(TP.lockT); TP.lockT = setTimeout(() => { TP.scrollLock = false; }, 150); $("#tpText").scrollTop = flowTo(); }
function startFlow() { TP.y = TP.base = $("#tpText").scrollTop; TP.lines = null; TP.glide = flowTo(true) - TP.y > 1.5 * lineH() || (TP.i === 0 && !!$("#tpFlow .gap.lead")); TP.playing = true; TP.last = performance.now(); paintTP(false); TP.raf = requestAnimationFrame(tick); }
function stopFlow() { const tx = $("#tpText"), fl = $("#tpFlow"); if (!tx || !TP.playing) return; TP.scrollLock = true; clearTimeout(TP.lockT); TP.lockT = setTimeout(() => { TP.scrollLock = false; }, 150); fl.style.transform = ""; tx.scrollTop = TP.y; }
function wordAtLine() { if ($("#tpText").scrollTop < 4) return 0; const line = $("#tpText").getBoundingClientRect().top + lineH(); let best = 0, bd = 1e9; TP.els.forEach((w, n) => { const d = Math.abs(w.getBoundingClientRect().top - line); if (d < bd - 2) { bd = d; best = n; } }); return best; }
function paintTP(scroll) {
  const tx = $("#tpText"); if (!tx) return;
  const a = Math.min(TP.painted, TP.i), z = Math.max(TP.painted, TP.i); for (let k = Math.max(0, a); k <= z; k++) TP.els[k]?.classList.toggle("now", k <= TP.i); TP.painted = TP.i;
  if (scroll && !TP.playing) { TP.scrollLock = true; clearTimeout(TP.lockT); TP.lockT = setTimeout(() => { TP.scrollLock = false; }, 700); tx.scrollTo({ top: flowTo(), behavior: "smooth" }); }
  const f = TP.opt.film, hold = $("#tpHold"); if (hold) hold.textContent = TP.playing || TP.iv || TP.resumeAfter ? "" : !f.on ? (localStorage.getItem("tp.used") ? "" : "Tap the text to rehearse, swipe it to scroll. The red button films.") : TP.done ? "End of the script. Tap stop when you are done." : "Script paused. Tap to carry on, swipe to move.";
  const pb = $("#tpPlay"); if (pb && !f) { pb.innerHTML = TP.playing ? TP_PAUSE : TP_PLAY; pb.setAttribute("aria-label", TP.playing ? "Pause" : "Play"); } $("#tp").classList.toggle("playing", TP.playing); if (TP.playing && TP.i % 6 === 0) tpTime();
}
const GAP = "\u2063";
function blocks(text) {
  const t = String(text || ""), lead = (t.match(/^\s*\n/)?.[0].match(/\n/g) || []).length;
  const marked = (GAP + "\n").repeat(lead) + t.trim().replace(/\n[ \t]*(?:\n[ \t]*){2,}/g, m => "\n" + (GAP + "\n").repeat(m.split("\n").length - 3));
  const all = readable(marked).split(/\n+/).map(l => l.includes(GAP) ? { gap: true } : { h: /^#{1,3}\s/.test(l), t: plainScript(l).replace(/^CTA:\s*/, "").trim() }).filter(b => b.gap || (b.t && !/^(estimated )?(duration|length)\s*:/i.test(b.t)));
  return all.some(b => b.t && !b.h) ? all : all.map(b => ({ ...b, h: false }));
}
function wordsOf(bs) { const ws = []; for (const b of bs) { if (b.gap) { if (ws.length) ws[ws.length - 1].gap = (ws[ws.length - 1].gap || 0) + 1; } else if (!b.h) b.t.split(/\s+/).forEach((w, i, a) => ws.push({ w, end: i === a.length - 1 })); } return ws; }
const clock = (t) => { t = Math.round(t); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
function estimate(text) { TP.wps = tpPrefs().wps || TP.wps; const ws = wordsOf(blocks(text)); return ws.length ? `${ws.length} word${ws.length > 1 ? "s" : ""} · ${clock(ws.reduce((t, w) => t + dur(w), 0))}` : ""; }
function wordDur(k) { return TP.words[k] ? dur(TP.words[k]) : 1; }
// time to say a word, and the rest after it, both in step with the speed
function speak(w) { const beat = 1 / TP.wps; if (!TP.breath) return beat; const n = w.w.replace(/[^\p{L}\p{N}]/gu, "").length + (w.w.match(/\d/g) || []).length; return beat * Math.max(.6, Math.min(1.8, .5 + n * .105)); }
const ENDS = /[.!?…]["'”’)\]]*$/, RESTS = /([,;:]["'”’)\]]*|[—–])$/;
function rest(w) { if (!TP.breath) return 0; const beat = 1 / TP.wps; return (ENDS.test(w.w) ? .12 + .55 * beat : RESTS.test(w.w) ? .05 + .3 * beat : 0) + (w.end ? .1 + .4 * beat : 0) + (w.gap || 0) * .4; }
function dur(w) { return speak(w) + rest(w); }
function tick(t) {
  if (!TP.playing) return; const dt = Math.min(0.5, Math.max(0, (t - TP.last) / 1000)); TP.last = t; TP.acc += dt; let mv = false;
  while (TP.acc >= wordDur(TP.i) && TP.i < TP.words.length - 1) { TP.acc -= wordDur(TP.i); TP.i++; mv = true; }
  if (mv) paintTP(false);
  // glide after the voice: never a jump, and gently upwards when the text started lower down
  let step = (flowTo(true) - TP.y) * (1 - Math.exp(-dt * 6)); if (TP.glide) { const ls = lines(), most = 1.8 * lineH.px * ls.length / ls.total * dt; if (step > most) step = most; else if (TP.acc + TP.i > 3) TP.glide = false; }
  TP.y += step; $("#tpFlow").style.transform = `translate3d(0,${TP.base - TP.y}px,0)`;
  if (TP.i >= TP.words.length - 1 && TP.acc >= wordDur(TP.i)) { TP.done = true; pauseTP(); return; } TP.raf = requestAnimationFrame(tick);
}
// the screen stays on while the teleprompter is open
async function keepAwake(fromTap) {
  if (TP.lock || !$("#tp") || document.visibilityState !== "visible") return;
  try { const l = await navigator.wakeLock.request("screen"); if (!$("#tp") || TP.lock) return l.release(); TP.lock = l; l.addEventListener("release", () => { if (TP.lock === l) TP.lock = null; }); }
  catch { if (fromTap) prompter.awakeFallback?.(true); }
}
document.addEventListener("visibilitychange", () => keepAwake());
addEventListener("resize", () => { if ($("#tp")) tpLayout(); });
function stopCount() { clearInterval(TP.iv); TP.iv = 0; document.querySelector(".tp-count")?.remove(); }
function toggleTP() { if (TP.playing || TP.iv) pauseTP(); else { if (TP.opt.film && !TP.opt.film.on) TP.rehearsed = true; playTP(); } }
function record() {
  const f = TP.opt.film; if (f.on) { pauseTP(); f.stop(); return; } if (TP.iv) return pauseTP(); if (TP.playing) { pauseTP(); TP.rehearsed = true; }
  if (!f.ready) return f.retry(); $("#tpPanel").hidden = true;
  if (TP.rehearsed) { TP.rehearsed = false; TP.i = 0; TP.acc = 0; $("#tpText").scrollTop = 0; paintTP(false); } playTP(true);
}
function playTP(take) { keepAwake(!TP.opt.film); if (TP.playing || TP.iv || !TP.words.length) return; if (TP.i >= TP.words.length - 1) { TP.i = 0; TP.acc = 0; } TP.done = false; const go = () => { startFlow(); if (take) TP.opt.film.start(); if (TP.opt.film) { try { localStorage.setItem("tp.used", 1); } catch {} } };
  if (take || (TP.i === 0 && TP.acc === 0 && !TP.opt.film?.on)) { const c = document.createElement("div"); c.className = "tp-count"; $("#tp").appendChild(c); let n = 3; c.textContent = n; TP.iv = setInterval(() => { n--; if (n <= 0) { stopCount(); go(); } else c.textContent = n; }, 700); } else go(); }
function pauseTP() { stopCount(); stopFlow(); TP.playing = false; cancelAnimationFrame(TP.raf); paintTP(false); }
function closeTP() { pauseTP(); try { TP.lock?.release(); } catch {} TP.lock = null; prompter.awakeFallback?.(false); TP.editing = false; $("#layer").innerHTML = ""; TP.opt.film?.detach(); TP.opt.onClose?.(); }
document.addEventListener("click", (e) => {
  if (!$("#tp")) return; const q = (s) => e.target.closest(s); let el;
  if (q("#tpClose")) { closeTP(); return; }
  if (q("#tpPlay")) { TP.opt.film ? record() : toggleTP(); return; }
  if (q("#tpFlip")) { TP.opt.film.flip(); return; }
  if (el = q("#tpMore")) { const p = $("#tpPanel"); p.hidden = !p.hidden; el.setAttribute("aria-expanded", !p.hidden); return; }
  if (el = q("#tpBreath")) { TP.breath = !TP.breath; TP.lines = null; el.setAttribute("aria-pressed", TP.breath); tpSave(); tpTime(); return; }
  if (q("#tpSlow") || q("#tpFast")) { setPace(TP.wps + (q("#tpFast") ? 0.1 : -0.1)); return; }
  if (q("#tpSmall") || q("#tpBig")) { TP.size = Math.max(22, Math.min(72, TP.size + (q("#tpBig") ? 4 : -4))); tpLayout(); tpSave(); paintTP(true); return; }
  if (el = q("#tpMirror")) { TP.mirror = !TP.mirror; tpLayout(); tpSave(); el.setAttribute("aria-pressed", TP.mirror); return; }
  if (q("#tpEdit")) { tpEditOpen(); return; }
  if (q("#tpEdDone")) { tpEditClose(true); return; }
  if (q("#tpEdCancel")) { tpEditClose(false); return; }
  if (q("#tpAlign")) { TP.align = TP.align === "center" ? "left" : "center"; tpLayout(); tpSave(); return; }
  if (q("#tpBack")) { let k = Math.max(0, TP.i - 2); while (k > 0 && !/[.!?]["')]*$/.test(TP.words[k - 1].w)) k--; TP.i = k; TP.acc = 0; paintTP(true); tpTime(); return; }
});
function setPace(v) { TP.wps = Math.max(1.2, Math.min(5, +(+v).toFixed(1))); $("#tpPace").textContent = TP.wps.toFixed(1) + "×"; const r = $("#tpSpeed"); if (r && r !== document.activeElement) r.value = TP.wps; TP.lines = null; tpSave(); tpTime(); }
document.addEventListener("input", (e) => { if (e.target.id === "tpSpeed") setPace(e.target.value); if (e.target.id === "tpShade") { TP.shade = +e.target.value; tpLayout(); tpSave(); } });
function jump(n) { TP.i = Math.max(0, Math.min(TP.words.length - 1, TP.i + n)); TP.acc = 0; paintTP(true); tpTime(); }
return {
  get isOpen() { return !!$("#tp"); },
  open(text, opt) { openTP(text, opt); if (!text || opt.draft != null) { tpEditOpen(); if (opt.draft != null) { $("#tpEd").value = opt.draft; $("#tpEd").oninput(); } } },
  estimate, clock,
  rewind() { TP.i = 0; TP.acc = 0; TP.done = false; if ($("#tp")) { pauseTP(); paintTP(true); tpTime(); } },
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
