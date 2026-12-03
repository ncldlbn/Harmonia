# Harmonia

Webapp per costruire progressioni di accordi non banali. Si sceglie tonalità, modo e stile, e l'app propone i possibili accordi successivi come albero a biforcazioni, spiegando perché ciascuno ci sta.

## Uso

Apri `index.html` in un browser. Non servono server né dipendenze.

- Scegli tonica, modo, stili (combinabili) e i due slider (prevedibile↔strano, consonante↔dissonante).
- Parti da un accordo diatonico o inseriscine uno per nome o per note.
- Clic su un ramo per aggiungerlo alla progressione. Il pannello laterale spiega la mossa.
- Barra in basso: riproduzione con BPM, tempo, accenti (es. `2+2+3`) e metronomo. Export MIDI e copia testo.

Scorciatoie: Spazio per Play, Ctrl+Z per annullare, Canc per rimuovere l'accordo selezionato.

## Struttura

- `js/theory.js`: note, accordi, scale, parsing e riconoscimento
- `js/styles.js`: profili degli stili
- `js/engine.js`: generazione e punteggio dei candidati, spiegazioni
- `js/audio.js`: sintesi Web Audio, scheduler, export MIDI
- `js/app.js`: interfaccia
- `docs/CONVERSAZIONE.md`: riassunto della progettazione
