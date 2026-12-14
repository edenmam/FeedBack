# FeedBack frontend

The parent-facing app: **Guide → Upload → Loading → Report**, in Hebrew, right to left.
Upload a real TikTok or YouTube export and the app reads it **in the browser** with the team's parsers (`../parsers`). Views, hours, minutes per day, searches and the screen-time limit come from the file. The safety score, topics, alerts and risk areas still come from the sample until the AI server is ready (#7), and the report says so.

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
  api/reportApi.js      fetchReport() and analyzeExport(): file → parser output + sample AI parts; later it calls the AI server
  lib/readExport.js     opens the ZIP/JSON, picks the TikTok or YouTube parser, and gives clear errors for a wrong or empty file
  api/useReport.js      React Query hooks: useReport() for the report screen, useAnalyze() for the upload
  mocks/report.json     the mock report (copy of docs/report-example.json, see below)
  mocks/report-month.json  monthly fixture for the sample (made by sample-data/make-month-sample.js)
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
topic percentages and the "sleep" risk are AI estimates, not measured data.
