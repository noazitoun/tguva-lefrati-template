import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cut } from '../src/pages.js';

const valid = (s) => {
  // מחרוזת תקינה אם אפשר לקודד ולפענח אותה בלי לאבד תווים
  const bytes = new TextEncoder().encode(s);
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes) === s;
};

test('טקסט קצר חוזר כמו שהוא', () => {
  assert.equal(cut('שלום', 44), 'שלום');
});

test('אימוג׳י לא נחתך לשניים', () => {
  const s = 'תייגי את מעצב השיער שלך 😍';
  const out = cut(s, 24);
  assert.ok(valid(out), 'נוצרה מחרוזת שבורה: ' + JSON.stringify(out));
  assert.ok(!out.includes('�'));
});

test('הכותרת האמיתית שהחזירה ריבוע שחור נחתכת נקי', () => {
  const s = 'למי עוד זה קרה?! תייגי את מעצב/ת השיער שלך 😍 ועוד טקסט';
  const out = cut(s, 44);
  assert.ok(valid(out));
  const bytes = new TextEncoder().encode(out);
  assert.equal(new TextDecoder('utf-8', { fatal: true }).decode(bytes), out);
});

test('חיתוך בכל אורך אפשרי אף פעם לא שובר תו', () => {
  const s = 'אהבה 💗 יופי 👩‍🎤 דגל 🇮🇱 ספרה 1️⃣ סוף';
  for (let n = 1; n <= s.length + 3; n += 1) {
    const out = cut(s, n);
    assert.ok(valid(out), `נשבר באורך ${n}: ${JSON.stringify(out)}`);
    new TextDecoder('utf-8', { fatal: true }).decode(new TextEncoder().encode(out));
  }
});

test('לא נגמר במאחד שמשאיר אימוג׳י חצי', () => {
  const s = '👩‍🎤 מאפרת';
  for (let n = 1; n <= 4; n += 1) {
    assert.ok(!cut(s, n).endsWith('‍'), 'נגמר במאחד באורך ' + n);
  }
});

test('ערך ריק לא מפיל', () => {
  assert.equal(cut(null, 10), '');
  assert.equal(cut(undefined, 10), '');
});
