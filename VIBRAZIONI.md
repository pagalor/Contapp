# Rationes: vibrazioni

Questa guida descrive le vibrazioni dell'app su telefono. Completa STILE.md e ANIMAZIONI.md: ogni vibrazione accompagna un'animazione o un esito, e parte nello stesso istante.

## Principi

1. **Confermano un gesto.** Una vibrazione dice "ho capito" o "è andata così". Parte solo in risposta a un tocco dell'utente, mai da sola.
2. **Poche e riconoscibili.** Dodici vibrazioni in tutto, ognuna con un significato fisso. La stessa azione vibra sempre allo stesso modo.
3. **Leggere per i gesti, più decise per gli esiti.** Selezionare è un tocco appena percettibile; salvare, eliminare o sbagliare si sente di più.
4. **Una per gesto.** Se un'azione ne farebbe partire due (per esempio "pressione" e poi "conferma"), vale solo l'ultima, quella dell'esito.

## Limiti tecnici

- Si usa l'API del browser `navigator.vibrate(durata o sequenza)`, senza librerie.
- **Non si può scegliere l'intensità**, solo la durata: la differenza tra le vibrazioni sta in quanto durano e nel ritmo.
- **Funziona sui telefoni Android** (Chrome e app installata). Su iPhone e su desktop l'API non c'è: l'app deve funzionare identica, solo senza vibrazioni.
- Il browser fa vibrare solo dopo un tocco dell'utente, e il telefono può bloccarle con le sue impostazioni (vibrazione al tocco spenta, risparmio energetico, Non disturbare). Nessun errore va mostrato se non partono.
- Sotto i 10 ms circa alcuni telefoni non vibrano affatto: è accettabile, quelle vibrazioni sono solo rifiniture.

## Il set

Durate in millisecondi. Nelle sequenze i numeri alternano vibrazione e pausa.

| Nome | Sequenza | Sensazione | Significato |
| --- | --- | --- | --- |
| `tocco` | `8` | appena percettibile | ho selezionato qualcosa |
| `pressione` | `12` | un clic | ho premuto un pulsante importante |
| `scatto` | `6` | un dente di ruota | ho superato una posizione |
| `presa` | `20` | un colpetto pieno | ho afferrato un elemento |
| `rilascio` | `10` | un colpetto leggero | l'ho lasciato |
| `soglia` | `14` | un clic netto | ho superato il punto di non ritorno di un gesto |
| `conferma` | `[12, 60, 18]` | due colpi, il secondo più pieno | salvato |
| `annulla` | `[8, 40, 8]` | due colpi leggeri uguali | tornato indietro |
| `elimina` | `30` | un colpo solo, lungo | tolto |
| `avviso` | `[20, 80, 20]` | due colpi uguali, distanziati | attenzione, qualcosa ha superato un limite |
| `errore` | `[30, 50, 30, 50, 30]` | tre colpi decisi | non si può fare |
| `traguardo` | `[10, 50, 10, 50, 30]` | due colpi leggeri e uno pieno | obiettivo raggiunto |

## Dove si usano

### Gesti

| Azione | Vibrazione |
| --- | --- |
| Cambio di voce nella navigazione | `tocco` |
| Scelta in un gruppo collegato (Elenco/Calendario, Separate/Insieme, filtri, anni, periodi) | `tocco` |
| Apertura o chiusura di un gruppo espandibile e delle voci extra di una riga | `tocco` |
| Scelta di un giorno nel calendario del mese e nei calendari di date, mesi e anni | `tocco` |
| Tasti del tastierino dell'importo (`+ − × ÷ ( )`) | `tocco` |
| Caselle e interruttori (Escludi dai totali, Archiviato, riporto del budget) | `tocco` |
| Pulsante "Nuovo" e pulsanti principali che aprono una finestra | `pressione` |
| Frecce del mese e dell'anno | `pressione` |
| Inizio del trascinamento di un movimento (sostituisce la vibrazione di oggi) | `presa` |
| Ogni posizione superata durante il riordino | `scatto` |
| Rilascio del movimento trascinato | `rilascio` |
| Punto scelto scorrendo il dito su un grafico (saldo accumulato, andamento, barre) | `scatto` |
| Fetta della torta toccata | `tocco` |
| Finestra trascinata verso il basso oltre il punto in cui si chiuderà (una volta sola, e di nuovo se si torna indietro) | `soglia` |

### Esiti

| Evento | Vibrazione |
| --- | --- |
| Movimento, trasferimento, correzione del saldo, rilevazione, debito o credito, rimborso, ricorrenza, piano rateale, budget, strumento, operazione o prezzi degli investimenti salvati | `conferma` |
| "Aggiungi e duplica", "Salva e duplica", "Duplica" | `conferma` |
| Tag aggiunto a un movimento o a tutti i risultati della ricerca | `tocco` |
| Eliminazione confermata (movimento, trasferimento, fondo, categoria, budget, piano, ricorrenza, voce di soldi buttati, strumento, operazione o prezzo degli investimenti) | `elimina` |
| "Annulla" in un toast, "Riapri il piano" | `annulla` |
| "Sincronizza ora" riuscita, frase segreta accettata, backup importato o esportato | `conferma` |
| Campo mancante o non valido, ripartizione tra i fondi che non torna, fondo già usato o operazione degli investimenti che non si possono eliminare | `errore` |
| Frase segreta sbagliata, accesso rifiutato, "Sincronizza ora" fallita | `errore` |
| Dopo un salvataggio, un budget passa a "vicino al limite" o "sforato" | `avviso` al posto di `conferma` |
| Dopo un salvataggio, un fondo scende sotto il target | `avviso` al posto di `conferma` |
| Rata registrata o movimento che supera il disponibile di un budget già sforato | `conferma` (l'avviso è già stato dato) |
| "Segna come saldato" di un debito o credito, "Salda il residuo" di un piano | `traguardo` |
| Trasferimento che riporta un fondo al target ("Reintegra") | `traguardo` |

### Mai

- All'apertura dell'app, al cambio di pagina in sé, durante lo scorrimento.
- Per la sincronizzazione automatica, per i movimenti generati da ricorrenze e rate, per gli avvisi che compaiono all'avvio.
- Mentre si scrive in un campo di testo (la tastiera del telefono ha già la sua).
- All'arrivo di un toast in sé: vibra l'evento che lo ha causato, non il toast.
- In ripetizione o in modo continuo: nessuna sequenza supera i 250 ms complessivi.

## Impostazione

In Account → Aspetto, sotto il tema, una scelta **"Vibrazione"** con tre voci (gruppo collegato):

| Voce | Cosa vibra |
| --- | --- |
| Completa (predefinita) | tutto il set |
| Essenziale | solo `presa`, `conferma`, `annulla`, `elimina`, `avviso`, `errore`, `traguardo` |
| Spenta | niente |

- La scelta si ricorda sul dispositivo, nella chiave `localStorage` `contabilita.vibrazione` (`completa`, `essenziale`, `spenta`; accesso in `try/catch`), da aggiungere alla tabella delle preferenze di CLAUDE.md. Non si sincronizza.
- La voce compare solo se il dispositivo può vibrare (`'vibrate' in navigator` e `pointer: coarse`).
- Cambiando voce parte subito una `conferma`, così si sente l'effetto (tranne per "Spenta").
- Con "Riduci animazioni" attivo nel sistema le vibrazioni restano: sono un'alternativa al movimento, non un'aggiunta.

## Come realizzarle

- Un solo punto del codice: in `ui.js` una costante `VIBRAZIONI` con il set e una funzione `vibra(nome)`. Nessun altro file chiama `navigator.vibrate` direttamente.
- `vibra(nome)` non fa nulla se:
  - l'API manca o il puntatore non è `coarse`;
  - l'impostazione la esclude;
  - la pagina non è visibile.

  Non lancia mai errori.
- **Intervallo minimo:** tra due `tocco` o due `scatto` devono passare almeno 60 ms, altrimenti la seconda si salta. Serve per i grafici e per il riordino veloce.
- **Precedenza:** un esito (`conferma`, `avviso`, `errore`, `elimina`, `traguardo`, `annulla`) interrompe qualsiasi vibrazione in corso (`navigator.vibrate(0)` e poi la nuova). Un gesto non interrompe un esito.
- **Momento:** la vibrazione parte insieme all'animazione che accompagna (il rilascio del pulsante, l'arrivo della riga nella lista), non al termine.
- Le chiamate vanno negli stessi punti in cui oggi partono toast e salvataggi, senza nuovi ascolti a ogni ridisegno (regola 5 di CLAUDE.md).
- In modalità demo le vibrazioni funzionano come nell'app.

## Come provarle

1. Su un telefono Android, con l'app installata e la vibrazione al tocco attiva nelle impostazioni del sistema.
2. Controllare che ogni riga delle tabelle "Gesti" ed "Esiti" vibri come indicato, e che ogni voce di "Mai" resti muta.
3. Provare le tre voci dell'impostazione.
4. Riordinare velocemente e scorrere il dito su un grafico: gli scatti devono restare distinti, senza diventare un ronzio.
5. Su desktop e su iPhone: nessun errore nella console e la voce "Vibrazione" non compare.
