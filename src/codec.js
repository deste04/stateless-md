// Un link di pochi KB può espandersi in centinaia di MB: oltre questo limite si rifiuta.
const MAX_BYTES = 5_000_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const ITERATIONS = 600_000; // rallenta chi prova password a caso

function toBase64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function fromBase64url(hash) {
  const binary = atob(hash.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

async function deflate(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflate(bytes) {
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

async function passwordKey(password, salt) {
  const raw = new TextEncoder().encode(password.normalize('NFC'));
  const base = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey']);
  const algorithm = {name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS};
  return crypto.subtle.deriveKey(algorithm, base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}

const fail = reason => Object.assign(new Error(reason), {reason});

// 24 caratteri, 144 bit casuali: equivale a openssl rand -base64 18.
export const generatePassword = () => toBase64url(crypto.getRandomValues(new Uint8Array(18)));

// La scadenza è un dato autenticato: se nel link cambia, la nota non si decifra più.
const gcm = (iv, exp) => ({name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(exp)});

// Derivare la chiave è lento apposta: mentre si scrive si riusa l'ultima.
let last = {};
async function lock(bytes, password, exp) {
  if (last.password !== password) {
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    last = {password, salt, key: passwordKey(password, salt)};
  }
  const {salt, key} = last;
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt(gcm(iv, exp), await key, bytes);
  return new Uint8Array([...salt, ...iv, ...new Uint8Array(sealed)]);
}

// Lancia un errore se la password è sbagliata, se il link è alterato o se la nota è scaduta.
export async function unlock({bytes, exp}, password) {
  await checkExpiry(exp);
  const key = await passwordKey(password, bytes.subarray(0, SALT_BYTES));
  const body = bytes.subarray(SALT_BYTES);
  const opened = await crypto.subtle.decrypt(gcm(body.subarray(0, IV_BYTES), exp), key, body.subarray(IV_BYTES));
  return inflate(opened);
}

// L'ora arriva dall'intestazione Date del sito, così spostare l'orologio del dispositivo non basta.
// ponytail: offline vale l'orologio locale, e chi modifica il codice salta il controllo. Per impedirlo serve un server.
async function currentTime() {
  try {
    const options = {method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(3000)};
    const response = await fetch(location.pathname, options);
    return Date.parse(response.headers.get('date')) || Date.now();
  } catch {
    return Date.now();
  }
}

async function checkExpiry(exp) {
  if (!exp) return;
  const time = Date.parse(exp);
  if (Number.isNaN(time)) throw fail('broken');
  if (time <= (await currentTime())) throw fail('expired');
}

// 2026-12-31T18:30 → 2026-12-31T18:30+01:00: si legge l'ora scelta, ma l'istante è lo stesso per tutti.
function withOffset(local) {
  const minutes = -new Date(local).getTimezoneOffset();
  const pad = n => String(n).padStart(2, '0');
  const abs = Math.abs(minutes);
  return `${local}${minutes < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

// Senza password il risultato è solo base64url. Con la password è [scadenza.]s.nota
export async function encode(text, {expires, password} = {}) {
  if (!text) return '';
  if (new Blob([text]).size > MAX_BYTES) throw fail('large');
  if (expires && !password) throw new Error('La scadenza richiede una password');
  const bytes = await deflate(text);
  if (!password) return toBase64url(bytes);
  if (expires && new Date(expires) <= Date.now()) throw fail('expired');
  const exp = expires ? withOffset(expires) : '';
  return `${exp && `${exp}.`}s.${toBase64url(await lock(bytes, password, exp))}`;
}

// Restituisce {text}, oppure {locked, expires} se serve la password: locked va passato a unlock.
// Lancia un errore se il link è tagliato, alterato, troppo grande o scaduto.
export async function decode(hash) {
  if (!hash) return {text: ''};
  const [, exp = '', body] = hash.match(/^(?:(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}[+-]\d{2}:\d{2})\.)?s\.(.+)$/) ?? [];
  if (!body) return {text: await inflate(fromBase64url(hash))};
  await checkExpiry(exp);
  return {locked: {bytes: fromBase64url(body), exp}, expires: exp ? toLocal(new Date(exp)) : undefined};
}

// Data e ora locali (2026-12-31T18:30), il formato del campo data.
export const toLocal = date => date.toLocaleString('sv').replace(' ', 'T').slice(0, 16);

// Scegliendo solo il giorno, il campo mette l'ora attuale: meglio la fine della giornata.
export function defaultToEndOfDay(next, previous, now = toLocal(new Date())) {
  const isTimeUnset = !previous && next?.slice(11) === now.slice(11);
  return next && (next <= now || isTimeUnset) ? `${next.slice(0, 10)}T23:59` : next;
}
