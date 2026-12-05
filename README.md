# PennyWise 🤖💚

Student money app for India with **Penny**, your robot money buddy.
Track spending, set budgets and goals, compare SBI / HDFC / ICICI / PNB / Axis student products, learn, simulate savings and chat with Penny.

## Run it

```bash
npm install
npm run build      # builds the frontend into /dist
npm start          # production server on http://localhost:3000
```

For development with hot reload: `npm run dev`.

Copy `.env.example` to `.env` and set `MONGODB_URI` (required). Everything else is optional.

## Penny AI

- **No setup needed.** Penny answers from the student's own ledger, budgets, goals and the verified bank catalog using a built-in engine (spending, budgets, saving tips, goals, health score, savings projections, bank comparisons).
- **Optional upgrade:** set `GEMINI_API_KEY` for full conversational answers. Set `GEMINI_MODEL` to choose the model. If Gemini is down or the key is wrong, Penny automatically falls back to the built-in engine.

## How the app is organised

| Tab | Contains |
|---|---|
| Home | Balance, "Penny says" tip, recent activity, goals, detailed insights (collapsed) |
| Money | Transactions · Budgets · Goals · Planner |
| Banks | Banking Hub with official sources |
| Learn | Lessons · Simulator |
| Penny AI | Full chat with history |
| Me | Profile & Security · Reports (+ Banking Admin for admins) |

Penny also floats on every screen: tap her for a quick chat.

## Stack

React 19 + Vite + Tailwind 4 + Motion · Express + MongoDB (`mongodb` driver) · optional Gemini.
Data lives in MongoDB (set `MONGODB_URI`, e.g. a free Atlas M0 cluster). Collections and indexes are created on first run and the bank catalog is seeded automatically. See DEPLOY.md.
