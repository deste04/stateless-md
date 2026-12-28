# Crittografia

Come vengono protette le note, perché è fatto così e che cosa non protegge.

## In breve

- La nota sta tutta nel link e fa tutto il browser. Non ci sono API né chiavi sul server.
- Senza password la nota è solo compressa e scritta in base64url. **Non è cifrata.**
- Con la password è cifrata con AES-256-GCM.
- La scadenza richiede la password, ed è legata al testo cifrato: se la cambi, la nota non si apre.

Il codice è in `src/codec.js` e usa la Web Crypto API, senza librerie esterne.

## Formato del link

```
https://tuosito.it/#eJxTVggoyi9LBAAHrgJM              senza password

https://tuosito.it/#2026-12-31T18:30+01:00.s.k3Vq9...  con password
                    └──── scadenza ─────┘ │ └─ nota cifrata, in base64url
                         (facoltativa)    └─ serve la password
```

I byte della nota cifrata sono disposti così:

```
sale (16) │ IV (12) │ testo compresso, cifrato │ tag (16)
```

I link con `n.` o `p.` sono della versione che cifrava sul server e non si aprono più.

## 1. Compressione

Il testo viene compresso con deflate prima di essere cifrato, perché i dati cifrati non si comprimono più. Il testo non può superare 5 MB: un link di pochi KB potrebbe espandersi in centinaia di MB e bloccare il browser.

La cifratura non nasconde la lunghezza: dal link si capisce all'incirca quanto è lunga la nota.

## 2. Password

Non viene mai inviata. La chiave si ricava con **PBKDF2**:

| Parametro | Valore |
| --- | --- |
| Hash | SHA-256 |
| Iterazioni | 600.000 |
| Sale | 16 byte casuali |
| Chiave ottenuta | 256 bit, per AES-GCM |

- Le **iterazioni** rendono lento ogni tentativo di indovinarla.
- Il **sale** impedisce di preparare tabelle di chiavi già calcolate. Non è segreto e viaggia nel link.
- La password viene normalizzata (Unicode NFC), così `perché` funziona anche se il dispositivo codifica l'accento in modo diverso.

**Genera password** usa `crypto.getRandomValues`, il generatore casuale sicuro del browser: 18 byte, cioè 144 bit e 24 caratteri. Equivale a `openssl rand -base64 18`, con `-` e `_` al posto di `+` e `/`.

## 3. Cifratura

AES-GCM nasconde il contenuto e rileva le modifiche: se cambia anche un solo bit, la decifratura fallisce. Ogni cifratura usa un IV casuale nuovo, quindi lo stesso testo produce ogni volta un link diverso.

## 4. Scadenza

La data è in chiaro nel link, ma è un **dato autenticato** (AAD) di GCM: per aprire la nota serve la stessa identica stringa usata per cifrarla. Senza password non ci sarebbe una chiave segreta e chiunque potrebbe riscriverla, per questo la password è obbligatoria.

| Tentativo | Risultato |
| --- | --- |
| Aprire dopo la scadenza | nota scaduta |
| Cambiare o togliere la data nel link | non si apre, neanche con la password giusta |
| Spostare l'orologio del dispositivo | nessun effetto se il sito è raggiungibile |
| Decifrare con un proprio programma, avendo la password | **riesce**, anche dopo la scadenza |

L'ora si legge dall'intestazione `Date` della pagina stessa, con una richiesta `HEAD` che non contiene la nota. Se il sito non risponde vale l'orologio del dispositivo.

L'ultima riga è un limite di ogni soluzione solo nel browser: chi ha link e password ha tutto ciò che serve per decifrare. Per impedirlo serve un server che custodisca una chiave.

## Che cosa non protegge

- **Copie già fatte.** Chi ha aperto la nota in tempo può averne copiato il testo.
- **Password deboli.** Chi ha il link può provare password sul proprio computer, senza limiti. Meglio quella generata.
- **Ritiro di un link.** Non si può annullare un link già condiviso.
- **Fiducia nel sito.** Chi controlla il sito potrebbe modificare il codice per rubare le password.
- **Metadati.** La scadenza si legge nel link.
