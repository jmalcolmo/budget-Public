const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const { PlaidApi, PlaidEnvironments, Configuration } = require('plaid');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());

const DATA_FILE = path.join(__dirname, 'data.json');
const SAMPLE_FILE = path.join(__dirname, 'data.sample.json');
const CREDIT_FILE = path.join(__dirname, 'credit.json');
const CREDIT_SAMPLE_FILE = path.join(__dirname, 'credit.sample.json');

// Use the real (gitignored) data.json on a connected machine; otherwise fall
// back to the committed mock data so a fresh/public clone is a working demo.
function readData() {
  const file = fs.existsSync(DATA_FILE) ? DATA_FILE : SAMPLE_FILE;
  if (!fs.existsSync(file)) return {};
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; }
}

// Credit-report data written by the parse-credit-report skill. Real data lives
// in the gitignored credit.json; a public clone falls back to credit.sample.json.
function readCredit() {
  const file = fs.existsSync(CREDIT_FILE) ? CREDIT_FILE : CREDIT_SAMPLE_FILE;
  if (!fs.existsSync(file)) return null;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

const plaidClient = new PlaidApi(new Configuration({
  basePath: PlaidEnvironments[process.env.PLAID_ENV || 'sandbox'],
  baseOptions: {
    headers: {
      'PLAID-CLIENT-ID': process.env.PLAID_CLIENT_ID,
      'PLAID-SECRET': process.env.PLAID_SECRET,
    },
  },
}));

// Returns whether an access_token is stored
app.get('/api/status', (req, res) => {
  const data = readData();
  res.json({ connected: !!data.access_token, lastSynced: data.lastSynced || null });
});

// Returns cached data without the access_token (safe to send to frontend)
app.get('/api/cached', (req, res) => {
  const { access_token, cursor, ...safe } = readData();
  res.json(safe);
});

// Returns parsed credit-report data (debts/tradelines), or null if none loaded.
app.get('/api/credit', (req, res) => {
  res.json(readCredit());
});

app.post('/api/create-link-token', async (req, res) => {
  try {
    const response = await plaidClient.linkTokenCreate({
      user: { client_user_id: 'local-user' },
      client_name: 'Budget Dashboard',
      products: ['transactions'],
      country_codes: ['US'],
      language: 'en',
    });
    res.json({ link_token: response.data.link_token });
  } catch (err) {
    console.error(err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to create link token' });
  }
});

app.post('/api/exchange-token', async (req, res) => {
  try {
    const { public_token } = req.body;
    const response = await plaidClient.itemPublicTokenExchange({ public_token });
    const data = readData();
    data.access_token = response.data.access_token;
    data.item_id = response.data.item_id;
    data.cursor = null;
    data.transactions = [];
    data.accounts = [];
    writeData(data);
    res.json({ success: true });
  } catch (err) {
    console.error(err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to exchange token' });
  }
});

app.get('/api/balance', async (req, res) => {
  try {
    const data = readData();
    if (!data.access_token) return res.status(400).json({ error: 'Not connected' });
    const response = await plaidClient.accountsBalanceGet({ access_token: data.access_token });
    // Cache accounts so frontend can show balance offline
    data.accounts = response.data.accounts;
    writeData(data);
    res.json({ accounts: response.data.accounts });
  } catch (err) {
    console.error(err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to fetch balance' });
  }
});

app.get('/api/transactions', async (req, res) => {
  try {
    const data = readData();
    if (!data.access_token) return res.status(400).json({ error: 'Not connected' });

    let cursor = data.cursor || null;
    let transactions = data.transactions || [];
    let hasMore = true;

    while (hasMore) {
      const response = await plaidClient.transactionsSync({
        access_token: data.access_token,
        ...(cursor ? { cursor } : {}),
      });
      const sync = response.data;

      transactions = [...transactions, ...sync.added];

      for (const mod of sync.modified) {
        const idx = transactions.findIndex(t => t.transaction_id === mod.transaction_id);
        if (idx >= 0) transactions[idx] = mod;
      }

      const removedIds = new Set(sync.removed.map(r => r.transaction_id));
      transactions = transactions.filter(t => !removedIds.has(t.transaction_id));

      cursor = sync.next_cursor;
      hasMore = sync.has_more;
    }

    data.transactions = transactions;
    data.cursor = cursor;
    data.lastSynced = new Date().toISOString();
    writeData(data);

    res.json({ transactions, lastSynced: data.lastSynced });
  } catch (err) {
    console.error(err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
});

app.use(express.static(path.join(__dirname)));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Budget server → http://localhost:${PORT}`));
