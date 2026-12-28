import test from 'node:test';
import assert from 'node:assert/strict';
import {decode, encode} from './codec.js';

test('andata e ritorno', async () => {
  for (const text of ['', 'a', '# Perché no? 👩‍💻\n\n- è\n- 日本語', 'riga\r\n'.repeat(50_000)]) {
    const hash = await encode(text);
    assert.match(hash, /^[\w-]*$/);
    assert.equal(await decode(hash), text);
  }
});

test('rifiuta link tagliati, alterati o troppo grandi', async () => {
  const hash = await encode('una nota abbastanza lunga da poter essere tagliata');
  await assert.rejects(decode(hash.slice(0, -8)));
  await assert.rejects(decode('non-valido!'));
  await assert.rejects(decode(await encode('a'.repeat(5_000_001))));
});
