// Safe-publish: push master to both the private (origin) and public remotes,
// after scanning tracked files so no real secrets or data can reach the public
// repo. The public repo runs on committed mock data (data.sample.json) only.
//
//   node scripts/publish.mjs            push to origin + public
//   node scripts/publish.mjs --dry-run  scan only, no push
//
// Aborts if: data.json/.env are tracked, or a tracked file contains a
// real-looking Plaid token or a non-placeholder secret.

import { execSync } from 'child_process';
import { readFileSync } from 'fs';

const DRY = process.argv.includes('--dry-run');
const run = c => execSync(c, { encoding: 'utf8' }).trim();
const fail = m => { console.error('✗ ' + m); process.exit(1); };

// 1. Must be on master with a clean tree.
const branch = run('git rev-parse --abbrev-ref HEAD');
if (branch !== 'master') fail(`Not on master (on '${branch}'). Switch to master first.`);
if (run('git status --porcelain')) fail('Working tree has uncommitted changes. Commit them first.');

// 2. Sensitive files must never be tracked.
const tracked = run('git ls-files').split('\n').filter(Boolean);
const FORBIDDEN = ['data.json', 'credit.json', '.env'];
const leaked = tracked.filter(f => FORBIDDEN.includes(f));
if (leaked.length) fail(`Sensitive file(s) are tracked: ${leaked.join(', ')}. Remove with: git rm --cached <file>`);

// 3. Tracked content must not contain real tokens/secrets.
const PATTERNS = [
  /access-production-[0-9a-f]{8,}/i,
  /access-development-[0-9a-f]{8,}/i,
  /access-sandbox-[0-9a-f]{20,}/i,             // a real sandbox token (long hex)
  /PLAID_SECRET\s*=\s*(?!your_)[^\s'"]{8,}/,   // a non-placeholder secret value
];
for (const f of tracked) {
  let txt;
  try { txt = readFileSync(f, 'utf8'); } catch { continue; }
  for (const p of PATTERNS) {
    if (p.test(txt)) fail(`${f} contains something secret-looking (${p}). Aborting.`);
  }
}
console.log(`✓ Scan passed — ${tracked.length} tracked files, no secrets, no private data.`);

if (DRY) { console.log('Dry run — not pushing.'); process.exit(0); }

// 4. Push to both remotes (public fast-forwards from origin/master).
for (const remote of ['origin', 'public']) {
  console.log(`→ git push ${remote} master`);
  execSync(`git push ${remote} master`, { stdio: 'inherit' });
}
console.log(`✓ Published ${run('git rev-parse --short HEAD')} to origin (private) + public (mock-data demo).`);
