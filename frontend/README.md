# FeedBack frontend

The parent-facing app: **Guide → Upload → Loading → Report**, in Hebrew, right to left.
Upload a real TikTok or YouTube export and the app reads it **in the browser** with the team's parsers (`../parsers`). Views, hours, minutes per day, searches and the screen-time limit come from the file. The safety score, topics, alerts and risk areas come from the rules in `../parsers/analyze.js`. For an uploaded file, the AI server (`npm start` in the repo root) also reads the messages, without the senders' names, and can add message alerts or make one more urgent. If it is off or in mock mode, the report is the rules' report. The bundled sample is never sent.

## Run it

```
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173. To jump straight to a screen, use `#upload` or `#report`.

## Stack

| What | Why |
|---|---|
| React + Vite | One component per design element, fast dev server |
| Tailwind CSS | Design tokens (colours, Heebo, radii) live in `src/index.css` |
| Recharts | Every chart is driven by data, ready for the real report |
| React Query | All loading, error and success states (`src/api/useReport.js`) |

## Where things are

```
src/
  api/reportApi.js      analyzeExport(): file → parser output → local analysis + the AI server's message alerts
  lib/aiAlerts.js       what is sent to the AI server (no names) and which alerts are taken from its answer
  lib/readExport.js     opens the ZIP/JSON, picks the TikTok or YouTube parser, and gives clear errors for a wrong or empty file
  lib/agentPrompt.js    the Hebrew instructions for the AI agent that gets the files, and the agent the guide links to
  lib/agentLink.js      the secret upload link for the AI agent (#agent=TOKEN): makes, hashes and reads the token
  api/agentLinks.js     saves and cancels those links in Supabase, and saves the agent's report
  screens/AgentUpload.jsx  the page behind the link: no login, takes one file per app, adds one report and never shows one
  api/useReport.js      React Query hooks: useReport() for the report screen, useAnalyze() for the upload
  mocks/report.json     the mock report (copy of docs/report-example.json, see below)
  mocks/report-month.json  monthly fixture for the sample (made by sample-data/make-month-sample.js)
  lib/pastReports.js    earlier reports as short summaries, to compare a new report with the week or month before
  lib/savedKids.js      the parent's children and their reports, kept in this browser (localStorage), never the file
  lib/report.js         labels, colours and small calculations shared by the report
  components/ui.jsx     header, buttons, titles, tags
  components/charts/    Gauge, Ring, TopicDonut, TrafficBar, SearchBubbles, RiskMeter, MinutesPerDay, HoursBar
  components/           TopicRow, RiskCard
  screens/              Guide, Upload, Loading, Report
```

## Mock data and the team contract

`src/mocks/report.json` is a copy of `docs/report-example.json` (contract 2 in `docs/contracts.md`).
The design needed a few things that are **not in the contract yet**. They were added to the mock and need the team's OK:

| Field | Used for | Note |
|---|---|---|
| `platform` | "טיקטוק" in the header | Exists in contract 1 (the parser output), not passed into the report |
| `settings.screenTimeLimitMin` | The dashed limit line and the weekly hours goal | Comes from TikTok's screen-time setting; can be `null`, then the line is hidden |
| `stats.messages` | "מתוך 18 הודעות" under the suspicious-messages ring | Total number of messages in the week |

Values that come straight from the raw exports vs. from the AI are listed in the thread; the safety score,
topic percentages and the "sleep" risk are estimates by the rules, not measured data.
