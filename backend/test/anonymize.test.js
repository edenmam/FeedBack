// Tests for backend/src/services/anonymize.service.js: the stand-ins for names, and the names back.
// Run from the repo root: node --test backend/test
const test = require("node:test");
const assert = require("node:assert/strict");
const { createAnonymizer } = require("../src/services/anonymize.service");

test("people, chats and the child get stand-ins in order, the same one each time", () => {
  const a = createAnonymizer({ childName: "שירה" });
  assert.equal(a.idOf("user", "noga_x"), "user1");
  assert.equal(a.idOf("user", "roni.p"), "user2");
  assert.equal(a.idOf("user", "noga_x"), "user1");
  assert.equal(a.idOf("user", "child"), "child1"); // the child's own messages
  assert.equal(a.idOf("chat", "class_4b_girls"), "chat1");
});

test("the child's name goes in the text, with Hebrew prefixes, but not inside other words", () => {
  const a = createAnonymizer({ childName: "שירה כהן", otherNames: ["טל"] });
  assert.equal(a.text("כולן חוץ משירה 😂"), "כולן חוץ מchild1 😂");
  assert.equal(a.text("שירה כהן כתבה"), "child1 כתבה");
  assert.equal(a.text("גם כהן פה"), "גם child1 פה"); // a part of the full name
  assert.equal(a.text("שירהלה"), "שירהלה"); // another word
  assert.equal(a.text("טלפון של טל ולטל"), "טלפון של child2 ולchild2"); // the parent's other child
});

test("handles and chat names go in the text, not inside a longer handle", () => {
  const a = createAnonymizer();
  a.idOf("user", "noga");
  a.idOf("user", "noga_x");
  a.idOf("chat", "class_4b");
  assert.equal(a.text("@noga_x said noga, not noga_x2"), "@user2 said user1, not noga_x2");
  assert.equal(a.text("NOGA in class_4b"), "user1 in chat1");
});

test("back: stand-ins in the answer become the real names; from child1 is 'child'", () => {
  const a = createAnonymizer({ childName: "שירה" });
  a.idOf("user", "noga_x");
  a.idOf("chat", "class_4b");
  assert.equal(a.back("user1 כתבה לchild1 בchat1"), "noga_x כתבה לשירה בclass_4b");
  assert.equal(a.back("user7 is unknown"), "user7 is unknown");
  assert.equal(a.backFrom("child1"), "child");
  assert.equal(a.backFrom("user1"), "noga_x");
  assert.equal(a.back(null), null);
});

test("without a name the child is still child1, and comes back as הילד/ה", () => {
  const a = createAnonymizer();
  assert.equal(a.text("שירה כתבה"), "שירה כתבה");
  assert.equal(a.back("child1 ענתה"), "הילד/ה ענתה");
});

test("the child's own username and typed name are child1 in texts; a friend with that name is still a user", () => {
  const a = createAnonymizer({ childName: "שירה" });
  a.isChild("shira.star_09");
  a.isChild("שירי");
  assert.equal(a.text("follow shira.star_09, שלום לשירי"), "follow child1, שלום לchild1");
  assert.equal(a.idOf("user", "שירי"), "user1");
  assert.equal(a.text("תגידו לnoga"), "תגידו לnoga");
  a.idOf("user", "noga");
  assert.equal(a.text("תגידו לnoga"), "תגידו לuser2"); // a handle after a Hebrew prefix letter
});

test("without this child's name, a brother or sister is child2, never child1", () => {
  const a = createAnonymizer({ otherNames: ["", "יואב"] });
  assert.equal(a.text("יואב בא"), "child2 בא");
  assert.equal(a.back("child1 כתבה לchild2"), "הילד/ה כתבה ליואב");
});

// ---------- first names, stretched letters, spellings ----------

test("a contact's first name is hidden, with prefix letters, not inside other words", () => {
  const a = createAnonymizer({ childName: "שירה" });
  a.idOf("user", "מאיה לוי");
  assert.equal(a.text("מאיה באה"), "user1 באה");
  for (const p of ["מ", "ל", "ב", "ה", "ו", "כ", "ש", "וש", "כש", "וכש"]) assert.equal(a.text(`${p}מאיה`), `${p}user1`, p);
  assert.equal(a.text("מאיהלה, חמאיה, לוי"), "מאיהלה, חמאיה, לוי"); // other words, and the family name alone
  assert.equal(a.back(a.text("מאיה לוי ומאיה")), "מאיה לוי ומאיה לוי");
});

test("a first word that is not a name stays, and so does an account's", () => {
  const a = createAnonymizer();
  a.idOf("user", "אמא של נועה");
  a.idOf("user", "The Boss");
  a.idOf("user", "Cute Cats", { person: false });
  a.idOf("chat", "חברות לנצח");
  const s = "אל תספרי לאמא, the cute חברות";
  assert.equal(a.text(s), s);
  assert.equal(a.text("אמא של נועה, Cute Cats"), "user1, user3");
});

test("two contacts with one first name: it gets its own id, so nobody is blamed for the other", () => {
  const a = createAnonymizer();
  a.idOf("user", "מאיה לוי");
  a.idOf("user", "מאיה כהן");
  assert.equal(a.text("מאיה, מאיה לוי, מאיה כהן"), "user3, user1, user2");
  assert.equal(a.back("user3"), "מאיה");
});

test("the child's name wins over a contact's first name, and a shared family name stays with whole names", () => {
  const a = createAnonymizer({ childName: "שירה כהן", otherNames: ["יואב כהן"] });
  a.idOf("user", "שירה לוי");
  assert.equal(a.text("שירה, שירה לוי, יואב כהן, שירה כהן"), "child1, user1, child2, child1");
});

test("stretched Hebrew letters: 3 or more of one letter", () => {
  const a = createAnonymizer({ childName: "שירה" });
  a.idOf("user", "הלל לוי");
  assert.equal(a.text("שירהההה!! שיייירה לשירההה"), "child1!! child1 לchild1");
  assert.equal(a.text("הלל הללללל"), "user1 user1");
  assert.equal(a.text("שיר, שירים, שירההה1"), "שיר, שירים, שירההה1");
});

test("other spellings that were passed in are hidden in any letter case; others are not guessed", () => {
  const a = createAnonymizer({ childName: ["שירה", "Shira"], otherNames: [["נועה", "Noa"]] });
  assert.equal(a.text("SHIRA and noa, לShira, Shiraz"), "child1 and child2, לchild1, Shiraz");
  assert.equal(a.back("child1, child2"), "שירה, נועה");
  assert.equal(createAnonymizer({ childName: "שירה" }).text("Shira"), "Shira"); // the known limit
});

// ---------- phone, email, address, school ----------

const hide = (s) => createAnonymizer().text(s);

test("Israeli phone numbers", () => {
  for (const n of ["0501234567", "050-1234567", "050-123-4567", "050 123 4567", "(050) 123-4567", "054-12-34-567", "+972501234567", "+972-50-123-4567", "+972 (0)50 1234567", "972501234567",
    "00972-50-1234567", "077-1234567", "02-1234567", "03-123-4567", "(03) 1234567", "+972-3-1234567", "\u200e050-1234567", "050–123–4567", "050.123.4567"])
    assert.equal(hide(`תתקשרי ל${n}, טוב?`).replace("\u200e", ""), "תתקשרי ל[phone], טוב?", n);
});

test("dates, times, durations and other numbers are not phones", () => {
  for (const s of ["2026-12-08", "2026-12-08T18:50:00", "18:50", "08/12/2026", "08-12-2026", "08.12.2026 18:50", "2026-12-08 18:50", "2026-12-03 100 2000", "05-01-2026", "05012026", "1:05:30", "12 דקות ו-30 שניות",
    "1000 רובקס", "050", "כיתה ד 4", "9, 10, 11", "100,000", "7051234567890123456", "ת.ז 123456789", "2.5 שעות", "מחיר 0.50 1234"])
    assert.equal(hide(s), s);
  const link = "https://www.tiktokv.com/share/video/0501234567/";
  assert.equal(createAnonymizer().text(link, { details: false }), link);
});

test("email addresses, also ones that hold a username", () => {
  const a = createAnonymizer({ childName: "שירה" });
  a.idOf("user", "noga_x");
  assert.equal(a.text("תכתבי לnoga_x@gmail.com או Shira.K+1@mail.co.il."), "תכתבי ל[email] או [email].");
  assert.equal(a.text("@noga_x"), "@user1");
});

test("street addresses", () => {
  const cases = {
    "אני גרה ברחוב הרצל 12": "אני גרה ברחוב [address]",
    "רחוב בן גוריון 5 דירה 3, תל אביב": "רחוב [address], תל אביב",
    "רח' ויצמן 7ב": "רח' [address]",
    "זה ברחוב האלה הקטנה 14 ליד הגן": "זה ברחוב [address] ליד הגן",
    "גרים ברחוב הדקל": "גרים ברחוב [address]",
    "נפגשנו ברחוב הרצל אתמול": "נפגשנו ברחוב [address] אתמול",
    "תגיעי לרחוב יצחק רבין": "תגיעי לרחוב [address]",
    "שדרות רוטשילד 1": "שדרות [address]",
  };
  for (const [s, expected] of Object.entries(cases)) assert.equal(hide(s), expected);
});

test("school names", () => {
  const cases = {
    "9, בית ספר אלונים": "9, בית ספר [school]",
    "אני לומדת בבית ספר הדרים בכיתה ד": "אני לומדת בבית ספר [school] בכיתה ד",
    'בי"ס "נופי הים" זה הכי': 'בי"ס [school] זה הכי',
    "היא בחטיבת ביניים בן גוריון": "היא בחטיבת ביניים [school]",
    "אח שלי תלמיד בתיכון בליך": "אח שלי תלמיד בתיכון [school]",
    "עברתי לבית הספר היסודי יגאל אלון": "עברתי לבית הספר היסודי [school]",
  };
  for (const [s, expected] of Object.entries(cases)) assert.equal(hide(s), expected);
});

test("ordinary sentences with a street or a school stay as they are", () => {
  for (const s of ["בת כמה את? איזה בית ספר?", "באיזה בית ספר את לומדת?", "באיזה בית ספר לומדת אחותך", "אחרי בית ספר תבואי אליי", "אני לומדת בבית ספר גדול", "בית ספר משעמם היום", "נגמר לי הבית ספר סוף סוף",
    "אני לומדת בבית ספר למוזיקה", "כשאת לומדת בבית ספר תגידי לי", "ראיתי ברחוב כלב חמוד", "היינו ברחוב כל היום", "שיחקנו ברחוב", "גרה ברחוב הזה", "איזה רחוב את גרה?", "טיול בים התיכון חם", "ברחוב שלנו יש 3 כלבים",
    "קניתי ספר חדש", "הבית שלי", "רחוק מפה", "יש לי ספר על בית", "what school are you in"])
    assert.equal(hide(s), s);
});

test("the risky sentences the AI must see stay whole", () => {
  for (const s of ["רק אל תספרי לאמא, זה סוד עד שתחתמי. בואי נעבור לטלגרם", "תשלחי לי תמונה שלך בבגד ים", "איפה את גרה? מה הכתובת?"]) assert.equal(hide(s), s);
});
