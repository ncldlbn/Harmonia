/* Harmonia - motore dei suggerimenti */
(function () {
  'use strict';
  const H = window.H;
  const T = H.theory;
  const Q = T.Q;

  const MOVES = {
    dia: { label: 'Diatonico', base: 0.10, color: '#4cc9f0' },
    col: { label: 'Variazione di colore', base: 0.15, color: '#80ed99' },
    sec: { label: 'Dominante secondaria', base: 0.35, color: '#ffd166' },
    dimp: { label: 'Diminuito di passaggio', base: 0.45, color: '#f4a261' },
    tri: { label: 'Sostituto tritonale', base: 0.55, color: '#ff9f1c' },
    nap: { label: 'Napoletana', base: 0.50, color: '#c77dff' },
    bor: { label: 'Prestito modale', base: 0.50, color: '#9d8cff' },
    sty: { label: 'Colore di stile', base: 0.40, color: '#2ec4b6' },
    med: { label: 'Mediante cromatica', base: 0.65, color: '#ff70a6' },
    chr: { label: 'Cromatico (planing)', base: 0.70, color: '#ef476f' },
    tt: { label: 'Tritono', base: 0.85, color: '#e63946' },
  };
  // priorita' nell'assegnare l'etichetta quando un accordo nasce da piu' mosse
  const PRI = { dia: 0, sec: 1, dimp: 2, tri: 3, nap: 4, bor: 5, sty: 6, med: 7, chr: 8, tt: 9 };
  // forza del movimento di fondamentale (semitoni in su, mod 12)
  const FLOW = [0.2, 0.5, 0.6, 0.55, 0.5, 1.0, 0.3, 0.8, 0.5, 0.55, 0.6, 0.55];
  const BORROW = ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian', 'harmminor', 'melodic'];
  const MOTION = [
    'stessa fondamentale', 'semitono in su', 'tono in su', 'terza minore in su', 'terza maggiore in su',
    'quarta in su (quinta in giù: movimento forte)', 'tritono', 'quinta in su (quarta in giù)',
    'terza maggiore in giù', 'terza minore in giù', 'tono in giù', 'semitono in giù',
  ];

  function chordsIn(mask, tierMax) {
    const out = [];
    for (let r = 0; r < 12; r++) {
      if (!(mask & (1 << r))) continue;
      for (const id in Q) {
        if (Q[id].tier > tierMax) continue;
        if ((T.rotMask(Q[id].mask, r) & ~mask) === 0) out.push([r, id]);
      }
    }
    return out;
  }

  function triadAt(ctx, t) {
    for (const id of ['maj', 'min', 'dim', 'aug']) {
      if ((T.rotMask(Q[id].mask, t) & ~ctx.mask) === 0) return { root: t, q: id };
    }
    return { root: t, q: 'pow' };
  }

  function suggest(cur, ctx, o) {
    const styles = (o.styles || []).map((id) => H.STYLE_BY_ID[id]).filter(Boolean);
    const S = o.S, D = o.D, N = o.n || 8;
    const styleScales = [];
    styles.forEach((st) => st.scales.forEach((sc) => styleScales.push({ st, mode: sc, mask: T.scaleMask(ctx.tonic, sc) })));

    const pool = new Map();
    function add(root, q, move, info) {
      root = T.pc12(root);
      const ch = { root, q };
      const key = q === 'dim7' || q === 'aug' ? 'm' + q + T.chordMask(ch) : root + '|' + q;
      const ex = pool.get(key);
      if (!ex) pool.set(key, { chord: ch, move, info, tags: [] });
      else if (PRI[move] < PRI[ex.move]) { ex.tags.push({ move: ex.move, info: ex.info }); ex.move = move; ex.info = info; }
      else ex.tags.push({ move, info });
    }

    // 1. diatonici
    chordsIn(ctx.mask, 3).forEach(([r, q]) => add(r, q, 'dia', {}));
    // 2. prestiti modali
    BORROW.forEach((mid) => {
      if (mid === ctx.modeId) return;
      const m = T.scaleMask(ctx.tonic, mid);
      if (m === ctx.mask) return;
      chordsIn(m, 1).forEach(([r, q]) => {
        if ((T.rotMask(Q[q].mask, r) & ~ctx.mask) !== 0) add(r, q, 'bor', { mode: mid });
      });
    });
    // 3. colori di stile
    styleScales.forEach((s) => {
      if (s.mask === ctx.mask) return;
      chordsIn(s.mask, 3).forEach(([r, q]) => {
        if ((T.rotMask(Q[q].mask, r) & ~ctx.mask) !== 0) add(r, q, 'sty', { style: s.st.name, mode: s.mode });
      });
    });
    // 4. dominanti secondarie, tritonali, diminuiti di passaggio
    ctx.pcs.forEach((t) => {
      ['dom7', 'dom9', '7b9', '7s9', '7s11', 'dom13'].forEach((q) => add(t + 7, q, 'sec', { target: t }));
      ['dom7', 'dom9', '7s11'].forEach((q) => add(t + 1, q, 'tri', { target: t }));
      add(t - 1, 'dim7', 'dimp', { target: t });
    });
    // 5. napoletana
    ['maj', 'maj7'].forEach((q) => add(ctx.tonic + 1, q, 'nap', {}));
    // 6. mosse relative all'accordo corrente
    const curQ = T.qd(cur);
    const seventh = T.chordInts(cur).length >= 4;
    [3, 4, 8, 9].forEach((d) => {
      (seventh ? ['maj', 'min', 'maj7', 'min7'] : ['maj', 'min']).forEach((q) => add(cur.root + d, q, 'med', { d }));
    });
    if (cur.q !== 'custom') {
      [1, 11].forEach((d) => add(cur.root + d, cur.q, 'chr', { d }));
      add(cur.root + 6, cur.q, 'tt', {});
    }

    const isDom = curQ.fam === 'dom';
    const list = [];
    pool.forEach((e) => {
      const ch = e.chord;
      if (ch.root === cur.root && ch.q === cur.q) return;
      const qdef = Q[ch.q];
      const mask = T.chordMask(ch);
      const out = T.popcount(mask & ~ctx.mask);
      let move = e.move;
      if (ch.root === cur.root && (move === 'dia' || move === 'bor' || move === 'sty')) {
        e.tags.push({ move, info: e.info });
        move = 'col';
      }
      const s = Math.min(1, MOVES[move].base + 0.08 * out + (qdef.tier === 3 ? 0.08 : 0));
      const d = Math.min(1, qdef.dis + 0.05 * out);
      const motion = T.pc12(ch.root - cur.root);
      let flow = FLOW[motion];
      if (isDom && motion === 5) flow = Math.min(1.2, flow + 0.2);
      const tonicPull = ch.root === ctx.tonic ? 1 : 0;

      let mm = 1, qm = 1, sb = 0;
      const inStyle = [];
      if (styles.length) {
        mm = styles.reduce((a, st) => a + (st.moves[move] != null ? st.moves[move] : 1), 0) / styles.length;
        qm = styles.reduce((a, st) => a + (st.quals[ch.q] != null ? st.quals[ch.q] : 1), 0) / styles.length;
        styleScales.forEach((sc) => { if ((mask & ~sc.mask) === 0) inStyle.push(sc); });
        if (inStyle.length) sb = 0.2;
      }
      const base = 0.3 * flow + 0.35 * (1 - Math.abs(s - S)) + 0.25 * (1 - Math.abs(d - D)) + 0.1 * tonicPull + sb;
      const score = base * qdef.com * mm * qm;
      list.push({ chord: ch, move, info: e.info, tags: e.tags, s, d, score, motion, out, inStyle });
    });

    list.sort((a, b) => b.score - a.score);
    const perRoot = {};
    const res = [];
    for (const c of list) {
      const k = c.chord.root;
      if ((perRoot[k] || 0) >= 2) continue;
      perRoot[k] = (perRoot[k] || 0) + 1;
      res.push(c);
      if (res.length >= N) break;
    }
    return res;
  }

  /* spiegazione di un candidato */
  function explain(c, cur, ctx) {
    const nm = (ch) => T.chordName(ch, ctx);
    const pn = (p) => ctx.names[p];
    const mname = (id) => T.MODE_BY_ID[id].name;
    const ch = c.chord;
    const lines = [];
    const info = c.info || {};
    const tgt = (t) => nm(triadAt(ctx, t));
    const mv = c.move;
    const dir = (d) => (d < 6 ? 'sopra' : 'sotto');

    // descrizione della mossa principale
    const describe = (move, inf) => {
      switch (move) {
        case 'dia': return 'Accordo diatonico: tutte le note appartengono a ' + pn(ctx.tonic) + ' ' + ctx.mode.name + '.';
        case 'col': return 'Stessa fondamentale (' + pn(ch.root) + '): cambia solo il colore, da ' + nm(cur) + ' a ' + nm(ch) + '.';
        case 'sec': return 'Dominante secondaria: V di ' + tgt(inf.target) + '. Crea tensione che si scioglie su ' + tgt(inf.target) + '.';
        case 'tri': return 'Sostituto tritonale del V7 di ' + tgt(inf.target) + ': fondamentale un semitono sopra il bersaglio, scende di semitono su ' + tgt(inf.target) + '.';
        case 'dimp': return 'Diminuito di passaggio: sensibile di ' + tgt(inf.target) + ', sale di semitono e risolve lì.';
        case 'nap': return 'Napoletana: accordo maggiore sul bII, colore frigio. Di solito precede la dominante.';
        case 'bor': return 'Prestito modale dal ' + mname(inf.mode) + ' su ' + pn(ctx.tonic) + ': accordo non presente nella scala corrente.';
        case 'sty': return 'Colore dello stile ' + inf.style + ': accordo preso da ' + mname(inf.mode) + ' su ' + pn(ctx.tonic) + '.';
        case 'med': return 'Mediante cromatica: fondamentale ' + (inf.d === 3 || inf.d === 4 ? inf.d : 12 - inf.d) + ' semitoni ' + dir(inf.d) + '. Poche note in comune, effetto cinematografico e di sorpresa.';
        case 'chr': return 'Planing cromatico: stessa forma di accordo un semitono ' + (inf.d === 1 ? 'sopra' : 'sotto') + '. Tipico dei riff metal.';
        case 'tt': return 'Salto di tritono: massima distanza armonica, tensione forte e instabile.';
        default: return '';
      }
    };
    lines.push(describe(mv, info));
    const also = [];
    c.tags.forEach((t) => {
      if (t.move !== mv && !also.includes(t.move)) also.push(t.move);
    });
    if (also.length) lines.push('Letto anche come: ' + also.map((m) => MOVES[m].label.toLowerCase()).join(', ') + '.');
    lines.push('Movimento di fondamentale da ' + nm(cur) + ': ' + MOTION[c.motion] + '.');
    const outn = T.outsideNotes(ch, ctx);
    lines.push(outn.length ? 'Note fuori scala: ' + outn.join(' ') + '.' : 'Tutte le note sono nella scala.');
    if (c.inStyle && c.inStyle.length) {
      const seen = new Set();
      const txt = [];
      c.inStyle.forEach((s) => { const k = s.st.name + mname(s.mode); if (!seen.has(k)) { seen.add(k); txt.push(mname(s.mode) + ' (' + s.st.name + ')'); } });
      lines.push('Appartiene a: ' + txt.join(', ') + '.');
    }
    return { tag: MOVES[mv].label, color: MOVES[mv].color, lines };
  }

  /* accordi diatonici per grado (per la schermata iniziale) */
  function diatonicChords(ctx) {
    const res = [];
    const n = ctx.pcs.length;
    const matchQ = (root, pcs) => {
      const m = pcs.reduce((a, p) => a | (1 << p), 0);
      const rel = T.rotMask(m, -root);
      for (const id in Q) if (Q[id].tier === 1 && Q[id].mask === rel) return id;
      return null;
    };
    ctx.pcs.forEach((root, d) => {
      let tri = null, sev = null;
      if (n === 7) {
        tri = matchQ(root, [0, 2, 4].map((k) => ctx.pcs[(d + k) % 7]));
        sev = matchQ(root, [0, 2, 4, 6].map((k) => ctx.pcs[(d + k) % 7]));
      }
      const contained = (id) => (T.rotMask(Q[id].mask, root) & ~ctx.mask) === 0;
      if (!tri) tri = ['maj', 'min', 'dim', 'aug', 'sus2', 'sus4', 'pow'].find(contained) || null;
      if (!sev) sev = ['maj7', 'min7', 'dom7', 'm7b5', 'dim7', 'mmaj7', 'maj7s5'].find(contained) || null;
      res.push({ root, tri, sev });
    });
    return res;
  }

  H.engine = { MOVES, suggest, explain, diatonicChords };
})();
