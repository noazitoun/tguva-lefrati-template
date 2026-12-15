// דף הניהול: מה שבעלת החשבון רואה בפועל. עברית, בלי מונחים טכניים.
import { escapeHtml, cut } from './pages.js';
import { isTrialReel } from './instagram.js';

const SOURCE_LABEL = {
  comment: 'תגובה על פוסט או ריל',
  story: 'תשובה לסטורי',
  dm: 'הודעה פרטית',
};
const STATUS_LABEL = { sent: 'נשלח', pending: 'בתור', failed: 'נכשל' };
const KIND_LABEL = {
  rule: 'אוטומציה',
  welcome: 'הודעת פתיחה',
  fallback: 'ברירת מחדל',
  opener: 'שאלת פתיחה',
  gate: 'בקשה לעקוב',
  ask: 'שאלת פרטים',
  thanks: 'תודה',
};

// מראה שקט: רקע אחד, פונט אחד, בלי צללים, בלי קופסאות בתוך קופסאות,
// וארבעה צבעים בלבד. כל קישוט שאינו נושא מידע הוסר בכוונה.
const STYLE = `
:root{color-scheme:light}
*{box-sizing:border-box}
body{margin:0;direction:rtl;text-align:right;color:#3b3330;
  font-family:Assistant,system-ui,-apple-system,sans-serif;font-size:16.5px;line-height:1.7;
  background:
    radial-gradient(120% 80% at 88% -10%, #f6d9cd 0%, transparent 58%),
    radial-gradient(100% 70% at 8% 4%, #e2d8ef 0%, transparent 60%),
    radial-gradient(120% 90% at 50% 108%, #d3e4f2 0%, transparent 62%),
    #fbf7f4;
  background-attachment:fixed}
main{max-width:860px;margin:0 auto;padding:36px 18px 72px;display:flex;flex-direction:column;gap:22px}
h1{font-family:"Varela Round",Assistant,sans-serif;font-weight:400;font-size:27px;margin:0}
h2{font-family:"Varela Round",Assistant,sans-serif;font-weight:400;font-size:20px;margin:0}
.card{background:#fffdfb;border:1px solid #efe6e0;border-radius:20px;padding:22px;
  box-shadow:0 18px 40px -26px rgba(90,70,62,.35);display:flex;flex-direction:column;gap:14px}
label{display:flex;flex-direction:column;gap:5px;font-size:15px;font-weight:600}
input[type=text],input[type=url],textarea,select{font:inherit;font-weight:400;padding:10px 12px;
  border:1px solid #e4d9d3;border-radius:12px;background:#fff;color:inherit;width:100%}
textarea{min-height:88px;resize:vertical}
.row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
@media(max-width:640px){.row{grid-template-columns:1fr}}
.hint{font-weight:400;font-size:13.5px;color:#7c6f69}
button{font:inherit;font-family:"Varela Round",Assistant,sans-serif;border:0;border-radius:999px;
  padding:10px 22px;background:#b46255;color:#fff;cursor:pointer}
button.ghost{background:#f3ded8;color:#8d4f45}
button.tiny{padding:6px 14px;font-size:14px}
.check{flex-direction:row;align-items:center;gap:8px;font-weight:400}
.check input{width:auto}
.pill{display:inline-block;font-size:13px;padding:3px 11px;border-radius:999px;background:#f3ded8;color:#8d4f45}
.pill.ok{background:#e4efe8;color:#3f6b53}
.pill.bad{background:#f7dede;color:#9b4040}
.pill.warn{background:#f6ecd5;color:#8a6a2f}
.list{display:flex;flex-direction:column;gap:12px}
.rule{border:1px solid #efe6e0;border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:8px}
.rule.off{opacity:.55}
.rule-top{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.thumb{width:46px;height:46px;border-radius:10px;object-fit:cover;border:1px solid #efe6e0}
.stat{font-size:14.5px;color:#7c6f69}
.stat b{color:#3b3330;font-variant-numeric:tabular-nums}
table{width:100%;border-collapse:collapse;font-size:14.5px}
th,td{text-align:right;padding:8px 6px;border-bottom:1px solid #f1e8e3;vertical-align:top}
th{font-weight:600;color:#7c6f69;font-size:13.5px}
.scroll{overflow-x:auto}
.flash{background:#e4efe8;color:#3f6b53;border-radius:14px;padding:12px 16px;font-size:15px}
.flash.bad{background:#f7dede;color:#9b4040}
.alert{background:#f7dede;color:#9b4040;border-radius:14px;padding:12px 16px;font-size:15px}
.actions{display:flex;gap:8px;flex-wrap:wrap}
a{color:#b46255}
code{background:#f6efec;padding:2px 7px;border-radius:7px;font-size:14px}
.box{border:1px solid #efe6e0;border-radius:14px;padding:14px;background:#fffaf8;
  display:flex;flex-direction:column;gap:10px}
.group{display:flex;flex-direction:column;gap:10px}
.group>h2{margin:16px 2px 0}
.group>.hint{margin:0 2px 4px}
.fold{background:#fffdfb;border:1px solid #efe6e0;border-radius:16px;
  box-shadow:0 14px 34px -28px rgba(90,70,62,.3)}
.fold>summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:10px;
  flex-wrap:wrap;padding:15px 18px;border-radius:16px;
  font-family:"Varela Round",Assistant,sans-serif;font-size:17.5px}
.fold>summary::-webkit-details-marker{display:none}
.fold>summary::before{content:"+";color:#b46255;font-size:20px;width:14px;text-align:center}
.fold[open]>summary::before{content:"\\2212"}
.fold>summary:hover{background:#fdf6f3}
.fold[open]>summary{border-bottom:1px solid #f4ebe6;border-radius:16px 16px 0 0}
.fold>summary .pill{margin-inline-start:auto}
.card>.fold{box-shadow:none}

/* בוחרים בלחיצה על קלף ולא בסימון קטן, כמו במוקאפ שאושר */
.tile input{position:absolute;opacity:0;width:1px;height:1px}
.pick{position:relative;border:1.5px solid #efe6e0;border-radius:14px;padding:12px 14px;
  background:#fff;cursor:pointer;display:flex;flex-direction:column;gap:2px;height:100%}
.pick:hover{border-color:#e0c7bf;background:#fffaf8}
.pick strong{font-family:"Varela Round",Assistant,sans-serif;font-weight:400;font-size:16px}
.tile input:checked+.pick{border-color:#b46255;background:#fdf1ed;
  box-shadow:0 10px 24px -18px rgba(180,98,85,.75)}
.tile input:focus-visible+.pick{outline:2px solid #b46255;outline-offset:2px}
.trio{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}

/* שלושה מסכים, לא ערימה אחת. האוטומציות וההגדרות לא יושבות
   על אותו מסך שבו בונים אוטומציה חדשה */
.tabs{display:flex;gap:7px;flex-wrap:wrap;margin:-4px 0 2px}
.tab{text-decoration:none;font-family:"Varela Round",Assistant,sans-serif;font-size:15.5px;
  color:#8d4f45;background:#fffdfb;border:1px solid #efe6e0;border-radius:999px;
  padding:8px 18px;display:inline-block}
.tab:hover{background:#fdf6f3;border-color:#e0c7bf}
.tab.on{background:#b46255;border-color:#b46255;color:#fff}
.tab .n{opacity:.75;font-size:13.5px}

/* הגלריה ממוסגרת כמו עמוד האינסטגרם, והלשוניות מסננות בלי שורת JS */
.ig{border:1px solid #efe6e0;border-radius:16px;background:#fff;padding:12px;
  display:flex;flex-direction:column;gap:11px}
.ig-top{display:flex;align-items:center;gap:10px}
.ava{width:38px;height:38px;border-radius:999px;flex:none;
  background:linear-gradient(140deg,#f0cfc4,#c9a8d6)}
.ig-top>span{display:flex;flex-direction:column;line-height:1.35}
.ig-top strong{font-family:"Varela Round",Assistant,sans-serif;font-weight:400;font-size:15.5px}
.chips{display:flex;gap:7px;flex-wrap:wrap}
.chip input{position:absolute;opacity:0;width:1px;height:1px}
.chip>span{display:inline-block;font-size:13.5px;border:1px solid #efe6e0;background:#fff;
  color:#7c6f69;border-radius:999px;padding:4px 14px;cursor:pointer}
.chip>span:hover{border-color:#e0c7bf}
.chip input:checked+span{background:#f3ded8;color:#8d4f45;border-color:#e6cac2;font-weight:600}
.chip input:focus-visible+span{outline:2px solid #b46255;outline-offset:2px}
.ig:has(.chip input[value=reel]:checked) .post[data-kind=photo],
.ig:has(.chip input[value=photo]:checked) .post[data-kind=reel]{display:none}
.posts{display:grid;grid-template-columns:repeat(3,1fr);gap:3px;
  border-radius:12px;overflow:hidden;background:#f0e8e4}
.post{min-width:0}
.post input{position:absolute;opacity:0;width:1px;height:1px}
.post .fr{position:relative;display:block;cursor:pointer;aspect-ratio:1;
  background:#f6efec;overflow:hidden}
/* התמונה מרופדת אל תוך הריבוע ומוצאת מהזרימה. אחרת התמונה המוארכת של ריל
   קובעת את גובה המשבצת, הקיר יוצא מוארך כמו סטורי, והעמודה השלישית נדחפת
   מחוץ למסך. הריבוע נקבע ממנו עצמו, לא מהתמונה שבתוכו */
.post img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.post .ic{position:absolute;top:5px;inset-inline-end:5px;width:17px;height:17px;
  fill:#fff;color:#fff;filter:drop-shadow(0 1px 2px rgba(0,0,0,.55))}
.post .mark{position:absolute;inset:0;border:0 solid #b46255;transition:border-width .08s}
.post input:checked+.fr .mark{border-width:4px}
.post input:checked+.fr::after{content:"\\2713";position:absolute;top:6px;inset-inline-start:6px;
  width:23px;height:23px;border-radius:999px;background:#b46255;color:#fff;
  font-size:14px;line-height:23px;text-align:center;font-weight:700}
.post input:focus-visible+.fr{outline:2px solid #b46255;outline-offset:-2px}

/* ריל נסיוני: לא מופיע בפרופיל, ואי אפשר לכתוב עליו תגובה בכלל */
.post .tr{position:absolute;bottom:5px;inset-inline-start:5px;
  background:rgba(93,74,110,.88);color:#fff;font-size:10.5px;font-weight:600;
  padding:1px 7px;border-radius:999px}

/* "הפוסט הבא שאעלה" יושב בתוך הקיר, כריבוע ראשון, ולא בנפרד מעליו */
.post.next .fr{display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:2px;background:#f3ded8;border:1.5px dashed #dcb6ab}
.post.next .plus{font-size:26px;line-height:1;color:#8d4f45}
.post.next .nx{font-size:11.5px;line-height:1.3;color:#8d4f45;text-align:center;
  font-weight:600;padding:0 4px}

/* שורה אחת שאומרת מה נבחר, כדי שלא צריך ללחוץ על כל פוסט כדי לדעת מה הוא */
.chosen{border:1px solid #efe6e0;border-radius:14px;padding:11px 14px;background:#fffaf8;
  display:flex;flex-direction:column;gap:2px}
.chosen .lead{font-size:12.5px;font-weight:700;color:#7c6f69;letter-spacing:.03em}
.chosen .what{font-size:15px}
.duo{display:grid;grid-template-columns:1fr 1fr;gap:10px}
@media(max-width:640px){.trio,.duo{grid-template-columns:1fr}}
.note{border:1px solid #efe6e0;border-radius:14px;padding:13px 15px;background:#fffaf8;
  display:flex;flex-direction:column;gap:8px}
.note>strong{font-family:"Varela Round",Assistant,sans-serif;font-weight:400;color:#8d4f45}

/* שלב בטופס. המספר בא מ-counter, ולכן שלב שמוסתר לא נספר והמספור נשאר רצוף */
form{counter-reset:step}
.step{counter-increment:step;font-family:"Varela Round",Assistant,sans-serif;font-size:16.5px;
  color:#8d4f45;margin:16px 0 0;display:flex;align-items:center;gap:9px}
.step:first-of-type{margin-top:0}
.step::before{content:counter(step);background:#f3ded8;width:25px;height:25px;border-radius:999px;
  display:inline-flex;align-items:center;justify-content:center;font-size:14px;flex:none}

/* בוחרים בלחיצה על קלף ולא ברשימה נפתחת. העיגול האמיתי מוסתר, הקלף הוא מה שרואים */
.tile input,.post input{position:absolute;opacity:0;width:1px;height:1px}
.pick{position:relative;border:1.5px solid #efe6e0;border-radius:14px;padding:12px 14px;
  background:#fff;cursor:pointer;display:flex;flex-direction:column;gap:2px;height:100%}
.pick:hover{border-color:#e0c7bf;background:#fffaf8}
.pick strong{font-family:"Varela Round",Assistant,sans-serif;font-weight:400;font-size:16px}
.tile input:checked+.pick,.post input:checked+.pick{border-color:#b46255;background:#fdf1ed;
  box-shadow:0 10px 24px -18px rgba(180,98,85,.75)}
.tile input:focus-visible+.pick,.post input:focus-visible+.pick{outline:2px solid #b46255;outline-offset:2px}
.types{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.wide{display:grid;grid-template-columns:1fr 1fr;gap:10px}
@media(max-width:640px){.types,.wide{grid-template-columns:1fr}}

.when-comment{display:flex;flex-direction:column;gap:10px}
form:has(.src-story input:checked) .when-comment,
form:has(.src-dm input:checked) .when-comment{display:none}
`;

function fmt(ts) {
  if (!ts) return '';
  return new Intl.DateTimeFormat('he-IL', {
    timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  }).format(new Date(ts * 1000));
}

// הדף גדל, ולכן כל מה שמגדירים פעם אחת מקופל. הכותרת והמצב נראים בלי לפתוח
function fold(o) {
  return `
<details class="fold"${o.open ? ' open' : ''}>
  <summary>${escapeHtml(o.title)}${o.badge || ''}</summary>
  <div class="fold-body">${o.hint ? `<p class="hint">${o.hint}</p>` : ''}${o.body}</div>
</details>`;
}

const onOff = (on) => (on ? '<span class="pill ok">פעיל</span>' : '<span class="pill">כבוי</span>');

// בחירת פוסט בלחיצה על התמונה עצמה. הערכים: next, או מזהה של פוסט.
// "כל הפוסטים" הוסר בכוונה: אוטומציה היא ריל אחד, ואז המספרים אומרים משהו
const REEL_ICON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'
  + '<path d="M8 5v14l11-7z"/></svg>';
const ALBUM_ICON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'
  + '<rect x="7" y="3" width="14" height="14" rx="2.5"/>'
  + '<path d="M4 7v12a2 2 0 0 0 2 2h12" fill="none" stroke="currentColor"'
  + ' stroke-width="2.2" stroke-linecap="round"/></svg>';

function postPicker(media) {
  const posts = (media || []).map((m) => {
    const img = m.thumbnail_url || m.media_url || '';
    const cap = cut((m.caption || '').replace(/\s+/g, ' '), 70);
    const reel = m.media_type === 'VIDEO';
    const album = m.media_type === 'CAROUSEL_ALBUM';
    const trial = isTrialReel(m);
    const kind = trial ? 'ריל נסיוני' : (reel ? 'ריל' : (album ? 'קרוסלה' : 'תמונה'));
    return `
      <label class="post" data-kind="${reel ? 'reel' : 'photo'}"
        data-what="${escapeHtml(`${kind}: ${cap || 'ללא כותרת'}`)}">
        <input type="radio" name="target" value="${escapeHtml(m.id)}" required>
        <span class="fr">${img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy" decoding="async">` : ''}
          ${reel ? REEL_ICON : (album ? ALBUM_ICON : '')}
          ${trial ? '<span class="tr">נסיוני</span>' : ''}
          <span class="mark" aria-hidden="true"></span></span></label>`;
  }).join('');
  // הריבוע הראשון בקיר, לא קלף נפרד מעליו. הבחירה צריכה להופיע
  // באותו מקום שבו רואים את הקיר
  const next = `
      <label class="post next" data-what="הפוסט הבא שאעלה: פעם אחת בלבד. האוטומציה מחכה, נתפסת על הראשון שתעלי, ולא עוברת לאלה שיבואו אחריו">
        <input type="radio" name="target" value="next" required>
        <span class="fr"><span class="plus">+</span><span class="nx">הפוסט הבא<br>שאעלה</span>
          <span class="mark" aria-hidden="true"></span></span></label>`;
  if (!posts) {
    return `<div class="posts">${next}</div>
    <p class="hint">עוד לא הצלחתי לטעון את הפוסטים מהחשבון. אחרי חיבור לאינסטגרם הם יופיעו כאן</p>`;
  }
  return `
    <div class="ig">
      <div class="ig-top"><span class="ava"></span>
        <span><strong>החשבון שלך</strong><span class="hint">הרילס והפוסטים האחרונים</span></span></div>
      <div class="chips">
        <label class="chip"><input type="radio" name="pfilter" value="all" checked><span>הכול</span></label>
        <label class="chip"><input type="radio" name="pfilter" value="reel"><span>רילס</span></label>
        <label class="chip"><input type="radio" name="pfilter" value="photo"><span>תמונות</span></label>
      </div>
      <div class="posts">${next}${posts}</div>
      <div class="chosen" hidden><span class="lead">מה בחרת</span>
        <span class="what"></span></div>
    </div>`;
}

// משפט אחד בעברית במקום ערימת תגיות. מי שרואה את הדף בפעם הראשונה צריכה להבין מיד
function ruleWords(rule) {
  const where = {
    comment: 'כשמישהי כותבת את המילה בתגובות',
    story: 'כשמישהי עונה לסטורי שלך עם המילה',
    dm: 'כשמישהי שולחת לך את המילה בפרטי',
  }[rule.source] || '';
  const on = rule.source !== 'comment' ? ''
    : (rule.pending_next ? ', על הפוסט הבא שתעלי'
      : (rule.media_id ? `, על "${rule.media_label || 'פוסט מסוים'}"` : ', על כל הפוסטים והרילס'));
  const extra = [];
  if (rule.fuzzy) extra.push('תופסת גם שגיאות כתיב');
  if (rule.require_follow) extra.push('נשלחת רק למי שעוקבת');
  if (rule.lead_first) extra.push('ומבקשת ממנה מייל לפני שהיא מקבלת');
  else if (rule.ask_lead) extra.push('ומבקשת ממנה פרטים אחרי');
  return `${where}${on}.${extra.length ? ' ' + extra.join(', ') + '.' : ''}`;
}

function ruleCard(rule, stat) {
  const sent = stat?.sent || 0;
  const clicked = stat?.clicked || 0;
  const rate = sent ? Math.round((clicked / sent) * 100) : 0;
  return `
<div class="rule ${rule.active ? '' : 'off'}">
  <div class="rule-top">
    ${rule.media_thumb ? `<img class="thumb" src="${escapeHtml(rule.media_thumb)}" alt="" onerror="this.remove()">` : ''}
    <strong>${escapeHtml(rule.keywords)}</strong>
    ${rule.active ? '<span class="pill ok">פעילה</span>' : '<span class="pill bad">כבויה</span>'}
    ${rule.pending_next ? '<span class="pill warn">ממתינה לפוסט הבא</span>' : ''}
  </div>
  <div class="hint">${escapeHtml(ruleWords(rule))}</div>
  <div class="hint">נשלח: ${escapeHtml(cut(rule.message, 120))}${rule.button_url ? ` · כפתור "${escapeHtml(rule.button_text || '')}"` : ''}</div>
  <div class="stat">נשלחו <b>${sent}</b> · לחצו <b>${clicked}</b>${sent ? ` (<b>${rate}%</b>)` : ''}</div>
  <div class="actions">
    <form method="post"><input type="hidden" name="action" value="toggle_rule"><input type="hidden" name="id" value="${rule.id}">
      <button class="ghost tiny" type="submit">${rule.active ? 'כיבוי' : 'הפעלה'}</button></form>
    <form method="post" onsubmit="return confirm('למחוק את האוטומציה הזאת?')">
      <input type="hidden" name="action" value="delete_rule"><input type="hidden" name="id" value="${rule.id}">
      <button class="ghost tiny" type="submit">מחיקה</button></form>
  </div>
</div>`;
}

// הודעת הפתיחה ותשובת ברירת המחדל נראות אותו דבר, ולכן אותו כרטיס משרת את שתיהן
function autoCard(c) {
  return fold({
    title: c.title,
    badge: onOff(c.active),
    hint: c.hint,
    body: `
  <form method="post" style="display:flex;flex-direction:column;gap:14px">
    <input type="hidden" name="action" value="${escapeHtml(c.action)}">
    <label class="check"><input type="checkbox" name="active" value="1" ${c.active ? 'checked' : ''}> ${escapeHtml(c.toggle)}</label>
    <label>ההודעה <span class="hint">אפשר לכתוב {username} והשם שלה ייכנס לשם</span>
      <textarea name="text" placeholder="${escapeHtml(c.placeholder)}">${escapeHtml(c.text)}</textarea>
    </label>
    <div class="row">
      <label>טקסט הכפתור <span class="hint">לא חובה, עד 20 תווים</span>
        <input type="text" name="button_text" maxlength="20" value="${escapeHtml(c.button_text)}" placeholder="לצפייה">
      </label>
      <label>הקישור של הכפתור
        <input type="url" name="button_url" value="${escapeHtml(c.button_url)}" placeholder="https://">
      </label>
    </div>
    <button class="ghost" type="submit">שמירה</button>
  </form>`,
  });
}

// עד ארבע שאלות פתיחה. מטא מרשה ארבע, ולכן זה מספר השורות כאן
function openersCard(openers) {
  const filled = (openers || []).filter((o) => o && o.question).length;
  const rows = [0, 1, 2, 3].map((i) => {
    const o = (openers || [])[i] || {};
    const n = i + 1;
    return `
<div class="box">
  <label>שאלה ${n} <span class="hint">מה שהיא רואה ככפתור</span>
    <input type="text" name="q${n}" maxlength="80" value="${escapeHtml(o.question || '')}" placeholder="${i === 0 ? 'איך מצטרפים לקורס?' : ''}">
  </label>
  <label>התשובה שתישלח
    <textarea name="m${n}" placeholder="${i === 0 ? 'הנה כל הפרטים 🤍' : ''}">${escapeHtml(o.message || '')}</textarea>
  </label>
  <div class="row">
    <label>טקסט הכפתור <span class="hint">לא חובה</span>
      <input type="text" name="bt${n}" maxlength="20" value="${escapeHtml(o.button_text || '')}">
    </label>
    <label>הקישור של הכפתור
      <input type="url" name="bu${n}" value="${escapeHtml(o.button_url || '')}" placeholder="https://">
    </label>
  </div>
</div>`;
  }).join('');

  return fold({
    title: 'שאלות פתיחה בכניסה לצ׳אט',
    badge: filled
      ? `<span class="pill ok">${filled === 1 ? 'שאלה אחת' : `${filled} שאלות`}</span>`
      : '<span class="pill">כבוי</span>',
    hint: 'מי שנכנסת להודעות שלך בפעם הראשונה רואה עד ארבע שאלות מוכנות ללחיצה, ועל כל אחת '
      + 'נשלחת התשובה שכתבת. זה מה שמופיע באפליקציה בטלפון. במחשב מטא לא מציגה את זה. '
      + 'השארת שורה ריקה מוציאה את השאלה. שמירה בלי אף שאלה מוחקת את כולן מהצ׳אט.',
    body: `
  <form method="post" style="display:flex;flex-direction:column;gap:14px">
    <input type="hidden" name="action" value="save_openers">
    ${rows}
    <button class="ghost" type="submit">שמירה והעלאה לאינסטגרם</button>
  </form>`,
  });
}

export function adminScreen(d) {
  const {
    settings: s, rules, statsByRule, recent, pending, media, mediaError,
    alerts, openers, contacts, leads, leadCount, flash, baseUrl,
  } = d;
  // שלושה מסכים: בנייה, האוטומציות, הגדרות. ברירת המחדל היא הבנייה
  const view = ['new', 'rules', 'settings'].includes(d.view) ? d.view : 'new';
  const days = s.token_expires_at
    ? Math.max(0, Math.round((s.token_expires_at - Date.now() / 1000) / 86400))
    : null;

  const connected = Boolean(s.token);
  const alertHtml = (alerts || []).map((a) => `<div class="alert">${escapeHtml(a.message)} <span class="hint">${fmt(a.created_at)}</span></div>`).join('');

  const rulesHtml = rules.length
    ? `<div class="list">${rules.map((r) => ruleCard(r, statsByRule[r.id])).join('')}</div>`
    : '<div class="hint">עוד אין אוטומציות. למשל: את אומרת בריל "תכתבי לי מדריך בתגובות", '
      + 'וכל מי שכותבת "מדריך" מקבלת ממך את המדריך בהודעה פרטית, לבד. '
      + 'מוסיפים אחת למטה, עם מילה אחת, ובודקים אותה לפני שמוסיפים עוד</div>';

  const leadsHtml = (leads || []).map((l) => `
    <tr>
      <td>${escapeHtml(l.username || '')}</td>
      <td>${escapeHtml(l.answer || '')}</td>
      <td class="hint">${fmt(l.answer_at)}</td>
    </tr>`).join('');

  // ארבע עמודות במקום שבע. מה שהיה בעמודה נפרדת נכנס לשורה מתחת
  const recentHtml = (recent || []).map((r) => `
<tr>
  <td>${escapeHtml(r.username || '')}</td>
  <td>${escapeHtml(KIND_LABEL[r.kind] || r.kind || '')}
    <div class="hint">${escapeHtml(SOURCE_LABEL[r.source] || r.source)}${r.incoming_text ? ` · "${escapeHtml(cut(r.incoming_text, 40))}"` : ''}</div></td>
  <td>${escapeHtml(STATUS_LABEL[r.status] || r.status)}${r.clicked ? ' · לחצה' : ''}${r.error ? `<div class="hint">${escapeHtml(cut(r.error, 80))}</div>` : ''}</td>
  <td class="hint">${fmt(r.created_at)}</td>
</tr>`).join('');

  const addRuleForm = `
  <form method="post" style="display:flex;flex-direction:column;gap:13px">
    <input type="hidden" name="action" value="add_rule">

    <p class="step">איזו אוטומציה</p>
    <div class="types">
      <label class="tile src-comment"><input type="radio" name="source" value="comment" checked>
        <span class="pick"><strong>תגובה על פוסט</strong>
          <span class="hint">היא כותבת מילה בתגובות, ומקבלת ממך הודעה בפרטי</span></span></label>
      <label class="tile src-story"><input type="radio" name="source" value="story">
        <span class="pick"><strong>תשובה לסטורי</strong>
          <span class="hint">היא עונה לסטורי שלך עם המילה, ומקבלת תשובה</span></span></label>
      <label class="tile src-dm"><input type="radio" name="source" value="dm">
        <span class="pick"><strong>הודעה בפרטי</strong>
          <span class="hint">היא שולחת לך את המילה בהודעות, ומקבלת תשובה</span></span></label>
    </div>

    <p class="step">המילה שהיא תכתוב</p>
    <label>מילה אחת, או כמה עם פסיקים <span class="hint">מספיק שאחת מהן תופיע אצלה</span>
      <input type="text" name="keywords" required placeholder="לינק, קישור, אשמח">
    </label>
    <label class="check"><input type="checkbox" name="fuzzy" value="1" checked> לתפוס גם שגיאות כתיב קטנות</label>

    <div class="when-comment">
      <p class="step">על איזה פוסט</p>
      ${postPicker(media)}
    </div>

    <p class="step">מה היא מקבלת</p>
    <label>ההודעה הפרטית <span class="hint">אפשר לכתוב {username} והשם שלה ייכנס לשם</span>
      <textarea name="message" required placeholder="היי! הנה הקישור שביקשת 🤍"></textarea>
    </label>
    <div class="row">
      <label>טקסט הכפתור <span class="hint">לא חובה, עד 20 תווים</span>
        <input type="text" name="button_text" maxlength="20" placeholder="לצפייה">
      </label>
      <label>הקישור של הכפתור
        <input type="url" name="button_url" placeholder="https://">
      </label>
    </div>
    <label>תגובה פומבית מתחת לתגובה שלה <span class="hint">לא חובה. שורה לכל נוסח, אחד נבחר באקראי</span>
      <textarea name="public_reply" placeholder="שלחתי לך בפרטי 💌&#10;בדקי בהודעות 🤍"></textarea>
    </label>

    <p class="step">מה היא צריכה לעשות כדי לקבל</p>
    <label class="check"><input type="checkbox" name="require_follow" value="1"> רק למי שעוקבת אחריי</label>
    <p class="hint">כשזה מסומן, מי שלא עוקבת מתבקשת קודם לעקוב. בהודעה פרטית ובתשובה
    לסטורי הבדיקה מיידית. בתגובה על פוסט או ריל אינסטגרם לא מספרת אם היא עוקבת, ולכן
    שם נשלחת לה הודעה עם כפתור, והיא מקבלת אחרי שעקבה ולחצה.</p>
    <label>מה נשלח למי שלא עוקבת <span class="hint">לא חובה. אם משאירים ריק, נשלח הנוסח שבהגדרות</span>
      <textarea name="no_follow_message" placeholder="היי! עקבי אחריי וכתבי לי כאן שוב, ואשלח לך מיד 💗"></textarea>
    </label>
    <div class="trio">
      <label class="tile"><input type="radio" name="lead" value="off" checked>
        <span class="pick"><strong>בלי מייל</strong>
          <span class="hint">היא מקבלת ולא נשאלת כלום</span></span></label>
      <label class="tile"><input type="radio" name="lead" value="before">
        <span class="pick"><strong>מייל לפני שהיא מקבלת</strong>
          <span class="hint">קודם היא נותנת מייל, ואז זה נשלח לה</span></span></label>
      <label class="tile"><input type="radio" name="lead" value="after">
        <span class="pick"><strong>מייל אחרי שהיא מקבלת</strong>
          <span class="hint">קודם היא מקבלת, ואז מבקשים מייל</span></span></label>
    </div>
    <div class="note">
      <strong>מה שצריך לדעת על שתי אפשרויות המייל</strong>
      <p class="hint"><strong>מייל לפני:</strong> כל מייל שאת אוספת הוא של מי שבאמת רצתה, אבל חלק
      יראו את השאלה ויעלמו, ולכן פחות נשים יקבלו את מה שהבטחת. מי שלא נותנת מייל תקין אחרי
      שתי בקשות לא מקבלת כלום, כי אחרת התנאי חסר משמעות.</p>
      <p class="hint"><strong>מייל אחרי:</strong> כולן מקבלות וזה בונה אמון, אבל פחות מהן יטרחו
      לענות, כי הן כבר קיבלו את מה שרצו.</p>
      <p class="hint">בשתיהן השאלה עצמה היא אחת, משותפת לכל האוטומציות, ונכתבת למטה בהגדרות
      תחת "בקשת מייל ופרטים בצ׳אט". אם היא כבויה, האוטומציה תשלח בלי לשאול ולא תימנע ממנה.</p>
    </div>

    <button type="submit">הוספת האוטומציה</button>
  </form>`;

  const gateFold = fold({
    title: 'הבקשה לעקוב',
    hint: 'זה מה שנשלח למי שביקשה משהו מאוטומציה שסימנת בה "רק למי שעוקבת", והיא עדיין לא '
      + 'עוקבת. בהודעה יש כפתור, והיא לוחצת עליו אחרי שעקבה. אם היא באמת עוקבת, היא מקבלת מיד את '
      + 'מה שהבטחת ולא רואה את ההודעה הזאת בכלל.<br><strong>חשוב לדעת:</strong> מתגובה על פוסט מטא לא נותנת לבדוק אם היא עוקבת, '
      + 'ולכן שם תמיד נשלחת קודם ההודעה הזאת עם הכפתור. בהודעה פרטית הבדיקה מיידית.',
    body: `
  <form method="post" style="display:flex;flex-direction:column;gap:12px">
    <input type="hidden" name="action" value="save_gate">
    <label>ההודעה <span class="hint">אפשר לכתוב {username} והשם שלה ייכנס לשם</span>
      <textarea name="text" placeholder="היי {username}! כדי שאשלח לך, תעקבי אחריי ואז תלחצי על הכפתור 💗">${escapeHtml(s.gate_text || '')}</textarea>
    </label>
    <label>טקסט הכפתור <span class="hint">עד 20 תווים</span>
      <input type="text" name="button_text" maxlength="20" value="${escapeHtml(s.gate_button_text || '')}" placeholder="עקבתי, שלחי לי">
    </label>
    <button class="ghost" type="submit">שמירה</button>
  </form>`,
  });

  const askFold = fold({
    title: 'בקשת מייל ופרטים בצ׳אט',
    badge: onOff(s.ask_active === '1'),
    hint: 'אחרי שהיא מקבלת את מה שביקשה, אפשר לשאול אותה שאלה אחת. ההודעה הבאה שלה '
      + 'נשמרת כתשובה, והיא מקבלת תודה. נשלח פעם אחת לכל אדם, ורק מאוטומציות שסימנת בהן '
      + '"לבקש ממנה מייל או פרטים". זה עובד רק על אוטומציות, לא על הודעת הפתיחה.',
    body: `
  <form method="post" style="display:flex;flex-direction:column;gap:12px">
    <input type="hidden" name="action" value="save_ask">
    <label class="check"><input type="checkbox" name="active" value="1"${s.ask_active === '1' ? ' checked' : ''}> פעיל</label>
    <label>השאלה
      <textarea name="question" placeholder="ולאיזה מייל לשלוח לך את ההזמנה לוובינר?">${escapeHtml(s.ask_question || '')}</textarea>
    </label>
    <label>מה לצפות בתשובה
      <select name="expect">
        <option value="any"${s.ask_expect === 'email' ? '' : ' selected'}>כל דבר שתכתוב</option>
        <option value="email"${s.ask_expect === 'email' ? ' selected' : ''}>כתובת מייל בלבד</option>
      </select>
    </label>
    <label>אם לא זיהינו מייל <span class="hint">נשלח פעם אחת נוספת. רק אם בחרת מייל בלבד</span>
      <input type="text" name="retry_text" value="${escapeHtml(s.ask_retry_text || '')}" placeholder="לא הצלחתי לקרוא את המייל, אפשר לכתוב אותו שוב?">
    </label>
    <label>מה לשלוח אחרי שענתה
      <input type="text" name="thanks" value="${escapeHtml(s.ask_thanks || '')}" placeholder="תודה! רשמתי 💗">
    </label>
    <button class="ghost" type="submit">שמירה</button>
  </form>
  ${leadsHtml ? '' : '<div class="hint">עוד אף אחת לא ענתה. ברגע שתענה, התשובות יופיעו בכרטיס למעלה</div>'}`,
  });

  const webhookFold = fold({
    title: 'התראה כשמשהו נשבר',
    badge: s.alert_webhook ? '<span class="pill ok">מוגדר</span>' : '<span class="pill">לא מוגדר</span>',
    hint: 'אם השליחה נכשלת או שההרשאה פגה, התקלה תופיע כאן למעלה. אם תמלאי כתובת '
      + 'להתראות, תקבלי גם הודעה לטלפון. הדרך החינמית: להתקין את האפליקציה ntfy, לבחור שם נושא, '
      + 'ולהדביק כאן <code>https://ntfy.sh/השם-שבחרת</code>',
    body: `
  <form method="post" style="display:flex;flex-direction:column;gap:12px">
    <input type="hidden" name="action" value="set_webhook">
    <label>כתובת להתראות <span class="hint">לא חובה</span>
      <input type="url" name="alert_webhook" value="${escapeHtml(s.alert_webhook || '')}" placeholder="https://ntfy.sh/...">
    </label>
    <button class="ghost" type="submit">שמירה</button>
  </form>`,
  });

  const addressesFold = fold({
    title: 'הכתובות שלך',
    body: `
  <p class="hint">
    מדיניות פרטיות: <a href="/privacy" target="_blank">${escapeHtml(baseUrl)}/privacy</a><br>
    מחיקת נתונים: <a href="/data-deletion" target="_blank">${escapeHtml(baseUrl)}/data-deletion</a><br>
    כתובת ה-Webhook למטא: <code>${escapeHtml(baseUrl)}/webhook</code>
  </p>`,
  });

  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>תגובה לפרטי</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Assistant:wght@400;600;700&family=Varela+Round&display=swap">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icon-180.png">
<link rel="icon" type="image/png" sizes="512x512" href="/icon-512.png">
<meta name="theme-color" content="#b46255">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="אוטומציות">
<style>${STYLE}</style></head><body><main>

<header class="card">
  <h1>תגובה לפרטי</h1>
  <div class="rule-top">
    ${connected
      ? `<span class="pill ok">מחובר אל ${escapeHtml(s.username || '')}</span>`
      : '<span class="pill bad">לא מחובר</span>'}
    ${days !== null && days < 20
      ? `<span class="pill bad">החידוש האוטומטי של ההרשאה לא עובד, ונשארו ${days} יום. צריך להתחבר מחדש</span>`
      : ''}
  </div>
  ${flash ? `<div class="flash ${flash.bad ? 'bad' : ''}">${escapeHtml(flash.text)}</div>` : ''}
  ${alertHtml}
  ${alertHtml ? `<form method="post"><input type="hidden" name="action" value="clear_alerts"><button class="ghost tiny" type="submit">סימון ההתראות כטופלו</button></form>` : ''}
  ${connected
      ? ''
      : `<form method="get" action="/connect"><button type="submit">חיבור אינסטגרם</button></form>`}
  ${mediaError ? `<div class="hint">לא הצלחתי לטעון את הרילס: ${escapeHtml(mediaError)}</div>` : ''}
</header>

<nav class="tabs">
  <a class="tab${view === 'new' ? ' on' : ''}" href="/admin">אוטומציה חדשה</a>
  <a class="tab${view === 'rules' ? ' on' : ''}" href="/admin?view=rules">האוטומציות שלי <span class="n">${rules.length}</span></a>
  <a class="tab${view === 'settings' ? ' on' : ''}" href="/admin?view=settings">הגדרות</a>
</nav>

${view === 'new' ? `
<section class="card">
  <h2>אוטומציה חדשה</h2>
  <p class="hint">מילה שמי שכותבת אותה, בתגובות או בפרטי, מקבלת ממך הודעה אוטומטית</p>
  ${addRuleForm}
</section>` : ''}

${view === 'rules' ? `
<section class="card">
  <h2>האוטומציות שלי</h2>
  ${rulesHtml || '<p class="hint">עוד לא בנית אוטומציה. אפשר להתחיל במסך "אוטומציה חדשה"</p>'}
</section>` : ''}

${view === 'rules' && leadsHtml ? `
<section class="card">
  <h2>המיילים והפרטים שאספת</h2>
  <div class="scroll"><table><thead><tr><th>מי</th><th>מה ענתה</th><th>מתי</th></tr></thead><tbody>${leadsHtml}</tbody></table></div>
  <div class="actions"><a href="/leads.csv" style="text-decoration:none"><button class="ghost tiny" type="button">הורדה לאקסל (${leadCount})</button></a></div>
</section>` : ''}

${view === 'rules' ? `
<section class="card">
  <h2>פעילות אחרונה</h2>
  ${recentHtml
    ? `<div class="scroll"><table><thead><tr><th>מי</th><th>מה נשלח</th><th>מצב</th><th>מתי</th></tr></thead><tbody>${recentHtml}</tbody></table></div>`
    : '<div class="hint">עוד לא נשלחה אף הודעה</div>'}
</section>` : ''}

${view === 'settings' ? `
<div class="group">
  <h2>הגדרות</h2>
  <p class="hint">את זה מגדירים פעם אחת ולא נוגעים שוב. לחיצה על השורה פותחת אותה</p>
  ${fold({
    title: 'להוסיף את הדף למסך הבית, כמו אפליקציה',
    hint: 'אחרי זה יש לך אייקון על המסך, הדף נפתח בלי סרגל הדפדפן, והסיסמה נשמרת. '
      + 'זה לא מוריד שום דבר ולא תופס מקום, זה קיצור דרך שנראה כמו אפליקציה.',
    body: `
    <p class="step">באייפון, בספארי</p>
    <p class="hint">1. לפתוח את הדף הזה בספארי, לא בכרום ולא מתוך אינסטגרם<br>
    2. ללחוץ על כפתור השיתוף למטה באמצע, הריבוע עם החץ שיוצא כלפי מעלה<br>
    3. לגלול ברשימה ולבחור "הוספה למסך הבית"<br>
    4. ללחוץ "הוספה" מימין למעלה</p>
    <p class="step">באנדרואיד, בכרום</p>
    <p class="hint">לפתוח את התפריט של שלוש הנקודות, ולבחור "התקנת אפליקציה" או "הוספה למסך הבית".</p>
    <div class="note">
      <strong>למה אין כאן כפתור שעושה את זה בלחיצה</strong>
      <p class="hint">אפל לא מאפשרת לאתר להוסיף את עצמו למסך הבית. זה חייב לבוא ממך,
      דרך כפתור השיתוף של ספארי, וזאת החלטה של אפל ולא חסר כאן משהו. באנדרואיד כן אפשר,
      ושם זה יושב בתפריט של הדפדפן.</p>
    </div>`,
  })}
  ${autoCard({
    action: 'save_welcome',
    title: 'הודעת פתיחה למי שכותבת בפעם הראשונה',
    toggle: 'פעיל',
    hint: 'מי ששולחת לך הודעה ראשונה, ולא כתבה מילת מפתח, מקבלת את ההודעה הזאת. פעם אחת בלבד, '
      + 'ולא שוב גם אם היא תכתוב עוד. אם היא כתבה מילת מפתח, נשלחת האוטומציה שלה ולא זה.',
    placeholder: 'היי! 🤍 איך אפשר לעזור?',
    active: s.welcome_active === '1',
    text: s.welcome_text || '',
    button_text: s.welcome_button_text || '',
    button_url: s.welcome_button_url || '',
  })}
  ${openersCard(openers)}
  ${autoCard({
    action: 'save_fallback',
    title: 'תשובת ברירת מחדל',
    toggle: 'פעיל',
    hint: 'לכל הודעה שלא תפסה מילת מפתח ואינה הודעה ראשונה. נשלחת פעם אחת ביממה לכל אחת, '
      + 'כדי שלא תקבל רובוט על כל משפט בשיחה. אם את עונה בעצמך להודעות, אפשר להשאיר את זה כבוי.',
    placeholder: 'קיבלתי! אני עונה ידנית בהקדם 🤍',
    active: s.fallback_active === '1',
    text: s.fallback_text || '',
    button_text: s.fallback_button_text || '',
    button_url: s.fallback_button_url || '',
  })}
  ${gateFold}
  ${askFold}
  ${webhookFold}
  ${addressesFold}
</div>` : ''}

</main>
<script>
// שורת "מה בחרת". בלי זה היה צריך ללחוץ על כל פוסט כדי לדעת מה הוא, וזה
// בדיוק מה שהפריע. הקיר נשאר נקי, והשורה אומרת על מה האוטומציה תעבוד
(function () {
  var grid = document.querySelector('.posts');
  var row = document.querySelector('.chosen');
  var what = row && row.querySelector('.what');
  if (!grid || !row || !what) return;
  grid.addEventListener('change', function (e) {
    var post = e.target.closest && e.target.closest('.post');
    if (!post) return;
    what.textContent = post.getAttribute('data-what') || '';
    row.hidden = false;
  });
}());
</script>
</body></html>`;
}
