/*
 * Lip reader – core logic (no DOM).
 *
 * Turns MediaPipe face landmarks + blendshapes into:
 *   - a per-frame lip feature vector,
 *   - a mouth-shape class (viseme),
 *   - facial-expression scores,
 *   - utterances (start/end of silent speech, found from lip motion),
 * and recognises utterances against the user's own recorded phrases
 * (dynamic time warping), or makes a rough guess from mouth-shape
 * sequences when nothing has been recorded yet.
 *
 * Loaded by index.html as window.LipCore; also require()-able from Node.
 */
(function (root) {
  'use strict';

  // ---- MediaPipe face-mesh landmark indices ----
  const OUTER = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
  const INNER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];

  // ---- Feature layout ----
  const GEO = ['open', 'width', 'outerH', 'area', 'upperLip', 'lowerLip'];
  const BS = ['jawOpen', 'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthRollLower', 'mouthRollUpper',
    'mouthShrugLower', 'mouthShrugUpper', 'mouthPress', 'mouthStretch', 'mouthSmile', 'mouthLowerDown', 'mouthUpperUp'];
  const EX = ['smile', 'cheek', 'browInnerUp', 'browOuterUp', 'eyeWide', 'frown', 'browDown', 'sneer', 'upperUp', 'press'];
  const FEATS = GEO.concat(BS);
  const D = FEATS.length;
  // Typical spread of each feature while talking; a prior for normalisation.
  const DEFAULT_STD = [0.07, 0.04, 0.06, 0.03, 0.02, 0.02,
    0.12, 0.08, 0.10, 0.12, 0.10, 0.08, 0.08, 0.08, 0.08, 0.06, 0.08, 0.08, 0.06];
  // Features (index, weight) that measure lip movement for speech detection.
  const MOTION_W = [[0, 3], [1, 2], [2, 1], [6, 1], [7, 0.5], [8, 1], [9, 1], [10, 0.7], [15, 0.7]];

  const RL = 30;        // every utterance is resampled to this many frames
  const BAND = 7;       // DTW warping window
  const DELTA_W = 1.0;  // weight of velocity features

  const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);

  // ---------------------------------------------------------------------------
  // Measurement from one MediaPipe result
  // ---------------------------------------------------------------------------
  function measure(lm, bsMap, w, h) {
    const P = i => { const p = lm[i]; return [p.x * w, p.y * h, p.z * w]; };
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const iod = dist(P(33), P(263)) || 1;
    let a = 0;
    for (let i = 0; i < INNER.length; i++) {
      const p = lm[INNER[i]], q = lm[INNER[(i + 1) % INNER.length]];
      a += p.x * w * (q.y * h) - q.x * w * (p.y * h);
    }
    const one = k => bsMap[k] || 0;
    const pair = k => ((bsMap[k + 'Left'] || 0) + (bsMap[k + 'Right'] || 0)) / 2;
    const nose = P(1);
    return {
      geo: {
        open: dist(P(13), P(14)) / iod,
        width: dist(P(61), P(291)) / iod,
        outerH: dist(P(0), P(17)) / iod,
        area: Math.abs(a) / 2 / (iod * iod),
        upperLip: dist(P(0), P(13)) / iod,
        lowerLip: dist(P(14), P(17)) / iod,
      },
      bs: {
        jawOpen: one('jawOpen'), mouthClose: one('mouthClose'), mouthFunnel: one('mouthFunnel'),
        mouthPucker: one('mouthPucker'), mouthRollLower: one('mouthRollLower'), mouthRollUpper: one('mouthRollUpper'),
        mouthShrugLower: one('mouthShrugLower'), mouthShrugUpper: one('mouthShrugUpper'),
        mouthPress: pair('mouthPress'), mouthStretch: pair('mouthStretch'), mouthSmile: pair('mouthSmile'),
        mouthLowerDown: pair('mouthLowerDown'), mouthUpperUp: pair('mouthUpperUp'),
      },
      ex: {
        smile: pair('mouthSmile'), cheek: pair('cheekSquint'), browInnerUp: one('browInnerUp'),
        browOuterUp: pair('browOuterUp'), eyeWide: pair('eyeWide'), frown: pair('mouthFrown'),
        browDown: pair('browDown'), sneer: pair('noseSneer'), upperUp: pair('mouthUpperUp'), press: pair('mouthPress'),
      },
      yaw: (dist(nose, P(33)) - dist(nose, P(263))) / iod,
    };
  }

  function features(sm, rest) {
    const v = new Array(D);
    for (let i = 0; i < GEO.length; i++) v[i] = sm.geo[GEO[i]] - rest.geo[GEO[i]];
    for (let i = 0; i < BS.length; i++) v[GEO.length + i] = sm.bs[BS[i]] - rest.bs[BS[i]];
    return v;
  }

  // ---------------------------------------------------------------------------
  // Mouth shapes (visemes)
  // ---------------------------------------------------------------------------
  //   P  lips pressed together     M B P
  //   F  lower lip under teeth     F V
  //   U  small rounded lips        OO W R SH
  //   O  open rounded lips         OH AW
  //   A  wide open jaw             AH
  //   E  spread lips               EE I AY
  //   T  slightly open, relaxed    T D S N L K G TH
  //   _  rest (not speaking)
  const VISEME_LABEL = { P: 'M · B · P', F: 'F · V', U: 'OO · W', O: 'OH', A: 'AH', E: 'EE', T: 'T · D · S', _: 'rest' };

  function classifyViseme(sm, rest, speaking) {
    const g = sm.geo, b = sm.bs, r = rest.geo;
    const open = g.open;
    // Lip geometry relative to this person's relaxed mouth is more reliable than
    // the rounding/stretch scores, which stay near zero for many faces.
    const widthRel = (g.width - r.width) / (r.width || 1);
    const lowerRel = (g.lowerLip - r.lowerLip) / (r.lowerLip || 1);
    const round = Math.max(b.mouthFunnel, b.mouthPucker * 0.9, -widthRel * 4);
    const spread = Math.max(b.mouthStretch * 1.2, b.mouthSmile * 0.8, widthRel * 6);
    const tuck = Math.max(b.mouthRollLower, -lowerRel);
    if (open < 0.025) {
      if (!speaking) return '_';
      return tuck > 0.3 && b.mouthRollUpper < 0.2 ? 'F' : 'P';
    }
    if (tuck > 0.3 && open < 0.06) return 'F';
    if (round > 0.3) return (open > 0.09 || b.jawOpen > 0.25) ? 'O' : 'U';
    if (open > 0.11 || b.jawOpen > 0.28) return 'A';
    if (spread > 0.25) return 'E';
    return speaking ? 'T' : '_';
  }

  // Collapse a frame-by-frame viseme track into a short code string.
  function collapseVisemes(frames) {
    const runs = [];
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i], last = runs[runs.length - 1];
      const tNext = i + 1 < frames.length ? frames[i + 1].t : f.t + 33;
      if (last && last.v === f.vis) { last.n++; last.ms += tNext - f.t; }
      else runs.push({ v: f.vis, n: 1, ms: tNext - f.t });
    }
    let out = '';
    for (const r of runs) {
      if (r.v === '_' || (r.n < 2 && r.ms < 60)) continue;
      if (out[out.length - 1] !== r.v) out += r.v;
    }
    return out;
  }

  // Rough spelling-to-mouth-shape rules for English, used for untrained phrases.
  const DI = { ph: 'F', th: 'T', sh: 'U', ch: 'U', wh: 'U', oo: 'U', ou: 'U', ow: 'O', ee: 'E', ea: 'E', ai: 'E', ay: 'E', ey: 'E',
    oa: 'O', oi: 'OE', oy: 'OE', au: 'O', aw: 'O', ck: 'T', ng: 'T', gh: '', qu: 'TU', er: 'A', ir: 'A', ur: 'U', ar: 'A', or: 'O' };
  const MONO = { a: 'A', e: 'E', i: 'E', o: 'O', u: 'A', y: 'E', b: 'P', m: 'P', p: 'P', f: 'F', v: 'F', w: 'U', r: 'U', j: 'U', h: '' };
  function textToVisemes(text) {
    let out = '';
    for (let w of String(text).toLowerCase().split(/[^a-z']+/)) {
      w = w.replace(/'/g, '');
      if (!w) continue;
      if (w.length > 2 && /[^aeiou]e$/.test(w)) w = w.slice(0, -1);
      let i = 0;
      while (i < w.length) {
        let code;
        if (w.substr(i, 3) === 'igh') { code = 'AE'; i += 3; }
        else if (DI[w.substr(i, 2)] !== undefined) { code = DI[w.substr(i, 2)]; i += 2; }
        else { code = MONO[w[i]] !== undefined ? MONO[w[i]] : 'T'; i += 1; }
        for (const c of code) if (out[out.length - 1] !== c) out += c;
      }
    }
    return out;
  }

  const SUB = { AO: 0.4, OU: 0.4, AU: 0.7, ET: 0.5, AT: 0.6, AE: 0.6, PF: 0.6, UT: 0.7, OT: 0.7, EU: 0.8, PT: 0.8 };
  const subCost = (a, b) => (a === b ? 0 : SUB[a + b] !== undefined ? SUB[a + b] : SUB[b + a] !== undefined ? SUB[b + a] : 1);
  const indel = c => (c === 'T' ? 0.5 : 0.9);
  // Similarity of two viseme strings, 0..1.
  function visemeScore(a, b) {
    if (!a.length && !b.length) return 1;
    const m = a.length, n = b.length;
    let prev = new Array(n + 1), cur = new Array(n + 1);
    prev[0] = 0;
    for (let j = 1; j <= n; j++) prev[j] = prev[j - 1] + indel(b[j - 1]);
    for (let i = 1; i <= m; i++) {
      cur[0] = prev[0] + indel(a[i - 1]);
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + indel(a[i - 1]), cur[j - 1] + indel(b[j - 1]), prev[j - 1] + subCost(a[i - 1], b[j - 1]));
      }
      [prev, cur] = [cur, prev];
    }
    return Math.max(0, 1 - prev[n] / Math.max(m, n));
  }

  // ---------------------------------------------------------------------------
  // Facial expression
  // ---------------------------------------------------------------------------
  const EXPRS = ['neutral', 'happy', 'surprised', 'sad', 'angry', 'disgusted'];
  const EXPR_LABEL = { neutral: 'Neutral', happy: 'Smiling', surprised: 'Surprised', sad: 'Sad', angry: 'Angry', disgusted: 'Disgusted' };

  function expressionRaw(ex) {
    return {
      happy: clamp01(1.3 * ex.smile + 0.5 * ex.cheek),
      surprised: clamp01(0.7 * ex.browInnerUp + 0.7 * ex.browOuterUp + 0.6 * ex.eyeWide),
      sad: clamp01(2.2 * ex.frown + 0.6 * ex.browInnerUp * (1 - ex.browOuterUp) - 0.8 * ex.smile),
      angry: clamp01(1.6 * ex.browDown + 0.5 * ex.sneer + 0.3 * ex.press),
      disgusted: clamp01(2 * ex.sneer + 0.4 * ex.upperUp),
    };
  }

  function topExpression(s) {
    let best = 'neutral', v = 0.4;
    for (const k of EXPRS) if (k !== 'neutral' && s[k] > v) { best = k; v = s[k]; }
    return best;
  }

  // ---------------------------------------------------------------------------
  // Engine: per-frame tracking, baselines and utterance segmentation
  // ---------------------------------------------------------------------------
  class Engine {
    constructor(cb) {
      this.cb = cb || {};
      this.opt = { sensitivity: 5, pauseMs: 600, mode: 'auto', minMs: 280, maxMs: 5000 };
      this.reset();
    }

    reset() {
      this.sm = null; this.rest = null; this.exBase = null;
      this.prev = null; this.prevT = 0; this.motion = 0; this.noise = 0.01;
      this.speaking = false; this.holding = false;
      this.buf = []; this.pre = []; this.above = 0; this.startT = 0; this.lastActive = 0;
      this.expr = { neutral: 1, happy: 0, surprised: 0, sad: 0, angry: 0, disgusted: 0 };
      this.cal = null;
    }

    calibrate(t, ms) { this.cal = { until: t + (ms || 1500), list: [] }; }

    thresholds() {
      const s = this.opt.sensitivity;
      const k = 2 + (10 - s) * 0.45;
      const on = Math.max(0.012 + (10 - s) * 0.004, this.noise * k);
      return { on, off: on * 0.55 };
    }

    push(m, t) {
      // 1. light smoothing against landmark jitter
      if (!this.sm) this.sm = { geo: { ...m.geo }, bs: { ...m.bs }, ex: { ...m.ex } };
      else {
        const a = 0.6, s = this.sm;
        for (const k in m.geo) s.geo[k] += (m.geo[k] - s.geo[k]) * a;
        for (const k in m.bs) s.bs[k] += (m.bs[k] - s.bs[k]) * a;
        for (const k in m.ex) s.ex[k] += (m.ex[k] - s.ex[k]) * a;
      }
      const sm = this.sm;

      // 2. calibration of the relaxed face
      if (this.cal) {
        this.cal.list.push({ geo: { ...sm.geo }, bs: { ...sm.bs }, ex: { ...sm.ex } });
        if (t >= this.cal.until && this.cal.list.length >= 5) {
          const L = this.cal.list, mean = part => {
            const o = {};
            for (const k in L[0][part]) o[k] = L.reduce((s, x) => s + x[part][k], 0) / L.length;
            return o;
          };
          this.rest = { geo: mean('geo'), bs: mean('bs') };
          this.exBase = expressionRaw(mean('ex'));
          this.cal = null;
          this.noise = 0.01;
        }
      }
      if (!this.rest) this.rest = { geo: { ...sm.geo }, bs: { ...sm.bs } };

      // 3. features and lip-motion energy
      const vec = features(sm, this.rest);
      let mo = 0;
      if (this.prev) {
        for (const [i, w] of MOTION_W) mo += w * Math.abs(vec[i] - this.prev[i]);
        mo *= 33 / Math.max(10, Math.min(200, t - this.prevT));
      }
      this.prev = vec; this.prevT = t;
      this.motion = this.motion * 0.5 + mo * 0.5;
      const th = this.thresholds();
      const openRel = sm.geo.open - this.rest.geo.open;

      // 4. expression
      const raw = expressionRaw(sm.ex);
      let maxE = 0;
      for (const k in raw) {
        const b = this.exBase ? Math.min(0.8, this.exBase[k]) : 0;
        const v = clamp01((raw[k] - b) / (1 - b));
        this.expr[k] += (v - this.expr[k]) * 0.15;
        if (this.expr[k] > maxE) maxE = this.expr[k];
      }
      this.expr.neutral = clamp01(1 - 1.6 * maxE);

      // 5. mouth shape
      const vis = classifyViseme(sm, this.rest, this.speaking);
      const frame = { t, vec, vis, motion: this.motion, expr: { ...this.expr } };

      // 6. segmentation
      if (this.cal) { /* never segment while calibrating */ }
      else if (this.opt.mode === 'hold') {
        if (this.holding) this.buf.push(frame); else this.keepPre(frame);
      } else this.auto(frame, th);

      // 7. slowly follow the relaxed face while quiet
      if (!this.speaking && !this.cal && this.motion < th.off) {
        for (const k in this.rest.geo) {
          const a = k === 'open' && sm.geo.open < this.rest.geo.open ? 0.1 : 0.02;
          this.rest.geo[k] += (sm.geo[k] - this.rest.geo[k]) * a;
        }
        for (const k in this.rest.bs) this.rest.bs[k] += (sm.bs[k] - this.rest.bs[k]) * 0.02;
      }

      return {
        t, vec, vis, motion: this.motion, on: th.on, off: th.off, open: openRel,
        speaking: this.speaking, calibrating: !!this.cal, expr: this.expr, exprTop: topExpression(this.expr), yaw: m.yaw,
      };
    }

    keepPre(frame) {
      this.pre.push(frame);
      while (this.pre.length && frame.t - this.pre[0].t > 250) this.pre.shift();
    }

    auto(frame, th) {
      if (!this.speaking) {
        this.keepPre(frame);
        this.above = this.motion > th.on ? this.above + 1 : 0;
        // Noise floor: follows quiet stretches quickly and rises only very slowly,
        // so it tracks still lips rather than the speech that sometimes stays under the threshold.
        this.noise += (this.motion - this.noise) * (this.motion < this.noise ? 0.1 : 0.004);
        this.noise = Math.min(0.1, Math.max(0.003, this.noise));
        if (this.above >= 2) {
          this.speaking = true;
          this.buf = this.pre.slice(); this.pre = [];
          this.startT = this.buf[0].t; this.lastActive = frame.t;
          if (this.cb.onSpeaking) this.cb.onSpeaking(true);
        }
      } else {
        this.buf.push(frame);
        if (this.motion > th.off) this.lastActive = frame.t;
        if (frame.t - this.lastActive > this.opt.pauseMs) this.finish(this.lastActive + 150, th.on);
        else if (frame.t - this.startT > this.opt.maxMs) this.finish(frame.t, th.on);
      }
    }

    finish(endT, needPeak) {
      const frames = this.buf.filter(f => f.t <= endT);
      this.speaking = false; this.holding = false;
      this.buf = []; this.pre = []; this.above = 0;
      if (this.cb.onSpeaking) this.cb.onSpeaking(false);
      if (frames.length < 4) return;
      const dur = frames[frames.length - 1].t - frames[0].t;
      if (dur < this.opt.minMs) return;
      if (needPeak && Math.max(...frames.map(f => f.motion)) < needPeak) return;
      this.emit(frames);
    }

    emit(frames) {
      const sum = {};
      for (const k of EXPRS) sum[k] = frames.reduce((s, f) => s + f.expr[k], 0) / frames.length;
      const utt = {
        frames, start: frames[0].t, end: frames[frames.length - 1].t,
        dur: frames[frames.length - 1].t - frames[0].t,
        vis: collapseVisemes(frames), expr: topExpression(sum), exprScores: sum,
      };
      if (this.cb.onUtterance) this.cb.onUtterance(utt);
    }

    holdStart(t) {
      if (this.holding) return;
      this.holding = true; this.speaking = true;
      this.buf = this.pre.slice(); this.pre = [];
      this.startT = this.buf.length ? this.buf[0].t : t;
      if (this.cb.onSpeaking) this.cb.onSpeaking(true);
    }

    holdEnd() {
      if (!this.holding) return;
      let frames = this.buf;
      const off = this.thresholds().off;
      let a = frames.findIndex(f => f.motion > off), b = -1;
      for (let i = frames.length - 1; i >= 0; i--) if (frames[i].motion > off) { b = i; break; }
      if (a >= 0 && b >= a) {
        const t0 = frames[a].t - 150, t1 = frames[b].t + 150;
        frames = frames.filter(f => f.t >= t0 && f.t <= t1);
      }
      this.buf = frames;
      this.finish(Infinity, 0);
    }

    faceLost() {
      if (this.holding) this.holdEnd();
      else if (this.speaking) this.finish(this.lastActive + 150, this.thresholds().on);
      this.prev = null; this.sm = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Recogniser
  // ---------------------------------------------------------------------------
  function resample(vecs, n) {
    n = n || RL;
    const m = vecs.length, out = new Array(n * D);
    for (let i = 0; i < n; i++) {
      const pos = m === 1 ? 0 : i * (m - 1) / (n - 1);
      const i0 = Math.floor(pos), i1 = Math.min(i0 + 1, m - 1), f = pos - i0;
      for (let k = 0; k < D; k++) out[i * D + k] = vecs[i0][k] + (vecs[i1][k] - vecs[i0][k]) * f;
    }
    return out;
  }

  function makeSample(utt) {
    const f = resample(utt.frames.map(x => x.vec)).map(v => Math.round(v * 1e4) / 1e4);
    return { f, d: Math.round(utt.dur), v: utt.vis, t: Date.now() };
  }

  function dtw(a, b, dim) {
    const n = RL, INF = 1e18, M = new Float64Array(n * n).fill(INF);
    for (let i = 0; i < n; i++) {
      const j0 = Math.max(0, i - BAND), j1 = Math.min(n - 1, i + BAND);
      for (let j = j0; j <= j1; j++) {
        let c = 0;
        const ai = i * dim, bj = j * dim;
        for (let k = 0; k < dim; k++) { const d = a[ai + k] - b[bj + k]; c += d * d; }
        c = Math.sqrt(c);
        let best;
        if (i === 0 && j === 0) best = 0;
        else {
          best = INF;
          if (i > 0) best = Math.min(best, M[(i - 1) * n + j]);
          if (j > 0) best = Math.min(best, M[i * n + j - 1]);
          if (i > 0 && j > 0) best = Math.min(best, M[(i - 1) * n + j - 1]);
        }
        M[i * n + j] = c + best;
      }
    }
    return M[n * n - 1] / (2 * n);
  }

  let idCounter = 0;
  const makeId = () => Date.now().toString(36) + (idCounter++).toString(36) + Math.random().toString(36).slice(2, 6);
  const newPhrase = (text, vis) => ({ id: makeId(), text, vis: vis || textToVisemes(text), samples: [] });

  class Recognizer {
    constructor() { this.phrases = []; this.std = DEFAULT_STD.slice(); this.cache = new WeakMap(); this.typical = 0; this.ver = 0; }

    setPhrases(p) { this.phrases = p; this.refresh(); }

    // Recompute normalisation from all recordings (shrunk towards the prior).
    refresh() {
      const s = new Float64Array(D), s2 = new Float64Array(D);
      let n = 0;
      for (const p of this.phrases) for (const smp of p.samples) {
        for (let t = 0; t < RL; t++) for (let k = 0; k < D; k++) { const v = smp.f[t * D + k]; s[k] += v; s2[k] += v * v; }
        n += RL;
      }
      const K = 300;
      for (let k = 0; k < D; k++) {
        const varD = n ? Math.max(0, s2[k] / n - (s[k] / n) ** 2) : 0;
        const sd = Math.sqrt((n * varD + K * DEFAULT_STD[k] ** 2) / (n + K));
        this.std[k] = Math.max(sd, 0.5 * DEFAULT_STD[k]);
      }
      this.cache = new WeakMap(); this.typical = 0; this.ver++;
    }

    prepFlat(f) {
      const x = new Float64Array(RL * D), out = new Float64Array(RL * D * 2);
      for (let t = 0; t < RL; t++) for (let k = 0; k < D; k++) x[t * D + k] = f[t * D + k] / this.std[k];
      for (let t = 0; t < RL; t++) {
        const tp = Math.max(0, t - 1), tn = Math.min(RL - 1, t + 1);
        for (let k = 0; k < D; k++) {
          out[t * 2 * D + k] = x[t * D + k];
          out[t * 2 * D + D + k] = DELTA_W * (x[tn * D + k] - x[tp * D + k]) / (tn - tp);
        }
      }
      return out;
    }

    prep(sample) {
      let p = this.cache.get(sample);
      if (!p) { p = this.prepFlat(sample.f); this.cache.set(sample, p); }
      return p;
    }

    dist(qa, qd, sample) {
      return dtw(qa, this.prep(sample), 2 * D) + 0.5 * Math.abs(Math.log(Math.max(50, qd) / Math.max(50, sample.d)));
    }

    trained() { return this.phrases.filter(p => p.samples.length); }
    mode() { return this.trained().length >= 2 ? 'trained' : 'quick'; }

    scoreAll(qa, qd, skip) {
      const out = [];
      for (const p of this.phrases) {
        const ds = [];
        for (const s of p.samples) if (s !== skip) ds.push(this.dist(qa, qd, s));
        if (!ds.length) continue;
        ds.sort((x, y) => x - y);
        const k = Math.min(2, ds.length);
        let sc = 0;
        for (let i = 0; i < k; i++) sc += ds[i];
        out.push({ phrase: p, score: sc / k, nearest: ds[0] });
      }
      return out.sort((x, y) => x.score - y.score);
    }

    classify(utt) {
      if (!this.phrases.length) return null;
      if (this.mode() === 'trained') {
        const sample = makeSample(utt);
        const list = this.scoreAll(this.prepFlat(sample.f), sample.d);
        const best = list[0].score, tau = 0.2 * best + 0.02;
        let z = 0;
        for (const r of list) { r.conf = Math.exp(-(r.score - best) / tau); z += r.conf; }
        for (const r of list) r.conf /= z;
        const unsure = list[0].conf < 0.45 || (this.typical > 0 && best > 2 * this.typical);
        return { mode: 'trained', list, unsure };
      }
      const list = this.phrases.map(p => ({ phrase: p, score: visemeScore(utt.vis, p.vis) }))
        .sort((x, y) => y.score - x.score);
      let z = 0;
      for (const r of list) { r.conf = Math.exp((r.score - list[0].score) / 0.08); z += r.conf; }
      for (const r of list) r.conf /= z;
      return { mode: 'quick', list, unsure: true };
    }

    // Leave-one-out self test over the recordings. Yields to the UI as it goes.
    async evaluate(onProgress) {
      const ver = this.ver;
      const queries = [];
      for (const p of this.phrases) if (p.samples.length >= 2) for (const s of p.samples) queries.push([p, s]);
      if (this.trained().length < 2 || !queries.length) return null;
      let ok = 0;
      const near = [];
      for (let i = 0; i < queries.length; i++) {
        const [p, s] = queries[i];
        const list = this.scoreAll(this.prep(s), s.d, s);
        if (list[0] && list[0].phrase === p) ok++;
        const own = list.find(r => r.phrase === p);
        if (own) near.push(own.nearest);
        if (i % 6 === 5) {
          if (onProgress) onProgress(i + 1, queries.length);
          await new Promise(r => setTimeout(r, 0));
          if (ver !== this.ver) return null; // recordings changed meanwhile
        }
      }
      near.sort((a, b) => a - b);
      this.typical = near[Math.floor(near.length / 2)] || 0;
      return { acc: ok / queries.length, n: queries.length };
    }
  }

  // ---------------------------------------------------------------------------
  // Phrase sets (mouth-shape codes hand-written where spelling misleads)
  // ---------------------------------------------------------------------------
  const PACKS = {
    everyday: [['Hello', 'ETO'], ['Yes', 'ET'], ['No', 'TO'], ['Thank you', 'TATEU'], ['Please', 'PTET'],
      ['Sorry', 'TOUE'], ['Help', 'ETP'], ['Water', 'UOTA'], ['Food', 'FUT'], ['Stop', 'TAP'], ['Wait', 'UET'],
      ['Okay', 'OTE'], ['Good morning', 'TUTPOTET'], ['I love you', 'AETAFEU'], ['Goodbye', 'TUTPAE']],
    care: [['Pain', 'PET'], ['Doctor', 'TATA'], ['Medicine', 'PETETET'], ['Bathroom', 'PATUP'], ['I am hungry', 'AEAPATUE'],
      ['I am tired', 'AEAPTAEUT'], ['Cold', 'TOT'], ['Hot', 'AT'], ['Come here', 'TAPEA'], ['Call the nurse', 'TOTATUT'],
      ['Good night', 'TUTAET'], ['I need rest', 'AETETUET']],
    numbers: [['One', 'UAT'], ['Two', 'TU'], ['Three', 'TUE'], ['Four', 'FO'], ['Five', 'FAEF'], ['Six', 'TET'],
      ['Seven', 'TEFAT'], ['Eight', 'ET'], ['Nine', 'TAET'], ['Ten', 'TET']],
  };

  const LipCore = {
    OUTER, INNER, FEATS, D, RL, VISEME_LABEL, EXPRS, EXPR_LABEL, PACKS,
    measure, features, classifyViseme, collapseVisemes, textToVisemes, visemeScore,
    expressionRaw, topExpression, resample, makeSample, dtw, newPhrase, makeId, Engine, Recognizer,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = LipCore;
  else root.LipCore = LipCore;
})(typeof window !== 'undefined' ? window : globalThis);
