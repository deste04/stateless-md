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

La cartella `dist` si pubblica su qualsiasi hosting statico. Serve HTTPS, altrimenti il browser blocca il pulsante di copia.

## Come funziona

```
testo → deflate → base64url → https://tuosito.it/#eJxLy...
```

Compressione e codifica usano le API del browser (`CompressionStream` e `btoa`), in `src/codec.js`. L'URL si aggiorna mentre scrivi, quindi ricaricando la pagina ritrovi la nota.

La parte dopo `#` non viene inviata al server, che quindi non vede il contenuto.

## Limiti

- **Non è cifrato.** Chi ha il link legge la nota, e il link resta nella cronologia del browser.
- **Le note lunghe fanno link lunghi.** Oltre 2.000 caratteri compare un avviso, perché alcune chat li tagliano.
- **Ogni modifica crea un link nuovo.** Quelli già condivisi restano alla versione vecchia.
- **Le immagini sono esterne.** Aprendo una nota, il browser le scarica dal sito che le ospita.

## Fatto con

React, Vite e [Astryx](https://astryx.atmeta.com/), il design system di Meta, ancora in beta.
