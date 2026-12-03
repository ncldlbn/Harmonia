/* Harmonia - teoria: note, accordi, scale, parsing, riconoscimento */
(function () {
  'use strict';
  const H = (window.H = window.H || {});

  const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const ROMAN = ['I', 'bII', 'II', 'bIII', 'III', 'IV', '#IV', 'V', 'bVI', 'VI', 'bVII', 'VII'];

  const pc12 = (n) => ((n % 12) + 12) % 12;
  function popcount(x) { let c = 0; while (x) { c += x & 1; x >>>= 1; } return c; }
  function rotMask(m, r) { r = pc12(r); return ((m << r) | (m >>> (12 - r))) & 0xfff; }
  const maskOf = (ints) => ints.reduce((m, i) => m | (1 << pc12(i)), 0);

  /* ---------- qualita' di accordo ---------- */
  const Q = {};
  function defQ(id, sym, ints, tier, dis, com, fam, rsym) {
    Q[id] = {
      id, sym, ints, tier, dis, com, fam,
      rsym: rsym === undefined ? sym : rsym,
      mask: maskOf(ints),
      minor: ints.includes(3) && !ints.includes(4),
    };
  }
  //   id        sym          intervalli         tier dis   com   fam    simbolo-romano
  defQ('maj', '', [0, 4, 7], 1, 0.10, 1.00, 'maj', '');
  defQ('min', 'm', [0, 3, 7], 1, 0.15, 1.00, 'min', '');
  defQ('dim', 'dim', [0, 3, 6], 1, 0.55, 0.80, 'dim', '°');
  defQ('aug', 'aug', [0, 4, 8], 1, 0.50, 0.70, 'aug', '+');
  defQ('pow', '5', [0, 7], 1, 0.02, 0.70, 'pow', '5');
  defQ('maj7', 'maj7', [0, 4, 7, 11], 1, 0.30, 0.95, 'maj');
  defQ('min7', 'm7', [0, 3, 7, 10], 1, 0.25, 0.95, 'min', '7');
  defQ('dom7', '7', [0, 4, 7, 10], 1, 0.35, 0.95, 'dom');
  defQ('m7b5', 'm7b5', [0, 3, 6, 10], 1, 0.50, 0.85, 'dim', 'ø7');
  defQ('dim7', 'dim7', [0, 3, 6, 9], 1, 0.65, 0.80, 'dim', '°7');
  defQ('mmaj7', 'm(maj7)', [0, 3, 7, 11], 1, 0.60, 0.75, 'min', '(maj7)');
  defQ('maj7s5', 'maj7#5', [0, 4, 8, 11], 1, 0.60, 0.60, 'aug');
  defQ('sus2', 'sus2', [0, 2, 7], 2, 0.20, 0.80, 'sus');
  defQ('sus4', 'sus4', [0, 5, 7], 2, 0.20, 0.80, 'sus');
  defQ('7sus4', '7sus4', [0, 5, 7, 10], 2, 0.30, 0.80, 'sus');
  defQ('6', '6', [0, 4, 7, 9], 2, 0.20, 0.75, 'maj');
  defQ('m6', 'm6', [0, 3, 7, 9], 2, 0.30, 0.75, 'min', '6');
  defQ('add9', 'add9', [0, 2, 4, 7], 2, 0.25, 0.85, 'maj');
  defQ('madd9', 'm(add9)', [0, 2, 3, 7], 2, 0.30, 0.80, 'min', 'add9');
  defQ('maj9', 'maj9', [0, 2, 4, 7, 11], 2, 0.35, 0.80, 'maj');
  defQ('min9', 'm9', [0, 2, 3, 7, 10], 2, 0.35, 0.80, 'min', '9');
  defQ('dom9', '9', [0, 2, 4, 7, 10], 2, 0.40, 0.80, 'dom');
  defQ('69', '6/9', [0, 2, 4, 7, 9], 2, 0.30, 0.70, 'maj');
  defQ('maj7s11', 'maj7#11', [0, 4, 6, 7, 11], 2, 0.50, 0.70, 'maj');
  defQ('7s11', '7#11', [0, 4, 6, 7, 10], 2, 0.60, 0.65, 'dom');
  defQ('min11', 'm11', [0, 2, 3, 5, 7, 10], 2, 0.45, 0.65, 'min', '11');
  defQ('dom13', '13', [0, 2, 4, 7, 9, 10], 2, 0.45, 0.60, 'dom');
  defQ('q3', 'q3', [0, 5, 10], 2, 0.30, 0.50, 'sus');
  defQ('7b9', '7b9', [0, 1, 4, 7, 10], 3, 0.75, 0.70, 'dom');
  defQ('7s9', '7#9', [0, 3, 4, 7, 10], 3, 0.70, 0.70, 'dom');
  defQ('7b5', '7b5', [0, 4, 6, 10], 3, 0.65, 0.60, 'dom');
  defQ('7s5', '7#5', [0, 4, 8, 10], 3, 0.65, 0.60, 'dom');
  const CUSTOM = { id: 'custom', sym: '', rsym: '', tier: 2, dis: 0.5, com: 0.5, fam: 'custom', minor: false };
  const qd = (ch) => Q[ch.q] || CUSTOM;

  /* alias per il parsing dei nomi */
  const ALIAS = {};
  const aliasList = {
    maj: ['', 'maj', 'M', 'major'], min: ['m', 'min', '-', 'mi', 'minor'], dim: ['dim', '°', 'o'],
    aug: ['aug', '+', '#5'], pow: ['5'], sus2: ['sus2'], sus4: ['sus4', 'sus'],
    maj7: ['maj7', 'M7', 'Δ', 'Δ7', 'ma7'], min7: ['m7', 'min7', '-7', 'mi7'], dom7: ['7', 'dom7'],
    m7b5: ['m7b5', 'ø', 'ø7', 'min7b5', '-7b5', 'm7-5', 'm7♭5'], dim7: ['dim7', '°7', 'o7'],
    mmaj7: ['mmaj7', 'mM7', 'm-maj7', 'minmaj7', '-Δ', 'mΔ', 'm(maj7)'],
    maj7s5: ['maj7#5', 'M7#5', 'maj7+5'], '7sus4': ['7sus4', '7sus'],
    '6': ['6', 'maj6', 'M6'], m6: ['m6', 'min6', '-6'], add9: ['add9', 'add2'],
    madd9: ['madd9', 'minadd9'], maj9: ['maj9', 'M9', 'Δ9'], min9: ['m9', 'min9', '-9'],
    dom9: ['9', 'dom9'], '69': ['69', '6add9'], '7b9': ['7b9', '7♭9', '7-9'],
    '7s9': ['7#9', '7+9'], '7s11': ['7#11', '7+11'], maj7s11: ['maj7#11', 'M7#11', 'Δ#11'],
    '7b5': ['7b5', '7-5'], '7s5': ['7#5', '+7', 'aug7', '7+5'], min11: ['m11', 'min11'],
    dom13: ['13'], q3: ['q3', '4th', 'quartale'],
  };
  for (const id in aliasList) aliasList[id].forEach((a) => { ALIAS[a] = id; });

  /* ---------- scale / modi ---------- */
  const MODES = [
    { id: 'ionian', name: 'Ionico (maggiore)', ints: [0, 2, 4, 5, 7, 9, 11] },
    { id: 'dorian', name: 'Dorico', ints: [0, 2, 3, 5, 7, 9, 10] },
    { id: 'phrygian', name: 'Frigio', ints: [0, 1, 3, 5, 7, 8, 10] },
    { id: 'lydian', name: 'Lidio', ints: [0, 2, 4, 6, 7, 9, 11] },
    { id: 'mixolydian', name: 'Misolidio', ints: [0, 2, 4, 5, 7, 9, 10] },
    { id: 'aeolian', name: 'Eolio (minore naturale)', ints: [0, 2, 3, 5, 7, 8, 10] },
    { id: 'locrian', name: 'Locrio', ints: [0, 1, 3, 5, 6, 8, 10] },
    { id: 'harmminor', name: 'Minore armonico', ints: [0, 2, 3, 5, 7, 8, 11] },
    { id: 'melodic', name: 'Minore melodico', ints: [0, 2, 3, 5, 7, 9, 11] },
    { id: 'phrygdom', name: 'Frigio dominante', ints: [0, 1, 4, 5, 7, 8, 10] },
    { id: 'lydiandom', name: 'Lidio dominante', ints: [0, 2, 4, 6, 7, 9, 10] },
    { id: 'altered', name: 'Alterato (superlocrio)', ints: [0, 1, 3, 4, 6, 8, 10] },
    { id: 'doubleharm', name: 'Doppia armonica (bizantina)', ints: [0, 1, 4, 5, 7, 8, 11] },
    { id: 'hungarian', name: 'Minore ungherese', ints: [0, 2, 3, 6, 7, 8, 11] },
    { id: 'ukrdorian', name: 'Dorico #4 (ucraino)', ints: [0, 2, 3, 6, 7, 9, 10] },
    { id: 'lydianaug', name: 'Lidio aumentato', ints: [0, 2, 4, 6, 8, 9, 11] },
    { id: 'wholetone', name: 'Toni interi', ints: [0, 2, 4, 6, 8, 10] },
    { id: 'dimWH', name: 'Diminuita (tono-semitono)', ints: [0, 2, 3, 5, 6, 8, 9, 11] },
    { id: 'dimHW', name: 'Diminuita (semitono-tono)', ints: [0, 1, 3, 4, 6, 7, 9, 10] },
  ];
  const MODE_BY_ID = {};
  MODES.forEach((m) => { MODE_BY_ID[m.id] = m; m.mask = maskOf(m.ints); });
  const scaleMask = (tonic, modeId) => rotMask(MODE_BY_ID[modeId].mask, tonic);

  /* ---------- note ---------- */
  function parseNote(s) {
    const m = /^([A-Ga-g])([#b♯♭]*)(-?\d)?$/.exec(String(s).trim());
    if (!m) return null;
    let pc = LETTER_PC[m[1].toUpperCase()];
    for (const ch of m[2]) pc += ch === '#' || ch === '♯' ? 1 : -1;
    return pc12(pc);
  }

  /* contesto: tonalita' + modo + spelling */
  function makeCtx(tonicName, modeId) {
    const tonic = parseNote(tonicName);
    const mode = MODE_BY_ID[modeId];
    const pcs = mode.ints.map((i) => pc12(tonic + i));
    const mask = scaleMask(tonic, modeId);
    let pref;
    if (tonicName.length > 1 && tonicName.endsWith('b')) pref = 'flat';
    else if (tonicName.includes('#')) pref = 'sharp';
    else {
      const ev = (names) => {
        const letters = new Set(pcs.map((p) => names[p][0])).size;
        const acc = pcs.filter((p) => names[p].length > 1).length;
        return [letters, -acc];
      };
      const a = ev(SHARP), b = ev(FLAT);
      if (a[0] !== b[0]) pref = a[0] > b[0] ? 'sharp' : 'flat';
      else if (a[1] !== b[1]) pref = a[1] > b[1] ? 'sharp' : 'flat';
      else pref = tonicName === 'F' ? 'flat' : 'sharp';
    }
    return { tonicName, tonic, modeId, mode, pcs, mask, pref, names: pref === 'flat' ? FLAT : SHARP };
  }

  /* ---------- accordi ---------- */
  const chordInts = (ch) => (ch.q === 'custom' ? ch.ints : Q[ch.q].ints);
  const chordPcs = (ch) => chordInts(ch).map((i) => pc12(ch.root + i));
  const chordMask = (ch) => chordPcs(ch).reduce((m, p) => m | (1 << p), 0);

  function chordName(ch, ctx) {
    const n = ctx.names;
    if (ch.q === 'custom') return '(' + chordPcs(ch).map((p) => n[p]).join(' ') + ')';
    let s = n[ch.root] + Q[ch.q].sym;
    if (ch.bass != null && ch.bass !== ch.root) s += '/' + n[ch.bass];
    return s;
  }
  function noteList(ch, ctx) { return chordPcs(ch).map((p) => ctx.names[p]); }
  function outsideNotes(ch, ctx) { return chordPcs(ch).filter((p) => !(ctx.mask & (1 << p))).map((p) => ctx.names[p]); }

  function roman(ch, ctx) {
    const off = pc12(ch.root - ctx.tonic);
    let r = ROMAN[off];
    if (ch.q === 'custom') return r + '*';
    const q = Q[ch.q];
    if (q.minor || q.fam === 'dim') r = r.replace(/[IV]+/, (x) => x.toLowerCase());
    return r + q.rsym;
  }

  function parseChord(str) {
    let s = String(str).trim().replace(/\s+/g, '').replace('6/9', '69');
    const m = /^([A-Ga-g])([#b♯♭]?)(.*)$/.exec(s);
    if (!m) return { error: 'Fondamentale non riconosciuta' };
    let root = LETTER_PC[m[1].toUpperCase()];
    if (m[2]) root += m[2] === '#' || m[2] === '♯' ? 1 : -1;
    root = pc12(root);
    let rest = m[3];
    let bass = null;
    const sl = rest.lastIndexOf('/');
    if (sl >= 0) {
      bass = parseNote(rest.slice(sl + 1));
      if (bass == null) return { error: 'Basso non riconosciuto' };
      rest = rest.slice(0, sl);
    }
    rest = rest.replace(/[()]/g, '');
    let q = ALIAS[rest];
    if (q == null) q = ALIAS[rest.toLowerCase()];
    if (q == null) return { error: 'Tipo di accordo non riconosciuto: "' + rest + '"' };
    const chord = { root, q };
    if (bass != null && bass !== root) chord.bass = bass;
    return { chord };
  }

  /* da insieme di note (in ordine di inserimento; la prima = basso) a possibili accordi */
  function identify(pcs, bass) {
    const uniq = [...new Set(pcs)];
    const mask = uniq.reduce((m, p) => m | (1 << p), 0);
    const out = [];
    const seen = new Set();
    const push = (chord, score, note) => {
      const k = chord.root + '|' + chord.q;
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ chord, score, note });
    };
    const mk = (root, q) => {
      const c = { root, q };
      if (bass != null && bass !== root) c.bass = bass;
      return c;
    };
    for (const root of uniq) {
      const rel = rotMask(mask, -root);
      for (const id in Q) if (Q[id].mask === rel) push(mk(root, id), Q[id].com * (root === bass ? 2 : 1));
      for (const id of ['dom7', 'maj7', 'min7', 'dom9', 'maj9', 'min9']) {
        if (rel === (Q[id].mask & ~(1 << 7))) push(mk(root, id), Q[id].com * 0.6 * (root === bass ? 2 : 1), 'senza quinta');
      }
    }
    out.sort((a, b) => b.score - a.score);
    if (!out.length && uniq.length >= 2) {
      const root = bass != null ? bass : uniq[0];
      const ints = uniq.map((p) => pc12(p - root)).sort((a, b) => a - b);
      out.push({ chord: { root, q: 'custom', ints }, score: 0, note: 'accordo non classificato' });
    }
    return out;
  }

  H.theory = {
    SHARP, FLAT, Q, CUSTOM, qd, MODES, MODE_BY_ID, pc12, popcount, rotMask, scaleMask, maskOf,
    parseNote, makeCtx, chordInts, chordPcs, chordMask, chordName, noteList, outsideNotes,
    roman, parseChord, identify,
  };
})();
