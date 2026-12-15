-- הגדרות כלליות: טוקן, מזהה החשבון, כתובת הדף, כתובת להתראות
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

-- חוקים: מילת מפתח אחת או כמה, ומה שולחים בתגובה
CREATE TABLE IF NOT EXISTS rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL DEFAULT 'comment',  -- comment, story, dm
  keywords TEXT NOT NULL,                  -- מופרדות בפסיקים
  fuzzy INTEGER NOT NULL DEFAULT 1,         -- לתפוס גם שגיאות כתיב
  media_id TEXT,                            -- NULL = כל הפוסטים והרילס
  media_label TEXT,
  media_thumb TEXT,
  message TEXT NOT NULL,
  button_text TEXT,
  button_url TEXT,
  public_reply TEXT,                        -- נוסחים, שורה לכל נוסח
  pending_next INTEGER NOT NULL DEFAULT 0,  -- לחכות לפוסט הבא שהיא תעלה
  pending_since INTEGER,                    -- מאיזה רגע נחשב פוסט "חדש"
  require_follow INTEGER NOT NULL DEFAULT 0, -- לשלוח רק למי שעוקבת
  no_follow_message TEXT,                    -- מה נשלח למי שלא עוקבת; ריק = הנוסח שבהגדרות
  ask_lead INTEGER NOT NULL DEFAULT 0,       -- לשאול אותה פרטים אחרי השליחה
  lead_first INTEGER NOT NULL DEFAULT 0,     -- לבקש מייל לפני, ולשלוח רק אחרי שענתה
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

-- כל אירוע שהתאים לחוק. המזהה מונע שליחה כפולה על אותה תגובה
CREATE TABLE IF NOT EXISTS sends (
  event_id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  rule_id INTEGER,
  recipient_id TEXT,
  username TEXT,
  incoming_text TEXT,
  status TEXT NOT NULL,                     -- pending, sent, failed
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'rule',        -- rule, welcome, fallback, opener, gate, ask, thanks
  payload TEXT,                             -- לשליחה שאינה חוק: הטקסט והכפתור
  created_at INTEGER NOT NULL,
  sent_at INTEGER
);

-- קישורים מקוצרים, אחד לכל נמענת, כדי לדעת מי לחצה בפועל
CREATE TABLE IF NOT EXISTS links (
  code TEXT PRIMARY KEY,
  rule_id INTEGER,
  event_id TEXT,
  url TEXT NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  first_click_at INTEGER,
  last_click_at INTEGER
);

-- התראות על תקלות, כדי שלא נגלה אותן מהעוקבות
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  cleared_at INTEGER
);

-- מי כבר כתבה לנו. ככה יודעים מי חדשה, ולא שולחים לה פעמיים את אותה פתיחה
CREATE TABLE IF NOT EXISTS contacts (
  igsid TEXT PRIMARY KEY,
  username TEXT,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  messages INTEGER NOT NULL DEFAULT 0,
  welcomed_at INTEGER,
  fallback_at INTEGER,
  follows INTEGER,                          -- מה שראינו בבדיקה האחרונה: 1, 0, או ריק
  follows_at INTEGER,
  gated_at INTEGER,                         -- מתי ביקשנו ממנה לעקוב
  asked_at INTEGER,                         -- מתי שאלנו אותה את שאלת הפרטים
  answer TEXT,                              -- מה שהיא ענתה
  answer_at INTEGER,
  ask_tries INTEGER NOT NULL DEFAULT 0,
  pending_rule_id INTEGER                   -- ביקשנו ממנה מייל, וזה מה שיישלח כשתענה
);

-- שאלות פתיחה, עד ארבע. מופיעות בכניסה לצ'אט לפני שהיא כתבה משהו
CREATE TABLE IF NOT EXISTS openers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question TEXT NOT NULL,
  message TEXT NOT NULL,
  button_text TEXT,
  button_url TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS sends_status ON sends (status, created_at);
CREATE INDEX IF NOT EXISTS sends_sent_at ON sends (sent_at);
CREATE INDEX IF NOT EXISTS sends_rule ON sends (rule_id);
CREATE INDEX IF NOT EXISTS links_rule ON links (rule_id);
CREATE INDEX IF NOT EXISTS alerts_open ON alerts (cleared_at, created_at);
CREATE INDEX IF NOT EXISTS contacts_seen ON contacts (last_seen_at);
CREATE INDEX IF NOT EXISTS contacts_answers ON contacts (answer_at);
CREATE INDEX IF NOT EXISTS openers_pos ON openers (position, id);
