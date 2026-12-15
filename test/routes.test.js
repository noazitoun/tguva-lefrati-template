// בדיקות הניתוב. עד שנכתבו, אף בדיקה לא נגעה בשאלה מי נכנס לאן: אפשר היה
// לפתוח בטעות מסך ניהול לכל העולם, וכל 71 הבדיקות היו ממשיכות לעבור
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';

const PASSWORD = 'test-pass-123';
const VERIFY = 'verify-token-abc';
const SECRET = 'app-secret-xyz';
const BASE = 'https://tguva.example.dev';

// בסיס נתונים מזויף. הבדיקות כאן על הניתוב, לא על הנתונים, ושום דבר
// מהן לא נוגע בבסיס האמיתי
function fakeDB() {
  const stmt = {
    bind: () => stmt,
    all: async () => ({ results: [] }),
    first: async () => null,
    run: async () => ({ success: true, meta: {} }),
  };
  return { prepare: () => stmt, batch: async () => [] };
}

const baseEnv = {
  IG_APP_ID: '111', IG_APP_SECRET: SECRET, VERIFY_TOKEN: VERIFY,
  ADMIN_PASSWORD: PASSWORD, GRAPH_VERSION: 'v26.0', MAX_PER_HOUR: '150',
  BRAND_NAME: 'טאצ׳ אפ', CONTACT_EMAIL: 'x@y.com',
};

async function hmacHex(secret, payload) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, '0')).join('');
}

const adminCookie = async () => ({ Cookie: `nz_admin=${await hmacHex(PASSWORD, 'nz-admin-v1')}` });

async function hit(method, path, headers = {}, body) {
  const env = { ...baseEnv, DB: fakeDB() };
  const pending = [];
  const ctx = { waitUntil: (p) => pending.push(Promise.resolve(p).catch(() => {})) };
  const res = await worker.fetch(new Request(BASE + path, { method, headers, body }), env, ctx);
  await Promise.all(pending);
  return res;
}

// ---------- מה שפתוח, ונשאר פתוח ----------

test('אינסטגרם מאמתת את הכתובת ומקבלת את האתגר בחזרה', async () => {
  const res = await hit('GET', `/webhook?hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=CH123`);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'CH123');
});

test('מילת אימות שגויה לא מקבלת את האתגר', async () => {
  const res = await hit('GET', '/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=CH123');
  assert.equal(res.status, 403);
});

test('התראה בלי חתימה נדחית', async () => {
  const res = await hit('POST', '/webhook', {}, '{"entry":[]}');
  assert.equal(res.status, 401);
});

test('התראה עם חתימה שגויה נדחית', async () => {
  const res = await hit('POST', '/webhook', { 'X-Hub-Signature-256': 'sha256=dead' }, '{"entry":[]}');
  assert.equal(res.status, 401);
});

test('התראה חתומה מתקבלת', async () => {
  const body = JSON.stringify({ object: 'instagram', entry: [] });
  const sig = `sha256=${await hmacHex(SECRET, body)}`;
  const res = await hit('POST', '/webhook', { 'X-Hub-Signature-256': sig }, body);
  assert.equal(res.status, 200);
});

test('הדפים המשפטיים פתוחים לכולם', async () => {
  for (const path of ['/privacy', '/data-deletion']) {
    const res = await hit('GET', path);
    assert.equal(res.status, 200, path);
  }
});

test('האייקון והמניפסט נטענים בלי סיסמה, כי מסך הבית צריך אותם', async () => {
  for (const path of ['/manifest.webmanifest', '/icon-180.png', '/icon-512.png']) {
    const res = await hit('GET', path);
    assert.equal(res.status, 200, path);
  }
});

test('מסך הכניסה פתוח, אחרת אי אפשר להגיע אליו', async () => {
  const res = await hit('GET', '/login');
  assert.equal(res.status, 200);
});

// ---------- מה שסגור, ונשאר סגור ----------

test('מסכי הניהול חסומים בלי זיהוי, ומפנים למסך כניסה', async () => {
  for (const path of ['/', '/admin', '/connect', '/leads.csv']) {
    const res = await hit('GET', path);
    assert.equal(res.status, 303, path);
    assert.equal(res.headers.get('Location'), `${BASE}/login`, path);
  }
});

test('זכירה מזויפת לא פותחת את הניהול', async () => {
  const res = await hit('GET', '/admin', { Cookie: `nz_admin=${'a'.repeat(64)}` });
  assert.equal(res.status, 303);
});

test('סיסמה שגויה בחלון הדפדפן לא פותחת את הניהול', async () => {
  const res = await hit('GET', '/admin', { Authorization: `Basic ${btoa('x:nope')}` });
  assert.equal(res.status, 303);
});

test('זכירה תקינה פותחת את הניהול', async () => {
  const res = await hit('GET', '/admin', await adminCookie());
  assert.equal(res.status, 200);
});

test('חלון סיסמה עם הסיסמה הנכונה פותח את הניהול', async () => {
  const res = await hit('GET', '/admin', { Authorization: `Basic ${btoa(`x:${PASSWORD}`)}` });
  assert.equal(res.status, 200);
});

test('סיסמה נכונה בטופס מחזירה זכירה', async () => {
  const res = await hit('POST', '/login',
    { 'Content-Type': 'application/x-www-form-urlencoded' }, `password=${PASSWORD}`);
  assert.equal(res.status, 303);
  assert.match(res.headers.get('Set-Cookie') || '', /^nz_admin=[a-f0-9]{64}; Path=\/;/);
  assert.match(res.headers.get('Set-Cookie') || '', /HttpOnly; Secure; SameSite=Lax/);
});

test('סיסמה שגויה בטופס לא מחזירה זכירה', async () => {
  const res = await hit('POST', '/login',
    { 'Content-Type': 'application/x-www-form-urlencoded' }, 'password=nope');
  assert.equal(res.status, 401);
  assert.equal(res.headers.get('Set-Cookie'), null);
});

// ---------- טפסים מאתר זר ----------

test('טופס כניסה שנשלח מאתר אחר נדחה', async () => {
  const res = await hit('POST', '/login', {
    Origin: 'https://evil.com', 'Content-Type': 'application/x-www-form-urlencoded',
  }, `password=${PASSWORD}`);
  assert.equal(res.status, 403);
});

test('פעולת ניהול שנשלחה מאתר אחר נדחית, גם עם זכירה תקינה', async () => {
  const res = await hit('POST', '/admin', {
    ...(await adminCookie()), Origin: 'https://evil.com',
    'Content-Type': 'application/x-www-form-urlencoded',
  }, 'action=noop');
  assert.equal(res.status, 403);
});

test('פעולת ניהול מאותו אתר אינה נדחית', async () => {
  const res = await hit('POST', '/admin', {
    ...(await adminCookie()), Origin: BASE,
    'Content-Type': 'application/x-www-form-urlencoded',
  }, 'action=noop');
  assert.notEqual(res.status, 403);
});

// ---------- מה שלא קיים ----------

test('כתובת שלא קיימת מחזירה 404', async () => {
  for (const path of ['/שום-דבר', '/nothing', '/admin/thumb', '/icon-999.png']) {
    const res = await hit('GET', path);
    assert.equal(res.status, 404, path);
  }
});

test('webhook בשיטה שמטא לא משתמשת בה מחזיר 404', async () => {
  for (const method of ['PUT', 'DELETE']) {
    const res = await hit(method, '/webhook');
    assert.equal(res.status, 404, method);
  }
});
