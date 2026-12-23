// Stand-ins for names before anything goes to OpenAI, and the real names back in the answer.
// The child -> child1, the parent's other children -> child2, child3...; the people who wrote -> user1, user2...;
// the chats -> chat1, chat2... Names are replaced in the text of messages, searches, comments and found titles too.
// Phone numbers, emails, addresses and school names -> [phone], [email]... (utils/personalDetails.js), and those do not come back.
// Known limit: Hebrew and English spellings are not matched to each other. "Shira" is hidden only when that spelling was
// passed in (see childName below): one Hebrew name has many English spellings, and guessing would hide other words.
// shortcut: a real handle that already looks like a stand-in ("user1") is not told apart from one; rare, and only
// the names in the answer would be off, never what is sent.
const { hideDetails, labelsBack, DETAIL } = require("../utils/personalDetails");

const TOKEN = /\b(child|user|chat)(\d+)\b/g;
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A name as a pattern: a Hebrew letter also matches when it is stretched to 3 or more ("שירהההה"), any space matches any space
const flexible = (name) => escape(name).replace(/\s+/g, "\\s+")
  .replace(/([א-ת])\1*/g, (run, c) => `(?:${c}{${run.length}}|${c}{${Math.max(3, run.length + 1)},})`);

// A name, also with Hebrew prefix letters stuck to it ("משירה", "ולשירה"), not inside another word.
// Three prefix letters ("וכשמאיה") only before a longer name: before a short one they are too often another word.
const prefixes = (name) => `([ומלבשהכ]{0,${name.length >= 4 ? 3 : 2}})`;
const namePattern = (name) => new RegExp(`(^|[^\\p{L}\\p{N}_])${prefixes(name)}(${flexible(name)})(?![\\p{L}\\p{N}_])`, "giu");
// A handle or chat name as it is: "noga_x" is not "noga_x2"
const handlePattern = (h) => new RegExp(`(^|[^\\p{L}\\p{N}_.])${prefixes(h)}(${flexible(h)})(?![\\p{L}\\p{N}_])`, "giu");

// First words of a contact's name that are not a first name. "אמא של נועה" must not hide the word in "אל תספרי לאמא".
const NOT_A_FIRST_NAME = new Set(("אמא אבא סבא סבתא דודה אח אחי אחות אחותי בן בת המורה מורה הגננת גננת המאמן מאמן המדריכה מדריכה המדריך מדריך קבוצת קבוצה " +
  "כיתה כיתת ועד הורי צוות של החברה חברה חבר משפחת הילד הילדה ילד ילדה הבית בית אני לא כל שם " +
  "the my mom mum dad mama papa team class group user official real miss mr mrs dr will may").split(" "));

const usable = (n) => typeof n === "string" && n.trim().length >= 2;
// The parts of a full name: "שירה כהן" -> "שירה", "כהן"
const partsOf = (name) => (/\s/.test(name) ? name.split(/\s+/).map((p) => p.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")) : [])
  .filter((p) => p.length >= 2 && !NOT_A_FIRST_NAME.has(p.toLowerCase()));
// "מאיה לוי", "מאיה 💕" -> "מאיה". null when there is no first name apart from the whole name
function firstNameOf(value) {
  const first = value.trim().split(/\s+/).map((p) => p.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")).find((p) => /\p{L}/u.test(p));
  return first && first.length >= 2 && first !== value.trim() && !NOT_A_FIRST_NAME.has(first.toLowerCase()) ? first : null;
}

// childName: this report's child; otherNames: the parent's other children. Either can be missing. Each can also be a list of
// spellings of one name (["שירה", "Shira"]); the first one is the one that comes back.
function createAnonymizer({ childName = null, otherNames = [] } = {}) {
  const real = {}; // "user1" -> "noga_x"
  const ids = { user: new Map(), chat: new Map() }; // "noga_x" -> "user1"
  const people = new Set(); // the users whose first name is hidden too
  const spellings = (n) => [n].flat().filter(usable).map((x) => x.trim());
  // child1 is always this report's child, also without a name: a brother or sister must never take it
  const names = [spellings(childName), ...otherNames.map(spellings).filter((l) => l.length)];
  names.forEach((l, i) => (real[`child${i + 1}`] = l[0] ?? "הילד/ה")); // only child1 can be without a name
  const childHandles = new Set(); // the child's own usernames and display names
  let textRules = null; // made when text() needs them, because every new name changes them

  // [pattern, stand-in], in this order: whole names, longest first ("noga" must not eat "noga_x", nor "שירה" a handle that
  // holds it), then the parts of the children's names, then the first names of the others
  function makeRules() {
    const firsts = new Map(); // "מאיה" -> the people with that first name
    for (const p of people) {
      const first = firstNameOf(p);
      if (first) firsts.set(first, [...(firsts.get(first) ?? []), p]);
    }
    // two people with one first name: the name gets its own id, so nobody is blamed for what the other one did
    for (const [first, owners] of firsts) if (owners.length > 1) newId("user", first);

    const children = [...names.map((l, i) => [l, `child${i + 1}`]), [[...childHandles], "child1"]];
    const whole = [
      ...[...ids.user, ...ids.chat].map(([h, id]) => [h, id, handlePattern]),
      ...children.flatMap(([l, id]) => l.map((n) => [n, id, namePattern])),
    ].sort((a, b) => b[0].length - a[0].length);
    const parts = [
      ...children.flatMap(([l, id]) => l.flatMap(partsOf).map((n) => [n, id, namePattern])),
      ...[...firsts].map(([first, owners]) => [first, ids.user.get(owners.length > 1 ? first : owners[0]), namePattern]),
    ];
    return [...whole, ...parts].map(([n, id, pattern]) => [pattern(n), (m, pre, prefix) => pre + prefix + id]);
  }

  // Another name of this report's child to hide in texts: their username in the messages, or the name typed in the form.
  // A friend with that same name still gets their own user id from idOf().
  function isChild(value) {
    if (!usable(value)) return;
    childHandles.add(value.trim());
    textRules = null;
  }

  function newId(kind, value) {
    if (ids[kind].has(value)) return;
    const id = `${kind}${ids[kind].size + 1}`;
    ids[kind].set(value, id);
    real[id] = value;
  }

  // The stand-in for a person or chat, made the first time it is seen. Call it for every sender and chat before
  // text(), so a handle is replaced in a message even when that person writes later.
  // person: false for an account that is not a contact: its first word can be any word ("The Cat Channel").
  function idOf(kind, value, { person = true } = {}) {
    if (kind === "user" && value === "child") return "child1"; // the child's own messages (parsers/analyze.js)
    if (!ids[kind].has(value) || (kind === "user" && person && !people.has(value))) textRules = null;
    newId(kind, value);
    if (kind === "user" && person) people.add(value);
    return ids[kind].get(value);
  }

  // The sender of a found alert. When the child wrote the message, parsers/analyze.js puts their name there (or
  // הילד/הילדה without one), not "child". Someone in the chats with that same name is still a user.
  const childNames = ["הילד", "הילדה", ...names[0]];
  const foundId = (from) => (!ids.user.has(from) && childNames.includes(from) ? "child1" : idOf("user", from));

  // Names and personal details in free text -> stand-ins. details: false for a link, where a long number is not a phone
  function text(s, { details = true } = {}) {
    if (typeof s !== "string") return s;
    textRules ??= makeRules();
    // the details first, while the text around them is whole; then names, but not inside "[phone]"
    return (details ? hideDetails(s) : s).split(new RegExp(`(${DETAIL.source.replace("(", "(?:")})`))
      .map((part, i) => (i % 2 ? part : textRules.reduce((out, [re, replace]) => out.replace(re, replace), part))).join("");
  }

  // Stand-ins in the answer -> the real names, and "[phone]" in Hebrew. In `from`, child1 goes back to "child" (as parsers/analyze.js has it).
  const back = (s) => (typeof s === "string" ? labelsBack(s).replace(TOKEN, (t) => real[t] ?? t) : s);
  const backFrom = (s) => (s === "child1" ? "child" : back(s));

  return { idOf, isChild, foundId, text, back, backFrom };
}

module.exports = { createAnonymizer };
