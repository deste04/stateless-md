# Crittografia

Come vengono cifrate le note, perché è fatto così e che cosa non protegge.

## In breve

- La nota sta tutta nel link. Il server non salva nulla.
- Il server cifra ogni nota con una chiave che non esce mai da lì (`LINK_KEY`).
- La scadenza è legata al testo cifrato: se la cambi, la nota non si apre.
- Con una password, il browser cifra la nota prima di mandarla al server, che quindi non può leggerla.

| File | Compito |
| --- | --- |
| `src/crypto.js` | AES-GCM, usato sia dal browser sia dal server |
| `src/codec.js` | compressione, password, formato del link |
| `src/server.js` | chiamate del browser al server |
| `api/note.js` | cifra, decifra e controlla la scadenza |

Tutto usa la Web Crypto API, già presente nei browser e in Node. Non ci sono librerie crittografiche esterne.

## Il percorso di una nota

```mermaid
sequenceDiagram
    participant A as Browser di chi scrive
    participant S as Server
    participant B as Browser di chi legge
    A->>A: comprime il testo
    A->>A: cifra con la password, se c'è
    A->>S: seal, scadenza e byte
    S->>S: controlla la scadenza e cifra con LINK_KEY
    S-->>A: byte cifrati, che finiscono nel link
    A->>B: link, mandato da chi scrive
    B->>S: open, scadenza e byte
    S->>S: controlla la scadenza e decifra
    S-->>B: byte decifrati
    B->>B: chiede la password, se serve
    B->>B: decomprime e mostra la nota
```

La parte dell'URL dopo `#` non viene inviata quando si apre la pagina. È il codice del sito a mandare al server i byte da decifrare, con una richiesta `POST`.

## Formato del link

```
https://tuosito.it/#2026-12-31T18:30+01:00.p.k3Vq9...
                    └──── scadenza ─────┘ │ └─ nota cifrata, in base64url
                                          └─ tipo
```

- **Scadenza**: facoltativa. È l'ora scelta da chi scrive, con il suo fuso.
- **Tipo**: `n` per una nota normale, `p` se serve la password.
- **Nota cifrata**: in base64url, cioè base64 con `-` e `_` al posto di `+` e `/`, senza `=` finali.

I byte sono disposti così:

```
Tipo n:  IV (12) │ testo compresso, cifrato │ tag (16)

Tipo p:  IV (12) │ cifrato dal server                                    │ tag (16)
                 │ sale (16) │ IV (12) │ testo compresso, cifrato │ tag (16) │
```

La cifratura aggiunge 28 byte, 72 con la password. In base64url sono circa 38 e 96 caratteri in più.

I link senza tipo sono della prima versione del sito, solo compressi. Si aprono ancora, senza passare dal server.

## 1. Compressione

Il testo viene compresso con deflate prima di essere cifrato. L'ordine conta: i dati cifrati sembrano casuali e non si comprimono più.

In apertura il testo decompresso non può superare 5 MB, perché un link di pochi KB potrebbe espandersi in centinaia di MB e bloccare il browser.

La cifratura non nasconde la lunghezza: dal link si capisce all'incirca quanto è lunga la nota.

## 2. Password

È facoltativa e si applica solo nel browser. La password non viene mai inviata.

Una password non è una buona chiave: è corta e prevedibile. Per questo si passa da **PBKDF2**:

| Parametro | Valore |
| --- | --- |
| Hash | SHA-256 |
| Iterazioni | 600.000 |
| Sale | 16 byte casuali |
| Chiave ottenuta | 256 bit, per AES-GCM |

- Le **iterazioni** rendono lento ogni tentativo. Chi apre la nota aspetta una frazione di secondo, chi prova milioni di password paga quel tempo ogni volta.
- Il **sale** è diverso per ogni password impostata, quindi non si possono preparare tabelle di chiavi già calcolate. Non è segreto e viaggia nel link.
- La password viene normalizzata (Unicode NFC), così `perché` funziona anche se il dispositivo codifica l'accento in modo diverso.

Mentre si scrive la chiave derivata resta in memoria, per non rifare il calcolo a ogni modifica.

## 3. Cifratura sul server

`api/note.js` accetta due azioni, `seal` per cifrare e `open` per decifrare. La chiave è lo SHA-256 di `LINK_KEY`. Qui un hash semplice basta, perché `LINK_KEY` è già casuale e lunga, a differenza di una password. **Va quindi generata con `openssl rand -hex 32`, mai inventata.**

### AES-256-GCM

È un cifrario autenticato, cioè fa due cose insieme:

- **nasconde** il contenuto a chi non ha la chiave
- **rileva le modifiche**, grazie al tag di 16 byte: se cambia anche un solo bit, la decifratura fallisce

### IV

Ogni cifratura usa 12 byte casuali nuovi, l'IV. Non è segreto, ma con GCM non va mai ripetuto con la stessa chiave: rivelerebbe informazioni sui testi e permetterebbe di falsificarli.

Con IV casuali il limite consigliato dal NIST è di 2³² cifrature per chiave, circa 4 miliardi. Ne parte una a ogni pausa mentre si scrive, quindi per un sito piccolo è lontanissimo.

Un effetto visibile: lo stesso testo produce ogni volta un link diverso.

### Scadenza

La scadenza non è cifrata, ma è legata alla nota come **dato autenticato** (AAD) di GCM. Il tag dipende anche da lei, quindi per aprire la nota serve la stessa identica stringa usata per cifrarla.

| Tentativo | Risultato |
| --- | --- |
| Aprire dopo la scadenza | il server rifiuta, `410` |
| Mettere una data futura | il tag non corrisponde, `400` |
| Togliere la data | il tag non corrisponde, `400` |
| Spostare l'orologio del dispositivo | nessun effetto, conta quello del server |

Il server controlla la data **prima** di decifrare. Non deve ricordarsi nulla: tutto ciò che gli serve è nella richiesta.

### Risposte

| Codice | Significato | Che cosa vede l'utente |
| --- | --- | --- |
| `200` | byte cifrati o decifrati | la nota |
| `400` | link alterato o richiesta non valida | 404, link non valido |
| `410` | scadenza passata | 404, nota scaduta |
| `413` | più di 1 MB | nota troppo lunga |
| `500` | manca `LINK_KEY` | server non disponibile |

Le risposte hanno `Cache-Control: no-store`, così il testo non resta nelle cache.

## Chi può leggere che cosa

| Chi | Senza password | Con password |
| --- | --- | --- |
| Chi ha il link, prima della scadenza | tutto | solo con la password |
| Chi ha il link, dopo la scadenza | niente | niente |
| Il server, mentre cifra o apre | il testo | solo byte cifrati |
| Chi ha il link e `LINK_KEY` | tutto, anche dopo la scadenza | solo con la password |

"Niente" vale per chi non ha salvato nulla prima, vedi sotto.

## Che cosa non protegge

- **Copie già fatte.** Chi ha aperto la nota in tempo può averne copiato il testo. Nessuna crittografia può impedirlo.
- **Password deboli.** Chi apre un link `p` prima della scadenza riceve i byte cifrati con la password. Può salvarli e provare password sul proprio computer, senza limiti, anche dopo. Usa una frase lunga.
- **Ritiro di un link.** Non si può annullare un singolo link prima della scadenza, perché il server non tiene un elenco. Si può solo cambiare `LINK_KEY`, che li invalida tutti.
- **Furto di `LINK_KEY`.** Chi la ottiene apre tutte le note senza password di cui ha il link, comprese quelle scadute.
- **Fiducia nel sito.** Il codice che chiede la password arriva dal server. Chi controlla il sito potrebbe modificarlo per rubarla.
- **Metadati.** La scadenza si legge nel link. L'hosting vede indirizzo IP, orario e dimensione delle richieste.
- **Abusi.** L'API non ha un limite di richieste.

## Perché non in altri modi

- **La chiave nel JavaScript del sito**: chiunque la troverebbe nel codice.
- **La data come chiave**: è scritta nel link, quindi la conosce chiunque lo abbia.
- **Il server manda la chiave al browser**: chi legge potrebbe salvarla e riusarla dopo la scadenza. In cambio, però, il server non vedrebbe mai il testo. Qui a quello serve la password.
- **Un database con cancellazione alla scadenza**: permetterebbe di ritirare i link, ma il progetto non sarebbe più senza stato.

## Gestire `LINK_KEY`

- Generala con `openssl rand -hex 32`.
- Tienila solo in `.env`, escluso da git, e nelle variabili d'ambiente dell'hosting.
- Non aggiungere il prefisso `VITE_`: Vite la inserirebbe nel JavaScript pubblico.
- Conservane una copia al sicuro. Se la perdi o la cambi, tutti i link cifrati smettono di aprirsi.
