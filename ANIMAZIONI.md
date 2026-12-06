# Rationes: animazioni

Questa guida completa la sezione "Movimento" di STILE.md. Dice quali animazioni usare, con quali tempi e su quali elementi. Va letta insieme a CLAUDE.md e STILE.md.

## Principi

1. **Il movimento spiega.** Ogni animazione mostra da dove arriva un elemento, dove va o che cosa è cambiato. Se non spiega niente, non si mette.
2. **A molla, ma composta.** Gli spostamenti hanno un leggero rimbalzo, come nel Material 3 Expressive. I colori e le opacità no: cambiano in modo lineare e veloce.
3. **Le capsule crescono dalla base.** Barre, indicatori e grafici salgono dal basso (o da sinistra, se orizzontali), come le barre del logo.
4. **Mai in mezzo.** Nessuna animazione blocca un tocco o ritarda un'azione: l'interfaccia risponde subito e l'animazione si interrompe se l'utente fa altro.
5. **Brevi.** Nessuna animazione supera i 600 ms. Quelle che si vedono cento volte al giorno (pressione, selezione) stanno sotto i 200 ms.

## Variabili

Da aggiungere a `palette.css`, dentro `:root`:

```css
/* durate */
--t-press: 120ms;    /* pressione e rilascio */
--t-fast: 180ms;     /* colori, opacità, piccoli stati */
--t-move: 320ms;     /* spostamenti brevi, selezioni */
--t-spring: 450ms;   /* molla: pannelli, gruppi, finestre */
--t-lively: 550ms;   /* molla viva: barre e grafici */
--t-stagger: 30ms;   /* ritardo tra un elemento e il successivo */

/* durate di casi particolari (i tempi indicati qui sotto per singoli elementi) */
--t-exit: 80ms;            /* uscita lampo: anteprima di un gruppo che si apre */
--t-tip: 100ms;            /* comparsa del tooltip dei grafici */
--t-reduced: 100ms;        /* dissolvenze che restano con il movimento ridotto */
--t-shake: 300ms;          /* campo che si scuote per un errore */
--t-count-update: 350ms;   /* importo che conta dal vecchio al nuovo valore */
--t-count: 500ms;          /* importo che conta da zero al primo ingresso */
--t-draw: 600ms;           /* anelli e linee che si disegnano */
--t-spin: 1200ms;          /* un giro della freccia durante la sincronizzazione */
--t-highlight: 1200ms;     /* contorno del movimento evidenziato da un link */

/* curve */
--e-out: cubic-bezier(0.2, 0, 0, 1);       /* entrata decisa, arrivo morbido */
--e-in: cubic-bezier(0.3, 0, 1, 1);        /* uscita */
--e-spring: var(--e-out);                  /* ripiego per i browser senza linear() */
--e-lively: var(--e-out);
```

```css
@supports (transition-timing-function: linear(0, 1)) {
  :root {
    /* molla composta: supera l'arrivo dell'1% */
    --e-spring: linear(0, 0.032, 0.109, 0.211, 0.323, 0.434, 0.539, 0.633, 0.715, 0.785, 0.842, 0.888, 0.924, 0.952, 0.972, 0.987, 0.997, 1.004, 1.008, 1.01, 1.011, 1.011, 1.01, 1.009, 1.008, 1.007, 1.005, 1.004, 1);
    /* molla viva: supera l'arrivo del 9%, per barre e grafici */
    --e-lively: linear(0, 0.059, 0.199, 0.377, 0.559, 0.724, 0.86, 0.962, 1.032, 1.074, 1.092, 1.094, 1.085, 1.07, 1.052, 1.036, 1.021, 1.009, 1.001, 0.995, 0.992, 0.991, 0.991, 0.992, 0.994, 0.996, 0.997, 0.998, 1);
  }
}
```

Nei componenti si usano solo queste variabili: nessuna durata o curva scritta a mano. Anche quando un elemento qui sotto indica un tempo in millisecondi si usa la variabile corrispondente. Il prefisso `--t-` è condiviso con i colori delle tipologie degli investimenti (`--t-azione`, `--t-etf`…): una nuova durata non deve avere il nome di una tipologia.

## Funzioni condivise (`js/ui.js`)

- `durata('--t-move')` e `curva('--e-spring')`: leggono le variabili per le animazioni fatte in JavaScript (millisecondi e stringa per `element.animate`; senza `linear()` la curva ripiega su `--e-out`).
- `anima(el, keyframes, { durata, curva, ritardo, fill })`: `element.animate` con le variabili; restituisce `null` (e non anima) con il movimento ridotto o durante un ridisegno automatico. `cascata(elementi, keyframes, opz)` e `ritardoCascata(i)` applicano `--t-stagger` ai primi 8 elementi.
- `senzaAnimazioni(fn)`: esegue un ridisegno automatico senza animazioni (lo usa `main.js` dopo un pull e dopo la generazione di ricorrenti e rate). `animazioniAttive()` dice se in questo momento si può animare.
- `ingresso(el, dir)`: animazioni d'ingresso in CSS (pagina, mese, vista, periodo). `el` riceve la classe `.entra` (e `data-entra` con il verso: `avanti`, `indietro`…) e la perde quando sono finite; le regole d'ingresso in `style.css` valgono solo sotto `.entra`, così un ridisegno successivo non le fa ripartire.
- `flip(contenitore, cambia, { sel, chiave, entra, esce })`: tecnica FLIP per le liste che cambiano ordine, perdono o guadagnano una riga, anche quando `cambia()` ridisegna tutto con `innerHTML`.
- `conta(el, da, a, formato, { durata, fine })`: conteggio degli importi principali, con il segno che cambia solo alla fine.
- `apriChiudi(box, aperto)`: apertura e chiusura in altezza con `grid-template-rows` (classe `.apri` in `style.css`); il contenitore ha un solo figlio senza padding verticale e, chiuso, l'attributo `hidden`.
- `importoPrincipale(el, chiave, valore, formato, { colore, segno })` e `contaImporti(box)`: gli importi principali dei riquadri (elementi con `data-conta`, `data-val` e, per un saldo, `data-fmt="segno"`) contano da zero quando la pagina entra (`.entra`) e dal valore di prima dopo una modifica; `nuovaPagina()` (in `route()`) li dimentica a ogni cambio di pagina.
- `lampo(el, classe)` e `lampeggia(box, selettore)`: lampeggio una tantum fatto in CSS (`.lampo`, `.lampo-nuovo`, `.evidenzia`) sull'elemento aggiunto, modificato o raggiunto da un link.
- `scuoti(el)` ed `errore(campo, messaggio)`: il campo con un errore di compilazione si scuote (con il toast del messaggio).
- `avviaControlli()`: indicatore che scorre nei gruppi collegati (`.seg` e `[data-scorre]`) e segno degli interruttori; agganciato una volta in `main.js`.
- In `gruppi.js` anteprima e righe complete di un gruppo stanno in due contenitori (`.gr-pv`, `.gr-ap`) aperti e chiusi con `apriChiudi`; in `budgetui.js` `fotografaBarre` e `animaBarre` fanno passare le barre dei budget dalla larghezza e dal colore di prima.
- In `view-mese.js` `renderBody(id, come)` sa perché ridisegna (`nuovo`, `modifica`, `link`) e anima di conseguenza; senza `come` (cambio di vista, ricerca, ridisegno automatico) non anima le righe.
- In `charts.js` ogni grafico è un `svg.pre` con una `key`: si anima la prima volta che entra nello schermo (classe `.go`), e compare già completo (`.seen`) se con la stessa key è già stato animato in questa pagina o durante un ridisegno automatico. `barrePrima(box)` e `adattaBarre(box, prima)` fanno passare le barre da un periodo all'altro (Riepilogo). Il punto scelto di linee e aree si sposta con `transform`, con una transizione.
- `modal()` anima l'entrata in CSS; l'uscita la fa una copia inerte della finestra (`.dlg-fantasma`, con il velo `.dlg-velo`, nello strato superiore grazie al popover), così il dialog si chiude subito e niente aspetta l'animazione. Sul telefono la striscia `.maniglia` in cima permette di trascinare la finestra in basso per chiuderla. I calendari (`picker`) e i pannelli della barra in alto si espandono dal pulsante che li apre (`--orig`).
- `toast()` anima entrata e uscita con `anima`; `setupTooltips` segna con `.tip-su` la voce indicata (la fetta dell'anello si ingrossa); `applyTheme(true)` (view-aspetto.js) accende per un momento le transizioni dei colori con la classe `.cambio-tema`.
- Con il movimento ridotto il CSS spegne tutte le animazioni; la classe `.rm-dissolvenza` tiene una dissolvenza di `--t-reduced` dove serve.

## Regole tecniche

- **Solo CSS e Web Animations API.** Niente librerie (regola 4 di CLAUDE.md).
- **Si animano `transform` e `opacity`.** Colori e `border-radius` vanno bene per i piccoli stati. Non si animano `width`, `height`, `top`, `left` o `margin`, tranne nei casi indicati qui sotto.
- **Altezze che cambiano** (gruppi espandibili, voci extra di una riga, pannelli a scomparsa): contenitore con `display: grid` e transizione di `grid-template-rows` da `0fr` a `1fr`, contenuto con `overflow: hidden`. Niente altezze misurate in JavaScript.
- **Liste che cambiano ordine o perdono una riga:** tecnica FLIP (posizione prima, posizione dopo, `transform` animato con `element.animate`). Una sola funzione condivisa in `ui.js`.
- **Niente animazioni sui ridisegni automatici.** Dopo un pull della sincronizzazione, la generazione di ricorrenti e rate, o un aggiornamento in background, la vista si ridisegna senza animare. Le animazioni d'ingresso partono solo quando l'utente cambia pagina, mese, vista o periodo.
- **Una volta sola.** Le animazioni d'ingresso di una pagina partono al primo disegno, non a ogni `render`. Gli ascolti restano agganciati una sola volta al contenitore (regola 5 di CLAUDE.md).
- **Cascata limitata.** Il ritardo `--t-stagger` vale per i primi 8 elementi; dal nono compaiono tutti insieme.
- **Interrompibili.** Una nuova azione parte dallo stato in cui si trova l'elemento, senza aspettare la fine della precedente.
- **Movimento ridotto.** Con `prefers-reduced-motion: reduce`:
  - spariscono spostamenti, scale, rimbalzi, conteggi e cascate;
  - restano solo dissolvenze di 100 ms dove servono a non far "saltare" il contenuto;
  - grafici e barre compaiono già al valore finale.
- **`will-change`** solo durante l'animazione, mai fisso nel CSS.

## Elemento per elemento

### Pulsanti e controlli

| Elemento | Animazione | Tempo e curva |
| --- | --- | --- |
| Pulsante principale, tonale, "Nuovo" | Alla pressione scala a 0,96 e il raggio passa da capsula a `--r-m`; al rilascio torna con la molla | giù `--t-press` `--e-out`, su `--t-move` `--e-spring` |
| Pulsanti icona (frecce, matita, chiudi) | Alla pressione compare un fondo `--surface-2` che scala da 0,8 a 1 | `--t-press` |
| Gruppi collegati (Elenco/Calendario, filtri, periodi) | Un indicatore pieno scorre sotto la voce scelta; il testo cambia colore. La voce premuta si allarga di 4 px e le vicine si stringono | `--t-move` `--e-spring` |
| Caselle e interruttori | Il segno si disegna (`stroke-dashoffset`), il pallino scorre | `--t-fast` |
| Campi | Al focus il bordo `--primary` compare in dissolvenza; l'anteprima "= risultato" dell'importo entra dal basso di 4 px | `--t-fast` |
| Errore di compilazione | Il campo si scuote in orizzontale (3 oscillazioni, 4 px) | 300 ms |

### Struttura

| Elemento | Animazione | Tempo e curva |
| --- | --- | --- |
| Navigazione su telefono | La capsula bianca scorre dalla voce vecchia alla nuova e si allarga per mostrare il nome; l'icona fa un piccolo salto (scala 0,9 → 1) | `--t-spring` `--e-spring` |
| Navigazione su desktop | La capsula `--primary` scorre in verticale tra le voci | `--t-move` `--e-spring` |
| Cambio di pagina | La pagina vecchia svanisce (80 ms), la nuova entra in dissolvenza salendo di 8 px. Tra pagina e sottopagina (Patrimonio → Fondi → fondo) scorrono in orizzontale: avanti da destra, indietro da sinistra | `--t-move` `--e-out` |
| Cambio di mese o di anno | Il titolo e il contenuto scorrono nella direzione della freccia (24 px più dissolvenza): avanti verso sinistra, indietro verso destra | `--t-move` `--e-out` |
| Barra in alto | Scorrendo la pagina compare un'ombra sottile sotto la barra | `--t-fast` |
| Pulsante "Nuovo" | Scorrendo verso il basso si restringe alla sola penna, scorrendo verso l'alto si riallarga con il testo | `--t-move` `--e-spring` |
| Pallino ambra del Patrimonio | Compare scalando da 0 a 1 con rimbalzo; non pulsa | `--t-move` `--e-lively` |

### Sincronizzazione

- **In corso:** le due frecce dell'icona ruotano in modo continuo (1,2 s a giro, lineare). È l'unica animazione continua dell'app.
- **Riuscita:** la rotazione si ferma e il segno di spunta si disegna (`--t-move`).
- **Problema o frase mancante:** l'icona passa all'ambra in dissolvenza e fa una sola oscillazione; poi resta ferma.
- **Offline:** dissolvenza al colore tenue, senza movimento.

### Riquadro di riepilogo e numeri

- **Capsule del riepilogo:** crescono dalla base (`transform: scaleY` con `transform-origin: bottom`), in ordine entrate, uscite, saldo, a `--t-stagger × 2` l'una dall'altra. Tempo `--t-lively`, curva `--e-lively`.
- **Importo principale** (saldo del mese, patrimonio, totali del Riepilogo): al primo ingresso nella pagina conta da zero al valore in 500 ms, con `--e-out`. Quando il valore cambia per una modifica dell'utente, conta dal vecchio al nuovo in 350 ms.
  - Le cifre restano tabellari, così la larghezza non balla.
  - Il segno e il colore cambiano solo alla fine.
  - Gli importi nelle righe e nelle tabelle non contano mai.
- **Cambio di segno del saldo:** il colore passa da verde a rosso (o viceversa) in `--t-fast`, e la terza capsula cambia tinta nello stesso momento.

### Gruppi espandibili

- **Apertura:**
  - l'altezza cresce con `--t-spring` `--e-spring` e il fondo passa da `--surface` a `--surface-2` in `--t-fast`;
  - la freccia del contatore ruota di 180°;
  - l'anteprima svanisce (80 ms) e le righe complete entrano in cascata, ognuna salendo di 6 px.
- **Chiusura:** al contrario, senza cascata e più rapida (`--t-move` `--e-out`).
- **Apertura automatica** (link a un movimento, nuovo movimento): il gruppo si apre e poi la pagina scorre fino alla riga.

### Righe e liste

| Evento | Animazione | Tempo e curva |
| --- | --- | --- |
| Riga aggiunta | Lo spazio si apre, la riga entra scalando da 0,96 con dissolvenza; il fondo lampeggia una volta in `--surface-2` | `--t-spring` `--e-spring` |
| Riga eliminata | La riga svanisce e si stringe; le righe sotto salgono (FLIP). "Annulla" nel toast la fa rientrare allo stesso modo | `--t-move` `--e-out` |
| Riga modificata | Il fondo lampeggia una volta; se cambia giorno, scorre alla nuova posizione (FLIP) | `--t-move` |
| Movimento evidenziato da un link | Sostituisce il lampeggio di oggi: un contorno `--primary` di 2 px compare e svanisce due volte | 1,2 s in tutto |
| Voci extra di una riga | Si aprono in altezza sotto la riga; la freccia ruota di 180° | `--t-move` `--e-spring` |
| Riordino (tenendo premuto) | La riga si solleva (scala 1,02, ombra); le altre scorrono per farle posto (FLIP); al rilascio torna giù con la molla | su `--t-fast`, spostamenti `--t-move`, rilascio `--e-spring` |
| Riga esclusa dai totali | La linea che la barra si disegna da sinistra a destra, il testo si attenua | `--t-move` |
| Tag aggiunto o tolto | Il chip scala da 0,8 a 1; togliendolo si stringe e gli altri scorrono | `--t-fast` |

### Avvisi e budget

- **Avvisi:** entrano dall'alto di 8 px con dissolvenza, in cascata. Quando un avviso si risolve (per esempio dopo il reintegro), svanisce e lo spazio si chiude.
- **Capsula del significato:** cresce dalla base insieme al suo riquadro.
- **Barre dei budget:**
  - il riempimento cresce da sinistra (`scaleX`, origine a sinistra) con `--t-lively` `--e-lively`;
  - la tacca del periodo compare alla fine, in dissolvenza;
  - se il budget è sforato, la parte tratteggiata si disegna dopo il riempimento, in `--t-move`;
  - quando lo stato cambia (nei limiti → vicino → sforato), il colore passa in `--t-move`.
- **Barre verso il target** (fondi) e **barre dei rimborsi** (debiti): come le barre dei budget.

### Calendario

- **Cambio di mese:** come nella vista Elenco. Le caselle compaiono per righe, a `--t-stagger` l'una dall'altra.
- **Colore delle caselle:** entra in dissolvenza dopo la griglia (`--t-move`), così si vede prima la struttura e poi i saldi.
- **Giorno selezionato:** il contorno scorre dalla casella precedente alla nuova se sono nella stessa riga, altrimenti compare in dissolvenza (`--t-move` `--e-spring`). Il pannello del giorno cambia contenuto con una dissolvenza incrociata (`--t-fast`).
- **Oggi:** il cerchio `--primary` scala da 0,6 a 1 al primo ingresso.

### Grafici

- **Barre** (Riepilogo, andamento del patrimonio): crescono dalla base, in cascata da sinistra a destra, con `--t-lively` `--e-lively`. Passando da un anno all'altro le barre si adattano al nuovo valore, senza ripartire da zero.
- **Anello delle categorie:** resta l'animazione di oggi alla comparsa, con i segmenti che si disegnano in senso orario (`stroke-dashoffset`, 600 ms, `--e-out`). Toccando una fetta, quella si ingrossa di 3 px e le altre si attenuano (`--t-fast`). Il totale al centro conta come gli importi principali.
- **Linee** (saldo accumulato, andamento): la linea si disegna da sinistra a destra in 600 ms; l'area sotto entra dopo, in dissolvenza. Il punto selezionato scorre lungo la linea (`--t-fast` `--e-out`) e la riga di lettura cambia numero senza contare.
- **Composizione del patrimonio** (barra a segmenti): i segmenti crescono da sinistra uno dopo l'altro.
- **Tooltip:** compare scalando da 0,9 con dissolvenza, in 100 ms.

### Finestre, pannelli e toast

| Elemento | Entrata | Uscita |
| --- | --- | --- |
| Finestra su telefono | Sale dal basso con `--t-spring` `--e-spring`; il velo scuro entra in dissolvenza (`--t-fast`) | Scende con `--t-move` `--e-in`; il velo svanisce |
| Finestra su desktop | Scala da 0,94 con dissolvenza, `--t-move` `--e-spring` | Dissolvenza e scala a 0,97, `--t-fast` |
| Pannello dell'account | Si espande dall'avatar in alto a destra (`transform-origin` nell'angolo), `--t-spring` `--e-spring`; le voci entrano in cascata | Si richiude verso l'avatar, `--t-move` `--e-in` |
| Pannello della sincronizzazione | Come l'account, dall'icona in alto a sinistra | Come l'account |
| Calendari di date, mesi e anni | Si espandono dal pulsante che li apre; cambiando mese i giorni scorrono in orizzontale | Dissolvenza, `--t-fast` |
| Conferma | Come le finestre, ma senza cascata | Come le finestre |
| Toast | Sale dal basso di 16 px con rimbalzo, `--t-spring` `--e-lively` | Scende in dissolvenza, `--t-move` `--e-in`; se ne arriva un altro, quello vecchio svanisce subito |
| Barra della demo | Nessuna animazione | Nessuna |

Su telefono le finestre si possono chiudere trascinandole verso il basso: seguono il dito e, oltre un terzo dell'altezza, si chiudono; altrimenti tornano su con la molla.

### Tema

Passando da chiaro a scuro, colori di sfondo e testo cambiano in `--t-move`. La transizione si attiva solo per quel momento (una classe temporanea su `:root`), così non rallenta il resto dell'app.

## Cosa non si anima

- Il testo mentre l'utente scrive, e gli importi nelle righe.
- I ridisegni dovuti alla sincronizzazione o alla generazione automatica dei movimenti.
- Lo scorrimento della pagina: niente effetti legati allo scorrimento, tranne l'ombra della barra in alto e il pulsante "Nuovo".
- I colori con significato: verde, rosso e ambra non lampeggiano e non pulsano mai per attirare l'attenzione.
- Nessuna animazione continua, tranne l'icona durante la sincronizzazione.

## Come provarle

1. **Su telefono e desktop** (390 e 1360 px), in tema chiaro e scuro, in modalità demo.
2. **A velocità ridotta:** negli strumenti per sviluppatori, pannello Animazioni, velocità al 25%, per vedere scatti e sovrapposizioni.
3. **Con il movimento ridotto:** attivare "Riduci animazioni" nel sistema e controllare che tutto resti usabile e che nessun contenuto compaia a scatti.
4. **Con molti dati:** nel mese della demo con più movimenti, aprire e chiudere i gruppi e cambiare mese più volte di seguito: nessun rallentamento, nessuna animazione che riparte da capo.
5. **Durante la sincronizzazione:** con una modifica in arrivo da un altro dispositivo la pagina si aggiorna senza animazioni d'ingresso.
6. **Con la tastiera:** l'ordine del focus non cambia e il focus non finisce su elementi che stanno uscendo.
