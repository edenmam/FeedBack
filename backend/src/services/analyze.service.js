// Contract 1 (parser output) -> contract 2 (report): the example report in mock mode, or the AI and then the rules.
const fs = require("fs");
const config = require("../config");
const { daysBetween } = require("../utils/dates");
const { findRisks } = require("../../../parsers/riskWords.js");
const { SYSTEM_PROMPT } = require("../../../prompts.js");
const openai = require("./openai.client");
const { applyRules } = require("./rules.service");

// The fields every AI answer must have (contract 2, besides child, range and stats)
const REPORT_FIELDS = ["summary", "safetyScore", "topics", "searches", "alerts", "areas"];

// The report for one parsed export. child, range and stats are copied as they are from the parser (contract 2).
async function analyze(parsed) {
  const report = config.openai.enabled ? await analyzeWithAI(parsed) : await mockReport();
  return { child: parsed.child, range: parsed.range, stats: parsed.stats, ...withoutCopied(report) };
}

// Mock mode: wait a second like a real call, then answer with the example report
async function mockReport() {
  await new Promise((r) => setTimeout(r, 1000));
  return JSON.parse(fs.readFileSync(config.paths.exampleReport, "utf8"));
}

// Real mode: one AI call, then the rules
async function analyzeWithAI(parsed) {
  const input = buildAIInput(parsed);
  const report = await openai.chatJson({ system: SYSTEM_PROMPT, user: JSON.stringify(input) });
  for (const k of REPORT_FIELDS) {
    if (!(k in report)) throw new Error(`התשובה של ה-AI חסרה את השדה ${k}`);
  }
  return applyRules(report, input);
}

// Send only what the AI needs (no name, no links, no hour table)
function buildAIInput(parsed) {
  const watched = parsed.watched || [];
  // Only YouTube has titles; TikTok and Instagram send none
  const titles = watched
    .map((w) => w.title)
    .filter(Boolean)
    .slice(-300);

  // Minutes per calendar date, so the screen-time limit is checked per day in a week and in a month alike
  // (stats.minutesPerDay is per weekday, so in a month report it adds up about 4 days)
  const minPerVideo = parsed.stats.videos
    ? parsed.stats.minutes / parsed.stats.videos
    : 0;
  const byDate = {};
  for (const w of watched)
    byDate[w.time.slice(0, 10)] =
      (byDate[w.time.slice(0, 10)] || 0) + minPerVideo;
  const daysInReport = parsed.range
    ? daysBetween(parsed.range.from, parsed.range.to)
    : 7;
  const limit = parsed.settings?.screenTimeLimitMin ?? null;

  const input = {
    platform: parsed.platform,
    child: {
      age: parsed.child?.age ?? null,
      gender: parsed.child?.gender ?? null,
    },
    range: parsed.range,
    daysInReport,
    screenTimeLimitMin: limit,
    daysOverLimit: limit
      ? Object.values(byDate).filter((m) => m > limit).length
      : 0,
    stats: {
      videos: parsed.stats.videos,
      minutes: parsed.stats.minutes,
      avgMinutesPerDay: Math.round(parsed.stats.minutes / daysInReport),
      nightPercent: parsed.stats.nightPercent,
    },
    watchedTitles: titles,
    searches: parsed.searches.map((s) =>
      withRisk({ time: s.time, text: s.text }),
    ),
    messages: parsed.messages.map((m) =>
      withRisk({
        time: m.time,
        chat: m.chat,
        from: m.fromChild ? "הילד/ה" : m.from,
        text: m.text,
      }),
    ),
  };
  return input;
}

// Adds the words from parsers/riskWords.js found in the text, as a hint for the AI
function withRisk(item) {
  const found = findRisks(item.text);
  if (found.length)
    item.riskWords = found.map((w) => ({
      word: w.word,
      topic: w.topic,
      level: w.level,
    }));
  return item;
}

function withoutCopied({ child, range, stats, ...rest }) {
  return rest;
}

module.exports = { analyze, buildAIInput };
