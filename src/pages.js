// העמודים שמטא דורשת כדי לאשר את האפליקציה: פרטיות ומחיקת נתונים.

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// קיצור טקסט בלי לשבור אימוג'י. slice רגיל סופר חצאי תווים, ולכן כותרת
// שנגמרת באימוג'י נחתכה באמצעו והדפדפן הציג ריבוע שחור עם סימן שאלה.
// הספירה כאן היא לפי תווים שרואים, וגם צמד של אימוג'י עם מאחד או דגל נשאר שלם.
export function cut(s, max) {
  const text = String(s ?? '');
  if (text.length <= max) return text;
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  let out = chars.slice(0, max);
  // לא לעצור על מאחד או על תו שמשנה את מה שלפניו: חותכים לפניו
  const glue = /[\u200d\ufe0f\u20e3]/;
  while (out.length && glue.test(out[out.length - 1])) out.pop();
  return out.join('');
}

const STYLE = `
:root{color-scheme:light}
*{box-sizing:border-box}
body{margin:0;direction:rtl;text-align:right;background:#fbf7f4;color:#3b3330;
  font-family:Assistant,system-ui,-apple-system,sans-serif;font-size:17px;line-height:1.75}
main{max-width:720px;margin:0 auto;padding:48px 20px 72px}
h1{font-family:"Varela Round",Assistant,sans-serif;font-weight:400;font-size:30px;margin:0 0 6px}
h2{font-family:"Varela Round",Assistant,sans-serif;font-weight:400;font-size:21px;margin:30px 0 8px}
p,li{margin:0 0 12px}
ul{padding-inline-start:1.1em}
a{color:#b46255}
.card{background:#fffdfb;border:1px solid #efe6e0;border-radius:20px;padding:26px;
  box-shadow:0 18px 40px -26px rgba(90,70,62,.35)}
.small{font-size:14.5px;color:#7c6f69}
`;

function shell(title, body) {
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Varela+Round&family=Assistant:wght@300;400;600;700&display=swap">
<style>${STYLE}</style></head><body><main class="card">${body}</main></body></html>`;
}

// מסך הכניסה. חייב להיות דף אמיתי ולא חלון סיסמה של הדפדפן: אייפון לא מציג
// חלון כזה באפליקציה שבמסך הבית, ולכן היא נפתחה ריקה. הדף נושא בעצמו את
// המניפסט ואת האייקון, כדי שאפשר יהיה להוסיף למסך הבית גם מכאן.
export function loginPage(env, error) {
  const brand = escapeHtml(env.BRAND_NAME || '');
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>האוטומציות שלי</title>
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="אוטומציות">
<meta name="theme-color" content="#b46255">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Varela+Round&family=Assistant:wght@400;600;700&display=swap">
<style>
:root{color-scheme:light;
  padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}
*{box-sizing:border-box}
body{margin:0;direction:rtl;text-align:center;color:#3b3330;min-height:100dvh;
  display:flex;align-items:center;justify-content:center;
  padding-left:max(18px,env(safe-area-inset-left,0px));
  padding-right:max(18px,env(safe-area-inset-right,0px));padding-block:24px;
  font-family:Assistant,system-ui,-apple-system,sans-serif;font-size:17px;line-height:1.7;
  background:
    radial-gradient(120% 80% at 88% -10%, #f6d9cd 0%, transparent 58%),
    radial-gradient(100% 70% at 8% 4%, #e2d8ef 0%, transparent 60%),
    radial-gradient(120% 90% at 50% 108%, #d3e4f2 0%, transparent 62%),
    #fbf7f4;
  background-attachment:fixed;-webkit-font-smoothing:antialiased}
form{width:100%;max-width:360px;background:#fffdfb;border:1px solid #efe6e0;border-radius:22px;
  padding:30px 24px;box-shadow:0 18px 40px -26px rgba(90,70,62,.35);
  display:flex;flex-direction:column;gap:12px;align-items:stretch}
img{width:74px;height:74px;border-radius:20px;align-self:center}
h1{font-family:"Varela Round",Assistant,sans-serif;font-weight:400;font-size:21px;margin:10px 0 0}
p{margin:0;font-size:13.5px;color:#7c6f69}
input{font:inherit;font-size:17px;padding:13px 14px;border:1px solid #e4d9d3;border-radius:14px;
  background:#fff;color:inherit;text-align:center;width:100%;margin-top:6px}
input:focus-visible{outline:2px solid #b46255;outline-offset:1px;border-color:#b46255}
button{font:inherit;font-family:"Varela Round",Assistant,sans-serif;font-size:17px;border:0;
  border-radius:999px;padding:13px;background:#b46255;color:#fff;cursor:pointer}
button:focus-visible{outline:2px solid #b46255;outline-offset:2px}
.err{color:#9b4040;font-size:14px;background:#f7dede;border-radius:12px;padding:8px 12px}
</style></head><body>
<form method="post" action="/login">
  <img src="/icon-180.png" alt="">
  <h1>האוטומציות שלי</h1>
  <p>${brand}</p>
  ${error ? `<p class="err">${escapeHtml(error)}</p>` : ''}
  <input type="password" name="password" placeholder="הסיסמה שלך"
    autocomplete="current-password" required autofocus>
  <button type="submit">כניסה</button>
  <p>הדפדפן יזכור אותך, ולא תצטרכי להקליד שוב</p>
</form>
</body></html>`;
}

export function privacyPolicyPage(env) {
  const brand = escapeHtml(env.BRAND_NAME || '');
  const mail = escapeHtml(env.CONTACT_EMAIL || '');
  return shell(`מדיניות פרטיות ${brand}`, `
<h1>מדיניות פרטיות</h1>
<p class="small">${brand}</p>
<p>העמוד הזה מסביר איזה מידע נשמר כאן, למה, ולכמה זמן. השירות הזה שולח הודעה פרטית
באינסטגרם למי שהגיבה מילת מפתח על תוכן של ${brand}, או שלחה הודעה שמכילה אותה.</p>
<h2>איזה מידע נשמר</h2>
<ul>
  <li>שם המשתמש באינסטגרם של מי שהגיבה או כתבה</li>
  <li>תוכן התגובה או ההודעה שהפעילה את השליחה</li>
  <li>המזהה הפנימי של התגובה או ההודעה, כדי לא לשלוח פעמיים</li>
  <li>האם ההודעה נשלחה בהצלחה, ואם נלחץ הקישור שנשלח</li>
</ul>
<h2>מה לא נשמר</h2>
<p>לא נשמרות סיסמאות, לא תמונות, ולא הודעות שלא הכילו מילת מפתח. אין שימוש במידע
לצורך פרסום, והוא לא נמסר ולא נמכר לאף גורם.</p>
<h2>לכמה זמן</h2>
<p>הרשומות נמחקות אוטומטית אחרי 90 יום.</p>
<h2>איך מבקשים מחיקה</h2>
<p>אפשר לשלוח בקשה למייל <a href="mailto:${mail}">${mail}</a> ולכתוב את שם המשתמש
באינסטגרם. המידע יימחק בתוך 30 יום. אפשר גם לבטל בכל רגע את ההרשאה של האפליקציה
בהגדרות החשבון באינסטגרם.</p>
<p class="small">העדכון האחרון של העמוד הזה הוא במועד הפרסום של השירות.</p>
`);
}

export function dataDeletionPage(env) {
  const brand = escapeHtml(env.BRAND_NAME || '');
  const mail = escapeHtml(env.CONTACT_EMAIL || '');
  return shell(`מחיקת נתונים ${brand}`, `
<h1>מחיקת נתונים</h1>
<p class="small">${brand}</p>
<p>כדי למחוק את המידע ששמור כאן עלייך, שלחי מייל ל־<a href="mailto:${mail}">${mail}</a>
עם שם המשתמש שלך באינסטגרם ובקשה למחיקה.</p>
<h2>מה יימחק</h2>
<ul>
  <li>שם המשתמש שלך</li>
  <li>התגובה או ההודעה ששמורה</li>
  <li>רשומת השליחה והקישור שנשלח אלייך</li>
</ul>
<h2>כמה זמן זה לוקח</h2>
<p>עד 30 יום מקבלת הבקשה. בכל מקרה כל הרשומות נמחקות אוטומטית אחרי 90 יום.</p>
<h2>לעצור את זה בעצמך</h2>
<p>אפשר להסיר את ההרשאה של האפליקציה בכל רגע: אינסטגרם, הגדרות, אפליקציות
ואתרים, והסרה. מאותו רגע לא יישלחו אלייך הודעות אוטומטיות.</p>
`);
}
