// התראה כשמשהו נשבר, כדי שלא נגלה את זה מהעוקבות.

const HOUR = 3600;
const now = () => Math.floor(Date.now() / 1000);

export async function raise(env, kind, message, webhook) {
  const recent = await env.DB
    .prepare('SELECT id FROM alerts WHERE kind = ? AND cleared_at IS NULL AND created_at > ? LIMIT 1')
    .bind(kind, now() - HOUR)
    .first();
  if (recent) return false;  // לא מציפים באותה תקלה

  await env.DB
    .prepare('INSERT INTO alerts (kind, message, created_at) VALUES (?, ?, ?)')
    .bind(kind, String(message).slice(0, 500), now())
    .run();

  if (webhook) {
    try {
      await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'תגובה לפרטי', kind, message: String(message).slice(0, 500) }),
      });
    } catch { /* אם ההתראה נכשלה, היא עדיין מופיעה בדף הניהול */ }
  }
  return true;
}

export function openAlerts(env) {
  return env.DB
    .prepare('SELECT * FROM alerts WHERE cleared_at IS NULL ORDER BY created_at DESC LIMIT 5')
    .all();
}

export function clearAlerts(env) {
  return env.DB.prepare('UPDATE alerts SET cleared_at = ? WHERE cleared_at IS NULL').bind(now()).run();
}
