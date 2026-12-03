/* Harmonia - audio (Web Audio), scheduler, export MIDI */
(function () {
  'use strict';
  const H = window.H;
  const T = H.theory;

  let ctx = null, master = null, session = null;

  function ensure() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp);
      comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /* voicing: basso + note dell'accordo vicino a un centro */
  function voicing(ch, timbre) {
    const bassPc = ch.bass != null ? ch.bass : ch.root;
    const bass = 36 + T.pc12(bassPc);
    const center = timbre === 'dist' ? 52 : 62;
    const set = new Set([bass]);
    if (ch.q === 'pow') {
      set.add(bass + 7); set.add(bass + 12);
      if (timbre !== 'dist') set.add(bass + 19);
    } else {
      T.chordPcs(ch).forEach((pc) => set.add(pc + 12 * Math.round((center - pc) / 12)));
    }
    return [...set].sort((a, b) => a - b);
  }

  let distCurveCache = null;
  function distCurve() {
    if (!distCurveCache) {
      const n = 2048;
      distCurveCache = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = (i * 2) / n - 1; distCurveCache[i] = Math.tanh(x * 9); }
    }
    return distCurveCache;
  }

  function voice(c, dest, midi, t, dur, timbre, vel) {
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const g = c.createGain();
    g.connect(dest);
    const end = t + dur;
    const mkOsc = (type, freq, detune) => {
      const o = c.createOscillator();
      o.type = type; o.frequency.value = freq; o.detune.value = detune || 0;
      return o;
    };
    let oscs = [], stopAt;
    if (timbre === 'pluck') {
      const o1 = mkOsc('triangle', f), o2 = mkOsc('sine', f * 2);
      const g2 = c.createGain(); g2.gain.value = 0.3;
      o1.connect(g); o2.connect(g2); g2.connect(g);
      oscs = [o1, o2];
      const decay = Math.min(dur + 0.3, 2.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.22 * vel, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      stopAt = t + decay + 0.05;
    } else {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      const dist = timbre === 'dist';
      lp.frequency.value = dist ? 6000 : 1800;
      lp.connect(g);
      const o1 = mkOsc('sawtooth', f, dist ? -5 : -6), o2 = mkOsc('sawtooth', f, dist ? 5 : 6);
      o1.connect(lp); o2.connect(lp);
      oscs = [o1, o2];
      const att = dist ? 0.004 : 0.07, rel = dist ? 0.06 : 0.3, peak = (dist ? 0.16 : 0.11) * vel;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + att);
      g.gain.setValueAtTime(peak, Math.max(t + att, end));
      g.gain.linearRampToValueAtTime(0.0001, end + rel);
      stopAt = end + rel + 0.05;
    }
    oscs.forEach((o) => { o.start(t); o.stop(stopAt); });
  }

  function schedChord(c, bus, chord, t, dur, timbre) {
    const notes = voicing(chord, timbre);
    let dest = bus;
    if (timbre === 'dist') {
      const sh = c.createWaveShaper();
      sh.curve = distCurve();
      sh.oversample = '2x';
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 3200;
      const out = c.createGain(); out.gain.value = 0.55;
      sh.connect(lp); lp.connect(out); out.connect(bus);
      dest = sh;
    }
    const vel = 1 / Math.sqrt(notes.length);
    notes.forEach((m) => voice(c, dest, m, t, dur, timbre, vel));
  }

  function click(c, bus, t, level) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'square';
    o.frequency.value = level === 2 ? 1600 : level === 1 ? 1100 : 800;
    const peak = level === 2 ? 0.10 : level === 1 ? 0.07 : 0.04;
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    o.connect(g); g.connect(bus);
    o.start(t); o.stop(t + 0.05);
  }

  function previewSeq(chords, timbre, each) {
    const c = ensure();
    each = each || 1.1;
    const bus = c.createGain();
    bus.connect(master);
    const t0 = c.currentTime + 0.03;
    chords.forEach((ch, i) => schedChord(c, bus, ch, t0 + i * each, each * 0.95, timbre));
  }

  /* ---------- timeline ---------- */
  function parseGrouping(str, num) {
    const parts = String(str || '').split(/[+\s,]+/).map(Number).filter((n) => n > 0);
    if (!parts.length || parts.reduce((a, b) => a + b, 0) !== num) return null;
    const starts = new Set();
    let p = 0;
    parts.forEach((g) => { starts.add(p); p += g; });
    return starts;
  }

  // tempi espressi in "battiti" (unita' = nota del denominatore)
  function buildEvents(S) {
    const num = S.num, den = S.den;
    const starts = parseGrouping(S.grouping, num) || new Set([0]);
    const events = [];
    let b = 0;
    S.prog.forEach((it, idx) => {
      const beats = Math.max(1, Math.round(it.bars * num));
      const pts = [0];
      for (let k = 1; k < beats; k++) {
        const pos = (b + k) % num;
        let hit = false;
        if (S.retrig === 'beat') hit = true;
        else if (S.retrig === 'bar') hit = pos === 0;
        else if (S.retrig === 'group') hit = starts.has(pos);
        if (hit) pts.push(k);
      }
      pts.push(beats);
      for (let j = 0; j < pts.length - 1; j++) events.push({ b0: b + pts[j], len: pts[j + 1] - pts[j], chord: it.chord, idx });
      b += beats;
    });
    // allinea a battute intere (per il loop e il metronomo)
    const total = Math.ceil(b / num) * num;
    if (events.length && total > b) events[events.length - 1].len += total - b;
    return { events, totalBeats: total, starts, num, den };
  }

  const beatSeconds = (S) => (60 / S.bpm) * (4 / S.den);

  /* ---------- riproduzione ---------- */
  function start(getState, cb) {
    stop();
    const c = ensure();
    const bus = c.createGain();
    bus.connect(master);
    const sess = { bus, passes: [], stopped: false, raf: 0, nextT0: c.currentTime + 0.12, cb };
    session = sess;

    function schedulePass() {
      const S = getState();
      const ev = buildEvents(S);
      if (!ev.events.length) return false;
      const bl = beatSeconds(S);
      const t0 = sess.nextT0;
      ev.events.forEach((e) => schedChord(c, bus, e.chord, t0 + e.b0 * bl, Math.max(0.05, e.len * bl - 0.02), S.timbre));
      if (S.metro) {
        for (let g = 0; g < ev.totalBeats; g++) {
          const pos = g % ev.num;
          click(c, bus, t0 + g * bl, pos === 0 ? 2 : ev.starts.has(pos) ? 1 : 0);
        }
      }
      const pass = { t0, bl, ev, dur: ev.totalBeats * bl, loop: S.loop };
      sess.passes.push(pass);
      if (sess.passes.length > 3) sess.passes.shift();
      sess.nextT0 = t0 + pass.dur;
      return true;
    }
    if (!schedulePass()) { stop(); return false; }

    function frame() {
      if (sess.stopped) return;
      const now = c.currentTime;
      const last = sess.passes[sess.passes.length - 1];
      if (last.loop && now > last.t0 + last.dur - 0.4 && sess.nextT0 === last.t0 + last.dur) schedulePass();
      const cur = sess.passes.find((p) => now >= p.t0 && now < p.t0 + p.dur);
      if (cur) {
        const beat = (now - cur.t0) / cur.bl;
        let idx = -1;
        for (const e of cur.ev.events) { if (beat >= e.b0) idx = e.idx; else break; }
        sess.cb({ playing: true, idx, pos: Math.floor(beat) % cur.ev.num });
      } else if (now >= last.t0 + last.dur && !last.loop) {
        stop();
        return;
      }
      sess.raf = requestAnimationFrame(frame);
    }
    sess.raf = requestAnimationFrame(frame);
    return true;
  }

  function stop() {
    if (!session) return;
    const s = session;
    session = null;
    s.stopped = true;
    cancelAnimationFrame(s.raf);
    try {
      s.bus.gain.cancelScheduledValues(ctx.currentTime);
      s.bus.gain.setValueAtTime(0, ctx.currentTime);
    } catch (e) { /* ignore */ }
    setTimeout(() => { try { s.bus.disconnect(); } catch (e) { /* ignore */ } }, 80);
    s.cb({ playing: false, idx: -1, pos: -1 });
  }

  const isPlaying = () => !!session;

  /* ---------- export MIDI ---------- */
  function vlq(n) {
    const b = [n & 0x7f];
    while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80);
    return b;
  }

  function exportMidi(S) {
    const ev = buildEvents(S);
    const ppq = 480;
    const tpb = (ppq * 4) / S.den;
    const items = [];
    ev.events.forEach((e) => {
      const t0 = Math.round(e.b0 * tpb);
      const t1 = Math.max(t0 + 1, Math.round((e.b0 + e.len) * tpb) - 8);
      voicing(e.chord, 'pad').forEach((n) => {
        items.push({ t: t0, o: 1, b: [0x90, n, 90] });
        items.push({ t: t1, o: 0, b: [0x80, n, 0] });
      });
    });
    items.sort((a, b) => a.t - b.t || a.o - b.o);
    const data = [];
    const mpq = Math.round(60000000 / S.bpm);
    data.push(0x00, 0xff, 0x51, 0x03, (mpq >> 16) & 255, (mpq >> 8) & 255, mpq & 255);
    data.push(0x00, 0xff, 0x58, 0x04, S.num, Math.round(Math.log2(S.den)), 24, 8);
    let last = 0;
    items.forEach((it) => { data.push(...vlq(it.t - last), ...it.b); last = it.t; });
    data.push(0x00, 0xff, 0x2f, 0x00);
    const len = data.length;
    const bytes = [
      0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (ppq >> 8) & 255, ppq & 255,
      0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255,
      ...data,
    ];
    const blob = new Blob([new Uint8Array(bytes)], { type: 'audio/midi' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'progressione.mid';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  H.audio = { ensure, voicing, previewSeq, start, stop, isPlaying, exportMidi, parseGrouping };
})();
