// AES-GCM usato sia dal browser (password) sia dal server (LINK_KEY). Il risultato è iv + testo cifrato.
const IV_BYTES = 12;

export async function encrypt(bytes, key, context = '') {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const additionalData = new TextEncoder().encode(context);
  const sealed = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData}, key, bytes);
  return new Uint8Array([...iv, ...new Uint8Array(sealed)]);
}

// Lancia un errore se la chiave o il contesto non sono quelli usati per cifrare.
export async function decrypt(bytes, key, context = '') {
  const iv = bytes.subarray(0, IV_BYTES);
  const additionalData = new TextEncoder().encode(context);
  const opened = await crypto.subtle.decrypt({name: 'AES-GCM', iv, additionalData}, key, bytes.subarray(IV_BYTES));
  return new Uint8Array(opened);
}
