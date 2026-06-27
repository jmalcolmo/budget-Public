# Budget Dashboard

A local personal finance dashboard that connects to a bank account via [Plaid](https://plaid.com) and surfaces money trends, upcoming payments, recent transactions, and monthly estimates, with zero manual data entry.

Runs entirely on your machine. No cloud hosting, no framework, no build step.

---

## Features

- Current account balance with 7-day sparkline
- This week's income and spending at a glance
- Auto-detected recurring / subscription charges with next-charge estimates
- Full transaction log with search and month filter
- Spending breakdown by category (CSS bar chart, no library)
- 6-month spending trend (Chart.js)
- Projected monthly spend = actual so far + remaining recurring + avg daily variable × days left

---

## Stack

- **Backend:** Node.js + Express. Holds Plaid keys, proxies data to frontend
- **Frontend:** Single `index.html`. No framework, no bundler, just open it
- **Plaid:** transaction sync, balance, and automatic categorization

---

## Quick Start (Sandbox, no real bank required)

### 1. Get free Plaid sandbox credentials

Sign up at [dashboard.plaid.com](https://dashboard.plaid.com/signup) (free). Under **Keys**, grab your:
- `client_id`
- Sandbox `secret`

### 2. Clone and install

```bash
git clone https://github.com/jmalcolmo/budget-Public.git
cd budget-dashboard
npm install
```

### 3. Create your `.env`

```bash
cp .env.example .env
```

Fill in your Plaid credentials. Leave `PLAID_ENV=sandbox`.

### 4. Start the backend

```bash
node server.js
# → Budget server running at http://localhost:3001
```

### 5. Open the dashboard

Open `index.html` directly in your browser (or navigate to `http://localhost:3001`).

You'll see a **Connect Your Bank** screen. Click it and use Plaid's sandbox test credentials:

| Field | Value |
|-------|-------|
| Institution | Search any bank (e.g. "Chase") |
| Username | `user_good` |
| Password | `pass_good` |

Plaid will load a realistic fake account with months of transaction history. The dashboard renders immediately after.

---

## Connecting a Real Account

1. Apply for Plaid Production access at [dashboard.plaid.com](https://dashboard.plaid.com)
2. Change `.env`:
   ```
   PLAID_SECRET=your_production_secret_here
   PLAID_ENV=production
   ```
3. Restart the server and re-link your bank

> **Note:** Chase, Bank of America, and Wells Fargo require OAuth and may need full Production approval (not just the Trial tier). Test with a secondary account or credit union first if you're on Trial.

---

## How It Works

```
Browser (index.html)
  └─► GET /api/status         → is a bank linked yet?
  └─► POST /api/create-link-token → get Plaid Link token
  └─► [Plaid Link UI: user logs into bank]
  └─► POST /api/exchange-token → save access_token to data.json
  └─► GET /api/transactions    → sync via Plaid /transactions/sync
  └─► GET /api/balance         → current balances
```

After first link, `data.json` caches everything locally. The backend only needs to run when you want to refresh data.

---

## File Structure

```
├── server.js        # Express backend: Plaid token exchange + data proxy
├── index.html       # Entire frontend dashboard
├── package.json
├── .env.example     # Copy to .env and fill in your keys
├── .env             # Your actual keys, gitignored, never committed
└── data.json        # Auto-generated cache, gitignored, never committed
```

---

## Design

The visual theme is a crochet granny square blanket: each card is its own patch with a thick colored border, slight rotation, and deliberately non-uniform sizing. Monospace numbers, serif labels, warm desaturated palette.

No dark mode, no mobile layout. Desktop-first personal tool.
