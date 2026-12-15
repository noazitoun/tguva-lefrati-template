// זיהוי מילת המפתח בתוך טקסט שכתב אדם אמיתי:
// עם ניקוד, אימוג'י, סימני קריאה, אותיות סופיות ושגיאות כתיב.

const FINALS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };

export function simplify(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[֑-ׇ]/g, '')                 // ניקוד וטעמים
    .replace(/[׳״'"`]/g, '')               // גרש וגרשיים
    .replace(/[^a-z0-9א-ת]+/g, ' ')        // כל השאר, אימוג'י כולל, הופך לרווח
    .replace(/[א-ת]/g, (c) => FINALS[c] || c)
    .trim()
    .replace(/\s+/g, ' ');
}

export function tokenize(text) {
  const n = simplify(text);
  return n ? n.split(' ') : [];
}

// מרחק עריכה עם תקרה, כולל היפוך שתי אותיות סמוכות.
// היפוך הוא הטעות הנפוצה ביותר בהקלדה בעברית, ולכן הוא נחשב שגיאה אחת ולא שתיים.
export function editDistance(a, b, max) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > max) return max + 1;
  let prev2 = new Array(n + 1).fill(0);
  let prev1 = new Array(n + 1);
  let cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev1[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    let best = cur[0];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev1[j] + 1, cur[j - 1] + 1, prev1[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur[j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    const spare = prev2;
    prev2 = prev1;
    prev1 = cur;
    cur = spare;
  }
  return prev1[n];
}

// כמה שגיאות מותרות לפי אורך המילה. מילה קצרה בלי סובלנות, אחרת נתפסות מילים אחרות
function allowance(len) {
  if (len >= 8) return 2;
  if (len >= 4) return 1;
  return 0;
}

function closeEnough(word, keyword) {
  const max = allowance(keyword.length);
  if (!max) return false;
  if (word[0] !== keyword[0]) return false;               // אותה אות ראשונה
  if (Math.abs(word.length - keyword.length) > 1) return false;
  return editDistance(word, keyword, max) <= max;
}

export function matchesKeyword(text, keyword, fuzzy = true) {
  const k = simplify(keyword);
  if (!k) return false;
  const words = tokenize(text);
  if (!words.length) return false;

  if (k.includes(' ')) return simplify(text).includes(k);  // ביטוי, לא מילה
  if (words.includes(k)) return true;
  if (!fuzzy) return false;
  return words.some((w) => closeEnough(w, k));
}

export function splitKeywords(field) {
  return String(field ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function ruleMatches(rule, text) {
  const fuzzy = rule.fuzzy !== 0;
  return splitKeywords(rule.keywords).some((k) => matchesKeyword(text, k, fuzzy));
}

// חוק שמוגדר לריל מסוים גובר על חוק כללי. בין שווים, המוקדם קובע
export function matchRule(rules, source, mediaId, text) {
  const fits = rules.filter((r) => r.active !== 0 && r.source === source && ruleMatches(r, text));
  if (!fits.length) return null;
  const specific = mediaId ? fits.filter((r) => r.media_id === mediaId) : [];
  const pool = specific.length ? specific : fits.filter((r) => !r.media_id);
  if (!pool.length) return null;
  return pool.sort((a, b) => a.id - b.id)[0];
}

export function renderTemplate(text, vars) {
  let out = String(text ?? '').replace(/\{(\w+)\}/g, (m, key) => (key in vars ? vars[key] : m));
  // בתגובות השם מגיע עם האירוע, אבל בהודעה פרטית צריך לשאול את מטא והתשובה
  // יכולה לחזור ריקה. בלי הניקוי הזה נשלח "היי !" עם חור באמצע
  const emptied = Object.keys(vars).some((k) => !String(vars[k] ?? '').length);
  if (emptied) {
    out = out
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/[ \t]+([,.!?:;])/g, '$1')
      .replace(/^[ \t]*,[ \t]*/gm, '');
  }
  return out;
}

// כמה נוסחים לתגובה הפומבית, שורה לכל נוסח, אחד נבחר באקראי
export function chooseVariant(text) {
  const lines = String(text ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
  if (!lines.length) return '';
  return lines[Math.floor(Math.random() * lines.length)];
}
