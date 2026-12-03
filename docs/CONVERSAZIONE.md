# Harmonia: riassunto della progettazione

Questo file riassume la conversazione in cui è stato progettato e scritto lo strumento.

## Punto di partenza

Un musicista prog metal, con conoscenza teorica limitata a poche scale e accordi, voleva uno strumento per produrre linee armoniche complesse e non banali. Aveva due idee:

1. Dato un brano, dedurre la sequenza di accordi di una parte, per studiarla.
2. Costruire linee armoniche: dato un accordo, suggerire i successivi. In alternativa, data una tonalità e un modo, suggerire gli accordi che ci stanno.

Si immaginava una webapp.

## Analisi di fattibilità

- **Parte 2 (suggerire accordi):** fattibile e deterministica. È teoria codificabile con regole. Ogni suggerimento può portare una spiegazione, così l'utente impara mentre compone. Scelta come primo passo.
- **Parte 1 (accordi da un brano):** la precisione dipende dalla sorgente.
  - Da MIDI o Guitar Pro: quasi esatta (`music21`).
  - Da audio: approssimata, soprattutto nel prog metal (distorsione, 7 o 8 corde, power chord ambigui, poliritmie). Pipeline realistica: Demucs per separare gli stem, poi `basic-pitch` o chroma con `librosa`/`madmom`/`essentia`, poi riconoscimento accordi, con correzione a mano.
  - Rimandata di proposito.

## Decisioni di progetto

- **Input dell'accordo:** per nome (`Am7`, `C/E`) o per insieme di note, con tastiera cliccabile. Lo stesso insieme di note ha più nomi (Am7 e C6), quindi l'app propone i candidati e sceglie l'utente. Nell'inserimento per note, la prima nota è il basso.
- **Contesto:** un accordo isolato non ha tonalità, quindi tonalità e modo sono fissati dall'utente. L'inferenza della tonalità dal solo accordo è rimandata a una fase successiva.
- **Visualizzazione:** albero a biforcazioni sul solo nodo corrente (un livello di profondità), perché l'albero completo diventa illeggibile. Ogni ramo ha un'etichetta con il tipo di mossa, che spiega perché funziona.
- **Barra della progressione:** in basso, con l'intera progressione scelta e la riproduzione. Time signature (default 4/4) e BPM (default 120) sono impostabili.
- **Stili:** mood e ambientazioni unificati sotto il nome "stili", combinabili. Ognuno è un profilo di pesi su modi, mosse e qualità di accordo, non un filtro rigido.
- **Slider indipendenti dallo stile:** prevedibile↔strano e consonante↔dissonante.
- **Stack:** solo frontend, JavaScript vanilla senza dipendenze, Web Audio per il suono. Nessun backend finché non arriva l'analisi dei brani.

## Come funziona il motore

I candidati per l'accordo successivo vengono da più fonti, ognuna con la sua etichetta:

| Mossa | Descrizione |
|---|---|
| Diatonico | accordi contenuti nella scala scelta |
| Variazione di colore | stessa fondamentale, qualità diversa |
| Dominante secondaria | V7 (e varianti alterate) di un grado |
| Sostituto tritonale | bII7 del bersaglio |
| Diminuito di passaggio | dim7 un semitono sotto il bersaglio |
| Napoletana | accordo maggiore sul bII |
| Prestito modale | accordi dai modi paralleli |
| Colore di stile | accordi dalle scale dello stile selezionato |
| Mediante cromatica | fondamentale a ±3 o ±4 semitoni |
| Cromatico (planing) | stessa forma, un semitono sopra o sotto |
| Tritono | stessa forma, a distanza di tritono |

Il punteggio combina forza del movimento di fondamentale, vicinanza ai due slider, attrazione verso la tonica, bonus se l'accordo appartiene a una scala dello stile e moltiplicatori di stile per mossa e per qualità di accordo. Nell'elenco finale ogni fondamentale compare al massimo due volte.

## Stili inclusi

Spazio, Orientale, Dissonante, Gotico, Epico, Onirico, Jazz-fusion, Sinfonico, Horror, Arcano, Djent/Groove, Nordico. I profili sono in `js/styles.js` e sono pensati per essere ritoccati.

## Stato

- Scritta senza test in browser: è stata controllata solo la sintassi con `node --check`.
- I pesi di stili, mosse e punteggio sono stime non ancora tarate all'ascolto.
- Accordi sempre in posizione fondamentale, voicing semplice, niente diagrammi sul manico.
- Prossimo passo previsto: analisi dei brani (MIDI/Guitar Pro, poi audio), con un backend separato.
