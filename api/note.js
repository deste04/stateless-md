import {decrypt, encrypt} from '../src/crypto.js';

const MAX_BYTES = 1_000_000;

// Cifra (action=seal) o decifra (action=open) una nota. La chiave non esce mai da qui.
// La scadenza è legata al testo cifrato: cambiandola, la nota non si apre. Non si salva nulla.
export async function POST(request) {
  const params = new URL(request.url).searchParams;
  const action = params.get('action');
  const exp = params.get('exp') ?? ''; // vuoto: la nota non scade
  const time = !exp ? Infinity : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}[+-]\d{2}:\d{2}$/.test(exp) ? Date.parse(exp) : NaN;
  if (Number.isNaN(time) || !['seal', 'open'].includes(action)) return reply(null, 400);
  if (time <= Date.now()) return reply(null, 410);
  if (Number(request.headers.get('content-length')) > MAX_BYTES) return reply(null, 413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_BYTES) return reply(null, 413);
  if (!process.env.LINK_KEY) {
    console.error('Manca LINK_KEY');
    return reply(null, 500);
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(process.env.LINK_KEY));
  const key = await crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']);
  if (action === 'seal') return reply(await encrypt(bytes, key, exp), 200);
  try {
    return reply(await decrypt(bytes, key, exp), 200);
  } catch {
    return reply(null, 400);
  }
}

const reply = (body, status) =>
  new Response(body, {status, headers: {'Cache-Control': 'no-store', 'Content-Type': 'application/octet-stream'}});
