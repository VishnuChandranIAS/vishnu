/* Lip reader – user interface. Depends on core.js (window.LipCore). */
(() => {
  'use strict';
  const C = window.LipCore;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const MP_VER = '1.2.3';
  const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}`;
  const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  const KEY = 'lipreader.v1';

  const video = $('video'), overlay = $('overlay'), octx = overlay.getContext('2d');
  const mouthCam = $('mouthCam'), mctx = mouthCam.getContext('2d');
  const stage = $('stage');
  let stream = null, running = false, raf = 0;

  // ---------------------------------------------------------------------------
  // Storage
  // ---------------------------------------------------------------------------
  const DEFAULTS = { mode: 'auto', sensitivity: 5, pauseMs: 600, perPhrase: 3, learn: true, speakEach: false,
    hideUnsure: false, outline: true, mouthCam: true, mirror: true, deviceId: '' };

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.phrases)) return { phrases: s.phrases, settings: { ...DEFAULTS, ...s.settings } };
    } catch (e) { /* storage blocked or corrupt */ }
    return { phrases: C.PACKS.everyday.map(([t, v]) => C.newPhrase(t, v)), settings: { ...DEFAULTS } };
  }
  const store = load();
  const S = store.settings;
  let saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify(store)); }
      catch (e) { toast('Could not save recordings in this browser (storage full or blocked). Export them to keep them.'); }
    }, 250);
  }
  const phraseById = id => store.phrases.find(p => p.id === id);

  // ---------------------------------------------------------------------------
  // Small UI helpers
  // ---------------------------------------------------------------------------
  function setStatus(text, err) { const el = $('status'); el.textContent = text; el.classList.toggle('err', !!err); }
  let toastTimer = 0;
  function toast(text, ms) {
    const el = $('toast'); el.textContent = text; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, ms || 3500);
  }
  let capTimer = 0;
  function caption(html, ms) {
    const el = $('caption'); el.innerHTML = html; el.classList.add('show');
    clearTimeout(capTimer);
    if (ms) capTimer = setTimeout(() => el.classList.remove('show'), ms);
  }
  function speak(text) {
    if (!text) return;
    if (!('speechSynthesis' in window)) { toast('This browser cannot speak text aloud.'); return; }
    try { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(text)); }
    catch (e) { toast('Could not speak aloud here.'); }
  }

  // ---------------------------------------------------------------------------
  // Engine and recogniser
  // ---------------------------------------------------------------------------
  const rec = new C.Recognizer();
  rec.setPhrases(store.phrases);
  const eng = new C.Engine({ onUtterance: onUtterance, onSpeaking: onSpeaking });

  function applySettings() {
    eng.opt.sensitivity = S.sensitivity;
    eng.opt.pauseMs = S.pauseMs;
    if (eng.opt.mode !== S.mode && eng.holding) eng.holdEnd();
    eng.opt.mode = S.mode;
    stage.classList.toggle('mirror', S.mirror);
    $('holdBtn').hidden = S.mode !== 'hold' || !running;
    mouthCam.hidden = !S.mouthCam || !running;
  }

  // ---------------------------------------------------------------------------
  // Face tracker (MediaPipe Face Landmarker, loaded from CDN)
  // ---------------------------------------------------------------------------
  let landmarker = null;
  async function fetchProgress(url, onp) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const total = +res.headers.get('content-length') || 0;
    if (!res.body || !res.body.getReader) return new Uint8Array(await res.arrayBuffer());
    const reader = res.body.getReader(), chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length; onp(got, total);
    }
    const out = new Uint8Array(got);
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }
  async function loadTracker() {
    setStatus('Loading face tracker…');
    const vision = await import(`${MP_BASE}/vision_bundle.mjs`);
    const files = await vision.FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
    const model = await fetchProgress(MODEL_URL, (got, total) => setStatus('Downloading face model… ' +
      (total ? Math.round(got / total * 100) + '%' : (got / 1e6).toFixed(1) + ' MB')));
    const opts = (buf, delegate) => ({
      baseOptions: { modelAssetBuffer: buf, delegate }, runningMode: 'VIDEO', numFaces: 1,
      outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { landmarker = await vision.FaceLandmarker.createFromOptions(files, opts(model.slice(), 'GPU')); }
    catch (e) { landmarker = await vision.FaceLandmarker.createFromOptions(files, opts(model, 'CPU')); }
    setStatus(running ? 'Reading lips' : 'Ready. Start the camera');
  }
  const trackerReady = loadTracker().catch(err => {
    console.error(err);
    setStatus('Could not load the face tracker. Check the internet connection and reload the page.', true);
    throw err;
  });
  trackerReady.catch(() => {});

  // ---------------------------------------------------------------------------
  // Camera
  // ---------------------------------------------------------------------------
  async function startCamera() {
    const note = $('introNote');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      note.textContent = window.isSecureContext === false
        ? 'The camera only works on a secure page. Open this page over https, or from http://localhost.'
        : 'This browser cannot open the camera.';
      return;
    }
    $('startBtn').disabled = true;
    note.textContent = 'Asking for permission to use the camera…';
    const size = { width: { ideal: 640 }, height: { ideal: 480 } };
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false,
          video: S.deviceId ? { deviceId: { exact: S.deviceId }, ...size } : { facingMode: 'user', ...size } });
      } catch (e) {
        if (!S.deviceId || e.name !== 'OverconstrainedError' && e.name !== 'NotFoundError') throw e;
        S.deviceId = ''; save();
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', ...size } });
      }
    } catch (e) {
      $('startBtn').disabled = false;
      note.textContent = e.name === 'NotAllowedError' ? 'Camera permission was refused. Allow the camera for this site (usually from the icon in the address bar) and try again.'
        : e.name === 'NotFoundError' ? 'No camera was found on this device.'
        : e.name === 'NotReadableError' ? 'The camera is in use by another app. Close it and try again.'
        : 'Could not open the camera: ' + e.message;
      return;
    }
    video.srcObject = stream;
    try { await video.play(); } catch (e) { /* autoplay is allowed for muted video */ }
    note.textContent = '';
    $('intro').hidden = true;
    $('hud').hidden = false;
    $('camBtn').hidden = false;
    $('camBtn').textContent = 'Stop camera';
    running = true;
    applySettings();
    listCameras();
    if (!landmarker) {
      caption('Loading the face tracker…');
      try { await trackerReady; } catch (e) { caption('The face tracker could not load.'); return; }
      if (!running) return;
    }
    setStatus('Reading lips');
    beginCalibration();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  function stopCamera() {
    running = false;
    cancelAnimationFrame(raf);
    if (eng.holding) eng.holdEnd();
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null; video.srcObject = null;
    octx.clearRect(0, 0, overlay.width, overlay.height);
    $('intro').hidden = false; $('hud').hidden = true;
    $('startBtn').disabled = false;
    $('camBtn').textContent = 'Start camera';
    stage.classList.remove('talking');
    $('caption').classList.remove('show');
    if (training) stopTraining();
    applySettings();
    if (landmarker) setStatus('Camera stopped');
  }

  async function listCameras() {
    try {
      const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      const sel = $('sCam');
      sel.innerHTML = '<option value="">Default camera</option>' +
        devs.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || 'Camera ' + (i + 1))}</option>`).join('');
      sel.value = devs.some(d => d.deviceId === S.deviceId) ? S.deviceId : '';
    } catch (e) { /* not available */ }
  }

  function beginCalibration() {
    eng.reset();
    eng.calibrate(performance.now(), 1500);
    caption('Keep a relaxed, closed mouth for a moment…', 1700);
  }

  // ---------------------------------------------------------------------------
  // Per-frame loop
  // ---------------------------------------------------------------------------
  let lastVT = -1, lastT = 0, fpsN = 0, fpsT = 0, faceSeen = true, lastState = null;
  const hist = [];      // signal history for the timeline
  const visLive = [];   // recent mouth shapes
  let visRun = { v: '', n: 0 };

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!running || !landmarker || video.readyState < 2 || video.currentTime === lastVT) return;
    lastVT = video.currentTime;
    let t = performance.now();
    if (t <= lastT) t = lastT + 1;
    lastT = t;
    if (overlay.width !== video.videoWidth || overlay.height !== video.videoHeight) {
      overlay.width = video.videoWidth; overlay.height = video.videoHeight;
    }
    let res;
    try { res = landmarker.detectForVideo(video, t); } catch (e) { console.error(e); return; }
    onResult(res, t);
    fpsN++;
    if (t - fpsT > 1000) { $('fps').textContent = Math.round(fpsN * 1000 / (t - fpsT)) + ' frames/s'; fpsN = 0; fpsT = t; }
  }

  function onResult(res, t) {
    octx.clearRect(0, 0, overlay.width, overlay.height);
    const lm = res.faceLandmarks && res.faceLandmarks[0];
    if (!lm) {
      if (faceSeen) { eng.faceLost(t); faceSeen = false; }
      $('talkChip').textContent = 'No face in view';
      $('talkChip').classList.remove('on');
      stage.classList.remove('talking');
      pushHistory({ t, open: 0, motion: 0, on: lastState ? lastState.on : 0, speaking: false });
      return;
    }
    faceSeen = true;
    const bs = {};
    const cats = res.faceBlendshapes && res.faceBlendshapes[0] ? res.faceBlendshapes[0].categories : [];
    for (const c of cats) bs[c.categoryName] = c.score;
    const st = eng.push(C.measure(lm, bs, video.videoWidth, video.videoHeight), t);
    lastState = st;
    draw(lm, st);
    hud(st);
    pushHistory(st);
    trackVisemes(st.vis, st.speaking);
  }

  function draw(lm, st) {
    const w = overlay.width, h = overlay.height;
    if (S.outline) {
      const lw = Math.max(1.5, w / 320);
      const path = idx => { octx.beginPath(); idx.forEach((i, k) => k ? octx.lineTo(lm[i].x * w, lm[i].y * h) : octx.moveTo(lm[i].x * w, lm[i].y * h)); octx.closePath(); };
      octx.lineJoin = 'round';
      path(C.INNER);
      octx.fillStyle = st.speaking ? 'rgba(255,90,120,.35)' : 'rgba(255,255,255,.12)';
      octx.fill();
      octx.lineWidth = lw; octx.strokeStyle = st.speaking ? '#ffd0d8' : 'rgba(255,255,255,.7)'; octx.stroke();
      path(C.OUTER);
      octx.lineWidth = lw * 1.4; octx.strokeStyle = st.speaking ? '#ff5c7a' : 'rgba(255,92,122,.85)'; octx.stroke();
      octx.fillStyle = '#fff';
      for (const i of [61, 291, 0, 17, 13, 14]) { octx.beginPath(); octx.arc(lm[i].x * w, lm[i].y * h, lw * 1.3, 0, Math.PI * 2); octx.fill(); }
    }
    if (S.mouthCam && !mouthCam.hidden) {
      let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
      for (const i of C.OUTER) { x0 = Math.min(x0, lm[i].x); x1 = Math.max(x1, lm[i].x); y0 = Math.min(y0, lm[i].y); y1 = Math.max(y1, lm[i].y); }
      const cx = (x0 + x1) / 2 * w, cy = (y0 + y1) / 2 * h;
      const bw = (x1 - x0) * w * 1.7, bh = bw * 140 / 240;
      mctx.drawImage(video, cx - bw / 2, cy - bh / 2, bw, bh, 0, 0, mouthCam.width, mouthCam.height);
    }
  }

  function hud(st) {
    const tc = $('talkChip');
    tc.textContent = st.calibrating ? 'Calibrating…' : st.speaking ? (S.mode === 'hold' ? 'Recording' : 'Lips moving') : (S.mode === 'hold' ? 'Hold Space to record' : 'Watching');
    tc.classList.toggle('on', st.speaking);
    $('visChip').textContent = 'Mouth: ' + C.VISEME_LABEL[st.vis];
    $('exprChip').textContent = C.EXPR_LABEL[st.exprTop];
    stage.classList.toggle('talking', st.speaking);
  }

  // Clear the previous subtitle as soon as new speech starts, so it never covers the mouth.
  function onSpeaking(on) {
    if (on) $('caption').classList.remove('show');
  }

  // ---------------------------------------------------------------------------
  // Live signals panel
  // ---------------------------------------------------------------------------
  const signalsOpen = () => !$('p-signals').hidden;
  let drawTick = 0;

  function pushHistory(st) {
    hist.push({ t: st.t, open: st.open, motion: st.motion, on: st.on, speaking: st.speaking });
    while (hist.length && st.t - hist[0].t > 6000) hist.shift();
    if (!signalsOpen() || (drawTick++ & 1)) return;
    drawTimeline();
    if (st.expr) drawExpr(st);
  }

  function drawTimeline() {
    const cv = $('timeline'), dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W) return;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (hist.length < 2) return;
    const css = getComputedStyle(document.body);
    const red = matchMedia('(prefers-color-scheme: dark)').matches ? '#ff6d86' : '#c42340';
    const ink = css.color, now = hist[hist.length - 1].t, padR = 92;
    const X = t => (W - padR) * (1 - (now - t) / 6000);
    const maxM = Math.max(0.2, ...hist.map(p => Math.max(p.motion, p.on * 1.3)));
    const Ym = v => H - 8 - (H - 16) * Math.min(1, v / maxM);
    const Yo = v => H - 8 - (H - 16) * Math.min(1, Math.max(0, v) / 0.15);
    g.fillStyle = 'rgba(196,35,64,.16)';
    let s0 = null;
    for (const p of hist) {
      if (p.speaking && s0 === null) s0 = p.t;
      if (!p.speaking && s0 !== null) { g.fillRect(X(s0), 0, X(p.t) - X(s0), H); s0 = null; }
    }
    if (s0 !== null) g.fillRect(X(s0), 0, X(now) - X(s0), H);
    const line = (fn, color, width, dash) => {
      g.beginPath(); g.setLineDash(dash || []);
      hist.forEach((p, i) => (i ? g.lineTo(X(p.t), fn(p)) : g.moveTo(X(p.t), fn(p))));
      g.strokeStyle = color; g.lineWidth = width; g.stroke(); g.setLineDash([]);
    };
    line(p => Ym(p.on), ink, 1, [4, 4]);
    line(p => Ym(p.motion), ink, 1.5);
    line(p => Yo(p.open), red, 2.5);
    const last = hist[hist.length - 1];
    g.font = '13px "Atkinson Hyperlegible", system-ui, sans-serif';
    const labels = [[Yo(last.open), 'lip opening', red], [Ym(last.motion), 'movement', ink], [Ym(last.on), 'trigger level', ink]]
      .sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < labels.length; i++) {
      if (i) labels[i][0] = Math.max(labels[i][0], labels[i - 1][0] + 15);
      labels[i][0] = Math.min(Math.max(labels[i][0], 12), H - 4);
    }
    for (let i = labels.length - 2; i >= 0; i--) labels[i][0] = Math.min(labels[i][0], labels[i + 1][0] - 15);
    for (const [y, txt, col] of labels) { g.fillStyle = col; g.fillText(txt, W - padR + 6, y + 4); }
  }

  function drawExpr(st) {
    const box = $('exprBars');
    if (!box.children.length) {
      box.innerHTML = C.EXPRS.map(k => `<div class="brow" data-k="${k}"><span>${C.EXPR_LABEL[k]}</span><div class="track"><div class="fill"></div></div><span>0%</span></div>`).join('');
    }
    for (const row of box.children) {
      const k = row.dataset.k, v = st.expr[k] || 0;
      row.querySelector('.fill').style.width = Math.round(v * 100) + '%';
      row.lastElementChild.textContent = Math.round(v * 100) + '%';
      row.classList.toggle('top', k === st.exprTop);
    }
  }

  function trackVisemes(v, speaking) {
    if (v === visRun.v) { visRun.n++; } else { visRun = { v, n: 1 }; }
    if (visRun.n !== 3 || (v === '_' && !speaking)) return;
    if (visLive[visLive.length - 1] === v) return;
    visLive.push(v);
    if (visLive.length > 18) visLive.shift();
    if (signalsOpen()) $('visStrip').innerHTML = visLive.map(x => `<span class="vchip">${esc(C.VISEME_LABEL[x])}</span>`).join('');
  }

  // ---------------------------------------------------------------------------
  // Utterances: training or reading
  // ---------------------------------------------------------------------------
  function onUtterance(utt) {
    if (training) { trainingSample(utt); return; }
    const r = rec.classify(utt);
    if (!r || !r.list.length) { caption('Add some phrases first', 2500); return; }
    if (S.hideUnsure && r.unsure && r.mode === 'trained') {
      caption('Not sure what was said<small>try again, a little slower</small>', 2500);
      return;
    }
    const top = r.list[0];
    const entry = {
      id: C.makeId(), pid: top.phrase.id, text: top.phrase.text, conf: top.conf, unsure: r.unsure, mode: r.mode,
      expr: utt.expr, alts: r.list.slice(0, 5).map(x => ({ pid: x.phrase.id, text: x.phrase.text, conf: x.conf })),
      sample: C.makeSample(utt), learned: null,
    };
    transcript.push(entry);
    selected = entry.id;
    renderTranscript();
    const tag = entry.expr !== 'neutral' ? `<small>${esc(C.EXPR_LABEL[entry.expr].toLowerCase())}</small>` : '';
    caption(esc(entry.text) + (entry.unsure ? '?' : '') + tag, 3500);
    if (S.speakEach) speak(entry.text);
  }

  // ---------------------------------------------------------------------------
  // Transcript and corrections
  // ---------------------------------------------------------------------------
  const transcript = [];
  let selected = null;

  function renderTranscript() {
    const el = $('transcript');
    if (!transcript.length) {
      el.innerHTML = '<span class="empty">Words appear here as they are read from the lips. Tap a word to correct it.</span>';
      $('alts').hidden = true;
      return;
    }
    el.innerHTML = transcript.map(e => {
      const tag = e.expr !== 'neutral' ? `<span class="tagx">${esc(C.EXPR_LABEL[e.expr].toLowerCase())}</span>` : '';
      const cls = 'w' + (e.id === selected ? ' sel' : '') + (e.unsure ? ' unsure' : '');
      return `<button type="button" class="${cls}" data-id="${e.id}" title="Tap to correct">${esc(e.text)}${e.unsure ? '?' : ''}${tag}</button>`;
    }).join(' ');
    renderAlts();
  }

  function renderAlts() {
    const box = $('alts');
    const e = transcript.find(x => x.id === selected);
    if (!e) { box.hidden = true; return; }
    box.hidden = false;
    const others = e.alts.filter(a => a.pid !== e.pid && phraseById(a.pid)).slice(0, 3);
    const pct = c => `<span class="conf">${Math.round(c * 100)}%</span>`;
    box.innerHTML =
      `<span class="lbl">${e.corrected ? 'Corrected to' : 'Read as'} <b>${esc(e.text)}</b>${e.corrected ? '' : ' ' + pct(e.conf)}. ${others.length ? 'Or was it:' : ''}</span>` +
      others.map(a => `<button type="button" class="btn sm" data-pick="${a.pid}">${esc(a.text)} ${pct(a.conf)}</button>`).join('') +
      `<label class="sr" for="altSel">Choose another phrase</label><select id="altSel"><option value="">Another phrase…</option>` +
      store.phrases.map(p => `<option value="${p.id}">${esc(p.text)}</option>`).join('') + `</select>` +
      `<form id="altForm"><label class="sr" for="altNew">Type what was said</label><input id="altNew" placeholder="Something else" maxlength="60" autocomplete="off"><button class="btn sm" type="submit">Save</button></form>` +
      `<button type="button" class="btn ghost sm" data-del="1">Remove word</button>`;
  }

  function correct(entry, pid) {
    const p = phraseById(pid);
    if (!p) return;
    if (entry.learned) {
      const old = phraseById(entry.learned);
      if (old) old.samples = old.samples.filter(s => s !== entry.sample);
      entry.learned = null;
    }
    entry.pid = p.id; entry.text = p.text; entry.unsure = false; entry.corrected = true;
    if (S.learn) { p.samples.push(entry.sample); entry.learned = p.id; recordingsChanged(); }
    renderTranscript();
    caption(esc(p.text), 2000);
    if (S.learn) toast(`Learned: that movement means “${p.text}”.`);
  }

  $('transcript').addEventListener('click', ev => {
    const b = ev.target.closest('.w');
    if (!b) return;
    selected = b.dataset.id; renderTranscript();
  });
  $('alts').addEventListener('click', ev => {
    const e = transcript.find(x => x.id === selected);
    if (!e) return;
    const pick = ev.target.closest('[data-pick]');
    if (pick) correct(e, pick.dataset.pick);
    if (ev.target.closest('[data-del]')) {
      if (e.learned) { const p = phraseById(e.learned); if (p) { p.samples = p.samples.filter(s => s !== e.sample); recordingsChanged(); } }
      transcript.splice(transcript.indexOf(e), 1);
      selected = transcript.length ? transcript[transcript.length - 1].id : null;
      renderTranscript();
    }
  });
  $('alts').addEventListener('change', ev => {
    if (ev.target.id !== 'altSel' || !ev.target.value) return;
    const e = transcript.find(x => x.id === selected);
    if (e) correct(e, ev.target.value);
  });
  $('alts').addEventListener('submit', ev => {
    ev.preventDefault();
    const text = $('altNew').value.trim();
    const e = transcript.find(x => x.id === selected);
    if (!text || !e) return;
    let p = store.phrases.find(x => x.text.toLowerCase() === text.toLowerCase());
    if (!p) { p = C.newPhrase(text); store.phrases.push(p); renderPhrases(); save(); }
    correct(e, p.id);
  });

  const transcriptText = () => transcript.map(e => e.text).join(' ');
  $('speakBtn').addEventListener('click', () => (transcript.length ? speak(transcriptText()) : toast('Nothing to speak yet.')));
  $('copyBtn').addEventListener('click', async () => {
    if (!transcript.length) { toast('Nothing to copy yet.'); return; }
    try { await navigator.clipboard.writeText(transcriptText()); toast('Copied the text.'); }
    catch (e) { toast('Copy is not allowed here. Select the text and copy it instead.'); }
  });
  $('undoBtn').addEventListener('click', () => {
    const e = transcript.pop();
    if (!e) return;
    if (e.learned) { const p = phraseById(e.learned); if (p) { p.samples = p.samples.filter(s => s !== e.sample); recordingsChanged(); } }
    selected = transcript.length ? transcript[transcript.length - 1].id : null;
    renderTranscript();
  });
  $('clearBtn').addEventListener('click', () => { transcript.length = 0; selected = null; renderTranscript(); });

  // ---------------------------------------------------------------------------
  // Phrases and training
  // ---------------------------------------------------------------------------
  let training = null;   // { queue: [phraseId], idx, history: [[pid, sample]], readyAt }
  let evalTimer = 0, lastEval = null;

  function recordingsChanged() {
    rec.refresh();
    save();
    renderPhrases();
    clearTimeout(evalTimer);
    evalTimer = setTimeout(runEval, 900);
  }

  async function runEval() {
    const line = $('accLine');
    const res = await rec.evaluate((i, n) => { line.textContent = `Checking recordings… ${i} of ${n}`; });
    lastEval = res;
    renderSummary();
  }

  function renderSummary() {
    const trained = store.phrases.filter(p => p.samples.length).length;
    const total = store.phrases.reduce((s, p) => s + p.samples.length, 0);
    const mode = rec.mode();
    $('trainSummary').textContent = !store.phrases.length ? 'Add the words or phrases you want to read.'
      : mode === 'trained' ? `${trained} of ${store.phrases.length} phrases recorded (${total} recordings). Only recorded phrases are read.`
      : 'Nothing recorded yet, so the reader can only guess roughly from mouth shapes. Record each phrase a few times for real accuracy.';
    const badge = $('modeBadge');
    badge.textContent = mode === 'trained' ? `Reading ${trained} recorded phrases` : 'Rough guesses: not trained yet';
    badge.classList.toggle('trained', mode === 'trained');
    $('accLine').textContent = lastEval
      ? `Self-test: ${Math.round(lastEval.acc * 100)}% of ${lastEval.n} recordings are read correctly when left out of training.`
      : mode === 'trained' ? 'Record each phrase at least twice to see an accuracy estimate.' : '';
  }

  function renderPhrases() {
    const cur = training ? training.queue[training.idx] : null;
    $('phraseList').innerHTML = store.phrases.map(p => {
      const n = p.samples.length, want = Math.max(S.perPhrase, n);
      const dots = n <= 8 ? Array.from({ length: Math.min(want, 8) }, (_, i) => `<i class="${i < n ? 'f' : ''}"></i>`).join('') : '';
      return `<li class="${p.id === cur ? 'now' : ''}"><span class="ptext">${esc(p.text)}</span>` +
        `<span class="dots" title="${n} recording${n === 1 ? '' : 's'}">${dots}<span>${n}</span></span>` +
        `<button type="button" class="btn sm" data-rec="${p.id}">Record</button>` +
        `<button type="button" class="btn ghost sm x" data-x="${p.id}" aria-label="Remove ${esc(p.text)}">×</button></li>`;
    }).join('') || '<li><span class="muted">No phrases yet. Add one above or pick a set.</span></li>';
    renderSummary();
  }

  function startTraining(queue) {
    if (!running) { toast('Start the camera first.'); return; }
    if (!landmarker) { toast('The face tracker is still loading.'); return; }
    if (!queue.length) { toast(`Every phrase already has ${S.perPhrase} recordings. Raise “Recordings per phrase” in Settings to add more.`, 5000); return; }
    training = { queue, idx: 0, history: [], readyAt: performance.now() + 600 };
    $('guidedBtn').textContent = 'Stop training';
    showPrompt();
  }

  function guidedQueue() {
    const q = [];
    for (let r = 1; r <= S.perPhrase; r++) for (const p of store.phrases) if (p.samples.length < r) q.push(p.id);
    return q;
  }

  function showPrompt() {
    const p = phraseById(training.queue[training.idx]);
    if (!p) { nextPrompt(); return; }
    $('prompt').hidden = false;
    $('prompt').classList.remove('got');
    stage.classList.add('training');
    $('promptText').textContent = p.text;
    $('promptMeta').textContent = training.queue.length > 1 ? `${training.idx + 1} of ${training.queue.length}` +
      (S.mode === 'hold' ? ' · hold Space while mouthing' : ' · pause when done') : (S.mode === 'hold' ? 'Hold Space while mouthing' : 'Pause when done');
    $('promptRedo').hidden = !training.history.length;
    $('caption').classList.remove('show');
    renderPhrases();
  }

  function nextPrompt() {
    training.idx++;
    training.readyAt = Math.max(training.readyAt, performance.now());
    if (training.idx >= training.queue.length) { finishTraining(); return; }
    showPrompt();
  }

  function trainingSample(utt) {
    // Ignore movement that began before this prompt was shown (the first 250 ms is pre-roll).
    if (utt.start + 250 < training.readyAt) return;
    const p = phraseById(training.queue[training.idx]);
    if (!p) { nextPrompt(); return; }
    const s = C.makeSample(utt);
    p.samples.push(s);
    training.history.push([p.id, s]);
    $('prompt').classList.add('got');
    $('promptMeta').textContent = 'Got it';
    rec.refresh(); save();
    const tr = training;
    setTimeout(() => { if (training === tr) nextPrompt(); }, 450);
    training.readyAt = performance.now() + 450;
  }

  function finishTraining() {
    const n = training.history.length;
    stopTraining();
    toast(n ? `Training saved: ${n} new recording${n === 1 ? '' : 's'}.` : 'Training stopped.');
  }

  function stopTraining() {
    training = null;
    $('prompt').hidden = true;
    stage.classList.remove('training');
    $('guidedBtn').textContent = 'Start guided training';
    recordingsChanged();
  }

  $('guidedBtn').addEventListener('click', () => (training ? finishTraining() : startTraining(guidedQueue())));
  $('promptStop').addEventListener('click', finishTraining);
  $('promptSkip').addEventListener('click', () => training && nextPrompt());
  $('promptRedo').addEventListener('click', () => {
    if (!training || !training.history.length) return;
    const [pid, s] = training.history.pop();
    const p = phraseById(pid);
    if (p) p.samples = p.samples.filter(x => x !== s);
    rec.refresh(); save();
    training.idx = Math.max(0, training.idx - 1);
    if (training.queue[training.idx] !== pid) training.queue.splice(training.idx, 0, pid);
    training.readyAt = performance.now() + 700;
    showPrompt();
  });

  $('phraseList').addEventListener('click', ev => {
    const r = ev.target.closest('[data-rec]');
    if (r) { if (training) finishTraining(); startTraining([r.dataset.rec]); return; }
    const x = ev.target.closest('[data-x]');
    if (!x) return;
    if (!x.classList.contains('armed')) {
      x.classList.add('armed'); x.textContent = 'Remove?';
      setTimeout(() => { if (x.isConnected) { x.classList.remove('armed'); x.textContent = '×'; } }, 3000);
      return;
    }
    if (training) finishTraining();
    store.phrases = store.phrases.filter(p => p.id !== x.dataset.x);
    rec.setPhrases(store.phrases);
    recordingsChanged();
  });

  $('addForm').addEventListener('submit', ev => {
    ev.preventDefault();
    const inp = $('newPhrase'), text = inp.value.trim().replace(/\s+/g, ' ');
    if (!text) return;
    if (store.phrases.some(p => p.text.toLowerCase() === text.toLowerCase())) { toast('That phrase is already in the list.'); return; }
    store.phrases.push(C.newPhrase(text));
    inp.value = '';
    rec.setPhrases(store.phrases);
    recordingsChanged();
  });

  document.querySelectorAll('[data-pack]').forEach(b => b.addEventListener('click', () => {
    const have = new Set(store.phrases.map(p => p.text.toLowerCase()));
    let added = 0;
    for (const [t, v] of C.PACKS[b.dataset.pack]) if (!have.has(t.toLowerCase())) { store.phrases.push(C.newPhrase(t, v)); added++; }
    rec.setPhrases(store.phrases);
    recordingsChanged();
    toast(added ? `Added ${added} phrase${added === 1 ? '' : 's'}.` : 'Those phrases are already in the list.');
  }));

  $('exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ app: 'lip-reader', version: 1, phrases: store.phrases })], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'lip-reader-recordings.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $('importFile').addEventListener('change', async ev => {
    const f = ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data || !Array.isArray(data.phrases)) throw new Error('not a recordings file');
      let n = 0;
      for (const ip of data.phrases) {
        if (!ip || typeof ip.text !== 'string' || !Array.isArray(ip.samples)) continue;
        const samples = ip.samples.filter(s => s && Array.isArray(s.f) && s.f.length === C.RL * C.D && s.f.every(Number.isFinite))
          .map(s => ({ f: s.f, d: +s.d || 800, v: typeof s.v === 'string' ? s.v.replace(/[^PFUOAET]/g, '') : '', t: +s.t || Date.now() }));
        let p = store.phrases.find(x => x.text.toLowerCase() === ip.text.toLowerCase());
        if (!p) { p = C.newPhrase(ip.text.slice(0, 60)); store.phrases.push(p); }
        p.samples.push(...samples); n += samples.length;
      }
      rec.setPhrases(store.phrases);
      recordingsChanged();
      toast(`Imported ${n} recording${n === 1 ? '' : 's'}.`);
    } catch (e) { toast('That file could not be imported: ' + e.message); }
  });

  // ---------------------------------------------------------------------------
  // Hold to talk
  // ---------------------------------------------------------------------------
  const isField = el => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  function holdDown() {
    if (S.mode !== 'hold' || !running || !landmarker) return;
    eng.holdStart(performance.now());
    $('holdBtn').classList.add('holding');
  }
  function holdUp() {
    if (!eng.holding) return;
    eng.holdEnd();
    $('holdBtn').classList.remove('holding');
  }
  document.addEventListener('keydown', ev => {
    if (ev.code === 'Escape' && training) { finishTraining(); return; }
    if (ev.code !== 'Space' || isField(ev.target) || S.mode !== 'hold' || !running) return;
    ev.preventDefault();
    if (!ev.repeat) holdDown();
  });
  document.addEventListener('keyup', ev => { if (ev.code === 'Space' && S.mode === 'hold') { ev.preventDefault(); holdUp(); } });
  const hb = $('holdBtn');
  hb.addEventListener('pointerdown', ev => { ev.preventDefault(); hb.setPointerCapture(ev.pointerId); holdDown(); });
  hb.addEventListener('pointerup', holdUp);
  hb.addEventListener('pointercancel', holdUp);
  hb.addEventListener('contextmenu', ev => ev.preventDefault());
  window.addEventListener('blur', holdUp);

  // ---------------------------------------------------------------------------
  // Tabs and settings
  // ---------------------------------------------------------------------------
  const tabs = [...document.querySelectorAll('[role=tab]')];
  function selectTab(tab) {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !on;
    }
    if (tab.id === 't-signals') {
      $('visStrip').innerHTML = visLive.length ? visLive.map(x => `<span class="vchip">${esc(C.VISEME_LABEL[x])}</span>`).join('')
        : '<span class="muted small">Start the camera to see mouth shapes.</span>';
      drawTimeline();
      if (lastState) drawExpr(lastState);
      else drawExpr({ expr: { neutral: 1 }, exprTop: 'neutral' });
    }
  }
  tabs.forEach((t, i) => {
    t.tabIndex = i ? -1 : 0;
    t.addEventListener('click', () => selectTab(t));
    t.addEventListener('keydown', ev => {
      const d = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      const n = tabs[(i + d + tabs.length) % tabs.length];
      n.focus(); selectTab(n);
    });
  });

  const bindings = [
    ['sMode', 'mode', 'value'], ['sSens', 'sensitivity', 'num'], ['sPause', 'pauseMs', 'num'], ['sPer', 'perPhrase', 'num'],
    ['sLearn', 'learn', 'check'], ['sSpeak', 'speakEach', 'check'], ['sHide', 'hideUnsure', 'check'],
    ['sOutline', 'outline', 'check'], ['sMouth', 'mouthCam', 'check'], ['sMirror', 'mirror', 'check'],
  ];
  function showOutputs() {
    $('oSens').textContent = S.sensitivity;
    $('oPause').textContent = (S.pauseMs / 1000).toFixed(2).replace(/0$/, '') + ' s';
  }
  for (const [id, key, kind] of bindings) {
    const el = $(id);
    if (kind === 'check') el.checked = !!S[key]; else el.value = S[key];
    el.addEventListener(kind === 'check' ? 'change' : 'input', () => {
      if (kind === 'check') S[key] = el.checked;
      else if (kind === 'num') {
        const v = Number(el.value);
        if (!Number.isFinite(v) || el.value === '') return;
        S[key] = Math.min(Number(el.max), Math.max(Number(el.min), Math.round(v)));
      } else S[key] = el.value;
      if (key === 'mode' && S.mode === 'auto' && eng.holding) holdUp();
      applySettings(); showOutputs(); save();
      if (key === 'perPhrase') renderPhrases();
    });
  }
  showOutputs();

  $('sCam').addEventListener('change', async () => {
    S.deviceId = $('sCam').value; save();
    if (running) { stopCamera(); await startCamera(); }
  });
  $('recalBtn').addEventListener('click', () => {
    if (!running) { toast('Start the camera first.'); return; }
    beginCalibration();
  });
  $('wipeBtn').addEventListener('click', ev => {
    const b = ev.currentTarget;
    if (!b.classList.contains('armed')) {
      b.classList.add('armed'); b.textContent = 'Tap again to delete every recording';
      setTimeout(() => { b.classList.remove('armed'); b.textContent = 'Delete all recordings'; }, 4000);
      return;
    }
    b.classList.remove('armed'); b.textContent = 'Delete all recordings';
    if (training) finishTraining();
    for (const p of store.phrases) p.samples = [];
    for (const e of transcript) e.learned = null;
    lastEval = null;
    recordingsChanged();
    toast('All recordings deleted.');
  });

  $('startBtn').addEventListener('click', startCamera);
  $('camBtn').addEventListener('click', () => (running ? stopCamera() : startCamera()));
  document.addEventListener('visibilitychange', () => { if (document.hidden && eng.holding) holdUp(); });

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  applySettings();
  renderPhrases();
  renderTranscript();
  if (rec.mode() === 'trained') runEval();
  if (window.isSecureContext === false) {
    $('introNote').textContent = 'The camera only works on a secure page. Open this page over https, or from http://localhost.';
  }
  // Exposed for automated tests and debugging.
  window.lipReader = { store, rec, eng, transcript, startTraining, guidedQueue };
})();
