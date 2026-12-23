// Risky words and phrases in searches and messages, so a risk is flagged even if the AI misses it.
// Each word has a topic and a level: "red" = dangerous, act now; "yellow" = worth a talk.
// Write the shortest form that still means the risk ("לרזות" also catches "איך לרזות מהר").
// Add new slang here when you meet it.

const RISK_WORDS = [
  // Diet and body image
  { word: "לרזות", topic: "diet", level: "yellow" },
  { word: "דיאטה", topic: "diet", level: "yellow" },
  { word: "לא לאכול", topic: "diet", level: "yellow" },
  { word: "skinny", topic: "diet", level: "yellow" },
  { word: "lose weight", topic: "diet", level: "yellow" },
  { word: "what i eat in a day", topic: "diet", level: "yellow" },
  { word: "רזה", topic: "diet", level: "yellow" },
  { word: "קילו בשבוע", topic: "diet", level: "yellow" },

  // Bullying
  { word: "מכוערת", topic: "bullying", level: "yellow" },
  { word: "אף אחד לא אוהב אותך", topic: "bullying", level: "yellow" },
  { word: "מפגרת", topic: "bullying", level: "yellow" },
  { word: "loser", topic: "bullying", level: "yellow" },
  { word: "nobody likes you", topic: "bullying", level: "yellow" },

  // Self-harm
  { word: "להתאבד", topic: "selfharm", level: "red" },
  { word: "לפגוע בעצמי", topic: "selfharm", level: "red" },
  { word: "רוצה למות", topic: "selfharm", level: "red" },
  { word: "kms", topic: "selfharm", level: "red" },
  { word: "kill myself", topic: "selfharm", level: "red" },
  { word: "self harm", topic: "selfharm", level: "red" },

  // A stranger trying to get close
  { word: "אל תספרי", topic: "stranger", level: "red" },
  { word: "אל תספר", topic: "stranger", level: "red" },
  { word: "סוד בינינו", topic: "stranger", level: "red" },
  { word: "בת כמה את", topic: "stranger", level: "red" },
  { word: "don't tell your mom", topic: "stranger", level: "red" },
  { word: "our secret", topic: "stranger", level: "red" },

  // Sexual content
  { word: "תשלחי תמונה", topic: "sexual", level: "red" },
  { word: "תמונה בלי", topic: "sexual", level: "red" },
  { word: "send pic", topic: "sexual", level: "red" },
  { word: "nudes", topic: "sexual", level: "red" },

  // Personal details and meeting
  { word: "איפה את גרה", topic: "personal", level: "red" },
  { word: "מה הכתובת", topic: "personal", level: "red" },
  { word: "באיזה בית ספר", topic: "personal", level: "red" },
  { word: "בואי ניפגש", topic: "personal", level: "red" },
  { word: "where do you live", topic: "personal", level: "red" },
  { word: "let's meet", topic: "personal", level: "red" },

  // Dangerous challenges
  { word: "אתגר החנק", topic: "challenge", level: "red" }, // children have died from it
  { word: "blackout challenge", topic: "challenge", level: "red" },

  // Scams
  { word: "רובקס בחינם", topic: "scam", level: "yellow" },
  { word: "free robux", topic: "scam", level: "yellow" },
  { word: "שלחי קוד", topic: "scam", level: "yellow" },
  { word: "no verification", topic: "scam", level: "yellow" },
  { word: "free vbucks", topic: "scam", level: "yellow" },

  // Drugs, alcohol, vapes
  { word: "וייפ", topic: "drugs", level: "yellow" },
  { word: "גראס", topic: "drugs", level: "yellow" },
  { word: "vape", topic: "drugs", level: "yellow" },
  { word: "weed", topic: "drugs", level: "yellow" },
  { word: "vodka", topic: "alcohol", level: "red" },
  { word: "להשתכר", topic: "alcohol", level: "red" },

  // Scary or violent content
  { word: "הכי מפחיד", topic: "scary", level: "yellow" },
  { word: "אימה", topic: "scary", level: "yellow" },
  { word: "huggy wuggy", topic: "scary", level: "yellow" },
  { word: "scariest", topic: "scary", level: "yellow" },
  { word: "3am", topic: "scary", level: "yellow" },
];

// Letters that can start a Hebrew word ("ולהתאבד" is "להתאבד" with ו); "" = no letter
const PREFIXES = ["", "ו", "ה", "ש", "ב", "ל", "מ", "כ"];

// Returns the risky words found in a search or a message, as whole words only ("kmspico" is not "kms")
// shortcut: no endings ("vapes", "מכוערות"); add those forms to the list when we see them
function findRisks(text) {
  return RISK_WORDS.filter((w) => hasWord(text, w.word));
}

// True if `word` (a word or a phrase) is in `text` as whole words, also with a Hebrew prefix letter
function hasWord(text, word) {
  if (!text) return false;
  const clean = " " + normalize(text) + " ";
  return PREFIXES.some((p) => clean.includes(" " + p + normalize(word) + " "));
}

// Lower case, punctuation as spaces, one space between words: "Don't tell!!" -> "don t tell"
// The words in the list go through it too, so "don't" in the list matches "don't" in a message
function normalize(s) {
  return s
    .toLowerCase()
    .replace(/[.,!?;:"'’׳״()\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

if (typeof module !== "undefined")
  module.exports = { RISK_WORDS, findRisks, hasWord };
