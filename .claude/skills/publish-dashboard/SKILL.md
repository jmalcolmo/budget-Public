---
name: publish-dashboard
description: Publish dashboard changes to both the private (origin) and public (budget-Public) GitHub repos. The public repo shows the app running on mock Plaid data only; real financial data never leaves the private repo. Use when the user says publish, ship, release, sync public, push to public, or "publish my changes".
---

# Publish the budget dashboard

Goal: get the latest committed work onto **both** GitHub remotes safely. The
committed code is identical and contains no personal data; the difference is
purely runtime — see "How privacy is guaranteed" below.

## Steps

1. **Make sure everything intended is committed on `master`.** If there are
   uncommitted changes, commit them first. Never `git add` `.env` or `data.json`
   (both are gitignored — keep it that way).

2. **Refresh the demo data if the data shape or app behavior changed** and the
   public demo should reflect it:
   ```
   node scripts/gen-mock-data.mjs
   git add data.sample.json && git commit -m "Refresh mock demo data"
   ```
   Skip this for pure styling/logic tweaks that don't change what the demo shows.

3. **Run the safe-publish script:**
   ```
   node scripts/publish.mjs
   ```
   It refuses to push if the tree is dirty, if `data.json`/`.env` are tracked, or
   if any tracked file contains a real Plaid token or non-placeholder secret.
   On success it pushes `master` to `origin` (private) and `public`.

4. **Report** the pushed commit and confirm the public repo carries mock data only.

## How privacy is guaranteed

- Real transactions/balances live in `data.json` — **gitignored**, never committed,
  private machine only.
- `server.js` `readData()` falls back to the committed **`data.sample.json`** (fake,
  Plaid-shaped) whenever `data.json` is absent, so a public clone is a self-contained
  working demo with zero real info.
- `index.html` seed bills are generic examples. The user's real bills live in their
  browser's `localStorage`, never in source.
- `README.md` and a placeholder `.env.example` are tracked so the public repo keeps
  them. `origin/master` and `public/master` share history (public fast-forwards), so
  `git push public master` just advances the public repo.

## Remotes
- `origin` → `jmalcolmo/budget` (PRIVATE)
- `public` → `jmalcolmo/budget-Public` (PUBLIC)
