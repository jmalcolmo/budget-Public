// Generates data.sample.json — fake, Plaid-shaped data for the PUBLIC demo.
// No real account info. The local backend serves this whenever the real
// (gitignored) data.json is absent, so a fresh public clone is a working demo.
//
//   node scripts/gen-mock-data.mjs
//
// Deterministic given the run date, so re-running only shifts the window to "now".

import { writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, '..', 'data.sample.json');
const CREDIT_OUT = join(__dirname, '..', 'credit.sample.json');

// ── deterministic RNG (mulberry32) ──────────────────────────────
let _s = 0x9e3779b9;
function rng() {
  _s |= 0; _s = (_s + 0x6D2B79F5) | 0;
  let t = Math.imul(_s ^ (_s >>> 15), 1 | _s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rand  = (min, max) => min + rng() * (max - min);
const money = n => Math.round(n * 100) / 100;

const today = new Date(); today.setHours(0, 0, 0, 0);
const DAYS = 100;
const dstr = d => d.toISOString().split('T')[0];

const ACCT = 'demo-checking-0001';
let idc = 0;
const tid = () => 'demo-txn-' + (idc++).toString().padStart(5, '0');

const txns = [];
function add(daysAgo, amount, name, merchant, primary, detailed) {
  const d = new Date(today); d.setDate(d.getDate() - daysAgo);
  txns.push({
    account_id: ACCT,
    amount: money(amount),                 // +expense, -inflow (Plaid convention)
    date: dstr(d),
    authorized_date: dstr(d),
    name,
    merchant_name: merchant,
    personal_finance_category: { primary, detailed, confidence_level: 'HIGH' },
    payment_channel: 'in store',
    pending: false,
    transaction_id: tid(),
    iso_currency_code: 'USD',
  });
}

// days-ago offsets for a given day-of-month, across the window
function monthDayOffsets(day) {
  const res = [];
  for (let m = 0; m < 4; m++) {
    const dt = new Date(today.getFullYear(), today.getMonth() - m, day);
    const da = Math.round((today - dt) / 86400000);
    if (da >= 0 && da < DAYS) res.push(da);
  }
  return res;
}

// ── Income — DailyPay-style earned-wage advances on weekdays ─────
for (let i = 0; i < DAYS; i++) {
  const d = new Date(today); d.setDate(d.getDate() - i);
  const dow = d.getDay();
  if (dow >= 1 && dow <= 5 && rng() < 0.85) {
    add(i, -money(rand(70, 120)), 'DailyPay', 'DailyPay', 'LOAN_DISBURSEMENTS', 'LOAN_DISBURSEMENTS_DISTRIBUTION');
  }
}

// ── Fixed monthly bills ─────────────────────────────────────────
for (const da of monthDayOffsets(1))  add(da, money(1200), 'RECURRING PAYMENT FLEX FINANCE GETFLEX.COM', 'Flex',       'RENT_AND_UTILITIES', 'RENT_AND_UTILITIES_RENT');
for (const da of monthDayOffsets(15)) add(da, money(11.99), 'Spotify USA',                                'Spotify',    'ENTERTAINMENT',      'ENTERTAINMENT_STREAMING');
for (const da of monthDayOffsets(18)) add(da, money(65),    'CARRIER PHONE BILL',                         'Phone Bill', 'RENT_AND_UTILITIES', 'RENT_AND_UTILITIES_TELEPHONE');
for (const da of monthDayOffsets(22)) add(da, money(15.49), 'StreamFlix',                                 'StreamFlix', 'ENTERTAINMENT',      'ENTERTAINMENT_STREAMING');

// ── Everyday variable spend ─────────────────────────────────────
for (let i = 0; i < DAYS; i++) {
  if (rng() < 0.55) add(i, money(rand(4, 6.5)),  'Daily Grind Coffee',      'Daily Grind Coffee',      'FOOD_AND_DRINK',      'FOOD_AND_DRINK_COFFEE');
  if (rng() < 0.30) add(i, money(rand(11, 18)),  'Corner Deli',             'Corner Deli',             'FOOD_AND_DRINK',      'FOOD_AND_DRINK_RESTAURANT');
  if (rng() < 0.12) add(i, money(rand(30, 75)),  'Greenfield Market',       'Greenfield Market',       'FOOD_AND_DRINK',      'FOOD_AND_DRINK_GROCERIES');
  if (rng() < 0.25) add(i, money(rand(2.5, 3)),  'City Transit',            'City Transit',            'TRANSPORTATION',      'TRANSPORTATION_PUBLIC_TRANSIT');
  if (rng() < 0.08) add(i, money(rand(15, 60)),  'Rivertown General Store', 'Rivertown General Store', 'GENERAL_MERCHANDISE', 'GENERAL_MERCHANDISE_SUPERSTORES');
  if (rng() < 0.04) add(i, money(rand(20, 45)),  'Pharmacy Plus',           'Pharmacy Plus',           'PERSONAL_CARE',       'PERSONAL_CARE_PHARMACIES');
}

// ── Accounts ────────────────────────────────────────────────────
const accounts = [
  {
    account_id: ACCT, name: 'EVERYDAY CHECKING', official_name: 'DEMO EVERYDAY CHECKING',
    mask: '0000', type: 'depository', subtype: 'checking',
    balances: { available: 142.87, current: 168.42, iso_currency_code: 'USD', limit: null },
  },
  {
    account_id: 'demo-savings-0002', name: 'WAY2SAVE SAVINGS', official_name: 'DEMO WAY2SAVE SAVINGS',
    mask: '1111', type: 'depository', subtype: 'savings',
    balances: { available: 305.00, current: 305.00, iso_currency_code: 'USD', limit: null },
  },
];

const data = {
  access_token: 'access-sandbox-demo-0000', // dummy — never a real token
  item_id: 'demo-item-0000',
  cursor: 'demo-cursor',
  accounts,
  transactions: txns.sort((a, b) => b.date.localeCompare(a.date)),
  lastSynced: new Date().toISOString(),
};

writeFileSync(OUT, JSON.stringify(data, null, 2));
console.log(`Wrote ${OUT} — ${txns.length} transactions, ${accounts.length} accounts.`);

// ── Mock credit report ──────────────────────────────────────────
// Fake tradelines for the PUBLIC demo, mirroring the schema the
// parse-credit-report skill writes to the real (gitignored) credit.json.
// A mix of current, delinquent, and collection accounts so the Credit
// tab demonstrates every state. No real account info.
const ago = days => { const d = new Date(today); d.setDate(d.getDate() - days); return dstr(d); };

const credit = {
  generatedAt: new Date().toISOString(),
  source: 'Demo Bureau (mock)',
  reportDate: ago(5),
  score: { value: 648, model: 'VantageScore 3.0' },
  accounts: [
    {
      creditor: 'Capital One', type: 'credit_card', mask: '****4021',
      status: 'open', balance: 1240.55, creditLimit: 2000, monthlyPayment: 41,
      pastDueAmount: 0, daysLate: 0, paymentStatus: 'current',
      lastPaymentDate: ago(12), dateOpened: '2021-03-14',
    },
    {
      creditor: 'Synchrony / Amazon Store Card', type: 'credit_card', mask: '****8870',
      status: 'open', balance: 684.10, creditLimit: 1000, monthlyPayment: 35,
      pastDueAmount: 35, daysLate: 34, paymentStatus: '30',
      lastPaymentDate: ago(64), dateOpened: '2022-11-02',
    },
    {
      creditor: 'Ally Auto', type: 'auto_loan', mask: '****1192',
      status: 'open', balance: 14210.00, creditLimit: null, monthlyPayment: 389,
      pastDueAmount: 0, daysLate: 0, paymentStatus: 'current',
      lastPaymentDate: ago(9), dateOpened: '2023-06-20',
    },
    {
      creditor: 'Navient', type: 'student_loan', mask: '****5530',
      status: 'open', balance: 8640.00, creditLimit: null, monthlyPayment: 0,
      pastDueAmount: 0, daysLate: 0, paymentStatus: 'current',
      lastPaymentDate: null, dateOpened: '2019-09-01',
    },
    {
      creditor: 'Discover', type: 'credit_card', mask: '****2218',
      status: 'open', balance: 92.40, creditLimit: 1500, monthlyPayment: 25,
      pastDueAmount: 0, daysLate: 0, paymentStatus: 'current',
      lastPaymentDate: ago(20), dateOpened: '2020-01-30',
    },
    {
      creditor: 'Midland Credit Management', type: 'collection', mask: '****7741',
      status: 'collection', balance: 420.00, creditLimit: null, monthlyPayment: null,
      pastDueAmount: 420.00, daysLate: 187, paymentStatus: 'collection',
      lastPaymentDate: null, dateOpened: '2024-02-15',
    },
  ],
};

writeFileSync(CREDIT_OUT, JSON.stringify(credit, null, 2));
console.log(`Wrote ${CREDIT_OUT} — ${credit.accounts.length} credit accounts.`);
