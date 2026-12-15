import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  simplify, tokenize, matchesKeyword, splitKeywords, matchRule, ruleMatches, renderTemplate, editDistance,
} from '../src/matcher.js';

test("נרמול מוריד ניקוד, אימוג'י וסימני פיסוק", () => {
  assert.equal(simplify('פְרוֹמְפְט!!! 💗'), 'פרומפט');
  assert.equal(simplify('  לינק,   בבקשה  '), 'לינק בבקשה');
});

test('אות סופית נחשבת כמו אות רגילה', () => {
  assert.equal(simplify('לינקים'), simplify('לינקים'));
  assert.ok(matchesKeyword('אני רוצה פרומפט', 'פרומפט'));
  assert.ok(matchesKeyword('שלחי לי קישורים', 'קישורים'));
});

test('מילה שלמה בלבד, לא חלק ממילה אחרת', () => {
  assert.ok(matchesKeyword('רוצה לינק', 'לינק'));
  assert.equal(matchesKeyword('הלינקים שלך נפלאים', 'לינק', false), false);
});

test('שגיאת כתיב אחת נתפסת', () => {
  assert.ok(matchesKeyword('אפשר פרומט?', 'פרומפט'));
  assert.ok(matchesKeyword('אפשר פורמפט', 'פרומפט'));
});

test('מילה אחרת באותו אורך לא נתפסת בטעות', () => {
  assert.equal(matchesKeyword('אני בלינה בחוץ', 'לינק'), false);
  assert.equal(matchesKeyword('רוצה סרטון', 'פרומפט'), false);
});

test('מילה קצרה בלי סובלנות לשגיאות', () => {
  assert.equal(matchesKeyword('בוא', 'בוה'), false);
  assert.ok(matchesKeyword('בוא הנה', 'בוא'));
});

test('ביטוי של כמה מילים נבדק כרצף', () => {
  assert.ok(matchesKeyword('אני רוצה את הקורס שלך', 'את הקורס'));
  assert.equal(matchesKeyword('הקורס את', 'את הקורס'), false);
});

test('כמה מילים לחוק אחד, מספיק שאחת תופיע', () => {
  assert.deepEqual(splitKeywords('לינק, קישור , אשמח'), ['לינק', 'קישור', 'אשמח']);
  const rule = { keywords: 'לינק, קישור, אשמח', fuzzy: 1 };
  assert.ok(ruleMatches(rule, 'אשמח מאוד!'));
  assert.equal(ruleMatches(rule, 'איזה יופי'), false);
});

test('חוק לריל מסוים גובר על חוק כללי', () => {
  const rules = [
    { id: 1, source: 'comment', keywords: 'לינק', media_id: null, active: 1, fuzzy: 1 },
    { id: 2, source: 'comment', keywords: 'לינק', media_id: 'REEL9', active: 1, fuzzy: 1 },
  ];
  assert.equal(matchRule(rules, 'comment', 'REEL9', 'לינק').id, 2);
  assert.equal(matchRule(rules, 'comment', 'REEL1', 'לינק').id, 1);
});

test('חוק של מקור אחד לא נורה ממקור אחר', () => {
  const rules = [{ id: 1, source: 'dm', keywords: 'לינק', media_id: null, active: 1, fuzzy: 1 }];
  assert.equal(matchRule(rules, 'comment', 'REEL1', 'לינק'), null);
  assert.ok(matchRule(rules, 'dm', null, 'לינק'));
});

test('חוק כבוי לא נורה', () => {
  const rules = [{ id: 1, source: 'comment', keywords: 'לינק', media_id: null, active: 0, fuzzy: 1 }];
  assert.equal(matchRule(rules, 'comment', 'REEL1', 'לינק'), null);
});

test('כיבוי זיהוי שגיאות מכבה רק אותו', () => {
  const rule = { keywords: 'פרומפט', fuzzy: 0 };
  assert.ok(ruleMatches(rule, 'פרומפט בבקשה'));
  assert.equal(ruleMatches(rule, 'פרומט בבקשה'), false);
});

test('שם פרטי נכנס לתוך ההודעה', () => {
  assert.equal(renderTemplate('היי {username}, הנה', { username: 'noa' }), 'היי noa, הנה');
  assert.equal(renderTemplate('היי {nope}', { username: 'noa' }), 'היי {nope}');
});

test('מרחק עריכה עוצר בתקרה', () => {
  assert.equal(editDistance('abc', 'abc', 1), 0);
  assert.equal(editDistance('abc', 'abd', 1), 1);
  assert.ok(editDistance('abc', 'xyz', 1) > 1);
});

test("טקסט ריק או רק אימוג'י לא מפעיל כלום", () => {
  assert.deepEqual(tokenize('💗💗💗'), []);
  assert.equal(matchesKeyword('💗', 'לינק'), false);
  assert.equal(matchesKeyword('', 'לינק'), false);
});

// השם מגיע ריק כשמטא לא מחזירה אותו, ואז ההודעה לא צריכה להיראות שבורה
test('שם ריק לא משאיר חור בהודעה', () => {
  assert.equal(renderTemplate('היי {username}! הנה המדריך', { username: '' }), 'היי! הנה המדריך');
  assert.equal(renderTemplate('{username}, הנה המדריך', { username: '' }), 'הנה המדריך');
  assert.equal(renderTemplate('היי {username} 🤍', { username: '' }), 'היי 🤍');
  // עם שם אמיתי שום דבר לא נוגע בטקסט שלה
  assert.equal(renderTemplate('היי  {username} , הנה', { username: 'noa' }), 'היי  noa , הנה');
});
