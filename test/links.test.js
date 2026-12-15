import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCode, isCode, shortUrl, safeUrl, secureUrl } from '../src/links.js';

test('קוד קצר באורך הנכון ומתווים מותרים בלבד', () => {
  const code = makeCode(7, new Uint8Array([0, 1, 2, 3, 250, 251, 252]));
  assert.equal(code.length, 7);
  assert.ok(isCode(code));
});

test('קוד בלי אותיות שמתבלבלות', () => {
  const code = makeCode(12, new Uint8Array(Array.from({ length: 12 }, (_, i) => i * 7)));
  assert.equal(/[01ilo]/.test(code), false);
});

test('קוד לא תקין נדחה', () => {
  assert.equal(isCode('ab'), false);
  assert.equal(isCode('ABCDEFG'), false);
  assert.equal(isCode('abc/../etc'), false);
  assert.equal(isCode(null), false);
});

test('בניית הקישור המקוצר בלי לוכסן כפול', () => {
  assert.equal(shortUrl('https://a.workers.dev/', 'abc2345'), 'https://a.workers.dev/r/abc2345');
  assert.equal(shortUrl('https://a.workers.dev', 'abc2345'), 'https://a.workers.dev/r/abc2345');
});

test('רק קישור רגיל עובר, לא קוד שמתחזה לקישור', () => {
  assert.ok(safeUrl('https://example.com/x'));
  assert.ok(safeUrl('http://example.com'));
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.equal(safeUrl('data:text/html,hi'), null);
  assert.equal(safeUrl('בלי קישור'), null);
});

test('רק https עובר במה שמוקלד בטופס', () => {
  assert.equal(secureUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(secureUrl('HTTPS://Example.com/a'), 'https://example.com/a');
  // לוכסן בודד מנורמל לכתובת תקינה, בדיוק כמו בדפדפן
  assert.equal(secureUrl('https:/example.com'), 'https://example.com/');
  for (const bad of [
    'http://example.com/a',
    'javascript:alert(1)',
    'data:text/html,<script>x</script>',
    'ftp://example.com',
    'example.com',
    '',
    null,
    undefined,
    ' javascript:alert(1)',
  ]) {
    assert.equal(secureUrl(bad), null, `אמור להיפסל: ${String(bad)}`);
  }
});

test('קישור בתוך גוף ההודעה עדיין נתפס גם ב-http', () => {
  assert.equal(safeUrl('http://example.com/a'), 'http://example.com/a');
});
