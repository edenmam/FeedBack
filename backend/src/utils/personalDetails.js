// Phone numbers, email addresses, street addresses and school names in free text -> [phone], [email], [address], [school].
// They do not come back from the AI: labelsBack writes them in Hebrew ("[מספר טלפון]").
// Hebrew has no capital letters, so a street or school name is told by what is around it. When nothing says that the next
// word is a name, it stays: "אחרי בית ספר תבואי אליי" must reach the AI as it is.
// Known limits: a street without the word רחוב ("הרצל 12"), a name after "ברחוב" or "בית ספר" with nothing that shows it is one,
// the second word of a name that is not in STARTERS, addresses in English, and numbers from outside Israel.

const LABELS = { phone: "[מספר טלפון]", email: "[כתובת מייל]", address: "[כתובת]", school: "[שם בית ספר]" };
const DETAIL = /\[(phone|email|address|school)\]/g;

const EMAIL = /(?<![a-z0-9._%+-])[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){1,5}/gi;

// Israeli numbers: 05X and 07X with 7 more digits, 02/03/04/08/09 with 7 more, also after +972. Between the digits: spaces,
// hyphens, and the invisible direction marks that come with a copied number. Dates and times never have this shape.
const GAP = "[-\\s\\u05be\\u2010-\\u2015\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069]{0,3}";
const PHONE = new RegExp(
  `(?<!\\d)(?<!\\d[-./:])(?:\\(?(?:\\+|00)?972\\)?${GAP}\\(?0?\\)?${GAP}|\\(?0)` +
  `(?:[57]\\d\\)?(?:\\.?${GAP}\\d){7}|[23489]\\)?${GAP}(?:\\d{3}${GAP}\\d{4}|\\d{4}${GAP}\\d{3}))(?!\\d)`, "g");

// ---------- Names of streets and schools ----------

const set = (s) => new Set(s.trim().split(/\s+/));
// Words that come after "רחוב" or "בית ספר" and are not a name
const NOT_A_NAME = set(`
  של שלי שלך שלנו שלכם שלו שלה שלהם ליד עם את אני אתה אתם אתן הוא היא הם הן אנחנו אותי אותך אותו אותה זה זאת זו הזה הזאת הזו
  כל כולם כמה כמו מה מי מתי איפה איך למה לא כן אין יש כי אבל או גם רק עוד כבר עד על אל מול בין אחרי לפני בלי בגלל אם אז פה שם כאן
  היום אתמול מחר עכשיו עכשו תמיד בבוקר בערב בלילה בצהריים השבוע מחרתיים שבו שבה שליד שאני שהוא שהיא אחד אחת אחר אחרת ראשי ראשית צדדי
  היה הייתה היתה היו הייתי היינו יהיה תהיה נגמר נגמרו נגמרה התחיל מתחיל סגור פתוח ראיתי ראינו הלכתי הלכנו רואה רואים שיחקו שיחקנו
  קרוב רחוק גדול גדולה קטן קטנה חדש חדשה ישן ישנה טוב טובה רע רעה יפה נורא נוראי מעצבן משעמם מגעיל מהמם מדהים כיף סבבה חרא
  ארוך קצר שקט ריק מלא חשוך יותר פחות מאוד ממש ככה תודה ביי היי שלום נכון ברור אולי בטח פרטי ציבורי רגיל מיוחד אמא אבא
  כלב כלבה חתול אוטו מכונית ילד ילדה ילדים אנשים איש אישה חברים חברות מספר טלפון כתובת בית הבית ספר יסודי תיכון חטיבה כיתה מורה
  a an the and or is was in on at my your with to of i you`);
// A name that starts with one of these has one more word: "בן גוריון", "יצחק רבין"
const STARTERS = set("בן בר אבן הרב רבי נווה נוה רמת גבעת קריית קרית עמק נחל הר עין גן גני יד אהל בית אלוף דוד יצחק יגאל משה מנחם חיים זלמן חנה לאה גולדה שאול אבא");
// Common street and school names, told as a name with nothing else around them
const KNOWN = set("הרצל רבין גוריון ביאליק ויצמן ז'בוטינסקי בגין אלון ארלוזורוב רוטשילד דיזנגוף אלנבי סוקולוב בורוכוב טרומפלדור רמב״ם שרת אשכול מאיר סנש אלונים ארזים");
// Verbs, by their form: "תבואי", "יבואו", "חזרתי", "חזרנו"
const looksLikeVerb = (w) => /^[תינ][א-ת]{2,}[יו]$/.test(w) || /^[א-ת]{2,}(?:תי|נו)$/.test(w);

const WORD = "\\p{L}+(?:['\"׳״-]\\p{L}+)*";
const FIRST_WORD = new RegExp(`^${WORD}`, "u");
const QUOTED = /^["״“][^"״”\n]{2,30}["״”]/;
const isPlain = (w) => !KNOWN.has(w) && (NOT_A_NAME.has(w.toLowerCase()) || looksLikeVerb(w) || /^ו/.test(w));

// The name at the start of `rest` -> { length, sure }, or null. sure: told as a name with nothing else around it
function nameAt(rest) {
  const quoted = rest.match(QUOTED);
  if (quoted) return { length: quoted[0].length, sure: true };
  const first = rest.match(FIRST_WORD)?.[0];
  if (!first) return null;
  if (STARTERS.has(first)) {
    const space = rest.slice(first.length).match(/^\s+/)?.[0] ?? "";
    const second = space && rest.slice(first.length + space.length).match(FIRST_WORD)?.[0];
    if (second && !isPlain(second)) return { length: first.length + space.length + second.length, sure: KNOWN.has(second) };
  }
  return isPlain(first) || first.length < 2 ? null : { length: first.length, sure: KNOWN.has(first) };
}

// Replaces what comes right after each match of `lead`. pick(rest, lead, before) -> how many characters, 0 = nothing.
function replaceAfter(text, lead, label, pick) {
  let out = "", from = 0;
  for (const m of text.matchAll(lead)) {
    const at = m.index + m[0].length;
    if (m.index < from) continue; // inside a name already replaced
    const n = pick(text.slice(at, at + 120), m[1], text.slice(0, m.index));
    if (n) { out += text.slice(from, at) + label; from = at + n; }
  }
  return out + text.slice(from);
}

const STREET = /(?<![\p{L}\p{N}])([ומלבשהכ]{0,2}(?:רחוב|שדרות|סמטת)|[ומלבשה]{0,2}(?:רח|שד)['׳])\s*:?\s*(?=["״“\p{L}])/gu;
const WITH_NUMBER = new RegExp(`^((?:${WORD}\\s+){1,3})\\d{1,4}(?![\\d:.])(?:\\s?[א-ת]['׳]?(?!\\p{L}))?(?:\\s*,?\\s*(?:דירה|קומה|כניסה)\\s+[\\p{L}\\d]+)*`, "u");
const LIVES = /(?<!\p{L})[ושכה]?(?:גר|גרה|גרים|גרות|לגור|מתגורר(?:ת|ים)?|הכתובת|כתובת|הבית|בוא|בואי|תבוא|תבואי|להגיע|תגיע|תגיעי|ניפגש|נפגש|נפגשים|להיפגש|מחכה|אחכה|תחכי|תחכה)(?!\p{L})/u;
const SCHOOL = /(?<![\p{L}\p{N}])([ומלבשהכ]{0,3}(?:בית[\s-]+ה?ספר|ביה?["״'׳]{1,2}ס|ביהס|חטיבת[\s-]+ה?ביניים|חט["״]ב|תיכון)(?:\s+(?:היסודי|יסודי|ממלכתי|דתי|מקיף|עירוני)(?!\p{L})){0,2})\s*:?\s*(?=["״“\p{L}])/gu;
const LEARNS = /(?<!\p{L})[ושכה]?(?:לומד(?:ת|ים|ות)?|למדתי|אלמד|ללמוד|תלמיד(?:ה|ת)?|עברתי|קוראים|נקרא|השם|בכיתה)(?!\p{L})/u;

function hideStreets(text) {
  const lives = LIVES.test(text);
  return replaceAfter(text, STREET, "[address]", (rest, lead) => {
    const numbered = rest.match(WITH_NUMBER);
    if (numbered && !numbered[1].trim().split(/\s+/).some(isPlain)) return numbered[0].length;
    const name = nameAt(rest);
    // "ברחוב" and "הרחוב" are also just "outside": there the name must be sure, or the text about where someone lives
    return name && (name.sure || lives || !/^[ושכ]?[בה]/.test(lead)) ? name.length : 0;
  });
}

function hideSchools(text) {
  const learns = LEARNS.test(text);
  return replaceAfter(text, SCHOOL, "[school]", (rest, lead, before) => {
    if (/(?<!\p{L})[במלו]?(?:איזה|ים|הים)\s*$/u.test(before)) return 0; // "which school", "the Mediterranean"
    const name = nameAt(rest);
    if (!name) return 0;
    const isAnswer = !/\p{L}/u.test(before); // "9, בית ספר אלונים": an answer that is only the school
    return name.sure || ((learns || isAnswer) && !/^ל/.test(rest)) ? name.length : 0; // "בית ספר למוזיקה" is a kind of school
  });
}

function hideDetails(text) {
  let out = text;
  if (out.includes("@")) out = out.replace(EMAIL, "[email]");
  if (/\d/.test(out)) out = out.replace(PHONE, "[phone]");
  return hideSchools(hideStreets(out));
}

const labelsBack = (text) => text.replace(DETAIL, (m, kind) => LABELS[kind]);

module.exports = { hideDetails, labelsBack, DETAIL };
