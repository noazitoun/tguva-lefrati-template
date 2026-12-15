// קישור מקוצר אחד לכל נמענת, כדי לדעת מי לחצה בפועל ולא רק מי הגיבה.

// בלי אותיות שמתבלבלות זו בזו, כדי שאפשר יהיה להקריא קוד בטלפון
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';

export function makeCode(len = 7, bytes) {
  const buf = bytes || crypto.getRandomValues(new Uint8Array(len));
  let out = '';
  for (let i = 0; i < len; i++) out += ALPHABET[buf[i] % ALPHABET.length];
  return out;
}

export function isCode(s) {
  return typeof s === 'string' && s.length >= 4 && s.length <= 16 && [...s].every((c) => ALPHABET.includes(c));
}

export function shortUrl(baseUrl, code) {
  return `${String(baseUrl).replace(/\/+$/, '')}/r/${code}`;
}

// רק http/https, כדי שלא יוכל להיכנס לשם קישור שמריץ קוד
export function safeUrl(url) {
  try {
    const u = new URL(String(url));
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.toString() : null;
  } catch { return null; }
}

// מה שמוקלד בטופס חייב https: זה מה שאינסטגרם מקבלת בכפתורים,
// וזה מה שכתוב לה בדף. safeUrl נשאר רחב יותר, לקישורים שבתוך גוף ההודעה.
export function secureUrl(url) {
  const u = safeUrl(url);
  return u && u.startsWith('https://') ? u : null;
}
