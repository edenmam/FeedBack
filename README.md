# FeedBack · Smart Feed Insights

A weekly or monthly report for parents, built from a child's TikTok, Instagram or YouTube data export: what they watched, when, who wrote to them, and what is worth a conversation.

Built in a team of three for the **BeSafe · A Safe Web For All** hackathon (QueenB × AppsFlyer).

**Live demo:** https://feedback-6l5r.onrender.com (free hosting: the first visit can take about a minute to wake up)

| Choose the app and download the data | The report: this week against the last |
|---|---|
| ![Guide screen](docs/screenshots/guide.jpg) | ![Weekly comparison](docs/screenshots/compare.jpg) |

*Screenshots use the made-up sample child from `sample-data/`.*

## How it works

1. The parent downloads the child's data from the app (TikTok, YouTube or Instagram) and uploads the file.
2. **In the browser**, parsers turn each app's export into one shared format, and a rule-based analysis builds the report: screen time, night viewing, topics, risky searches, alerts on messages, a safety score, patterns and trends across weeks.
3. **Only the messages** that need understanding go to the server, with names replaced by labels. The AI reviews them and returns message alerts, which join the report. Without the AI, the report is still complete.
4. Children, reports and weekly summaries are saved per parent (Supabase), so trends work from any device.

The raw file never leaves the parent's device.

## Features

- Guided download for each app, ZIP or single files
- Report per week or month: score, risk areas, alerts, topics, search bubbles, daily minutes, viewing hours
- Alerts for strangers, bullying, distress, risky searches and comments, with "why is this risky" and a conversation starter
- Trends across weeks (score falling, the same stranger again, a topic repeating), and a weekly tip for the child's age
- Settings per child (age, daily limit, watch words), help screen with the national child-safety hotline, share and save as PDF
- Login and saved reports, Hebrew right-to-left UI, works on phones

## Tech

React 19 · Vite · Tailwind CSS 4 · Recharts · fflate (ZIP in the browser) · Node.js backend · Supabase (auth, Postgres) · OpenAI · node:test (100+ tests) · Render

## My part (`@edenmam`)

- The parsers that read real TikTok, YouTube and Instagram exports into one format, and combine several apps for one child
- The rule-based analysis (`parsers/analyze.js`, `riskWords.js`, `topics.js`): word lists in Hebrew and English, alert rules, the safety score, and what is sent to the AI, so the AI reads a small part of the data
- Patterns and trends across weeks (`parsers/patterns.js`, `parsers/trends.js`)
- Help and settings screens, the weekly tip, "why is this risky", share, PDF and the weeks chart
- Testing on real phones and fixing right-to-left issues

Team: `@edenmam`, `@batiak`, `@GalLiron`.

## Run the new app (frontend)

The new FeedBack app lives in `frontend/` (React + Vite).

1. Install [Node.js](https://nodejs.org) (version 22.12 or newer; `.nvmrc` has the version we test on). Check with `node -v`.
2. Get the latest code:
   ```
   git checkout main
   git pull
   ```
3. Install and start the app:
   ```
   cd frontend
   npm install
   npm run dev
   ```
4. Open http://localhost:5173

`npm install` is needed the first time, and again whenever `package.json` changes. Stop the app with `Ctrl+C`.

Other commands, run inside `frontend/`:

| Command | What it does |
|---|---|
| `npm run build` | Builds the app into `frontend/dist/` |
| `npm run preview` | Serves the built app to check it |

If the page shows without styles after switching branches, stop the app, run `rm -rf node_modules/.vite`, start it again and hard-refresh the browser (`Cmd+Shift+R`).

More detail (folders, where the mock data is, how to plug in the real API) is in [`frontend/README.md`](frontend/README.md).

## Login and saved reports (Supabase, optional)

Without Supabase keys the app runs as before: no login, everything kept in the browser. To turn on login:

1. In Supabase → SQL Editor, run [`supabase/schema.sql`](supabase/schema.sql) once.
2. Copy `frontend/.env.example` to `frontend/.env.local` and fill in the Project URL and publishable key.
3. Copy `.env.example` to `.env` (repo root) with the same two values, for the backend.
4. Run `npm run setup` once (repo root), then `npm start` and, in another terminal, `npm run dev:frontend`. Open http://localhost:5173 and open an account.
5. The backend reads a parent's saved reports at `GET /api/reports?kid=<id>&period=week` (with their login token).

Never commit `.env` or `.env.local`, and never use the secret (service_role) key in the app.

## Run the backend (AI analysis)

From the repo root:

```
npm run setup     # once: installs backend/ and frontend/
npm start         # the server, on http://localhost:5180
npm test          # backend and parser tests (no OpenAI key needed, no cost)
```

`node server.js` still works too (the root `server.js` is a one-line shim, to be removed later).

Settings are in `.env` (copy `.env.example`). Without `OPENAI_API_KEY` the server runs in **mock mode**: `POST /api/analyze` waits a second and answers with `docs/report-example.json`, at no cost.

| Address | What it does |
|---|---|
| `POST /api/analyze` | Contract 1 (parser output) in, contract 2 (report) out. See [`docs/contracts.md`](docs/contracts.md) |
| `GET /api/kids`, `GET /api/reports` | The logged-in parent's saved children and reports (Supabase; 503 without it) |
| `/` | The built app (`npm run build`). Without a build, redirects to the old single-page report at `/legacy/` |

`POST /api/analyze` needs a logged-in parent when Supabase is set up, and always in production. It also has a daily limit per parent and for everyone together (`AI_DAILY_LIMIT_*` in `.env.example`).

How the backend is laid out (`backend/src/`):

| Folder | What it is |
|---|---|
| `server.js`, `app.js` | Starts the server; sends each request to a route, a redirect or a file in `public/` |
| `routes/` | Every API address and the redirects |
| `controllers/` | The HTTP part of each route: read the request, answer with a status |
| `services/` | The work: `analyze.service` (mock or AI), `openai.client`, `rules.service` (fixes the AI's answer), `supabase.service`, `usage.service` (daily limit) |
| `prompts/` | The AI's system prompt, in four parts. `backend/test/prompts.test.js` fails on any change, so prompt changes are deliberate |
| `config/` | Settings from `.env` |
| `utils/` | HTTP, static files and dates |

## Put it online (Render)

`render.yaml` sets up one free Render service with the server and the built app at the same address.

1. The owner of the GitHub repo gives Render access to it: https://github.com/apps/render/installations/new
2. In Render: New > Blueprint > this repo. Enter `OPENAI_API_KEY`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` when asked.
3. In Supabase > Authentication > URL Configuration, set the Site URL to the Render address and add it to the Redirect URLs. Keep `http://localhost:5173` there for development.

On the free plan the service sleeps after 15 minutes without visitors, and the next visit takes about a minute to load.

To try the same thing on your computer: `npm run build`, then `NODE_ENV=production npm start`, and open http://localhost:5180

## Files

| File | What it is |
|---|---|
| `frontend/` | The new FeedBack app (React). See "Run the new app" above |
| `public/legacy/index.html` | The old single-page report (upload a TikTok export or see sample data) |
| `public/legacy/mock-feedback.html` | Mockup of the new FeedBack design (issue #26) |
| `public/legacy/prototype.html` | Clickable prototype: guide → upload → report |
| `public/legacy/logo.png` | FeedBack logo |
| `public/` | The old pages. The server sends only this folder and the built app (`frontend/dist/`) over HTTP |
| `render.yaml` | The setup for Render, see "Put it online" |
| `backend/` | The server: `src/` (see "Run the backend" above) and `test/` |
| `server.js` | Shim: `node server.js` starts `backend/src/server.js` |
| `parsers/` | Turn an export into contract 1 (CommonJS; the frontend loads them too, so no `"type": "module"` in the root `package.json`) |
| `docs/` | Contracts and examples (`parsed-example.json`, `report-example.json`) |
| `sample-data/` | **Fake** TikTok exports for demos and tests: `age5` (boy, 5) and `age9` (girl, 9). Rebuild with `node sample-data/make-sample.js` |

## Privacy

Real exports from a child's account must **never** be committed. `.gitignore` blocks `*.zip` and `user_data*.json` outside `sample-data/`, and `demo-report/` (AI reports made for demos, which can quote messages).
