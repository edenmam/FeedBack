# FeedBack · Smart Feed Insights

A weekly report for parents, built from a child's TikTok data export: what they watched, when, and what is risky.

## Run the new app (frontend)

The new FeedBack app lives in `frontend/` (React + Vite). It runs on mock data for now.

1. Install [Node.js](https://nodejs.org) (version 20.19 or newer, or 22.12 or newer). Check with `node -v`.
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
4. Run `cd backend && npm install` once, then `node server.js` from the repo root and, in `frontend/`, `npm run dev`. Open http://localhost:5173 and open an account.
5. The backend reads a parent's saved reports at `GET /api/reports?kid=<id>&period=week` (with their login token).

Never commit `.env` or `.env.local`, and never use the secret (service_role) key in the app.

## Run the old single-page report

```
node server.js
```

Then open http://localhost:5180 (it goes to http://localhost:5180/legacy/)

## Files

| File | What it is |
|---|---|
| `frontend/` | The new FeedBack app (React). See "Run the new app" above |
| `public/legacy/index.html` | The old single-page report (upload a TikTok export or see sample data) |
| `public/legacy/mock-feedback.html` | Mockup of the new FeedBack design (issue #26) |
| `public/legacy/prototype.html` | Clickable prototype: guide → upload → report |
| `public/legacy/logo.png` | FeedBack logo |
| `public/` | The only folder `server.js` serves over HTTP |
| `server.js` | Local server: the pages in `public/`, `POST /api/analyze`, and the Supabase routes |
| `backend/src/` | Server code: `config/` (settings and `.env`) and `utils/` |
| `sample-data/` | **Fake** TikTok exports for demos and tests: `age5` (boy, 5) and `age9` (girl, 9). Rebuild with `node sample-data/make-sample.js` |

## Privacy

Real exports from a child's account must **never** be committed. `.gitignore` blocks `*.zip` and `user_data*.json` outside `sample-data/`.
