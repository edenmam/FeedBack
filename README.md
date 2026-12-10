# FeedBack · Smart Feed Insights

A weekly report for parents, built from a child's TikTok data export: what they watched, when, and what is risky.

## Run it locally

```
node server.js
```

Then open http://localhost:5180

## Files

| File | What it is |
|---|---|
| `index.html` | The current report (upload a TikTok export or see sample data) |
| `mock-feedback.html` | Mockup of the new FeedBack design (issue #26) |
| `logo.png` | FeedBack logo |
| `server.js` | Tiny local server |
| `sample-data/` | **Fake** TikTok exports for demos and tests: `age5` (boy, 5) and `age9` (girl, 9). Rebuild with `node sample-data/make-sample.js` |

## Privacy

Real exports from a child's account must **never** be committed. `.gitignore` blocks `*.zip` and `user_data*.json` outside `sample-data/`.
