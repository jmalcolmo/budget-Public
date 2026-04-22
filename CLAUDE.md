# Personal Finance Dashboard — CLAUDE.md

## Project Goal

Build a **local personal finance dashboard** that connects to a single bank account via Plaid and surfaces money trends, upcoming payments, recent transactions, and monthly estimates — with zero manual data entry. No LLMs. No cloud hosting. Runs entirely on your machine.

---

## What This App Must Do

When you open the dashboard, you should immediately see:

1. **Current account balance** — large, prominent, no hunting for it
2. **This week's transactions** — what came in, what went out
3. **This month's transactions** — full list, filterable
4. **Upcoming / recurring payments** — detected automatically from transaction history, shown with estimated next-charge dates
5. **Monthly spend estimate** — based on recurring charges + average variable spend
6. **Spending by category** — Plaid provides categories automatically; show a breakdown
7. **Trend line** — spending over the past 3–6 months, by month

---

## Architecture

This app has two parts that work together:

### Part 1 — Local Node.js Backend (`server.js`)
A minimal Express server that runs locally on your machine. Its only job is to talk to Plaid (since Plaid requires server-side token exchange for security) and expose a few local API endpoints to the frontend.

**Why you need a backend at all:** Plaid's security model requires that your secret API key never touches the browser. The backend holds your keys, handles the Plaid Link token creation, and exchanges the temporary `public_token` for a permanent `access_token`. After that initial setup, the backend just proxies transaction/balance data to your frontend.

### Part 2 — Frontend (`index.html`)
A single HTML file with embedded CSS and JavaScript. It calls your local backend (running at `localhost:3001`) to fetch data and renders the dashboard. No frameworks, no build step, no bundler — just open the file.

### Data Persistence
Store Plaid `access_token` and fetched transaction data in a local `data.json` file (written by the backend). This means after first setup, the app can show cached data even if Plaid is temporarily unreachable. Refresh data on demand via a button.

---

## File Structure

```
/budget-dashboard
  ├── server.js          # Local Express backend
  ├── package.json       # Node dependencies
  ├── .env               # Your Plaid keys (NEVER commit this)
  ├── .gitignore         # Ignores .env and data.json
  ├── data.json          # Auto-generated; stores access_token + cached transactions
  └── index.html         # The entire frontend dashboard
```

---

## Backend Setup (`server.js`)

### Dependencies (package.json)
```json
{
  "name": "budget-dashboard",
  "version": "1.0.0",
  "main": "server.js",
  "scripts": {
    "start": "node server.js"
  },
  "dependencies": {
    "express": "^4.18.2",
    "plaid": "^14.0.0",
    "dotenv": "^16.3.1",
    "cors": "^2.8.5"
  }
}
```

### Environment Variables (`.env`)
```
PLAID_CLIENT_ID=your_client_id_here
PLAID_SECRET=your_production_secret_here
PLAID_ENV=production
PORT=3001
```

### Backend Endpoints to Implement

| Method | Route | Purpose |
|--------|-------|---------|
| POST | `/api/create-link-token` | Creates a Plaid Link token to initialize the frontend Link UI |
| POST | `/api/exchange-token` | Exchanges public_token for permanent access_token; saves to data.json |
| GET | `/api/balance` | Returns current account balance(s) |
| GET | `/api/transactions` | Returns transactions for the past 90 days |
| GET | `/api/status` | Returns whether an access_token exists (so frontend knows if setup is done) |

### Token Exchange Flow (Critical — get this right)

```
Frontend                        Backend                         Plaid
   |                               |                               |
   |-- POST /create-link-token --> |                               |
   |                               |-- /link/token/create -------> |
   |                               |<-- { link_token } ----------- |
   |<-- { link_token } ----------- |                               |
   |                               |                               |
   | [User sees Plaid Link UI,     |                               |
   |  logs into their bank]        |                               |
   |                               |                               |
   |-- POST /exchange-token -----> |                               |
   |   { public_token }            |                               |
   |                               |-- /item/public_token/exchange>|
   |                               |<-- { access_token } --------- |
   |                               |                               |
   |                               | [Save access_token to         |
   |                               |  data.json — done forever]    |
   |<-- { success } -------------- |                               |
```

### Transaction Fetching
Use Plaid's `/transactions/sync` endpoint (not the older `/transactions/get`). It uses a cursor-based approach that fetches only new transactions since your last sync. Store the cursor in `data.json` alongside the access_token.

On each sync:
1. Call `/transactions/sync` with your stored cursor
2. Append `added` transactions to your local store
3. Handle `modified` and `removed` arrays
4. Save the new `next_cursor` to `data.json`

---

## Frontend Design System — "The Deranged Granny Square"

The visual language of this dashboard is inspired by a crochet granny square blanket: each card is its own distinct patch with a thick colored border, slightly irregular sizing, and a deliberately non-uniform layout. The overall impression should be organized chaos — everything is findable, but nothing is sterile.

### Color Palette (Dull / Desaturated)

These are the only colors used in the app. Named like yarn colors:

```css
:root {
  --bg:           #d6d0c4;   /* warm grey parchment — page background */
  --surface:      #e8e3d9;   /* slightly lighter — card backgrounds */
  --text-primary: #2a2520;   /* near-black brown */
  --text-muted:   #7a7068;   /* mid grey-brown */

  /* Card border/accent colors — one per card, assigned deliberately */
  --yarn-ochre:   #b8a058;   /* dull golden yellow */
  --yarn-sage:    #7a9068;   /* muted olive green */
  --yarn-rust:    #a05838;   /* dusty terracotta */
  --yarn-slate:   #587888;   /* desaturated teal */
  --yarn-mauve:   #886878;   /* muted dusty purple */
  --yarn-bark:    #483828;   /* dark warm brown */
  --yarn-moss:    #607050;   /* deep moss green */
  --yarn-clay:    #987860;   /* warm clay / camel */

  /* Semantic */
  --positive:     #5a7a50;   /* muted green for income */
  --negative:     #8a4838;   /* muted red for expenses */
  --warning:      #9a8040;   /* dull amber for upcoming/alerts */
}
```

### Typography

Use a monospace or slightly quirky font. Google Fonts `DM Mono` or `Space Mono` for numbers and values. `Crimson Pro` or `Libre Baskerville` for labels. This combination feels like a hand-typed ledger.

```html
<link href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Crimson+Pro:wght@400;600&display=swap" rel="stylesheet">
```

- Card titles: `Crimson Pro`, 13px, uppercase, letter-spacing 0.1em
- Large numbers (balance, totals): `DM Mono`, bold, large (28–48px depending on card)
- Transaction rows: `DM Mono`, 12px
- Labels/sub-text: `Crimson Pro`, 11px, muted

### Card Anatomy

Every card follows this structure:

```
┌──────────────────────────────┐  ← thick border (4–6px solid, one --yarn- color)
│  CARD TITLE          [icon]  │  ← uppercase label, small, muted
│ ─────────────────────────── │  ← thin inner rule
│                              │
│   [primary content]          │
│                              │
└──────────────────────────────┘
```

CSS rules for cards:
- `border-radius: 2px` — nearly square corners, not rounded
- `border: 5px solid var(--yarn-*)` — thick, intentional border
- `box-shadow: 4px 4px 0px rgba(0,0,0,0.15)` — flat offset shadow, no blur
- `background: var(--surface)`
- `padding: 16px 18px`
- Each card gets a very slight, unique rotation: `transform: rotate(-0.4deg)` or `rotate(0.6deg)` or `rotate(-0.2deg)` — alternated. Never more than ±1 degree.
- Cards should NOT be perfectly the same width. Use a CSS grid with `grid-template-columns` combinations like `2fr 1fr 1fr` or `1fr 3fr` to create natural variation.

### Layout System

Use CSS Grid on the page level. The grid should feel like granny squares — a mixture of cells that span different column/row counts. Define a 6-column grid and let cards occupy 1, 2, or 3 columns as needed.

```
[ BALANCE: 2col ]  [ THIS WEEK: 2col ]  [ UPCOMING: 2col ]
[ TRANSACTIONS: 3col              ]  [ CATEGORIES: 3col ]
[ TREND CHART: 4col           ]  [ ESTIMATE: 2col ]
```

Do NOT use flexbox for the main layout. The explicit grid placement creates the intentional non-uniformity.

Cards within a single column may also have slightly different heights — do not force equal heights.

### Tabs

Implement 3 tabs across the top of the page:

1. **Overview** — The main dashboard grid described above
2. **Transactions** — Full scrollable transaction log (this month, with search/filter)
3. **Subscriptions** — Detected recurring payments in a card-style list

Tab styling:
- Tabs look like fabric swatches: each tab has a different `--yarn-` border color on the bottom (3px)
- Active tab has the border on all 4 sides
- Tabs are slightly uneven in width (set explicitly, not equal)
- No hover animations — just a flat cursor change

---

## Dashboard Cards — Detailed Specs

### Card 1 — Account Balance (2 columns)
- **Border color:** `--yarn-ochre`
- **Rotation:** `-0.3deg`
- Shows: account name, current balance in large DM Mono, last synced timestamp
- Sub-line: "as of [date]" in muted small text
- A small inline sparkline (7-day balance approximation using running total from transactions)
- Sync button: a small text link "↻ refresh" — calls `/api/transactions` and re-renders

### Card 2 — This Week (2 columns)
- **Border color:** `--yarn-rust`
- **Rotation:** `0.5deg`
- Shows: total spent this week, total received this week
- Two large numbers stacked: expenses in `--negative`, income in `--positive`
- Count of transactions below each: "14 transactions"

### Card 3 — Upcoming Payments (2 columns)
- **Border color:** `--yarn-slate`
- **Rotation:** `-0.6deg`
- Detected recurring charges (see Subscription Detection below)
- Shows next 5 upcoming charges: merchant name, estimated date, amount
- Overdue/this-week items shown with `--warning` dot indicator
- Total at the bottom: "~$XXX.XX due this month"

### Card 4 — Transaction List (3 columns, scrollable)
- **Border color:** `--yarn-sage`
- **Rotation:** `0.2deg`
- Tabbed internally: "This Month" / "Last Month"
- Each row: date | merchant | category | amount
- Amounts: expenses right-aligned in `--negative`, income in `--positive`
- Alternating row background (very subtle — two shades of `--surface`)
- Search input at top (filters rows live via JS)
- Max height with internal scroll — do not let this card grow infinitely

### Card 5 — Spending by Category (3 columns)
- **Border color:** `--yarn-mauve`
- **Rotation:** `-0.4deg`
- Horizontal bar chart — drawn in pure CSS (no chart library needed for this one)
- Show top 8 categories by spend this month
- Each bar uses a different `--yarn-*` color
- Bar label on left, amount on right, percentage in muted text

### Card 6 — Monthly Trend (4 columns)
- **Border color:** `--yarn-bark`
- **Rotation:** `0.3deg`
- Line chart using **Chart.js** (load from CDN)
- Shows monthly total spending for past 6 months
- Single line, `--yarn-slate` color, no fill
- Y-axis: dollar amounts, minimal gridlines
- X-axis: month abbreviations
- No legend, no tooltips animation — keep it quiet

### Card 7 — Monthly Estimate (2 columns)
- **Border color:** `--yarn-clay`
- **Rotation:** `-0.5deg`
- Projected spend for current month = (actual so far) + (remaining recurring) + (avg daily variable × days remaining)
- Show the math in plain text: three labeled lines that add up
- Bottom total in large DM Mono

---

## Subscription / Recurring Payment Detection

This runs entirely in the frontend JS using the transaction data already fetched. No Plaid subscription product needed.

### Detection Algorithm

```javascript
function detectRecurring(transactions) {
  // 1. Group transactions by merchant name (normalize: lowercase, strip punctuation)
  // 2. For each merchant with 2+ transactions:
  //    a. Calculate average days between charges
  //    b. If stddev of intervals is < 5 days → flag as recurring
  //    c. Calculate average amount (flag if amount varies > 10%)
  // 3. Estimate next charge date = last charge date + avg interval
  // 4. Sort by next charge date ascending
  // 5. Flag any where next charge is within 7 days as "upcoming soon"
  return recurringList;
}
```

Key fields to expose per recurring item:
- `merchant`: normalized name
- `amount`: average charge amount
- `interval`: detected (monthly/weekly/biweekly)
- `lastCharged`: date of most recent transaction
- `nextExpected`: estimated next charge date
- `confidence`: "high" if 3+ data points and consistent, "low" if only 2 data points

---

## Plaid Link UI Integration

The Plaid Link UI is triggered from within the HTML dashboard. Load the Plaid Link script from CDN:

```html
<script src="https://cdn.plaid.com/link/v2/stable/link-initialize.js"></script>
```

On first load, check `/api/status`. If no access_token exists, show a full-page setup screen (not the dashboard) with a single "Connect Your Bank" button. When clicked:

1. Call `POST /api/create-link-token` → get `link_token`
2. Initialize `Plaid.create({ token: link_token, onSuccess: ... })`
3. In `onSuccess`, call `POST /api/exchange-token` with the `public_token`
4. On success, reload the page — dashboard renders

After first setup, the setup screen never appears again (access_token is persisted in `data.json`).

---

## Running the App

### First Time Setup
```bash
cd budget-dashboard
npm install
# Fill in your .env with Plaid credentials
node server.js
# In a separate terminal or just open the file:
open index.html
```

### Every Day Use
```bash
node server.js   # start the local backend
# Open index.html in browser
# Click ↻ refresh to pull latest transactions
```

The backend only needs to run when you want to refresh data. If you just want to view cached data, the frontend can work from `data.json` directly (serve it as a static file from the backend).

---

## Data Refresh Strategy

Do NOT auto-refresh on a timer. This is a personal tool you open intentionally. Provide:

1. A **manual refresh button** on the balance card — calls `/api/transactions` (Plaid sync) and re-renders
2. Show **"last synced: X minutes ago"** so you always know how stale the data is
3. Cache all fetched data in `data.json` — the frontend reads from this cache, not directly from Plaid on every render

---

## What NOT to Build (Keep It Scoped)

- No user authentication (it's local, just for you)
- No multi-account toggle in V1 (one account, one Item)
- No LLM integration yet
- No budget setting / goal tracking yet
- No mobile responsiveness — this is a desktop dashboard
- No dark mode
- No notifications or alerts system
- No CSV export

These can all be added later. The goal of V1 is a working, beautiful dashboard with real Plaid data.

---

## Important Plaid Notes

- **Sandbox vs Production:** Build and test against Sandbox first (`PLAID_ENV=sandbox` in `.env`). Sandbox uses fake credentials — username `user_good`, password `pass_good`. Switch to `production` when ready for real data.
- **Major banks (Chase, BofA, Wells Fargo):** These require OAuth and may need full Production approval from Plaid, not just the Trial plan. If you bank with one of these, test with a secondary account first or apply for full Production access.
- **access_token never expires** unless the user changes their bank password or revokes access. You authenticate once and you're done.
- **Transaction history on first sync:** Plaid returns up to 24 months of history on the first sync. Subsequent syncs only return new/changed transactions.
- **Categories:** Plaid provides a `personal_finance_category` field on each transaction (primary + detailed). Use these directly — no need to build your own categorization.

---

## Design Checklist Before Shipping

- [ ] No two adjacent cards have the same border color
- [ ] Every card has a different rotation (alternating positive/negative)
- [ ] No card has a rotation greater than ±1 degree
- [ ] All money values use DM Mono font
- [ ] All colors come from the defined palette — no one-offs
- [ ] The page background is `--bg`, not white
- [ ] Sync button is subtle — not a prominent CTA
- [ ] The app works with the backend running but shows cached data gracefully if backend is unreachable
- [ ] The setup screen (first-time Plaid connect) is visually consistent with the dashboard
