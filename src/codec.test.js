import test from 'node:test';
import assert from 'node:assert/strict';
import {decode, defaultToEndOfDay, encode, generatePassword, toLocal, unlock} from './codec.js';

const password = 'perché';

test('senza password è solo base64url', async () => {
  for (const text of ['', 'a', '# Perché no? 👩‍💻\n\n- è\n- 日本語', 'riga\r\n'.repeat(50_000)]) {
    const hash = await encode(text);
    assert.match(hash, /^[\w-]*$/);
    assert.equal((await decode(hash)).text, text);
  }
  assert.equal((await decode('eJxTVggoyi9LBAAHrgJM')).text, '# Prova');
});

test('rifiuta link tagliati, alterati o troppo grandi', async () => {
  const hash = await encode('una nota abbastanza lunga da poter essere tagliata');
  await assert.rejects(decode(hash.slice(0, -8)));
  await assert.rejects(decode('non-valido!'));
  await assert.rejects(decode(`n.${hash}`)); // vecchio link cifrato dal server
  await assert.rejects(encode('a'.repeat(5_000_001)), {reason: 'large'});
  const stream = new Blob(['a'.repeat(5_000_001)]).stream().pipeThrough(new CompressionStream('deflate'));
  const bomb = Buffer.from(await new Response(stream).arrayBuffer()).toString('base64url');
  await assert.rejects(decode(bomb), /troppo grande/);
});

test('password', async () => {
  const link = await encode('ciao', {password});
  assert.match(link, /^s\.[\w-]+$/);
  assert.notEqual(link, await encode('ciao', {password})); // iv casuale
  const {locked, text} = await decode(link);
  assert.equal(text, undefined);
  assert.equal(await unlock(locked, password), 'ciao');
  assert.equal(await unlock(locked, 'perche\u0301'), 'ciao'); // stessa parola, accento scritto in altro modo
  await assert.rejects(unlock(locked, 'sbagliata'));
  assert.match(generatePassword(), /^[\w-]{24}$/);
  assert.notEqual(generatePassword(), generatePassword());
});

test('la scadenza richiede la password e non si può cambiare nel link', async () => {
  const expires = '2098-12-31T18:30';
  await assert.rejects(encode('ciao', {expires}), /password/);
  await assert.rejects(encode('ciao', {password, expires: '2020-01-01T00:00'}), {reason: 'expired'});
  const link = await encode('ciao', {password, expires});
  assert.ok(link.startsWith(expires)); // nel link c'è l'ora scelta
  const note = await decode(link);
  assert.equal(note.expires, expires);
  assert.equal(await unlock(note.locked, password), 'ciao');
  for (const altered of [link.replace('2098', '2099'), link.slice(link.indexOf('.') + 1)]) {
    await assert.rejects(unlock((await decode(altered)).locked, password), {name: 'OperationError'});
  }
  await assert.rejects(decode(link.replace('2098-12', '2098-99')), {reason: 'broken'});
  await assert.rejects(decode(link.replace('2098', '2020')), {reason: 'expired'});
  assert.equal(toLocal(new Date(2026, 0, 5, 0, 7)), '2026-01-05T00:07');
});

test("la nota scade anche con la pagina già aperta, e conta l'ora del sito", async t => {
  const {locked} = await decode(await encode('ciao', {password, expires: '2098-12-31T18:30'}));
  globalThis.location = {pathname: '/'};
  t.after(() => delete globalThis.location);
  t.mock.method(globalThis, 'fetch', async () => new Response(null, {headers: {date: 'Thu, 01 Jan 2099 12:00:00 GMT'}}));
  await assert.rejects(unlock(locked, password), {reason: 'expired'});
});

test('ora predefinita', () => {
  const now = '2026-12-28T10:15';
  assert.equal(defaultToEndOfDay('2026-12-30T10:15', undefined, now), '2026-12-30T23:59'); // solo il giorno
  assert.equal(defaultToEndOfDay('2026-12-28T10:15', '2026-12-30T09:00', now), '2026-12-28T23:59'); // già passata
  assert.equal(defaultToEndOfDay('2026-12-30T18:30', '2026-12-30T23:59', now), '2026-12-30T18:30');
  assert.equal(defaultToEndOfDay(undefined, '2026-12-30T23:59', now), undefined);
});
