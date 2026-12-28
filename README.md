# stateless-md

Un editor Markdown senza account e senza database. La nota sta tutta nel link: lo copi, lo mandi, chi lo apre la legge.

## Avvio

Serve Node 22.12 o superiore.

```bash
npm install
npm run dev
```

| Comando | Cosa fa |
| --- | --- |
| `npm run dev` | avvia il sito in locale |
| `npm test` | prova codifica e decodifica |
| `npm run build` | crea il sito statico in `dist` |

## Pubblicazione

È un sito statico: basta pubblicare `dist`. Su Vercel importa il repository, non ci sono variabili da impostare.

## Come funziona

```
senza password:  testo → deflate → base64url → https://tuosito.it/#eJxTVgg...
con password:    testo → deflate → AES-GCM → base64url → https://tuosito.it/#s.k3Vq9...
```

Fa tutto il browser: la nota non viene mai inviata al sito. L'URL si aggiorna da solo, quindi ricaricando la pagina ritrovi la nota.

**Password.** Facoltativa. Il browser cifra la nota con la password (PBKDF2 e AES-GCM). Puoi scriverla o farla generare: 24 caratteri casuali, come `openssl rand -base64 18`.

**Scadenza.** Facoltativa, richiede la password. Sta in chiaro davanti alla nota: `#2026-12-31T18:30+01:00.s.k3Vq9...`. Cambiando o togliendo la data dal link, la nota non si apre, neanche con la password giusta. L'ora è quella di chi scrive, con il suo fuso, e chi apre la nota la vede nel proprio.

I dettagli sono in [docs/crittografia.md](docs/crittografia.md).

## Limiti

- **Senza password la nota non è protetta.** Base64 non è cifratura: chi ha il link la legge, e il link resta nella cronologia del browser.
- **Una password persa non si recupera.** Se è corta o comune, chi ha il link può indovinarla.
- **La scadenza la controlla il browser.** La data non si può cambiare e l'ora arriva dal sito, ma chi ha link e password e sa programmare può decifrare la nota con un proprio programma anche dopo.
- **La scadenza non ritira ciò che è già stato letto.** Chi apre la nota in tempo può copiarla.
- **Le note lunghe fanno link lunghi.** Oltre 2.000 caratteri compare un avviso, perché alcune chat li tagliano.
- **Ogni modifica crea un link nuovo.** Quelli già condivisi restano alla versione vecchia.
- **Le immagini sono esterne.** Aprendo una nota, il browser le scarica dal sito che le ospita.

## Fatto con

React, Vite, [Torph](https://torph.lochie.me/) per le animazioni dei testi e [Astryx](https://astryx.atmeta.com/), il design system di Meta, ancora in beta.
