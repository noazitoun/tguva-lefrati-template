// השרת עצמו. מקבל מאינסטגרם התראה על תגובה, מזהה מילת מפתח, ושולח הודעה פרטית.
import { matchRule, renderTemplate, chooseVariant } from './matcher.js';
import {
  decide, gateDecision, readAnswer,
  openerPayload, openerIdFromPayload, gatePayload, gateRuleFromPayload,
} from './reply.js';
import * as ig from './instagram.js';
import { adminScreen } from './admin.js';
import { privacyPolicyPage, dataDeletionPage, loginPage, escapeHtml, cut } from './pages.js';
import { makeCode, isCode, shortUrl, safeUrl, secureUrl } from './links.js';
import * as alerts from './alerts.js';
import { iconResponse, manifestResponse } from './icon.js';

const HOUR = 3600;
const DAY = 24 * HOUR;
const MAX_ATTEMPTS = 3;
// הזרע של הזכירה. אסור לשנות אותו: אייפון שכבר התחבר זוכר חתימה שנבנתה
// ממנו, ושינוי כאן ינתק אותו ויכריח התחברות מחדש
const COOKIE_SEED = 'nz-admin-v1';
const DRAIN_BATCH = 20;          // תקרת קריאות חוץ לכל הרצה, בגלל התוכנית החינמית
const REFRESH_WHEN_LEFT = 25 * DAY;
const KEEP_FOR = 90 * DAY;

const now = () => Math.floor(Date.now() / 1000);
const html = (body, status = 200) => new Response(body, {
  status, headers: { 'Content-Type': 'text/html; charset=utf-8' },
});

// ---------- הניתוב ----------

// המסלולים הפתוחים, שעונים עוד לפני שהדפדפן שלח סיסמה בכלל: מה שמטא פונה
// אליו, הדפים המשפטיים, הקישורים הקצרים, והאייקון שעל מסך הבית. אין באף
// אחד מהם שום דבר פרטי. מסלול שלא מוכר כאן חוזר כ-null וממשיך אל השער
function openRoute(request, url, env, ctx) {
  const path = url.pathname;
  switch (path) {
    case '/webhook':
      if (request.method === 'GET') return answerChallenge(url, env);
      if (request.method === 'POST') return acceptWebhook(request, env, ctx);
      return null;
    case '/privacy':
      return html(privacyPolicyPage(env));
    case '/data-deletion':
      return html(dataDeletionPage(env));
    case '/callback':
      return finishConnect(url, env);
    case '/manifest.webmanifest':
      return manifestResponse(env);
    case '/icon-180.png':
    case '/icon-512.png':
      return iconResponse(path.slice(1).replace('.png', '')) || null;
    default:
      return path.startsWith('/r/') ? followLink(path.slice(3), env) : null;
  }
}

// המסכים שמאחורי השער. הרשימה הזאת היא גם מה שקובע אילו כתובות קיימות
const GATED = new Set(['/', '/admin', '/connect', '/leads.csv']);

// טופס שנשלח מאתר אחר נדחה. בקשה בלי Origin הגיעה מהדפדפן עצמו, ומותרת
function rejectForeignPost(request, url) {
  if (request.method !== 'POST' || fromOurSite(request, url)) return null;
  return new Response('bad origin', { status: 403 });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    const open = await openRoute(request, url, env, ctx);
    if (open) return open;

    // מסך הכניסה חייב להישאר מחוץ לשער, אחרת אי אפשר להגיע אליו
    if (path === '/login') {
      const foreign = rejectForeignPost(request, url);
      if (foreign) return foreign;
      if (request.method === 'POST') return doLogin(request, env);
      if (await isAdmin(request, env)) return Response.redirect(`${url.origin}/admin`, 303);
      return html(loginPage(env, ''));
    }

    if (!GATED.has(path)) return new Response('לא נמצא', { status: 404 });

    if (!(await isAdmin(request, env))) {
      // לא חלון סיסמה של הדפדפן אלא מסך כניסה אמיתי, כדי שגם האפליקציה
      // שעל מסך הבית תדע לפתוח אותו
      return Response.redirect(`${url.origin}/login`, 303);
    }

    if (path === '/connect') return startConnect(url, env);
    if (path === '/leads.csv') return leadsCsv(env);

    const foreign = rejectForeignPost(request, url);
    if (foreign) return foreign;
    if (request.method === 'POST') return adminAction(request, url, env);
    return renderAdmin(url, env, null);
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      await renewTokenIfDue(env);
      await attachPendingRules(env);
      await drainQueue(env);
      await purgeHistory(env);
    })());
  },
};

// ---------- אינסטגרם מדברת אלינו ----------

// מטא מאמתת את הכתובת פעם אחת, בבקשה שנושאת אתגר. מחזירים לה את האתגר
// רק אם מילת האימות תואמת, בהשוואה שלא מסגירה אותה תו אחרי תו
function answerChallenge(url, env) {
  const asked = url.searchParams;
  const matches = env.VERIFY_TOKEN
    && asked.get('hub.mode') === 'subscribe'
    && ig.constantTimeEqual(asked.get('hub.verify_token') || '', env.VERIFY_TOKEN);
  if (!matches) return new Response('forbidden', { status: 403 });
  return new Response(asked.get('hub.challenge'));
}

async function acceptWebhook(request, env, ctx) {
  const body = await request.text();
  const signature = request.headers.get('X-Hub-Signature-256');
  const signed = await ig.signatureMatches(env.IG_APP_SECRET, body, signature);
  if (!signed) return new Response('bad signature', { status: 401 });
  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    return new Response('bad json', { status: 400 });
  }
  // עונים למטא מיד וממשיכים ברקע. המתנה כאן נספרת אצלה ככישלון מסירה
  ctx.waitUntil(processPayload(payload, env).catch((e) => console.error('webhook', e)));
  return new Response('ok');
}

async function processPayload(payload, env) {
  const s = await loadSettings(env);
  if (!s.token) return;
  const [rulesQ, openersQ] = await Promise.all([
    env.DB.prepare('SELECT * FROM rules WHERE active = 1').all(),
    env.DB.prepare('SELECT * FROM openers ORDER BY position, id').all(),
  ]);
  const rules = rulesQ.results || [];
  const openers = openersQ.results || [];
  const welcome = autoReply(s, 'welcome');
  const fallback = autoReply(s, 'fallback');
  const gate = gateReply(s);
  const ask = askReply(s);
  if (!rules.length && !openers.length && !welcome.active && !fallback.active) return;

  // מטא עוטפת הכול ב-entry, ובכל אחד שני ערוצים נפרדים: changes נושא תגובות
  // על פוסטים, ו-messaging נושא הודעות בצ'אט ותשובות לסטורי
  const entries = payload.entry || [];
  for (const entry of entries) {
    const changes = entry.changes || [];
    for (const change of changes) {
      const v = change.value || {};
      if (change.field !== 'comments' || !v.id || !v.text) continue;
      if (v.from?.id && v.from.id === s.ig_user_id) continue;      // לא עונים לעצמנו
      const rule = matchRule(rules, 'comment', v.media?.id, v.text);
      if (!rule) continue;

      // חוק שדורש עקיבה: מתגובה אין לנו רשות לבדוק, ולכן שולחים כפתור שיחזיר אותה אלינו
      if (rule.require_follow) {
        // ההודעה של האוטומציה עצמה גוברת, ורק אם אין לה נופלים לזו שבהגדרות
        const gateText = rule.no_follow_message || gate.text;
        if (!gateText) continue;
        await enqueue(env, {
          event_id: `g:${v.id}`, source: 'comment', kind: 'gate', rule_id: rule.id, recipient_id: null,
          username: v.from?.username || '', text: v.text,
          payload: {
            text: gateText, button_text: gate.button_text,
            button_payload: gatePayload(rule.id), public_reply: rule.public_reply,
          },
        });
        continue;
      }

      // "קודם מייל": לא שולחים עוד, אלא שואלים לאיזה מייל לשלוח. את המזהה שלה
      // נדע רק מתשובת מטא לשליחה, ולכן הקישור אל החוק נוסע בתוך המשלוח עצמו
      if (rule.lead_first && ask.active && ask.question) {
        await enqueue(env, {
          event_id: `q:${v.id}`, source: 'comment', kind: 'ask', rule_id: null, recipient_id: null,
          username: v.from?.username || '', text: v.text,
          payload: { text: ask.question, public_reply: rule.public_reply, lead_for: rule.id },
        });
        continue;
      }

      await enqueue(env, {
        event_id: v.id, source: 'comment', rule_id: rule.id, recipient_id: null,
        username: v.from?.username || '', text: v.text,
      });
    }

    const conversations = entry.messaging || [];
    for (const m of conversations) {
      const sender = m.sender?.id;
      if (!sender || sender === s.ig_user_id) continue;
      const stamp = m.timestamp || now();

      // לחצה על כפתור בצ'אט
      if (m.postback?.payload) {
        const gateRuleId = gateRuleFromPayload(m.postback.payload);
        if (gateRuleId) {
          const rule = rules.find((r) => r.id === gateRuleId);
          const contact = await touchContact(env, sender, {});
          if (rule) await serveGated(env, s, { rule, contact, sender, stamp, gate, ask, source: 'dm', text: m.postback.title || '', explicit: true });
          continue;
        }

        const opener = openers.find((o) => o.id === openerIdFromPayload(m.postback.payload));
        await touchContact(env, sender, { welcomed: Boolean(opener) });
        if (!opener) continue;
        await enqueue(env, {
          event_id: `o:${sender}:${stamp}`,
          source: 'dm', kind: 'opener', rule_id: null, recipient_id: sender,
          username: '', text: m.postback.title || opener.question,
          payload: { text: opener.message, button_text: opener.button_text, button_url: opener.button_url },
        });
        continue;
      }

      // הד של הודעה ששלחנו בעצמנו, והודעה שנמחקה, חוזרים גם הם לכאן
      const msg = m.message;
      if (!msg?.mid || !msg.text || msg.is_echo || msg.is_deleted) continue;
      // תשובה לסטורי מגיעה באותו ערוץ כמו הודעה רגילה, ורק reply_to מבדיל
      const toStory = Boolean(msg.reply_to?.story);
      const source = toStory ? 'story' : 'dm';
      const rule = matchRule(rules, source, null, msg.text);
      const contact = await touchContact(env, sender, {});
      const plan = decide({ rule, contact, welcome, fallback, at: now() });
      if (!plan) continue;

      // שאלנו אותה פרטים, וזאת התשובה
      if (plan.kind === 'answer') {
        const read = readAnswer({ text: msg.text, expect: ask.expect, tries: contact.ask_tries });
        if (read.ok) {
          await saveAnswer(env, sender, read.value);
          // חיכתה למשהו בתמורה למייל: זה הרגע לשלוח, וההודעה עצמה היא התודה
          const owed = Number(contact?.pending_rule_id || 0);
          if (owed) {
            await clearPending(env, sender);
            await enqueue(env, {
              event_id: `p:${msg.mid}`, source, kind: 'rule', rule_id: owed, recipient_id: sender,
              username: '', text: msg.text,
            });
          } else if (ask.thanks) {
            await enqueue(env, {
              event_id: `t:${msg.mid}`, source, kind: 'thanks', rule_id: null, recipient_id: sender,
              username: '', text: msg.text, payload: { text: ask.thanks },
            });
          }
        } else if (read.retry) {
          await bumpAskTries(env, sender);
          await enqueue(env, {
            event_id: `a:${msg.mid}`, source, kind: 'ask', rule_id: null, recipient_id: sender,
            username: '', text: msg.text, payload: { text: ask.retry_text || ask.question },
          });
        } else {
          await saveAnswer(env, sender, '');       // מרפים, כדי לא להיתקע עליה
          await clearPending(env, sender);         // ובלי מייל אין שליחה, אחרת התנאי חסר משמעות
        }
        continue;
      }

      if (plan.kind === 'rule') {
        const theRule = rules.find((r) => r.id === plan.rule_id);
        if (plan.require_follow) {
          await serveGated(env, s, { rule: theRule, contact, sender, stamp, gate, ask, source, text: msg.text, mid: msg.mid, explicit: false });
          continue;
        }
        // "קודם מייל": שואלים, והחוק נשלח ברגע שהיא עונה
        if (plan.lead_first) {
          const asked = await askForDetails(env, {
            sender, contact, ask, source, stamp, text: msg.text, leadFor: plan.rule_id,
          });
          if (asked) continue;
          // לא שאלנו, כי כבר ענתה פעם או שהשאלה כבויה. אז לא מונעים ממנה את מה שביקשה
        }
        await enqueue(env, {
          event_id: msg.mid, source, kind: 'rule', rule_id: plan.rule_id, recipient_id: sender,
          username: '', text: msg.text,
        });
        if (plan.ask_lead) await askForDetails(env, { sender, contact, ask, source, stamp, text: msg.text });
        continue;
      }

      // פתיחה או ברירת מחדל. מסמנים מיד, כדי שלא תקבל את זה פעמיים
      if (plan.kind === 'welcome') await markContact(env, sender, 'welcomed_at');
      else await markContact(env, sender, 'fallback_at');
      await enqueue(env, {
        event_id: `${plan.kind}:${msg.mid}`, source, kind: plan.kind, rule_id: null, recipient_id: sender,
        username: '', text: msg.text,
        payload: { text: plan.text, button_text: plan.button_text, button_url: plan.button_url },
      });
    }
  }
  await drainQueue(env);
}

// חוק שדורש עקיבה: בודקים במטא, ואז שולחים או מבקשים ממנה לעקוב
async function serveGated(env, s, o) {
  const { rule, contact, sender, stamp, gate, ask, source, text, mid, explicit } = o;
  const check = await ig.checkFollows(env, s.token, sender);
  await setFollows(env, sender, check.follows);
  const d = gateDecision({ follows: check.follows, error: check.error, contact, at: now(), explicit });

  if (d.action === 'quiet') return;

  if (d.action === 'nudge') {
    const gateText = rule.no_follow_message || gate.text;
    if (!gateText) return;
    await setGated(env, sender);
    await enqueue(env, {
      event_id: `g:${sender}:${mid || stamp}`, source, kind: 'gate', rule_id: rule.id, recipient_id: sender,
      username: check.username || '', text,
      payload: { text: gateText, button_text: gate.button_text, button_payload: gatePayload(rule.id) },
    });
    return;
  }

  if (d.reason === 'check_failed') {
    await alerts.raise(env, 'follow_check',
      `לא הצלחתי לבדוק אם היא עוקבת, ולכן שלחתי לה בכל זאת. הסיבה: ${check.error}`, s.alert_webhook);
  }
  // עברה את השער. אם האוטומציה מבקשת מייל קודם, זה הרגע לשאול ולא לשלוח
  if (rule.lead_first) {
    const asked = await askForDetails(env, {
      sender, contact, ask, source, stamp: mid || stamp, text, leadFor: rule.id,
    });
    if (asked) return;
  }
  await enqueue(env, {
    event_id: `d:${sender}:${mid || stamp}`, source, kind: 'rule', rule_id: rule.id, recipient_id: sender,
    username: check.username || '', text,
  });
  if (rule.ask_lead) await askForDetails(env, { sender, contact, ask, source, stamp: mid || stamp, text });
}

// שאלת הפרטים נשלחת פעם אחת לכל אדם, ורק אם עוד לא ענתה
// מחזירה אם שאלנו בפועל, כי "קודם מייל" חייב לדעת אם להמתין או לשלוח מיד
async function askForDetails(env, { sender, contact, ask, source, stamp, text, leadFor }) {
  if (!ask.active || !ask.question) return false;
  if (contact?.answer_at || contact?.asked_at) return false;
  await setAsked(env, sender, leadFor);
  await enqueue(env, {
    event_id: `a:${sender}:${stamp}`, source, kind: 'ask', rule_id: null, recipient_id: sender,
    username: '', text, payload: { text: ask.question },
  });
  return true;
}

// מזהה האירוע הוא המפתח, ולכן אותה תגובה לא תישלח פעמיים
function enqueue(env, e) {
  return env.DB.prepare(
    `INSERT OR IGNORE INTO sends
     (event_id, source, kind, rule_id, recipient_id, username, incoming_text, payload, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
  ).bind(
    e.event_id, e.source, e.kind || 'rule', e.rule_id, e.recipient_id, e.username,
    cut(e.text || '', 300), e.payload ? JSON.stringify(e.payload) : null, now(),
  ).run();
}

// הודעת הפתיחה ותשובת ברירת המחדל יושבות בהגדרות, ולא בטבלת החוקים
function autoReply(s, prefix) {
  return {
    active: s[`${prefix}_active`] === '1' && Boolean(s[`${prefix}_text`]),
    text: s[`${prefix}_text`] || '',
    button_text: s[`${prefix}_button_text`] || '',
    button_url: s[`${prefix}_button_url`] || '',
  };
}

// הבקשה לעקוב. טקסט אחד וכפתור אחד, שמשמשים בכל המקרים
function gateReply(s) {
  const text = s.gate_text || '';
  return {
    active: Boolean(text),
    text,
    button_text: s.gate_button_text || 'עקבתי, שלחי לי',
  };
}

// שאלת הפרטים אחרי שליחה
function askReply(s) {
  const question = s.ask_question || '';
  return {
    active: s.ask_active === '1' && Boolean(question),
    question,
    thanks: s.ask_thanks || '',
    retry_text: s.ask_retry_text || '',
    expect: s.ask_expect === 'email' ? 'email' : 'any',
  };
}

// מעדכן את מי שכתבה, ומחזיר את מה שידענו עליה לפני ההודעה הזאת
async function touchContact(env, igsid, opts = {}) {
  const t = now();
  const prev = await env.DB.prepare('SELECT * FROM contacts WHERE igsid = ?').bind(igsid).first();
  if (prev) {
    await env.DB.prepare('UPDATE contacts SET last_seen_at = ?, messages = messages + 1 WHERE igsid = ?')
      .bind(t, igsid).run();
  } else {
    await env.DB.prepare('INSERT INTO contacts (igsid, first_seen_at, last_seen_at, messages) VALUES (?, ?, ?, 1)')
      .bind(igsid, t, t).run();
  }
  if (opts.welcomed) await markContact(env, igsid, 'welcomed_at');
  return {
    isNew: !prev,
    welcomed_at: prev?.welcomed_at || null,
    fallback_at: prev?.fallback_at || null,
    gated_at: prev?.gated_at || null,
    asked_at: prev?.asked_at || null,
    answer_at: prev?.answer_at || null,
    ask_tries: prev?.ask_tries || 0,
    follows: prev?.follows ?? null,
  };
}

const STAMP_COLUMNS = ['welcomed_at', 'fallback_at', 'gated_at', 'asked_at'];

function markContact(env, igsid, column) {
  const col = STAMP_COLUMNS.includes(column) ? column : 'fallback_at';
  return env.DB.prepare(`UPDATE contacts SET ${col} = ? WHERE igsid = ?`).bind(now(), igsid).run();
}

const setGated = (env, igsid) => markContact(env, igsid, 'gated_at');
// מסמנים שנשאלה, ואיתה מה שיישלח לה כשתענה
function setAsked(env, igsid, pendingRuleId) {
  return env.DB.prepare('UPDATE contacts SET asked_at = ?, pending_rule_id = ? WHERE igsid = ?')
    .bind(now(), pendingRuleId || null, igsid).run();
}

function clearPending(env, igsid) {
  return env.DB.prepare('UPDATE contacts SET pending_rule_id = NULL WHERE igsid = ?').bind(igsid).run();
}

// שאלנו אותה מתוך תגובה, ולכן הכרנו אותה רק עכשיו. בלי שורה כזאת אין לאן לתלות
// את מה שהבטחנו לה
function ensureContact(env, igsid) {
  const t = now();
  return env.DB.prepare(
    'INSERT OR IGNORE INTO contacts (igsid, first_seen_at, last_seen_at, messages) VALUES (?, ?, ?, 0)',
  ).bind(igsid, t, t).run();
}

// מה שראינו בבדיקה האחרונה. ריק אומר שלא הצלחנו לבדוק
function setFollows(env, igsid, follows) {
  if (follows !== true && follows !== false) return Promise.resolve();
  return env.DB.prepare('UPDATE contacts SET follows = ?, follows_at = ? WHERE igsid = ?')
    .bind(follows ? 1 : 0, now(), igsid).run();
}

function saveAnswer(env, igsid, value) {
  return env.DB.prepare('UPDATE contacts SET answer = ?, answer_at = ? WHERE igsid = ?')
    .bind(value || null, now(), igsid).run();
}

function bumpAskTries(env, igsid) {
  return env.DB.prepare('UPDATE contacts SET ask_tries = ask_tries + 1 WHERE igsid = ?').bind(igsid).run();
}

// ---------- חוק שמחכה לפוסט הבא ----------

// נקרא כל חמש דקות. מחפש פוסט או ריל שעלה אחרי שהיא סימנה "הפוסט הבא",
// ומחבר אליו את החוקים שממתינים. אם סימנה כמה, כולם מתחברים לאותו פוסט.
async function attachPendingRules(env) {
  const { results } = await env.DB
    .prepare('SELECT id, pending_since FROM rules WHERE pending_next = 1').all();
  const waiting = results || [];
  if (!waiting.length) return;

  const s = await loadSettings(env);
  if (!s.token) return;

  let media = [];
  try { media = await ig.listMedia(env, s.token, s.ig_user_id); } catch { return; }

  const since = Math.min(...waiting.map((r) => Number(r.pending_since || 0) || now()));
  const fresh = media
    .filter((m) => m.id && m.timestamp && Date.parse(m.timestamp) / 1000 > since)
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  const target = fresh[0];
  if (!target) return;

  const label = (ig.isTrialReel(target) ? 'נסיוני: ' : '')
    + cut((target.caption || target.media_type || '').replace(/\s+/g, ' '), 40);
  const thumb = target.thumbnail_url || target.media_url || '';
  for (const r of waiting) {
    if (Number(r.pending_since || 0) > Date.parse(target.timestamp) / 1000) continue;
    await env.DB.prepare(
      'UPDATE rules SET media_id = ?, media_label = ?, media_thumb = ?, pending_next = 0 WHERE id = ?',
    ).bind(target.id, label || null, thumb || null, r.id).run();
  }
  await alerts.raise(env, 'rule_attached',
    `האוטומציה שחיכתה לפוסט הבא התחברה עכשיו אל: ${label || target.id}`, s.alert_webhook);
}

// ---------- התור ----------

async function drainQueue(env) {
  const s = await loadSettings(env);
  if (!s.token) return;

  const cap = Number(env.MAX_PER_HOUR || 150);
  const lastHour = await env.DB
    .prepare("SELECT COUNT(*) AS c FROM sends WHERE status = 'sent' AND sent_at > ?")
    .bind(now() - HOUR).first();
  const room = Math.max(0, cap - (lastHour?.c || 0));
  if (!room) return;

  const { results } = await env.DB
    .prepare("SELECT * FROM sends WHERE status = 'pending' ORDER BY created_at ASC, rowid ASC LIMIT ?")
    .bind(Math.min(room, DRAIN_BATCH)).all();

  for (const row of results) {
    try {
      await deliverOne(env, s, row);
    } catch (e) {
      const attempts = row.attempts + 1;
      const failed = attempts >= MAX_ATTEMPTS;
      await env.DB.prepare('UPDATE sends SET attempts = ?, status = ?, error = ? WHERE event_id = ?')
        .bind(attempts, failed ? 'failed' : 'pending', String(e.message).slice(0, 300), row.event_id).run();
      if (failed) {
        await alerts.raise(env, 'send_failed',
          `שליחה נכשלה שלוש פעמים ונעצרה. הסיבה: ${String(e.message).slice(0, 200)}`, s.alert_webhook);
      }
    }
  }
}

// ההודעה מגיעה מחוק, או מהגדרה של פתיחה, ברירת מחדל או שאלה
async function resolvePlan(env, row) {
  // שליחה שיש לה הודעה משלה, כמו בקשה לעקוב או שאלת פרטים, גוברת על החוק
  if (row.payload) {
    try {
      const p = JSON.parse(row.payload);
      if (!p.text) return null;
      return {
        id: null, text: p.text, button_text: p.button_text || '',
        button_url: p.button_url || '', button_payload: p.button_payload || '',
        public_reply: p.public_reply || null, lead_for: Number(p.lead_for || 0),
      };
    } catch { return null; }
  }

  if (row.rule_id) {
    const rule = await env.DB.prepare('SELECT * FROM rules WHERE id = ?').bind(row.rule_id).first();
    if (!rule) return null;
    return {
      id: rule.id, text: rule.message, button_text: rule.button_text,
      button_url: rule.button_url, public_reply: rule.public_reply,
    };
  }
  return null;
}

async function deliverOne(env, s, row) {
  const plan = await resolvePlan(env, row);
  if (!plan) {
    await env.DB.prepare("UPDATE sends SET status = 'failed', error = ? WHERE event_id = ?")
      .bind('ההגדרה נמחקה', row.event_id).run();
    return;
  }

  const username = row.username || (row.recipient_id ? await ig.lookupUsername(env, s.token, row.recipient_id) : '');
  let text = renderTemplate(plan.text, { username: username || '' });
  let button = null;

  // כפתור שנשאר בצ'אט: אין לו כתובת, ולכן אין מה לקצר ואין מה לספור
  if (plan.button_payload) {
    button = { text: plan.button_text || 'שלחי לי', payload: plan.button_payload };
    return finishSend(env, s, row, text, button, plan, username);
  }

  // הקישור עובר דרך השרת שלנו, כדי לדעת מי לחצה בפועל
  const target = safeUrl(plan.button_url) || firstUrl(text);
  if (target && s.base_url) {
    const code = makeCode();
    await env.DB.prepare('INSERT INTO links (code, rule_id, event_id, url, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(code, plan.id, row.event_id, target, now()).run();
    const tracked = shortUrl(s.base_url, code);
    if (safeUrl(plan.button_url)) button = { text: plan.button_text || 'לצפייה', url: tracked };
    else text = text.replace(target, tracked);
  } else if (safeUrl(plan.button_url)) {
    button = { text: plan.button_text || 'לצפייה', url: safeUrl(plan.button_url) };
  }

  return finishSend(env, s, row, text, button, plan, username);
}

async function finishSend(env, s, row, text, button, plan, username) {
  const target = row.source === 'comment' ? row.event_id.replace(/^g:/, '') : null;
  const message = ig.composeMessage(text, button);

  const deliver = async (payload) => {
    if (row.source === 'comment') return ig.sendPrivateReply(env, s.token, s.ig_user_id, target, payload);
    return ig.sendDirectMessage(env, s.token, s.ig_user_id, row.recipient_id, payload);
  };

  let res;
  try {
    res = await deliver(message);
  } catch (e) {
    // אם מטא דחתה את הכפתור, שולחים טקסט כדי שלא תישאר בלי כלום
    if (!button) throw e;
    const plain = ig.composeMessage(button.url ? `${text}\n${button.url}` : text, null);
    res = await deliver(plain);
  }

  // שאלנו אותה מייל מתוך תגובה. מטא מחזירה בתשובה את המזהה שלה, וזה הרגע
  // היחיד שבו אנחנו יכולים לקשור בינה לבין מה שהבטחנו לשלוח
  if (plan.lead_for && res?.recipient_id) {
    await ensureContact(env, res.recipient_id);
    await setAsked(env, res.recipient_id, plan.lead_for);
  }

  await env.DB.prepare("UPDATE sends SET status = 'sent', sent_at = ?, username = ?, error = NULL WHERE event_id = ?")
    .bind(now(), username || row.username || '', row.event_id).run();

  if (row.source === 'comment' && plan.public_reply) {
    const reply = chooseVariant(plan.public_reply);
    if (reply) {
      try { await ig.replyToComment(env, s.token, target, reply); } catch (e) { console.error('public reply', e); }
    }
  }
}

function firstUrl(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>"']+/);
  return m ? safeUrl(m[0]) : null;
}

// ---------- קישורים וקליקים ----------

async function followLink(code, env) {
  if (!isCode(code)) return html(notFoundPage(), 404);
  const row = await env.DB.prepare('SELECT url FROM links WHERE code = ?').bind(code).first();
  if (!row) return html(notFoundPage(), 404);
  const t = now();
  await env.DB.prepare(
    'UPDATE links SET clicks = clicks + 1, first_click_at = COALESCE(first_click_at, ?), last_click_at = ? WHERE code = ?',
  ).bind(t, t, code).run();
  return Response.redirect(row.url, 302);
}

function notFoundPage() {
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<title>הקישור לא נמצא</title><style>body{font-family:system-ui;background:#fbf7f4;color:#3b3330;
display:grid;place-items:center;height:100vh;margin:0;text-align:center}</style></head>
<body><div><h1>הקישור הזה לא תקף</h1><p>אם קיבלת אותו בהודעה, כדאי לכתוב לי ואשלח שוב</p></div></body></html>`;
}

// ---------- חיבור החשבון ----------

async function startConnect(url, env) {
  const state = makeCode(16);
  await setSetting(env, 'oauth_state', state);
  await setSetting(env, 'base_url', url.origin);
  return Response.redirect(ig.consentUrl(env, `${url.origin}/callback`, state), 302);
}

async function finishConnect(url, env) {
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const expected = (await loadSettings(env)).oauth_state;
  if (!code) return html(simplePage('החיבור בוטל', 'אפשר לנסות שוב מדף הניהול'), 400);
  if (!expected || !state || !ig.constantTimeEqual(state, expected)) {
    return html(simplePage('הבקשה לא תקפה', 'כדאי להתחיל את החיבור מחדש מדף הניהול'), 400);
  }
  try {
    const { token, expires_in } = await ig.redeemCode(env, code, `${url.origin}/callback`);
    // זה מסלול ההתחברות של אינסטגרם, ולכן האסימון תמיד IGAA ו-/me נכון
    const me = await ig.getMe(env, token);
    await setSetting(env, 'token', token);
    await setSetting(env, 'token_expires_at', String(now() + Number(expires_in)));
    await setSetting(env, 'ig_user_id', String(me.user_id || ''));
    await setSetting(env, 'username', me.username || '');
    await setSetting(env, 'oauth_state', '');
    try { await ig.subscribeWebhooks(env, token, me.user_id); } catch (e) { console.error('subscribe', e); }
    return html(simplePage('מחובר', 'אפשר לחזור לדף הניהול ולהוסיף אוטומציה'));
  } catch (e) {
    return html(simplePage('החיבור נכשל', String(e.message).slice(0, 300)), 400);
  }
}

function simplePage(title, body) {
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<title>${escapeHtml(title)}</title><style>body{font-family:system-ui;background:#fbf7f4;color:#3b3330;
display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;padding:20px}
a{color:#b46255}</style></head><body><div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(body)}</p>
<p><a href="/admin">לדף הניהול</a></p></div></body></html>`;
}

async function renewTokenIfDue(env) {
  const s = await loadSettings(env);
  if (!s.token) return;
  // הרשאה שלא פגה לעולם: אם נגרר אליה תאריך תוקף ממערכת קודמת, מוחקים אותו,
  // אחרת המסך יתחיל להתריע סתם, ובעלת החשבון תחשוב שעליה להתחבר מחדש
  if (ig.neverExpires(s.token)) {
    if (s.token_expires_at) await setSetting(env, 'token_expires_at', '');
    return;
  }
  if (!s.token_expires_at) return;
  const left = Number(s.token_expires_at) - now();
  if (left > REFRESH_WHEN_LEFT) return;
  try {
    const { token, expires_in } = await ig.renewToken(s.token);
    await setSetting(env, 'token', token);
    await setSetting(env, 'token_expires_at', String(now() + Number(expires_in)));
  } catch (e) {
    await alerts.raise(env, 'token',
      `חידוש ההרשאה של אינסטגרם נכשל, ונשארו ${Math.round(left / DAY)} יום. צריך להתחבר מחדש מדף הניהול`,
      s.alert_webhook);
  }
}

function purgeHistory(env) {
  const cutoff = now() - KEEP_FOR;
  return env.DB.batch([
    env.DB.prepare('DELETE FROM sends WHERE created_at < ?').bind(cutoff),
    env.DB.prepare('DELETE FROM links WHERE created_at < ?').bind(cutoff),
    env.DB.prepare('DELETE FROM alerts WHERE created_at < ?').bind(cutoff),
    env.DB.prepare('DELETE FROM contacts WHERE last_seen_at < ?').bind(cutoff),
  ]);
}

// ---------- דף הניהול ----------

async function renderAdmin(url, env, flash) {
  await setSetting(env, 'base_url', url.origin);
  const s = await loadSettings(env);

  const [rulesQ, recentQ, pendingQ, sentQ, clickQ, alertsQ, openersQ, contactsQ, leadsQ, leadCountQ] = await Promise.all([
    env.DB.prepare('SELECT * FROM rules ORDER BY active DESC, id DESC').all(),
    env.DB.prepare(
      `SELECT s.*, (SELECT COUNT(*) FROM links l WHERE l.event_id = s.event_id AND l.clicks > 0) AS clicked
       FROM sends s ORDER BY s.created_at DESC LIMIT 20`,
    ).all(),
    env.DB.prepare("SELECT COUNT(*) AS c FROM sends WHERE status = 'pending'").first(),
    env.DB.prepare("SELECT rule_id, COUNT(*) AS c FROM sends WHERE status = 'sent' AND kind = 'rule' GROUP BY rule_id").all(),
    env.DB.prepare('SELECT rule_id, COUNT(*) AS c FROM links WHERE clicks > 0 GROUP BY rule_id').all(),
    alerts.openAlerts(env),
    env.DB.prepare('SELECT * FROM openers ORDER BY position, id').all(),
    env.DB.prepare('SELECT COUNT(*) AS c FROM contacts').first(),
    env.DB.prepare(
      `SELECT username, answer, answer_at, follows FROM contacts
       WHERE answer IS NOT NULL AND answer <> '' ORDER BY answer_at DESC LIMIT 15`,
    ).all(),
    env.DB.prepare("SELECT COUNT(*) AS c FROM contacts WHERE answer IS NOT NULL AND answer <> ''").first(),
  ]);

  const statsByRule = {};
  for (const r of sentQ.results || []) statsByRule[r.rule_id] = { sent: r.c, clicked: 0 };
  for (const r of clickQ.results || []) {
    statsByRule[r.rule_id] = { sent: statsByRule[r.rule_id]?.sent || 0, clicked: r.c };
  }

  let media = [];
  let mediaError = '';
  if (s.token) {
    try { media = await ig.listMedia(env, s.token, s.ig_user_id); } catch (e) { mediaError = String(e.message).slice(0, 200); }
  }

  return html(adminScreen({
    view: url.searchParams.get('view') || 'new',
    settings: s,
    rules: rulesQ.results || [],
    statsByRule,
    recent: recentQ.results || [],
    pending: pendingQ?.c || 0,
    media,
    mediaError,
    alerts: alertsQ.results || [],
    openers: openersQ.results || [],
    contacts: contactsQ?.c || 0,
    leads: leadsQ.results || [],
    leadCount: leadCountQ?.c || 0,
    flash,
    baseUrl: url.origin,
  }));
}

async function adminAction(request, url, env) {
  const form = await request.formData();
  const action = form.get('action');

  if (action === 'add_rule') {
    const keywords = String(form.get('keywords') || '').trim();
    const message = String(form.get('message') || '').trim();
    if (!keywords || !message) return renderAdmin(url, env, { text: 'צריך מילת מפתח והודעה', bad: true });

    const buttonUrl = secureUrl(form.get('button_url'));
    if (form.get('button_url') && !buttonUrl) {
      return renderAdmin(url, env, { text: 'הקישור של הכפתור צריך להתחיל ב-https://', bad: true });
    }

    const source = ['comment', 'story', 'dm'].includes(form.get('source')) ? form.get('source') : 'comment';

    // בחירה אחת במקום שתיים: "all", "next", או מזהה של פוסט מהרשימה.
    // שתי בחירות נפרדות בלבלו, ולכן אין יותר מצב של "בחרת פוסט אחד בלי לסמן איזה"
    // off, before, after. טופס ישן ששלח ask_lead נחשב "after", כדי שלא יישבר
    const lead = String(form.get('lead') || (form.get('ask_lead') ? 'after' : 'off'));
    const noFollow = String(form.get('no_follow_message') || '').trim().slice(0, 900);
    const target = String(form.get('target') || 'all');
    let mediaId = '';
    let label = '';
    let thumb = '';
    let pendingNext = 0;

    if (source === 'comment' && target === 'next') {
      pendingNext = 1;
    } else if (source === 'comment' && target !== 'all') {
      mediaId = target;
      const st = await loadSettings(env);
      try {
        const media = await ig.listMedia(env, st.token, st.ig_user_id);
        const hit = media.find((m) => m.id === mediaId);
        if (!hit) return renderAdmin(url, env, { text: 'הפוסט הזה לא נמצא בחשבון', bad: true });
        label = (ig.isTrialReel(hit) ? 'נסיוני: ' : '')
          + cut((hit.caption || hit.media_type || '').replace(/\s+/g, ' '), 40);
        thumb = hit.thumbnail_url || hit.media_url || '';
      } catch (e) {
        return renderAdmin(url, env, { text: `לא הצלחתי לקרוא את הפוסטים: ${String(e.message).slice(0, 120)}`, bad: true });
      }
    }

    await env.DB.prepare(
      `INSERT INTO rules (source, keywords, fuzzy, media_id, media_label, media_thumb,
        message, button_text, button_url, public_reply,
        pending_next, pending_since, require_follow, no_follow_message, ask_lead, lead_first,
        active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    ).bind(
      source, keywords, form.get('fuzzy') ? 1 : 0, mediaId || null, label || null, thumb || null,
      message, String(form.get('button_text') || '').slice(0, 20) || null, buttonUrl || null,
      String(form.get('public_reply') || '').trim() || null,
      pendingNext, pendingNext ? now() : null,
      form.get('require_follow') ? 1 : 0, noFollow || null,
      lead === 'after' ? 1 : 0, lead === 'before' ? 1 : 0, now(),
    ).run();

    if (pendingNext) {
      return renderAdmin(url, env, { text: 'האוטומציה נוספה וממתינה. ברגע שתעלי פוסט חדש היא תתחבר אליו לבד' });
    }
    return renderAdmin(url, env, { text: 'האוטומציה נוספה ופעילה' });
  }

  if (action === 'toggle_rule') {
    await env.DB.prepare('UPDATE rules SET active = 1 - active WHERE id = ?').bind(form.get('id')).run();
    return renderAdmin(url, env, { text: 'עודכן' });
  }

  if (action === 'delete_rule') {
    await env.DB.prepare('DELETE FROM rules WHERE id = ?').bind(form.get('id')).run();
    return renderAdmin(url, env, { text: 'האוטומציה נמחקה' });
  }

  if (action === 'save_welcome' || action === 'save_fallback') {
    const prefix = action === 'save_welcome' ? 'welcome' : 'fallback';
    const text = String(form.get('text') || '').trim();
    const buttonUrl = form.get('button_url') ? secureUrl(form.get('button_url')) : '';
    if (form.get('button_url') && !buttonUrl) {
      return renderAdmin(url, env, { text: 'הקישור של הכפתור צריך להתחיל ב-https://', bad: true });
    }
    await setSetting(env, `${prefix}_text`, text);
    await setSetting(env, `${prefix}_button_text`, String(form.get('button_text') || '').slice(0, 20));
    await setSetting(env, `${prefix}_button_url`, buttonUrl || '');
    await setSetting(env, `${prefix}_active`, form.get('active') && text ? '1' : '0');
    if (!text) return renderAdmin(url, env, { text: 'ההודעה ריקה, ולכן זה כובה' });
    return renderAdmin(url, env, { text: form.get('active') ? 'נשמר ופעיל' : 'נשמר, כרגע כבוי' });
  }

  if (action === 'save_openers') {
    const items = [];
    for (let i = 1; i <= 4; i++) {
      const question = String(form.get(`q${i}`) || '').trim();
      const message = String(form.get(`m${i}`) || '').trim();
      if (!question && !message) continue;
      if (!question || !message) {
        return renderAdmin(url, env, { text: `בשאלה ${i} צריך גם שאלה וגם תשובה`, bad: true });
      }
      const buttonUrl = form.get(`bu${i}`) ? secureUrl(form.get(`bu${i}`)) : '';
      if (form.get(`bu${i}`) && !buttonUrl) {
        return renderAdmin(url, env, { text: `הקישור בשאלה ${i} צריך להתחיל ב-https://`, bad: true });
      }
      items.push({
        question: question.slice(0, 80),
        message,
        button_text: String(form.get(`bt${i}`) || '').slice(0, 20),
        button_url: buttonUrl,
      });
    }

    await env.DB.prepare('DELETE FROM openers').run();
    let pos = 0;
    for (const it of items) {
      await env.DB.prepare(
        'INSERT INTO openers (question, message, button_text, button_url, position, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(it.question, it.message, it.button_text || null, it.button_url || null, pos++, now()).run();
    }

    const s = await loadSettings(env);
    if (!s.token) return renderAdmin(url, env, { text: 'נשמר אצלך. אחרי חיבור אינסטגרם השאלות יעלו לצ׳אט', bad: true });
    const { results: saved } = await env.DB.prepare('SELECT id, question FROM openers ORDER BY position, id').all();
    try {
      await ig.setIceBreakers(env, s.token,
        (saved || []).map((o) => ({ question: o.question, payload: openerPayload(o.id) })), s.ig_user_id);
      return renderAdmin(url, env, {
        text: (saved || []).length ? 'השאלות נשמרו ועלו לצ׳אט באינסטגרם' : 'השאלות הוסרו מהצ׳אט',
      });
    } catch (e) {
      return renderAdmin(url, env, {
        text: `נשמר אצלך, אבל מטא לא קיבלה את השאלות: ${String(e.message).slice(0, 160)}`, bad: true,
      });
    }
  }

  if (action === 'save_gate') {
    const text = String(form.get('text') || '').trim();
    await setSetting(env, 'gate_text', text);
    await setSetting(env, 'gate_button_text', String(form.get('button_text') || '').slice(0, 20) || 'עקבתי, שלחי לי');
    if (!text) return renderAdmin(url, env, { text: 'בלי טקסט אין מה לשלוח, ולכן אוטומציות שדורשות עקיבה לא יענו', bad: true });
    return renderAdmin(url, env, { text: 'נשמר' });
  }

  if (action === 'save_ask') {
    const question = String(form.get('question') || '').trim();
    await setSetting(env, 'ask_question', question);
    await setSetting(env, 'ask_thanks', String(form.get('thanks') || '').trim());
    await setSetting(env, 'ask_retry_text', String(form.get('retry_text') || '').trim());
    await setSetting(env, 'ask_expect', form.get('expect') === 'email' ? 'email' : 'any');
    await setSetting(env, 'ask_active', form.get('active') && question ? '1' : '0');
    if (!question) return renderAdmin(url, env, { text: 'השאלה ריקה, ולכן זה כובה' });
    return renderAdmin(url, env, { text: form.get('active') ? 'נשמר ופעיל' : 'נשמר, כרגע כבוי' });
  }

  if (action === 'set_webhook') {
    const w = form.get('alert_webhook') ? secureUrl(form.get('alert_webhook')) : '';
    if (form.get('alert_webhook') && !w) {
      return renderAdmin(url, env, { text: 'הכתובת להתראות צריכה להתחיל ב-https://', bad: true });
    }
    await setSetting(env, 'alert_webhook', w || '');
    return renderAdmin(url, env, { text: 'נשמר' });
  }

  if (action === 'clear_alerts') {
    await alerts.clearAlerts(env);
    return renderAdmin(url, env, { text: 'ההתראות סומנו כטופלו' });
  }

  return renderAdmin(url, env, { text: 'פעולה לא מוכרת', bad: true });
}

// ---------- ייצוא הלידים ----------

const csvCell = (v) => {
  const t = String(v ?? '');
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

const csvDate = (sec) => (sec ? new Date(Number(sec) * 1000).toISOString().slice(0, 16).replace('T', ' ') : '');

async function leadsCsv(env) {
  const exported = await env.DB.prepare(
    `SELECT username, answer, answer_at, follows, messages, first_seen_at, last_seen_at
     FROM contacts WHERE answer IS NOT NULL AND answer <> '' ORDER BY answer_at DESC`,
  ).all();
  const results = exported.results;

  const head = ['שם באינסטגרם', 'מה שענתה', 'מתי ענתה', 'עוקבת', 'הודעות', 'ראשון', 'אחרון'];
  const lines = [head.join(',')];
  for (const r of results || []) {
    lines.push([
      r.username || '', r.answer || '', csvDate(r.answer_at),
      r.follows === 1 ? 'כן' : (r.follows === 0 ? 'לא' : ''),
      r.messages ?? '', csvDate(r.first_seen_at), csvDate(r.last_seen_at),
    ].map(csvCell).join(','));
  }

  // ה-BOM בהתחלה הוא מה שגורם לאקסל במק לפתוח עברית נכון
  return new Response('\ufeff' + lines.join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}

// ---------- הגדרות וזיהוי ----------

async function loadSettings(env) {
  const rows = await env.DB.prepare('SELECT key, value FROM settings').all();
  const settings = {};
  for (const row of rows.results || []) settings[row.key] = row.value;
  return settings;
}

function setSetting(env, key, value) {
  return env.DB
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .bind(key, String(value)).run();
}

// הזכירה היא חתימה של הסיסמה, לא הסיסמה עצמה. השם והתוכן קבועים ואינם
// משתנים בין גרסאות, כך שאייפון שכבר זוכר אותה לא יבקש להתחבר שוב.
async function adminCookieValue(env) {
  const encoder = new TextEncoder();
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const signingKey = await crypto.subtle
    .importKey('raw', encoder.encode(env.ADMIN_PASSWORD), algorithm, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', signingKey, encoder.encode(COOKIE_SEED));
  return Array.from(new Uint8Array(mac), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function isAdmin(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  // קודם הזכירה. אייפון לא יודע להציג חלון סיסמה של דפדפן באפליקציה שבמסך
  // הבית, ולכן בלי זה האפליקציה נפתחת ריקה
  const cookie = request.headers.get('Cookie') || '';
  const m = /(?:^|;\s*)nz_admin=([a-f0-9]{64})/.exec(cookie);
  if (m && ig.constantTimeEqual(m[1], await adminCookieValue(env))) return true;
  // ואז חלון הסיסמה של הדפדפן, למי שכבר פתוח אצלה
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Basic ')) return false;
  let pair;
  try {
    const bytes = Uint8Array.from(atob(auth.slice(6)), (ch) => ch.charCodeAt(0));
    pair = new TextDecoder().decode(bytes);
  } catch {
    return false;
  }
  // הפורמט הוא "משתמש:סיסמה", ושם המשתמש לא מעניין אותנו
  return ig.constantTimeEqual(pair.slice(pair.indexOf(':') + 1), env.ADMIN_PASSWORD);
}

async function doLogin(request, env) {
  const form = await request.formData();
  const password = String(form.get('password') || '');
  if (!env.ADMIN_PASSWORD || !ig.constantTimeEqual(password, env.ADMIN_PASSWORD)) {
    return html(loginPage(env, 'הסיסמה לא נכונה'), 401);
  }
  const value = await adminCookieValue(env);
  return new Response(null, {
    status: 303,
    headers: {
      Location: '/admin',
      'Set-Cookie': `nz_admin=${value}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`,
    },
  });
}

// בקשה בלי Origin כלל הגיעה מהדפדפן עצמו ולא מאתר אחר, ולכן היא מותרת
function fromOurSite(request, url) {
  const from = request.headers.get('Origin');
  return from === null || from === '' || from === url.origin;
}
