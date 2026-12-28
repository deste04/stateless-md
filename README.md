# stateless-md

Un editor Markdown senza account e senza database. La nota sta tutta nel link: lo copi, lo mandi, chi lo apre la legge.

## Avvio

Serve Node 22.12 o superiore.

```bash
npm install
cp .env.example .env   # poi imposta LINK_KEY
npm run dev
```

| Comando | Cosa fa |
| --- | --- |
| `npm run dev` | avvia il sito in locale |
| `npm test` | prova codifica e decodifica |
| `npm run build` | crea il sito statico in `dist` |

## Pubblicazione su Vercel

Importa il repository: Vercel riconosce Vite e pubblica `api/note.js` come funzione. Prima del deploy aggiungi la variabile d'ambiente `LINK_KEY`, generata con `openssl rand -hex 32`. Cifra tutte le note e resta sul server. Se la cambi o la perdi, i link già condivisi non si aprono più.

## Come funziona

```
testo → deflate → [password] → server (AES-GCM) → base64url → https://tuosito.it/#n.k3Vq9...
```

Mentre scrivi, il browser comprime la nota e la manda ad `api/note.js`, che la cifra con `LINK_KEY` e la restituisce. Per aprirla fa il percorso inverso. La chiave non lascia mai il server, che non salva nulla. L'URL si aggiorna da solo, quindi ricaricando la pagina ritrovi la nota.

**Scadenza.** Facoltativa, sta in chiaro davanti alla nota: `#2026-12-31T18:30+01:00.n.k3Vq9...`. L'ora è quella di chi scrive, con il suo fuso, e chi apre la nota la vede nel proprio. Dopo la scadenza il server non decifra più, e conta il suo orologio. Cambiando o togliendo la data dal link, la nota non si apre.

**Password.** Facoltativa. Il browser cifra la nota con la password (PBKDF2 e AES-GCM) prima di mandarla al server, che quindi non può leggerla. Il link ha una `p` al posto della `n`.

I dettagli sono in [docs/crittografia.md](docs/crittografia.md).

## Limiti

- **Senza password basta il link.** Chi ce l'ha legge la nota finché non scade, e il link resta nella cronologia del browser.
- **Senza password il server vede il testo**, solo per il tempo di cifrarlo o decifrarlo.
- **Una password persa non si recupera.** Se è corta o comune, chi ha il link può indovinarla.
- **La scadenza non ritira ciò che è già stato letto.** Chi apre la nota in tempo può copiarla.
- **Serve il server.** Se non risponde, le note non si aprono e non si creano.
- **Le note lunghe fanno link lunghi.** Oltre 2.000 caratteri compare un avviso, perché alcune chat li tagliano.
- **Ogni modifica crea un link nuovo.** Quelli già condivisi restano alla versione vecchia.
- **Le immagini sono esterne.** Aprendo una nota, il browser le scarica dal sito che le ospita.

## Fatto con

React, Vite, [Torph](https://torph.lochie.me/) per le animazioni dei testi e [Astryx](https://astryx.atmeta.com/), il design system di Meta, ancora in beta.
