// ההחלטה מה לשלוח, בלי מסד נתונים ובלי רשת, כדי שאפשר יהיה לבדוק אותה לבד.

const HOUR = 3600;
const DAY = 24 * HOUR;
const GATE_QUIET = HOUR;          // לא לבקש ממנה לעקוב יותר מפעם בשעה
const ANSWER_WINDOW = DAY;        // אחרי יממה מפסיקים לחכות לתשובה שלה
const MAX_ASK_TRIES = 2;          // כמה פעמים לבקש מייל תקין לפני שמרפים

export const OPENER_PREFIX = 'opener:';
export const GATE_PREFIX = 'gate:';

const idFrom = (prefix, payload) => {
  const v = String(payload || '');
  if (!v.startsWith(prefix)) return null;
  const n = Number(v.slice(prefix.length));
  return Number.isInteger(n) && n > 0 ? n : null;
};

export const openerPayload = (id) => `${OPENER_PREFIX}${id}`;
export const gatePayload = (id) => `${GATE_PREFIX}${id}`;
export const openerIdFromPayload = (payload) => idFrom(OPENER_PREFIX, payload);
export const gateRuleFromPayload = (payload) => idFrom(GATE_PREFIX, payload);

// סדר העדיפויות: תשובה שאנחנו מחכים לה, מילת מפתח, פתיחה למי שחדשה, ברירת מחדל
export function decide({ rule, contact, welcome, fallback, at }) {
  const c = contact || {};

  // שאלנו אותה פרטים והיא לא ענתה עדיין, ולכן ההודעה הזאת היא התשובה
  if (c.asked_at && !c.answer_at && Number(at) - Number(c.asked_at) < ANSWER_WINDOW) {
    return { kind: 'answer' };
  }

  if (rule) {
    return {
      kind: 'rule',
      rule_id: rule.id,
      require_follow: Boolean(rule.require_follow),
      ask_lead: Boolean(rule.ask_lead),
      lead_first: Boolean(rule.lead_first),
    };
  }

  if (welcome?.active && welcome.text && c.isNew && !c.welcomed_at) {
    return {
      kind: 'welcome', text: welcome.text,
      button_text: welcome.button_text, button_url: welcome.button_url,
    };
  }

  if (fallback?.active && fallback.text) {
    const last = Number(c.fallback_at || 0);
    if (!last || Number(at) - last >= DAY) {
      return {
        kind: 'fallback', text: fallback.text,
        button_text: fallback.button_text, button_url: fallback.button_url,
      };
    }
  }

  return null;
}

// אחרי שבדקנו במטא אם היא עוקבת. שגיאה אינה "לא עוקבת", ולכן לא עוצרים אותה בגללה.
export function gateDecision({ follows, error, contact, at, explicit }) {
  if (error) return { action: 'deliver', reason: 'check_failed' };
  if (follows === true) return { action: 'deliver', reason: 'follows' };
  if (follows !== false) return { action: 'deliver', reason: 'unknown' };
  if (!explicit) {
    const last = Number(contact?.gated_at || 0);
    if (last && Number(at) - last < GATE_QUIET) return { action: 'quiet', reason: 'asked_recently' };
  }
  return { action: 'nudge', reason: 'not_following' };
}

// מה שהיא ענתה על שאלת הפרטים
const EMAIL = /[^\s@,;]+@[^\s@,;]+\.[A-Za-z]{2,}/;
export function readAnswer({ text, expect, tries }) {
  const value = String(text || '').trim();
  const canRetry = Number(tries || 0) < MAX_ASK_TRIES;

  if (!value) return { ok: false, retry: canRetry };

  if (expect === 'email') {
    const hit = value.match(EMAIL);
    if (!hit) return { ok: false, retry: canRetry };
    return { ok: true, value: hit[0].toLowerCase().slice(0, 200) };
  }

  return { ok: true, value: value.slice(0, 200) };
}
