import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neverExpires, renewToken } from '../src/instagram.js';

test('אסימון של פייסבוק מזוהה כאחד שלא פג', () => {
  assert.equal(neverExpires('EAAGxyz123'), true);
});

test('אסימון של אינסטגרם כן פג', () => {
  assert.equal(neverExpires('IGAAGxyz123'), false);
});

test('אסימון ריק לא מתחזה לאסימון שלא פג', () => {
  assert.equal(neverExpires(''), false);
  assert.equal(neverExpires(null), false);
  assert.equal(neverExpires(undefined), false);
});

test('חידוש אסימון של פייסבוק מוחזר כמו שהוא, בלי לפנות לרשת', async () => {
  const before = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('אסור לפנות לרשת בשביל אסימון שלא פג'); };
  try {
    const out = await renewToken('EAAGxyz123');
    assert.equal(out.token, 'EAAGxyz123');
    assert.ok(out.expires_in > 0);
  } finally {
    globalThis.fetch = before;
  }
});
