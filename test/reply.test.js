import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decide, gateDecision, readAnswer,
  openerPayload, openerIdFromPayload, gatePayload, gateRuleFromPayload,
} from '../src/reply.js';

const NOW = 1_800_000_000;
const DAY = 24 * 3600;
const welcome = { active: true, text: 'היי! כאן המותג' };
const fallback = { active: true, text: 'קיבלתי, אענה בהקדם' };
const fresh = { isNew: true, welcomed_at: null, fallback_at: null };
const known = { isNew: false, welcomed_at: null, fallback_at: null };

test('מילת מפתח גוברת על הודעת הפתיחה', () => {
  const d = decide({ rule: { id: 7 }, contact: fresh, welcome, fallback, at: NOW });
  assert.equal(d.kind, 'rule');
  assert.equal(d.rule_id, 7);
});

test('מי שכותבת בפעם הראשונה מקבלת את הודעת הפתיחה', () => {
  const d = decide({ rule: null, contact: fresh, welcome, fallback, at: NOW });
  assert.equal(d.kind, 'welcome');
  assert.equal(d.text, 'היי! כאן המותג');
});

test('מי שכבר כתבה בעבר לא מקבלת הודעת פתיחה', () => {
  const d = decide({ rule: null, contact: known, welcome, fallback: null, at: NOW });
  assert.equal(d, null);
});

test('מי שכבר קיבלה פתיחה לא מקבלת אותה שוב', () => {
  const contact = { isNew: true, welcomed_at: NOW - 60, fallback_at: null };
  const d = decide({ rule: null, contact, welcome, fallback: null, at: NOW });
  assert.equal(d, null);
});

test('פתיחה כבויה, ואז נשלחת ברירת המחדל', () => {
  const d = decide({ rule: null, contact: fresh, welcome: { active: false, text: 'לא' }, fallback, at: NOW });
  assert.equal(d.kind, 'fallback');
});

test('הודעת פתיחה ריקה נחשבת כבויה', () => {
  const d = decide({ rule: null, contact: fresh, welcome: { active: true, text: '' }, fallback: null, at: NOW });
  assert.equal(d, null);
});

test('ברירת מחדל לא נשלחת פעמיים באותה יממה', () => {
  const contact = { isNew: false, welcomed_at: NOW - DAY, fallback_at: NOW - 3600 };
  const d = decide({ rule: null, contact, welcome, fallback, at: NOW });
  assert.equal(d, null);
});

test('ברירת מחדל חוזרת אחרי יממה', () => {
  const contact = { isNew: false, welcomed_at: NOW - 5 * DAY, fallback_at: NOW - DAY - 60 };
  const d = decide({ rule: null, contact, welcome, fallback, at: NOW });
  assert.equal(d.kind, 'fallback');
});

test('בלי חוק ובלי הגדרות לא נשלח כלום', () => {
  const d = decide({ rule: null, contact: fresh, welcome: null, fallback: null, at: NOW });
  assert.equal(d, null);
});

test('הכפתור והקישור עוברים אל מה שנשלח', () => {
  const w = { active: true, text: 'היי', button_text: 'לקורס', button_url: 'https://example.com' };
  const d = decide({ rule: null, contact: fresh, welcome: w, fallback: null, at: NOW });
  assert.equal(d.button_text, 'לקורס');
  assert.equal(d.button_url, 'https://example.com');
});

test('מזהה שאלת הפתיחה נשמר בדרך למטא וחוזר ממנה', () => {
  assert.equal(openerPayload(3), 'opener:3');
  assert.equal(openerIdFromPayload('opener:3'), 3);
  assert.equal(openerIdFromPayload(openerPayload(41)), 41);
});

test('מזהה לא תקין של שאלת פתיחה לא מזוהה', () => {
  for (const bad of ['', null, undefined, 'opener:', 'opener:abc', 'opener:0', 'opener:-2', 'opener:1.5', 'other:1', '1']) {
    assert.equal(openerIdFromPayload(bad), null, String(bad));
  }
});

// ---------- הגייט: רק למי שעוקבת ----------

test('עוקבת, ולכן מקבלת', () => {
  const d = gateDecision({ follows: true, error: '', contact: {}, at: 1000 });
  assert.equal(d.action, 'deliver');
  assert.equal(d.reason, 'follows');
});

test('לא עוקבת, ולכן מקבלת בקשה לעקוב', () => {
  const d = gateDecision({ follows: false, error: '', contact: {}, at: 1000 });
  assert.equal(d.action, 'nudge');
});

test('לא עוקבת, אבל ביקשנו ממנה לפני רגע, ולכן שותקים', () => {
  const d = gateDecision({ follows: false, error: '', contact: { gated_at: 900 }, at: 1000 });
  assert.equal(d.action, 'quiet');
});

test('לחיצה על הכפתור תמיד מקבלת תשובה, גם אם ביקשנו לפני רגע', () => {
  const d = gateDecision({ follows: false, error: '', contact: { gated_at: 900 }, at: 1000, explicit: true });
  assert.equal(d.action, 'nudge');
});

test('לא עוקבת, וחלפה שעה, ולכן מבקשים שוב', () => {
  const d = gateDecision({ follows: false, error: '', contact: { gated_at: 1000 }, at: 1000 + 3600 });
  assert.equal(d.action, 'nudge');
});

test('הבדיקה נכשלה, ולכן שולחים בכל זאת ולא עוצרים אותה', () => {
  const d = gateDecision({ follows: null, error: '400 consent required', contact: {}, at: 1000 });
  assert.equal(d.action, 'deliver');
  assert.equal(d.reason, 'check_failed');
});

test('מטא לא החזירה תשובה ברורה, ולכן שולחים', () => {
  const d = gateDecision({ follows: null, error: '', contact: {}, at: 1000 });
  assert.equal(d.action, 'deliver');
  assert.equal(d.reason, 'unknown');
});

test('מזהה החוק נשמר בכפתור וחוזר ממנו', () => {
  assert.equal(gatePayload(7), 'gate:7');
  assert.equal(gateRuleFromPayload('gate:7'), 7);
  assert.equal(gateRuleFromPayload(gatePayload(12)), 12);
});

test('כפתור של גייט ושל שאלת פתיחה לא מתבלבלים', () => {
  assert.equal(gateRuleFromPayload('opener:3'), null);
  assert.equal(openerIdFromPayload('gate:3'), null);
});

// ---------- שאלת הפרטים ----------

test('שאלנו אותה, וההודעה הבאה שלה היא התשובה', () => {
  const plan = decide({ rule: null, contact: { asked_at: 1000 }, welcome: null, fallback: null, at: 1200 });
  assert.equal(plan.kind, 'answer');
});

test('התשובה גוברת גם על מילת מפתח, כדי שלא תקבל שתי הודעות', () => {
  const plan = decide({ rule: { id: 5 }, contact: { asked_at: 1000 }, welcome: null, fallback: null, at: 1200 });
  assert.equal(plan.kind, 'answer');
});

test('אחרי יממה מפסיקים לחכות לתשובה', () => {
  const plan = decide({
    rule: { id: 5 }, contact: { asked_at: 1000 }, welcome: null, fallback: null, at: 1000 + 24 * 3600 + 1,
  });
  assert.equal(plan.kind, 'rule');
});

test('מי שכבר ענתה לא נחשבת כמחכה', () => {
  const plan = decide({
    rule: { id: 5 }, contact: { asked_at: 1000, answer_at: 1100 }, welcome: null, fallback: null, at: 1200,
  });
  assert.equal(plan.kind, 'rule');
});

test('החוק מעביר את הדרישות שלו', () => {
  const plan = decide({
    rule: { id: 9, require_follow: 1, ask_lead: 1 }, contact: {}, welcome: null, fallback: null, at: 10,
  });
  assert.deepEqual(plan, { kind: 'rule', rule_id: 9, require_follow: true, ask_lead: true, lead_first: false });
});

test('תשובה חופשית נשמרת כמו שהיא', () => {
  assert.deepEqual(readAnswer({ text: '  דנה כהן  ', expect: 'any', tries: 0 }), { ok: true, value: 'דנה כהן' });
});

test('מייל נשלף מתוך משפט', () => {
  assert.deepEqual(
    readAnswer({ text: 'כתבי לי ל Dana.Cohen@Example.com תודה', expect: 'email', tries: 0 }),
    { ok: true, value: 'dana.cohen@example.com' },
  );
});

test('טקסט בלי מייל מבקש שוב, ואחרי שני נסיונות מרפה', () => {
  assert.deepEqual(readAnswer({ text: 'אין לי', expect: 'email', tries: 0 }), { ok: false, retry: true });
  assert.deepEqual(readAnswer({ text: 'אין לי', expect: 'email', tries: 1 }), { ok: false, retry: true });
  assert.deepEqual(readAnswer({ text: 'אין לי', expect: 'email', tries: 2 }), { ok: false, retry: false });
});

test('הודעה ריקה אינה תשובה', () => {
  assert.deepEqual(readAnswer({ text: '   ', expect: 'any', tries: 0 }), { ok: false, retry: true });
});

test('תשובה ארוכה נחתכת ולא מפילה כלום', () => {
  const r = readAnswer({ text: 'א'.repeat(500), expect: 'any', tries: 0 });
  assert.equal(r.ok, true);
  assert.equal(r.value.length, 200);
});

// "קודם מייל": ההחלטה חייבת להעביר את הדגל, אחרת המסלול לא יודע להמתין
test('חוק שמבקש מייל קודם מסומן בהחלטה', () => {
  const rule = { id: 4, require_follow: 0, ask_lead: 0, lead_first: 1 };
  const plan = decide({ rule, contact: {}, at: 1000 });
  assert.deepEqual(plan, { kind: 'rule', rule_id: 4, require_follow: false, ask_lead: false, lead_first: true });
});

// התשובה שלה גוברת על הכול, גם כשהיא מחכה למשהו בתמורה למייל
test('כששאלנו ולא ענתה, ההודעה הבאה היא התשובה', () => {
  const contact = { asked_at: 1000, pending_rule_id: 4 };
  assert.deepEqual(decide({ rule: { id: 4, lead_first: 1 }, contact, at: 1200 }), { kind: 'answer' });
});
