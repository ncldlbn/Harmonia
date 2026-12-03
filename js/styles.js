/* Harmonia - stili: profili che orientano i suggerimenti.
   scales: modi (sulla stessa tonica) a cui l'accordo "appartiene" per lo stile
   moves:  moltiplicatori per tipo di mossa
   quals:  moltiplicatori per qualita' di accordo */
(function () {
  'use strict';
  const H = (window.H = window.H || {});

  H.STYLES = [
    {
      id: 'spazio', name: 'Spazio', desc: 'Sospeso, aperto, senza gravita\'. Lidio, toni interi, quarte, sus.',
      scales: ['lydian', 'wholetone', 'lydianaug'],
      moves: { med: 1.4, sty: 1.3, tt: 1.2, bor: 1.1 },
      quals: { maj7s11: 1.6, sus2: 1.4, sus4: 1.3, q3: 1.6, aug: 1.3, add9: 1.3, maj9: 1.3, '69': 1.2, '7s11': 1.3, min: 0.9, pow: 0.8 },
    },
    {
      id: 'orientale', name: 'Orientale', desc: 'Seconde aumentate, b2, Frigio dominante e doppia armonica.',
      scales: ['phrygdom', 'doubleharm', 'hungarian'],
      moves: { sty: 1.5, bor: 1.2, nap: 1.3, chr: 1.2 },
      quals: { maj: 1.1, dom7: 1.1, '7b9': 1.4, pow: 1.2, sus4: 1.1 },
    },
    {
      id: 'dissonante', name: 'Dissonante', desc: 'Tritoni, diminuiti, alterati, cromatismi.',
      scales: ['dimHW', 'dimWH', 'wholetone', 'locrian'],
      moves: { tt: 1.5, chr: 1.4, tri: 1.3, dimp: 1.3, med: 1.2 },
      quals: { dim: 1.4, dim7: 1.5, m7b5: 1.3, '7b9': 1.4, '7s9': 1.3, '7b5': 1.4, mmaj7: 1.3, aug: 1.3, maj7s5: 1.3, pow: 0.6 },
    },
    {
      id: 'gotico', name: 'Gotico', desc: 'Minore armonico, Frigio, napoletana, dim7.',
      scales: ['harmminor', 'phrygian', 'aeolian'],
      moves: { bor: 1.3, nap: 1.3, sty: 1.3 },
      quals: { min: 1.2, dim7: 1.3, min7: 1.1, dom7: 1.1, mmaj7: 1.2 },
    },
    {
      id: 'epico', name: 'Epico', desc: 'Cinematografico: bVI-bVII-i, mediante, sus, accordi pieni.',
      scales: ['aeolian', 'lydian', 'dorian'],
      moves: { med: 1.5, bor: 1.2, dia: 1.1 },
      quals: { maj: 1.2, min: 1.1, sus2: 1.2, add9: 1.2, sus4: 1.1, pow: 1.1 },
    },
    {
      id: 'onirico', name: 'Onirico', desc: 'Etereo, sfumato: maj7, add9, 6/9, accordi lontani.',
      scales: ['lydian', 'ionian'],
      moves: { med: 1.3, col: 1.3, sty: 1.1 },
      quals: { maj7: 1.4, add9: 1.4, '69': 1.4, maj9: 1.4, min9: 1.3, maj7s11: 1.3, sus2: 1.2, pow: 0.5 },
    },
    {
      id: 'jazzfusion', name: 'Jazz-fusion', desc: 'ii-V, tritonali, estensioni 9/11/13, dominanti secondarie.',
      scales: ['lydiandom', 'altered', 'melodic'],
      moves: { sec: 1.5, tri: 1.5, dimp: 1.2 },
      quals: { min7: 1.3, dom7: 1.2, dom9: 1.4, dom13: 1.4, min9: 1.3, maj9: 1.3, '7s11': 1.3, '7b9': 1.2, '7s9': 1.2, min11: 1.3, pow: 0.4, maj: 0.7, min: 0.7 },
    },
    {
      id: 'sinfonico', name: 'Sinfonico', desc: 'Armonia classica/romantica: dominanti secondarie, napoletana, dim7.',
      scales: ['harmminor', 'melodic'],
      moves: { sec: 1.4, nap: 1.5, dimp: 1.5, dia: 1.2 },
      quals: { maj: 1.2, min: 1.2, dim7: 1.3, dom7: 1.2, dim: 1.2, pow: 0.4 },
    },
    {
      id: 'horror', name: 'Horror', desc: 'Semitoni, diminuiti, aumentati, tritono.',
      scales: ['dimHW', 'harmminor', 'locrian'],
      moves: { chr: 1.6, tt: 1.4, dimp: 1.2 },
      quals: { dim: 1.4, aug: 1.3, min: 1.1, dim7: 1.2, mmaj7: 1.3, maj7s5: 1.2, pow: 0.8 },
    },
    {
      id: 'arcano', name: 'Arcano', desc: 'Misterioso: Dorico, quarte sovrapposte, sus, aumentati.',
      scales: ['dorian', 'lydiandom', 'ukrdorian'],
      moves: { sty: 1.4, med: 1.2 },
      quals: { q3: 1.5, sus4: 1.3, aug: 1.2, min7: 1.2, sus2: 1.2, '7sus4': 1.2, min11: 1.3 },
    },
    {
      id: 'djent', name: 'Djent / Groove', desc: 'Riff: power chord, Frigio, planing cromatico, tritono.',
      scales: ['phrygian', 'locrian', 'aeolian'],
      moves: { chr: 1.4, bor: 1.2, nap: 1.2, col: 1.1, tt: 1.3 },
      quals: { pow: 2.0, min: 0.6, maj: 0.6, min7: 0.7, sus2: 1.2, madd9: 1.2, min9: 1.2 },
    },
    {
      id: 'nordico', name: 'Nordico', desc: 'Modale e spoglio: Dorico/Eolio, quinte vuote, sus.',
      scales: ['dorian', 'aeolian', 'mixolydian'],
      moves: { dia: 1.2, sty: 1.1, bor: 1.2 },
      quals: { pow: 1.5, sus2: 1.4, sus4: 1.3, min: 1.1, add9: 1.2, dom7: 0.7 },
    },
  ];
  H.STYLE_BY_ID = {};
  H.STYLES.forEach((s) => { H.STYLE_BY_ID[s.id] = s; });
})();
