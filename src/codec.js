import {decrypt, encrypt} from './crypto.js';

// Un link di pochi KB può espandersi in centinaia di MB: oltre questo limite si rifiuta.
const MAX_BYTES = 5_000_000;
const SALT_BYTES = 16;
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

// Derivare la chiave è lento apposta: mentre si scrive si riusa l'ultima.
let last = {};
async function lock(bytes, password) {
  if (last.password !== password) {
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    last = {password, salt, key: passwordKey(password, salt)};
  }
  const {salt, key} = last;
  return new Uint8Array([...salt, ...(await encrypt(bytes, await key))]);
}

// Lancia un errore se la password è sbagliata.
export async function unlock(locked, password) {
  const key = await passwordKey(password, locked.subarray(0, SALT_BYTES));
  return inflate(await decrypt(locked.subarray(SALT_BYTES), key));
}

// 2026-12-31T18:30 → 2026-12-31T18:30+01:00: si legge l'ora scelta, ma l'istante è lo stesso per tutti.
function withOffset(local) {
  const minutes = -new Date(local).getTimezoneOffset();
  const pad = n => String(n).padStart(2, '0');
  const abs = Math.abs(minutes);
  return `${local}${minutes < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

// Il risultato è [scadenza.]tipo.nota, dove il tipo è n, oppure p se serve la password.
// callServer(action, scadenza, bytes) cifra e decifra sul server.
export async function encode(text, callServer, {expires, password} = {}) {
  if (!text) return '';
  let bytes = await deflate(text);
  if (password) bytes = await lock(bytes, password);
  const exp = expires ? withOffset(expires) : '';
  const hash = toBase64url(await callServer('seal', exp, bytes));
  return `${exp && `${exp}.`}${password ? 'p' : 'n'}.${hash}`;
}

// Restituisce {text, expires}, oppure {locked, expires} se serve la password: locked va passato a unlock.
// Lancia un errore se il link è tagliato, alterato o troppo grande, o se il server non lo apre.
export async function decode(hash, callServer) {
  if (!hash) return {text: ''};
  const [, exp = '', type, rest = hash] =
    hash.match(/^(?:(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}[+-]\d{2}:\d{2})\.)?([np])\.(.+)$/) ?? [];
  let bytes = fromBase64url(rest);
  // Senza tipo è un link creato prima della cifratura
  if (type) bytes = await callServer('open', exp, bytes);
  const expires = exp ? toLocal(new Date(exp)) : undefined;
  return type === 'p' ? {locked: bytes, expires} : {text: await inflate(bytes), expires};
}

// Data e ora locali (2026-12-31T18:30), il formato del campo data.
export const toLocal = date => date.toLocaleString('sv').replace(' ', 'T').slice(0, 16);

// Scegliendo solo il giorno, il campo mette l'ora attuale: meglio la fine della giornata.
export function defaultToEndOfDay(next, previous, now = toLocal(new Date())) {
  const isTimeUnset = !previous && next?.slice(11) === now.slice(11);
  return next && (next <= now || isTimeUnset) ? `${next.slice(0, 10)}T23:59` : next;
}
