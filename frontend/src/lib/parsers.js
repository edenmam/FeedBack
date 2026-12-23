// The team's analysis scripts in ../parsers, loaded once for the browser.
// They are plain scripts (Node require / browser global), so load them as text; each one reads the helpers of the
// ones before it from globalThis in the browser, so the order matters.
import riskSrc from '../../../parsers/riskWords.js?raw'
import topicsSrc from '../../../parsers/topics.js?raw'
import patternsSrc from '../../../parsers/patterns.js?raw'
import groupingSrc from '../../../parsers/grouping.js?raw'
import analyzeSrc from '../../../parsers/analyze.js?raw'
import trendsSrc from '../../../parsers/trends.js?raw'
import compareSrc from '../../../parsers/compare.js?raw'

const load = (src, names) => new Function(`${src}\nreturn ${names}`)()
Object.assign(globalThis, load(riskSrc, '{ hasWord, findRisks }'))
Object.assign(globalThis, load(topicsSrc, '{ classifyTitle, summarizeTopics }'))
Object.assign(globalThis, load(patternsSrc, '{ patternsOf }'))
Object.assign(globalThis, load(groupingSrc, '{ groupYouTubeWatched, groupYouTubeSearches, groupInstagramSearches, groupTikTokSearches, groupByAuthor, groupByLink }'))

export const { analyzeWeek, buildBeforeAI } = load(analyzeSrc, '{ analyzeWeek, buildBeforeAI }')
export const { weekSummary, trendsOf } = load(trendsSrc, '{ weekSummary, trendsOf }')
export const { comparePeriods, periodBefore, safetyOf, summaryOf, compareReports } = load(compareSrc, '{ comparePeriods, periodBefore, safetyOf, summaryOf, compareReports }')
