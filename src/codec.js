// Un link di pochi KB può espandersi in centinaia di MB: oltre questo limite si rifiuta.
const MAX_BYTES = 5_000_000;

export async function encode(text) {
  if (!text) return '';
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

// Lancia un errore se il link è tagliato, alterato o troppo grande.
export async function decode(hash) {
  if (!hash) return '';
  const binary = atob(hash.replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  const decoder = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true});
  let size = 0;
  let text = '';
  const reader = stream.getReader();
  for (;;) {
    const {done, value} = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > MAX_BYTES) {
      reader.cancel().catch(() => {});
      throw new Error('Nota troppo grande');
    }
    text += decoder.decode(value, {stream: true});
  }
}
