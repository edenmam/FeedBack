# FeedBack frontend

The parent-facing app: **Guide → Upload → Loading → Report**, in Hebrew, right to left.
This is the design as a working app with **mock data only**. Nothing is uploaded or analysed yet.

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
  api/reportApi.js      fetchReport() and analyzeExport(): today they return the mock, later they call the server
  api/useReport.js      React Query hooks: useReport() for the report screen, useAnalyze() for the upload
  mocks/report.json     the mock report (copy of docs/report-example.json, see below)
  lib/report.js         labels, colours and small calculations shared by the report
  components/ui.jsx     header, buttons, titles, tags
  components/charts/    Gauge, Ring, TopicDonut, TrafficBar, SearchBubbles, RiskMeter, MinutesPerDay, ViewingClock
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
