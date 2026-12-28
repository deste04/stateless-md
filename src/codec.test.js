import test from 'node:test';
import assert from 'node:assert/strict';
import {POST} from '../api/note.js';
import {decode, defaultToEndOfDay, encode, toLocal, unlock} from './codec.js';

process.env.LINK_KEY = 'chiave del server';

const post = (action, exp, body) =>
  POST(new Request(`http://localhost/api/note?${new URLSearchParams({action, exp})}`, {method: 'POST', body}));

async function call(action, exp, bytes) {
  const response = await post(action, exp, bytes);
  if (!response.ok) throw new Error(String(response.status));
  return new Uint8Array(await response.arrayBuffer());
}

test('andata e ritorno', async () => {
  for (const text of ['', 'a', '# Perché no? 👩‍💻\n\n- è\n- 日本語', 'riga\r\n'.repeat(50_000)]) {
    const hash = await encode(text, call);
    assert.match(hash, /^(n\.[\w-]+)?$/);
    assert.equal((await decode(hash, call)).text, text);
  }
  assert.notEqual(await encode('ciao', call), await encode('ciao', call)); // iv casuale
  assert.equal((await decode('eJxTVggoyi9LBAAHrgJM', call)).text, '# Prova'); // link di prima della cifratura
});

test('rifiuta link tagliati, alterati o troppo grandi', async () => {
  const hash = await encode('una nota abbastanza lunga da poter essere tagliata', call);
  await assert.rejects(decode(hash.slice(0, -8), call), /400/);
  await assert.rejects(decode('non-valido!', call));
  await assert.rejects(decode(await encode('a'.repeat(5_000_001), call), call));
});

test('scadenza', async () => {
  const expires = '2098-12-31T18:30';
  const link = await encode('ciao', call, {expires});
  assert.ok(link.startsWith(expires)); // nel link c'è l'ora scelta
  assert.equal(Date.parse(link.split('.')[0]), new Date(expires).getTime());
  assert.deepEqual(await decode(link, call), {text: 'ciao', expires});
  await assert.rejects(decode(link.slice(link.indexOf('.') + 1), call), /400/); // senza la data
  await assert.rejects(decode(link.replace('2098', '2099'), call), /400/);
  await assert.rejects(decode(link.replace('2098-12', '2098-99'), call), /400/);
  await assert.rejects(decode(link.replace('2098', '2020'), call), /410/);
  assert.equal(toLocal(new Date(2026, 0, 5, 0, 7)), '2026-01-05T00:07');
});

test('password', async () => {
  const link = await encode('ciao', call, {password: 'perché', expires: '2099-12-31T18:30'});
  assert.match(link, /\.p\./);
  const {locked, text, expires} = await decode(link, call);
  assert.equal(text, undefined);
  assert.equal(expires, '2099-12-31T18:30');
  assert.equal(await unlock(locked, 'perché'), 'ciao');
  assert.equal(await unlock(locked, 'perche\u0301'), 'ciao'); // stessa parola, accento scritto in altro modo
  await assert.rejects(unlock(locked, 'sbagliata'));
  await assert.rejects(decode(link.replace('.p.', '.n.'), call));
});

test('il server apre le note solo prima della scadenza', async t => {
  const exp = '2030-01-01T11:00+01:00';
  t.mock.timers.enable({apis: ['Date'], now: Date.parse('2030-01-01T09:59:59Z')});
  const response = await post('seal', exp, 'ciao');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const sealed = await response.arrayBuffer();
  assert.equal(await (await post('open', exp, sealed)).text(), 'ciao');
  t.mock.timers.setTime(Date.parse(exp));
  assert.equal((await post('open', exp, sealed)).status, 410);
  assert.equal((await post('open', 'domani', sealed)).status, 400);
  assert.equal((await post('altro', '', sealed)).status, 400);
  assert.equal((await post('seal', '', new Uint8Array(1_000_001))).status, 413);
});

test('ora predefinita', () => {
  const now = '2026-12-28T10:15';
  assert.equal(defaultToEndOfDay('2026-12-30T10:15', undefined, now), '2026-12-30T23:59'); // solo il giorno
  assert.equal(defaultToEndOfDay('2026-12-28T10:15', '2026-12-30T09:00', now), '2026-12-28T23:59'); // già passata
  assert.equal(defaultToEndOfDay('2026-12-30T18:30', '2026-12-30T23:59', now), '2026-12-30T18:30');
  assert.equal(defaultToEndOfDay(undefined, '2026-12-30T23:59', now), undefined);
});
