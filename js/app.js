/* Harmonia - interfaccia */
(function () {
  'use strict';
  const H = window.H;
  const T = H.theory;
  const E = H.engine;

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TONICS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
  const BARS = [0.5, 1, 2, 4];
  const BARS_LABEL = { 0.5: '½ batt.', 1: '1 batt.', 2: '2 batt.', 4: '4 batt.' };
  const KEY = 'harmonia:v1';

  const S = {
    tonicName: 'E', modeId: 'aeolian', styles: [], strange: 0.4, dis: 0.4, nBranches: 8,
    bpm: 120, num: 4, den: 4, grouping: '', timbre: 'pad', retrig: 'hold', metro: true, loop: true,
    prog: [], cursor: -1,
  };
  let history = [];
  let cands = [];
  let shown = null; // candidato mostrato nel pannello (null = accordo corrente)
  let playingIdx = -1;

  /* ---------- persistenza ---------- */
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (d) Object.assign(S, d);
    } catch (e) { /* ignore */ }
    if (!T.MODE_BY_ID[S.modeId] || T.parseNote(S.tonicName) == null) { S.tonicName = 'E'; S.modeId = 'aeolian'; }
    S.styles = (S.styles || []).filter((id) => H.STYLE_BY_ID[id]);
    S.prog = (S.prog || []).filter((it) => it && it.chord && (T.Q[it.chord.q] || it.chord.q === 'custom'));
    S.cursor = Math.min(S.cursor, S.prog.length - 1);
    if (S.prog.length && S.cursor < 0) S.cursor = S.prog.length - 1;
  }

  const getCtx = () => T.makeCtx(S.tonicName, S.modeId);
  const nm = (ch) => T.chordName(ch, getCtx());

  /* ---------- storia / modifica progressione ---------- */
  function snapshot() {
    history.push(JSON.stringify({ prog: S.prog, cursor: S.cursor }));
    if (history.length > 60) history.shift();
  }
  function undo() {
    const h = history.pop();
    if (!h) return;
    const d = JSON.parse(h);
    S.prog = d.prog; S.cursor = d.cursor;
    shown = null;
    save(); render();
  }
  function addChord(chord, play) {
    snapshot();
    const at = S.cursor + 1;
    S.prog.splice(at, 0, { chord, bars: 1 });
    S.cursor = at;
    shown = null;
    save(); render();
    if (play) H.audio.previewSeq([chord], S.timbre, 1.2);
  }
  function removeChord(i) {
    snapshot();
    S.prog.splice(i, 1);
    S.cursor = Math.min(S.cursor, S.prog.length - 1);
    if (S.cursor < 0 && S.prog.length) S.cursor = 0;
    shown = null;
    save(); render();
  }
  function moveChord(from, to) {
    if (from === to) return;
    snapshot();
    const [it] = S.prog.splice(from, 1);
    S.prog.splice(to, 0, it);
    S.cursor = to;
    save(); render();
  }

  /* ---------- tastiera mini (SVG) ---------- */
  function keyboardSVG(pcs, rootPc) {
    const wk = [0, 2, 4, 5, 7, 9, 11];
    const bk = [[1, 0.65], [3, 1.65], [6, 3.65], [8, 4.65], [10, 5.65]];
    const w = 24, hW = 70, hB = 42;
    let s = '<svg class="kb" viewBox="0 0 ' + w * 7 + ' ' + hW + '" width="' + w * 7 + '" height="' + hW + '">';
    wk.forEach((pc, i) => {
      const on = pcs.includes(pc);
      const fill = pc === rootPc ? '#ffd166' : on ? '#4cc9f0' : '#e8ecf4';
      s += '<rect x="' + i * w + '" y="0" width="' + w + '" height="' + hW + '" fill="' + fill + '" stroke="#555"/>';
    });
    bk.forEach(([pc, pos]) => {
      const on = pcs.includes(pc);
      const fill = pc === rootPc ? '#c9971f' : on ? '#1b8aa8' : '#1a1f2c';
      s += '<rect x="' + (pos * w + 3) + '" y="0" width="' + (w - 6) + '" height="' + hB + '" fill="' + fill + '" stroke="#000"/>';
    });
    return s + '</svg>';
  }

  /* ---------- pannello laterale ---------- */
  function renderSide() {
    const ctx = getCtx();
    const side = $('#side');
    let ch, head, body = '';
    if (shown != null && cands[shown]) {
      const c = cands[shown];
      ch = c.chord;
      const ex = E.explain(c, S.prog[S.cursor].chord, ctx);
      head = '<div class="tagline" style="color:' + ex.color + '">' + esc(ex.tag) + '</div>';
      body = '<ul>' + ex.lines.map((l) => '<li>' + esc(l) + '</li>').join('') + '</ul>' +
        '<div class="actions"><button class="primary" data-act="add">Aggiungi</button>' +
        '<button data-act="hear">Ascolta passaggio</button></div>';
    } else if (S.cursor >= 0 && S.prog[S.cursor]) {
      ch = S.prog[S.cursor].chord;
      head = '<div class="tagline muted">Accordo corrente</div>';
      body = '<p class="muted">Passa il mouse su un ramo per vedere perché ci sta. Clic per aggiungerlo alla progressione (dopo l\'accordo selezionato).</p>' +
        '<div class="actions"><button data-act="hearcur">Ascolta</button></div>';
    } else {
      side.innerHTML = '<p class="muted">Scegli un accordo di partenza.</p>' + legendHTML();
      return;
    }
    const pcs = T.chordPcs(ch);
    side.innerHTML = '<h2>' + esc(T.chordName(ch, ctx)) + '<small>' + esc(T.roman(ch, ctx)) + '</small></h2>' + head +
      '<div class="notes">Note: <b>' + T.noteList(ch, ctx).join(' ') + '</b></div>' + keyboardSVG(pcs, ch.root) + body + legendHTML();
    side.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
      const a = b.dataset.act;
      if (a === 'add') addChord(cands[shown].chord, true);
      else if (a === 'hear') H.audio.previewSeq([S.prog[S.cursor].chord, cands[shown].chord], S.timbre);
      else if (a === 'hearcur') H.audio.previewSeq([S.prog[S.cursor].chord], S.timbre, 1.5);
    }));
  }
  function legendHTML() {
    return '<div class="legend">' + Object.values(E.MOVES).map((m) => '<div><i style="background:' + m.color + '"></i>' + esc(m.label) + '</div>').join('') + '</div>';
  }

  /* ---------- palco: schermata iniziale o albero ---------- */
  function renderStage() {
    const ctx = getCtx();
    const stage = $('#stage');
    if (!S.prog.length) {
      const dc = E.diatonicChords(ctx);
      const row = (key) => dc.filter((d) => d[key]).map((d) => {
        const ch = { root: d.root, q: d[key] };
        return '<div class="dia-chip" data-root="' + d.root + '" data-q="' + d[key] + '"><b>' + esc(T.chordName(ch, ctx)) + '</b><small>' + esc(T.roman(ch, ctx)) + '</small></div>';
      }).join('');
      stage.innerHTML = '<div class="start"><h2>Scegli l\'accordo di partenza</h2>' +
        '<p class="muted">Accordi di <b>' + esc(ctx.tonicName + ' ' + ctx.mode.name) + '</b>:</p>' +
        '<div class="dia-row">' + row('tri') + '</div><div class="dia-row">' + row('sev') + '</div>' +
        '<p><button id="btnManual">Inserisci per nome o per note…</button></p></div>';
      stage.querySelectorAll('.dia-chip').forEach((el) => el.addEventListener('click', () => addChord({ root: +el.dataset.root, q: el.dataset.q }, true)));
      $('#btnManual').addEventListener('click', openDialog);
      return;
    }
    const cur = S.prog[S.cursor].chord;
    cands = E.suggest(cur, ctx, { styles: S.styles, S: S.strange, D: S.dis, n: S.nBranches });
    const n = cands.length;
    const rowH = 62, W = 1000;
    const Ht = Math.max(380, n * rowH + 40);
    const cy = Ht / 2;
    const maxScore = Math.max(...cands.map((c) => c.score), 0.01);
    let svg = '<svg class="tree" viewBox="0 0 ' + W + ' ' + Ht + '" style="height:' + Math.round(Ht * 0.9) + 'px">';
    // traccia precedente
    const trail = [];
    if (S.cursor >= 2) trail.push({ i: S.cursor - 2, x: 10, w: 110 });
    if (S.cursor >= 1) trail.push({ i: S.cursor - 1, x: 165, w: 110 });
    const curX = 330, curW = 140, curH = 58;
    trail.forEach((t, k) => {
      const nx = k + 1 < trail.length ? trail[k + 1].x : curX;
      svg += '<path class="edge" d="M' + (t.x + t.w) + ',' + cy + ' L' + nx + ',' + cy + '" stroke="#3a4560" stroke-width="2"/>';
    });
    trail.forEach((t) => {
      const ch = S.prog[t.i].chord;
      svg += '<g class="trail" data-t="' + t.i + '"><rect class="box" x="' + t.x + '" y="' + (cy - 20) + '" width="' + t.w + '" height="40" rx="8"/>' +
        '<text x="' + (t.x + t.w / 2) + '" y="' + (cy + 6) + '" text-anchor="middle" font-size="16" font-weight="700" fill="#e8ecf4">' + esc(T.chordName(ch, ctx)) + '</text></g>';
    });
    const cx0 = 640, cw = 330, chh = 52;
    // archi
    cands.forEach((c, i) => {
      const y = 20 + i * rowH + chh / 2 + (Ht - 40 - n * rowH) / 2;
      c._y = y;
      const x1 = curX + curW, x2 = cx0, mx = (x1 + x2) / 2;
      const col = E.MOVES[c.move].color;
      svg += '<path class="edge" data-e="' + i + '" d="M' + x1 + ',' + cy + ' C' + mx + ',' + cy + ' ' + mx + ',' + y + ' ' + x2 + ',' + y + '" stroke="' + col + '" stroke-width="' + (1.5 + 5 * c.score / maxScore).toFixed(1) + '"/>';
    });
    // nodo corrente
    svg += '<g class="cur"><rect class="box" x="' + curX + '" y="' + (cy - curH / 2) + '" width="' + curW + '" height="' + curH + '" rx="12"/>' +
      '<text x="' + (curX + curW / 2) + '" y="' + (cy + 2) + '" text-anchor="middle" font-size="24" font-weight="700" fill="#e8ecf4">' + esc(T.chordName(cur, ctx)) + '</text>' +
      '<text x="' + (curX + curW / 2) + '" y="' + (cy + 20) + '" text-anchor="middle" font-size="12" fill="#8b95ab">' + esc(T.roman(cur, ctx)) + '</text></g>';
    // nodi figli
    cands.forEach((c, i) => {
      const y = c._y - chh / 2;
      const col = E.MOVES[c.move].color;
      svg += '<g class="node" data-i="' + i + '" transform="translate(' + cx0 + ',' + y + ')">' +
        '<rect class="box" width="' + cw + '" height="' + chh + '" rx="10" stroke="' + col + '"/>' +
        '<text class="nm" x="16" y="26">' + esc(T.chordName(c.chord, ctx)) + '</text>' +
        '<text class="rn" x="170" y="25">' + esc(T.roman(c.chord, ctx)) + '</text>' +
        '<text class="tg" x="16" y="43" fill="' + col + '">' + esc(E.MOVES[c.move].label) + '</text>' +
        '<rect x="0" y="' + (chh - 4) + '" width="' + (cw * c.score / maxScore).toFixed(0) + '" height="4" rx="2" fill="' + col + '" opacity=".55"/>' +
        '<g class="ear" data-ear="' + i + '"><circle cx="' + (cw - 24) + '" cy="' + (chh / 2) + '" r="12"/><path d="M' + (cw - 28) + ',' + (chh / 2 - 6) + ' L' + (cw - 28) + ',' + (chh / 2 + 6) + ' L' + (cw - 18) + ',' + chh / 2 + ' Z"/></g>' +
        '</g>';
    });
    svg += '</svg>';
    stage.innerHTML = '<div class="stage-head"><span class="muted">Dopo <b style="color:var(--text)">' + esc(T.chordName(cur, ctx)) +
      '</b> — clic su un ramo per aggiungerlo</span><button id="btnManual">＋ Accordo manuale</button></div>' + svg;
    $('#btnManual').addEventListener('click', openDialog);
    stage.querySelectorAll('.trail').forEach((g) => g.addEventListener('click', () => { S.cursor = +g.dataset.t; shown = null; save(); render(); }));
    stage.querySelectorAll('.node').forEach((g) => {
      const i = +g.dataset.i;
      g.addEventListener('mouseenter', () => {
        stage.querySelectorAll('.node.hov').forEach((x) => x.classList.remove('hov'));
        g.classList.add('hov');
        shown = i; renderSide();
      });
      g.addEventListener('click', () => addChord(cands[i].chord, true));
      g.querySelector('.ear').addEventListener('click', (ev) => {
        ev.stopPropagation();
        H.audio.previewSeq([cur, cands[i].chord], S.timbre);
      });
    });
  }

  /* ---------- barra della progressione ---------- */
  function renderBar() {
    const ctx = getCtx();
    const el = $('#prog');
    if (!S.prog.length) { el.innerHTML = '<span class="prog-empty">Nessun accordo: la progressione apparirà qui.</span>'; return; }
    el.innerHTML = S.prog.map((it, i) =>
      '<div class="pc' + (i === S.cursor ? ' sel' : '') + (i === playingIdx ? ' playing' : '') + '" draggable="true" data-i="' + i + '">' +
      '<button class="x" data-x="' + i + '" title="Rimuovi">×</button>' +
      '<div class="n">' + esc(T.chordName(it.chord, ctx)) + '</div><div class="r">' + esc(T.roman(it.chord, ctx)) + '</div>' +
      '<button class="d" data-d="' + i + '" title="Durata">' + BARS_LABEL[it.bars] + '</button></div>').join('') +
      '<div class="pc empty" id="pcAdd">＋ accordo</div>';
    el.querySelectorAll('.pc[data-i]').forEach((p) => {
      const i = +p.dataset.i;
      p.addEventListener('click', () => { S.cursor = i; shown = null; save(); render(); });
      p.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', String(i)); });
      p.addEventListener('dragover', (e) => { e.preventDefault(); p.classList.add('dragover'); });
      p.addEventListener('dragleave', () => p.classList.remove('dragover'));
      p.addEventListener('drop', (e) => { e.preventDefault(); moveChord(+e.dataTransfer.getData('text/plain'), i); });
    });
    el.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); removeChord(+b.dataset.x); }));
    el.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const it = S.prog[+b.dataset.d];
      snapshot();
      it.bars = BARS[(BARS.indexOf(it.bars) + 1) % BARS.length];
      save(); renderBar();
    }));
    $('#pcAdd').addEventListener('click', openDialog);
  }

  function renderBeatInd(active) {
    const starts = H.audio.parseGrouping(S.grouping, S.num) || new Set([0]);
    let s = '';
    for (let i = 0; i < S.num; i++) s += '<i class="' + (starts.has(i) ? 'acc ' : '') + (i === active ? 'on' : '') + '"></i>';
    $('#beatInd').innerHTML = s;
  }

  function renderTop() {
    const ctx = getCtx();
    $('#scaleNotes').textContent = ctx.pcs.map((p) => ctx.names[p]).join('  ');
    $('#styles').innerHTML = '<span class="lbl">Stili:</span>' + H.STYLES.map((st) =>
      '<span class="chip' + (S.styles.includes(st.id) ? ' on' : '') + '" data-s="' + st.id + '" title="' + esc(st.desc) + '">' + esc(st.name) + '</span>').join('');
    $('#styles').querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => {
      const id = c.dataset.s;
      S.styles = S.styles.includes(id) ? S.styles.filter((x) => x !== id) : [...S.styles, id];
      shown = null; save(); renderTop(); renderStage(); renderSide();
    }));
  }

  function render() {
    renderTop(); renderStage(); renderSide(); renderBar(); renderBeatInd(-1);
  }

  /* ---------- dialogo aggiunta ---------- */
  let dlgNotes = [];
  function buildPiano() {
    const wk = [[0, 0], [2, 1], [4, 2], [5, 3], [7, 4], [9, 5], [11, 6]];
    const bk = [[1, 24], [3, 58], [6, 126], [8, 160], [10, 194]];
    let s = '';
    wk.forEach(([pc, i]) => { s += '<button type="button" class="w" data-pc="' + pc + '" style="left:' + i * 34 + 'px"></button>'; });
    bk.forEach(([pc, x]) => { s += '<button type="button" class="b" data-pc="' + pc + '" style="left:' + x + 'px"></button>'; });
    $('#dlgPiano').innerHTML = s;
    $('#dlgPiano').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      const pc = +b.dataset.pc;
      dlgNotes = dlgNotes.includes(pc) ? dlgNotes.filter((x) => x !== pc) : [...dlgNotes, pc];
      const names = getCtx().names;
      $('#dlgInput').value = dlgNotes.map((p) => names[p]).join(' ');
      updateDialog();
    }));
  }
  function syncPiano() {
    $('#dlgPiano').querySelectorAll('button').forEach((b) => b.classList.toggle('on', dlgNotes.includes(+b.dataset.pc)));
  }
  function updateDialog() {
    const ctx = getCtx();
    const raw = $('#dlgInput').value.trim();
    const res = $('#dlgResults');
    let list = [], err = '';
    if (raw) {
      const tokens = raw.split(/[\s,;]+/).filter(Boolean);
      if (tokens.length >= 2 && tokens.every((t) => T.parseNote(t) != null)) {
        dlgNotes = [...new Set(tokens.map((t) => T.parseNote(t)))];
        list = T.identify(dlgNotes, dlgNotes[0]);
        if (!list.length) err = 'Servono almeno due note diverse.';
      } else {
        const r = T.parseChord(raw);
        if (r.chord) { list = [{ chord: r.chord }]; dlgNotes = T.chordPcs(r.chord); } else { err = r.error; dlgNotes = []; }
      }
    } else dlgNotes = [];
    syncPiano();
    res.innerHTML = err ? '<div class="err">' + esc(err) + '</div>' : list.map((r, i) =>
      '<button type="button" class="res" data-r="' + i + '"><span><b>' + esc(T.chordName(r.chord, ctx)) + '</b> <small>' + esc(T.roman(r.chord, ctx)) +
      (r.note ? ' · ' + esc(r.note) : '') + '</small></span><small>' + T.noteList(r.chord, ctx).join(' ') + '</small></button>').join('');
    res.querySelectorAll('.res').forEach((b) => b.addEventListener('click', () => {
      const chord = list[+b.dataset.r].chord;
      $('#dlg').close();
      addChord(chord, true);
    }));
    updateDialog.list = list;
  }
  function openDialog() {
    dlgNotes = [];
    $('#dlgInput').value = '';
    updateDialog();
    $('#dlg').showModal();
    $('#dlgInput').focus();
  }

  /* ---------- controlli ---------- */
  function initControls() {
    $('#tonic').innerHTML = TONICS.map((t) => '<option>' + t + '</option>').join('');
    $('#mode').innerHTML = T.MODES.map((m) => '<option value="' + m.id + '">' + esc(m.name) + '</option>').join('');
    $('#nbr').innerHTML = [4, 6, 8, 10, 12].map((n) => '<option>' + n + '</option>').join('');
    $('#tonic').value = S.tonicName; $('#mode').value = S.modeId; $('#nbr').value = S.nBranches;
    $('#strange').value = Math.round(S.strange * 100); $('#dis').value = Math.round(S.dis * 100);
    $('#bpm').value = S.bpm; $('#num').value = S.num; $('#den').value = S.den; $('#grouping').value = S.grouping;
    $('#timbre').value = S.timbre; $('#retrig').value = S.retrig;
    $('#loop').checked = S.loop; $('#metro').checked = S.metro;

    const bind = (id, ev, fn) => $(id).addEventListener(ev, fn);
    const redraw = () => { shown = null; save(); render(); };
    bind('#tonic', 'change', (e) => { S.tonicName = e.target.value; redraw(); });
    bind('#mode', 'change', (e) => { S.modeId = e.target.value; redraw(); });
    bind('#nbr', 'change', (e) => { S.nBranches = +e.target.value; redraw(); });
    bind('#strange', 'input', (e) => { S.strange = e.target.value / 100; shown = null; save(); renderStage(); renderSide(); });
    bind('#dis', 'input', (e) => { S.dis = e.target.value / 100; shown = null; save(); renderStage(); renderSide(); });
    bind('#bpm', 'change', (e) => { S.bpm = Math.max(30, Math.min(300, +e.target.value || 120)); e.target.value = S.bpm; save(); });
    bind('#num', 'change', (e) => { S.num = Math.max(1, Math.min(32, +e.target.value || 4)); e.target.value = S.num; save(); renderBeatInd(-1); });
    bind('#den', 'change', (e) => { S.den = +e.target.value; save(); });
    bind('#grouping', 'change', (e) => { S.grouping = e.target.value; save(); renderBeatInd(-1); });
    bind('#timbre', 'change', (e) => { S.timbre = e.target.value; save(); });
    bind('#retrig', 'change', (e) => { S.retrig = e.target.value; save(); });
    bind('#loop', 'change', (e) => { S.loop = e.target.checked; save(); });
    bind('#metro', 'change', (e) => { S.metro = e.target.checked; save(); });
    bind('#undo', 'click', undo);
    bind('#play', 'click', togglePlay);
    bind('#midi', 'click', () => { if (S.prog.length) H.audio.exportMidi(S); });
    bind('#clear', 'click', () => {
      if (!S.prog.length || !confirm('Svuotare la progressione?')) return;
      snapshot(); S.prog = []; S.cursor = -1; shown = null; save(); render();
    });
    bind('#copy', 'click', () => {
      const ctx = getCtx();
      const txt = S.prog.map((it) => T.chordName(it.chord, ctx)).join(' | ') + '\n' +
        S.prog.map((it) => T.roman(it.chord, ctx)).join(' | ') + '\n' +
        ctx.tonicName + ' ' + ctx.mode.name + ', ' + S.num + '/' + S.den + ', ' + S.bpm + ' bpm';
      if (navigator.clipboard) navigator.clipboard.writeText(txt);
      const b = $('#copy'); b.textContent = 'Copiato'; setTimeout(() => { b.textContent = 'Copia'; }, 1200);
    });
    bind('#dlgInput', 'input', updateDialog);
    bind('#dlgInput', 'keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const l = updateDialog.list;
        if (l && l.length) { $('#dlg').close(); addChord(l[0].chord, true); }
      }
    });
    buildPiano();

    document.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'select' || tag === 'textarea';
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); undo(); }
      else if (e.code === 'Space' && !typing && !$('#dlg').open) { e.preventDefault(); togglePlay(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && !$('#dlg').open && S.cursor >= 0) { removeChord(S.cursor); }
    });
  }

  function togglePlay() {
    if (H.audio.isPlaying()) { H.audio.stop(); return; }
    if (!S.prog.length) return;
    const ok = H.audio.start(() => S, (st) => {
      playingIdx = st.idx;
      document.querySelectorAll('#prog .pc[data-i]').forEach((p) => p.classList.toggle('playing', +p.dataset.i === st.idx));
      renderBeatInd(st.pos);
      $('#play').textContent = st.playing ? '■ Stop' : '▶ Play';
      if (!st.playing) playingIdx = -1;
    });
    if (ok) $('#play').textContent = '■ Stop';
  }

  load();
  initControls();
  render();
})();
