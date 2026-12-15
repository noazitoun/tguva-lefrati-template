// כל הדיבור עם אינסטגרם יושב כאן, ורק דרך הממשק הרשמי של מטא.
// הקובץ בנוי בשתי שכבות: למטה שכבת בקשות אחת שיודעת להרכיב כתובת, לשלוח
// ולפרש תשובה, ומעליה פונקציה קצרה לכל פעולה שהמערכת באמת עושה.

// ---------- מה שמטא קבעה ----------
// השמות והכתובות כאן אינם בחירה שלנו. מטא מצפה בדיוק למילים האלה,
// ואין להן ניסוח חלופי: אחרת אינסטגרם לא מזהה את הבקשה

export const SCOPES = [
  'instagram_business_basic',
  'instagram_business_manage_comments',
  'instagram_business_manage_messages',
];

const FALLBACK_VERSION = 'v26.0';

const OAUTH = {
  authorize: 'https://www.instagram.com/oauth/authorize',
  shortLived: 'https://api.instagram.com/oauth/access_token',
  longLived: 'https://graph.instagram.com/access_token',
  renew: 'https://graph.instagram.com/refresh_access_token',
};

const WEBHOOK_FIELDS = 'comments,messages,messaging_postbacks';

const MEDIA_FIELDS = [
  'id', 'caption', 'media_type',
  // שני אלה הם היחידים שמסגירים ריל נסיוני, ובלעדיהם אי אפשר לזהות אותו
  'media_product_type', 'is_shared_to_feed',
  'media_url', 'thumbnail_url', 'permalink', 'timestamp',
].join(',');

const FOLLOW_FIELDS = 'username,follower_count,is_user_follow_business,is_business_follow_user';

const SIGNATURE_PREFIX = 'sha256=';

const DAY = 24 * 3600;
const IG_TOKEN_LIFE = 60 * DAY;
const FB_TOKEN_LIFE = 365 * DAY;

// ---------- שתי הדרכים לחבר את אותו חשבון ----------
// למשתמשת יש שתי אפשרויות, ומטא נותנת לכל אחת אסימון אחר. אסימון שפותח
// ב-EAA הגיע דרך דף פייסבוק: הוא מדבר מול graph.facebook.com והוא אינו פג.
// כל אסימון אחר הגיע ישירות מאינסטגרם, מדבר מול graph.instagram.com וצריך
// חידוש. הכול נקרא מהאסימון עצמו, בלי הגדרה ובלי לשאול אותה כלום

const fromFacebook = (token) => String(token ?? '').startsWith('EAA');

export const neverExpires = (token) => fromFacebook(token);

// בדרך של אינסטגרם "/me" מספיק. בדרך של פייסבוק אותו נתיב מחזיר את הדף
// במקום את חשבון האינסטגרם, ולכן שם חייבים לנקוב במזהה המלא
const account = (token, igUserId) => (fromFacebook(token) && igUserId ? `/${igUserId}` : '/me');

// ---------- שכבת הבקשות ----------

// שגיאה מאינסטגרם נשמרת שלמה: הכיתוב למסך, הסטטוס, וגם קוד השגיאה של מטא.
// הקוד הוא מה שמבדיל בין "האסימון פג" לבין "אין הרשאה", ובלעדיו אי אפשר
// לדעת מה להגיד למשתמשת
class InstagramError extends Error {
  constructor(status, code, detail) {
    super(`${status} ${detail}`);
    this.name = 'InstagramError';
    this.status = status;
    this.code = code;
  }
}

// הבקשה היחידה בקובץ. כל פעולה למטה רק מתארת מה היא רוצה
async function send(url, { method = 'GET', query, headers, body } = {}) {
  const search = query ? `?${new URLSearchParams(query)}` : '';
  const response = await fetch(url + search, { method, headers, body });
  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = { raw: text };
  }
  if (!response.ok) {
    const detail = payload?.error?.message || payload?.error_message || text.slice(0, 300);
    throw new InstagramError(response.status, payload?.error?.code, detail);
  }
  return payload;
}

// פנייה אל ה-Graph: בוחרת שרת לפי האסימון, מוסיפה את מספר הגרסה, ומצרפת
// את האסימון. רוב הקריאות נושאות אותו בכתובת, ושליחת הודעות דורשת אותו
// בכותרת, ולכן auth קובע איפה הוא יושב
function callGraph(env, token, path, { auth = 'query', query, method, headers, body } = {}) {
  const server = fromFacebook(token) ? 'graph.facebook.com' : 'graph.instagram.com';
  const release = env.GRAPH_VERSION || FALLBACK_VERSION;
  const viaHeader = auth === 'header';
  return send(`https://${server}/${release}${path}`, {
    method,
    body,
    query: viaHeader ? query : { ...query, access_token: token },
    headers: viaHeader ? { ...headers, Authorization: `Bearer ${token}` } : headers,
  });
}

// גוף בקשה בפורמט JSON, שחוזר בכמה מהפעולות למטה
const jsonBody = (value) => ({
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(value),
});

// ---------- התחברות וחידוש ----------

export function consentUrl(env, redirectUri, state) {
  const ask = new URLSearchParams([
    ['client_id', env.IG_APP_ID],
    ['redirect_uri', redirectUri],
    ['response_type', 'code'],
    ['scope', SCOPES.join(',')],
    ['state', state],
  ]);
  return `${OAUTH.authorize}?${ask}`;
}

// המסך של אינסטגרם מחזיר קוד חד פעמי. הוא נפדה לאסימון קצר מועד, וזה
// נפרט לאסימון של חודשיים, וזה האחרון הוא זה שנשמר אצלנו
export async function redeemCode(env, code, redirectUri) {
  const issued = await send(OAUTH.shortLived, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams([
      ['client_id', env.IG_APP_ID],
      ['client_secret', env.IG_APP_SECRET],
      ['grant_type', 'authorization_code'],
      ['redirect_uri', redirectUri],
      ['code', code],
    ]),
  });
  const lasting = await send(OAUTH.longLived, {
    query: new URLSearchParams([
      ['grant_type', 'ig_exchange_token'],
      ['client_secret', env.IG_APP_SECRET],
      ['access_token', issued.access_token],
    ]),
  });
  return { token: lasting.access_token, expires_in: lasting.expires_in || IG_TOKEN_LIFE };
}

export async function renewToken(token) {
  // אסימון של פייסבוק אינו פג, ולכן אין לו בכלל נקודת חידוש ואין למי לפנות
  if (fromFacebook(token)) return { token, expires_in: FB_TOKEN_LIFE };
  const renewed = await send(OAUTH.renew, {
    query: { grant_type: 'ig_refresh_token', access_token: token },
  });
  return { token: renewed.access_token, expires_in: renewed.expires_in || IG_TOKEN_LIFE };
}

// ---------- החשבון ----------

export async function getMe(env, token, igUserId) {
  // בדרך של פייסבוק השדה user_id לא קיים על החשבון, ואז המזהה מגיע מהקורא
  const fields = fromFacebook(token) ? 'username' : 'user_id,username';
  const found = await callGraph(env, token, account(token, igUserId), { query: { fields } });
  return { user_id: found.user_id || igUserId || '', username: found.username || '' };
}

export function subscribeWebhooks(env, token, igUserId) {
  return callGraph(env, token, `${account(token, igUserId)}/subscribed_apps`, {
    method: 'POST',
    query: { subscribed_fields: WEBHOOK_FIELDS },
  });
}

// ---------- פוסטים ----------

// ריל נסיוני: אינסטגרם לא מסמנת אותו, אבל ריל שלא שותף לפיד הוא בדיוק זה.
// חשוב: על ריל נסיוני אף אחת לא יכולה לכתוב תגובה, ולכן אוטומציה שמחכה
// למילה בתגובות לא תעבוד שם לעולם
export const isTrialReel = (m) => !!m && m.media_product_type === 'REELS'
  && m.is_shared_to_feed === false;

export async function listMedia(env, token, igUserId) {
  const found = await callGraph(env, token, `${account(token, igUserId)}/media`, {
    query: { fields: MEDIA_FIELDS, limit: '24' },
  });
  return found.data || [];
}

// ---------- מי כתבה לנו ----------

export async function lookupUsername(env, token, igsid) {
  try {
    const found = await callGraph(env, token, `/${igsid}`, { query: { fields: 'username' } });
    return found.username || '';
  } catch {
    // שם משתמש הוא נחמד שיהיה, ולא סיבה להפיל שליחה שכבר בדרך
    return '';
  }
}

// הפרופיל שלה, כולל אם היא עוקבת אחרי החשבון. מטא מרשה את זה רק אחרי
// שהיא עשתה משהו בצ'אט: כתבה הודעה, או לחצה על כפתור
export function getProfile(env, token, igsid) {
  return callGraph(env, token, `/${igsid}`, { query: { fields: FOLLOW_FIELDS } });
}

// שגיאה אינה "לא עוקבת". שתיהן חוזרות כאן בנפרד, כי לחסום מישהי בגלל
// תקלה ברשת זה בדיוק מה שאסור שיקרה
export async function checkFollows(env, token, igsid) {
  try {
    const profile = await getProfile(env, token, igsid);
    const answer = profile.is_user_follow_business;
    return {
      follows: answer === true || answer === false ? answer : null,
      username: profile.username || '',
      error: '',
    };
  } catch (failure) {
    return { follows: null, username: '', error: String(failure.message).slice(0, 200) };
  }
}

// ---------- שאלות פתיחה ----------
// עד ארבע שאלות שמופיעות למי שנכנסת לצ'אט ועוד לא כתבה כלום

export function setIceBreakers(env, token, items, igUserId) {
  const asked = (items || [])
    .slice(0, 4)
    .filter((item) => item.question && item.payload)
    .map((item) => ({
      question: String(item.question).slice(0, 80),
      payload: String(item.payload),
    }));
  if (!asked.length) return clearIceBreakers(env, token, igUserId);
  return callGraph(env, token, `${account(token, igUserId)}/messenger_profile`, {
    method: 'POST',
    ...jsonBody({ platform: 'instagram', ice_breakers: [{ call_to_actions: asked }] }),
  });
}

export async function getIceBreakers(env, token, igUserId) {
  const found = await callGraph(env, token, `${account(token, igUserId)}/messenger_profile`, {
    query: { fields: 'ice_breakers' },
  });
  const [first = {}] = found.data || [];
  return first.call_to_actions || [];
}

export function clearIceBreakers(env, token, igUserId) {
  return callGraph(env, token, `${account(token, igUserId)}/messenger_profile`, {
    method: 'DELETE',
    ...jsonBody({ fields: ['ice_breakers'] }),
  });
}

// ---------- שליחה ----------

// הודעה עם כפתור אם הוגדר, אחרת טקסט רגיל.
// כפתור עם url פותח דף, כפתור עם payload נשאר בצ'אט וחוזר אלינו כ-postback
export function composeMessage(text, button) {
  const label = String(button?.text ?? '').slice(0, 20);
  if (!label || !(button.url || button.payload)) return { text };
  const action = button.url
    ? { type: 'web_url', title: label, url: button.url }
    : { type: 'postback', title: label, payload: String(button.payload) };
  const payload = { template_type: 'button', text, buttons: [action] };
  return { attachment: { type: 'template', payload } };
}

// שתי השליחות נבדלות רק בכתובת הנמענת: תגובה מזוהה לפי מזהה התגובה,
// והודעה רגילה לפי מזהה המשתמשת. שאר הבקשה זהה, ולכן היא נכתבת פעם אחת
function postMessage(env, token, igUserId, recipient, message) {
  return callGraph(env, token, `/${igUserId}/messages`, {
    method: 'POST',
    auth: 'header',
    ...jsonBody({ recipient, message }),
  });
}

// תשובה בפרטי למי שהגיבה. מטא מרשה את זה פעם אחת לכל תגובה, עד שבעה ימים
export function sendPrivateReply(env, token, igUserId, commentId, message) {
  return postMessage(env, token, igUserId, { comment_id: commentId }, message);
}

// הודעה למי שכתבה לנו או הגיבה לסטורי. מותר עד 24 שעות מההודעה שלה
export function sendDirectMessage(env, token, igUserId, recipientId, message) {
  return postMessage(env, token, igUserId, { id: recipientId }, message);
}

export function replyToComment(env, token, commentId, text) {
  return callGraph(env, token, `/${commentId}/replies`, {
    method: 'POST',
    query: { message: text },
  });
}

// ---------- חתימה ----------

// כל פנייה שמגיעה מאינסטגרם נבדקת מול חתימה. בלי הבדיקה הזאת כל אחד
// שמכיר את הכתובת יכול לשלוח לנו "תגובה" מזויפת ולגרום לשליחת הודעות
async function hmacHex(secret, payload) {
  const encoder = new TextEncoder();
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const signingKey = await crypto.subtle
    .importKey('raw', encoder.encode(secret), algorithm, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', signingKey, encoder.encode(payload));
  return Array.from(new Uint8Array(mac), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function signatureMatches(secret, rawBody, header) {
  if (!secret || !header?.startsWith(SIGNATURE_PREFIX)) return false;
  const expected = await hmacHex(secret, rawBody);
  return constantTimeEqual(expected, header.slice(SIGNATURE_PREFIX.length));
}

export function constantTimeEqual(a, b) {
  const left = String(a);
  const right = String(b);
  if (left.length !== right.length) return false;
  // ההשוואה עוברת על כל התווים גם אחרי שנמצא הבדל, כדי שזמן התשובה
  // לא יסגיר כמה תווים כבר התאימו
  let mismatch = 0;
  for (let i = 0; i < left.length; i += 1) {
    mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return mismatch === 0;
}
