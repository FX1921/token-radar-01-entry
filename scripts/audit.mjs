import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildDossier as buildOfficialDossier } from '../../token-radar-01-kit/starter/vendor/makefun-board.ts';

const root = resolve(new URL('..', import.meta.url).pathname);
const kit = resolve(process.env.TOKEN_RADAR_KIT || '/home/hatch/workspace/makefun/token-radar-01-kit');
const snapshotPath = resolve(process.argv[2] || join(kit, 'input/snapshot.json'));
const output = resolve(process.argv[3] || join(root, 'out'));
const snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8'));
const board = JSON.parse(readFileSync(join(output, 'board.json'), 'utf8')).rows;
const radar = JSON.parse(readFileSync(join(output, 'radar.json'), 'utf8'));
const ledgerDoc = JSON.parse(readFileSync(join(output, 'exclusions.json'), 'utf8'));
const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: Boolean(pass), detail });
}
function assertAll() {
  for (const item of checks) process.stdout.write((item.pass ? 'PASS' : 'FAIL') + ' ' + item.name + ': ' + item.detail + '\n');
  const failed = checks.filter((item) => !item.pass);
  if (failed.length) process.exit(1);
}
function hash(bytes) { return createHash('sha256').update(bytes).digest('hex'); }
function fileTree(dir, prefix = '') {
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((entry) => {
    const rel = prefix ? prefix + '/' + entry.name : entry.name;
    const full = join(dir, entry.name);
    return entry.isDirectory() ? fileTree(full, rel) : [{ path: rel, bytes: readFileSync(full) }];
  });
}
function sameTrees(a, b) {
  const aa = fileTree(a), bb = fileTree(b);
  return aa.length === bb.length && aa.every((item, i) => item.path === bb[i].path && item.bytes.equals(bb[i].bytes));
}
function isNoToken(p) { return p.mcap_usd === null && p.gecko_id === null && p.symbol === null; }
const barredCategories = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const version = /\s(V\d+(?:\.\d+)?|v\d+(?:\.\d+)?|\d+\.\d+)$/;
const exchange = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)(?:\b|$)/i;
const product = /\b(wrapped|staked|staking)\b/i;
const watch = new Set(snapshot.watchlist);
const expectedRanked = snapshot.protocols.filter((p) => isNoToken(p) && (watch.has(p.slug) ||
  !(p.category && barredCategories.has(p.category)) && !version.test(p.name) && !exchange.test(p.name) && !product.test(p.name)));
const expectedLive = snapshot.protocols.filter((p) => !isNoToken(p));
const expectedExcluded = snapshot.protocols.length - expectedRanked.length - expectedLive.length;
const rowBySlug = new Map(board.map((row) => [row.slug, row]));
const ledger = ledgerDoc.protocols || [];
const ledgerBySlug = new Map(ledger.map((p) => [p.slug, p]));
const distribution = board.reduce((counts, row) => { counts[row.confidence] = (counts[row.confidence] || 0) + 1; return counts; }, {});

check('snapshot-sized board', snapshot.protocols.length === 758 && board.length === expectedRanked.length && board.length >= 100 && board.length <= 4000,
  snapshot.protocols.length + ' input records; ' + board.length + ' rows; ' + expectedRanked.length + ' expected eligible');
check('40/40 watchlist coverage', snapshot.watchlist.length === 40 && snapshot.watchlist.every((slug) => rowBySlug.has(slug)),
  snapshot.watchlist.filter((slug) => rowBySlug.has(slug)).length + '/' + snapshot.watchlist.length + ' slugs');
check('Project 0 inclusion', rowBySlug.has('project-0'), rowBySlug.has('project-0') ? 'project-0 ranked at #' + rowBySlug.get('project-0').rank : 'missing project-0');
check('unique protocol slugs and exact ranks', rowBySlug.size === board.length && new Set(board.map((row) => row.rank)).size === board.length &&
  board.every((row, i) => row.rank === i + 1) && board.every((row) => snapshot.protocols.some((p) => p.slug === row.slug)),
  'unique slugs and contiguous ranks 1–' + board.length);
check('descending implied value', board.every((row, i) => i === 0 || board[i - 1].implied_value_usd >= row.implied_value_usd),
  'rank order is non-increasing');
check('farm plan count and lengths', board.every((row) => row.farm_steps.length === 8 && row.farm_steps.every((step) => typeof step === 'string' && step.trim().length >= 20 && step.trim().length <= 600)),
  'all ' + board.length + ' rows carry eight steps of 20–600 characters');

const peers = snapshot.protocols.filter((p) => !isNoToken(p) && p.tvl_usd > 0 && p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX');
const groups = {
  'Credit & collateral': ['Lending', 'CDP', 'Collateral Markets', 'Collateral Management', 'Basis Trading'],
  'Trading & liquidity': ['Dexs', 'Derivatives', 'Perpetuals', 'Options', 'Prediction Market', 'Leveraged Farming'],
  'Yield & allocation': ['Yield', 'Yield Aggregator', 'Onchain Capital Allocator', 'Risk Curators', 'Liquidity Manager', 'Indexes'],
  'Staking & security': ['Restaking', 'Staking Pool', 'Shared Security'],
  'Stable assets & RWA': ['RWA', 'Stablecoin', 'Dual-Token Stablecoin'],
  'Networks & services': ['Chain', 'Payments', 'Privacy', 'AI Agents', 'Decentralized AI', 'DOR'],
};
function groupOf(category) {
  for (const [name, items] of Object.entries(groups)) if (category && items.includes(category)) return name;
  return 'Other';
}
function scaleOf(tvl) {
  if (tvl < 25e6) return 'under-25m';
  if (tvl < 100e6) return '25m-100m';
  if (tvl < 500e6) return '100m-500m';
  if (tvl < 2e9) return '500m-2b';
  return '2b-plus';
}
function quantile(values, q) {
  const i = (values.length - 1) * q, lo = Math.floor(i), f = i - lo;
  return values[lo] * (1 - f) + values[Math.min(lo + 1, values.length - 1)] * f;
}
function close(a, b) { return Math.abs(a - b) <= 0.000051; }
function bandValues(rows, selector) {
  const sorted = rows.map((p) => Math.min(3, Math.max(.02, p.mcap_usd / p.tvl_usd))).sort((a, b) => a - b);
  const round4 = (n) => Number(n.toFixed(4));
  return { count: sorted.length, low: round4(quantile(sorted, .25)), median: round4(quantile(sorted, .5)), high: round4(quantile(sorted, .75)) };
}
const valueErrors = [];
const categoryCounts = new Set();
for (const row of board) {
  const source = snapshot.protocols.find((p) => p.slug === row.slug);
  const keys = [
    ['category:' + (source.category || 'Uncategorized'), (p) => (p.category || 'Uncategorized') === (source.category || 'Uncategorized'), 5],
    ['function:' + groupOf(source.category), (p) => groupOf(p.category) === groupOf(source.category), 8],
    ['scale:' + scaleOf(source.tvl_usd), (p) => scaleOf(p.tvl_usd) === scaleOf(source.tvl_usd), 8],
    ['global', () => true, 20],
  ];
  let expected;
  for (const [key, predicate, minimum] of keys) {
    const pool = peers.filter(predicate);
    if (pool.length >= minimum) { expected = { key, ...bandValues(pool) }; break; }
  }
  if (!expected) { valueErrors.push(row.slug + ': no peer band'); continue; }
  if (row.multiple_tier !== expected.key || row.peer_count !== expected.count ||
      !close(row.multiple, expected.median) || !close(row.multiple_low, expected.low) || !close(row.multiple_high, expected.high)) {
    valueErrors.push(row.slug + ': selected peer band differs');
  }
  const age = source.listed_at ? Math.max(0, Math.floor((Date.parse(snapshot.as_of + 'T00:00:00Z') - Date.parse(source.listed_at + 'T00:00:00Z')) / 86400000)) : null;
  const growth = Number((1 + (source.change_7d === null ? 0 : Math.min(60, Math.max(-60, source.change_7d))) / 100 * .3).toFixed(4));
  const maturity = Number((age === null ? .91 : .82 + Math.min(age, 730) / 730 * .18).toFixed(4));
  const factor = growth * maturity;
  if (row.age_days !== age || row.growth_multiplier !== growth || row.maturity_multiplier !== maturity ||
      row.implied_value_usd !== Math.max(1, Math.round(source.tvl_usd * expected.median * factor)) ||
      row.interval_low_usd !== Math.max(1, Math.round(source.tvl_usd * expected.low * factor)) ||
      row.interval_high_usd !== Math.max(1, Math.round(source.tvl_usd * expected.high * factor))) {
    valueErrors.push(row.slug + ': valuation arithmetic differs');
  }
  const width = expected.high / Math.max(expected.low, .02);
  const tier = expected.key.startsWith('category:') ? 'category' : expected.key.startsWith('function:') ? 'functional group' : expected.key.startsWith('scale:') ? 'TVL scale' : 'global';
  const confidence = expected.count >= 8 && tier === 'category' && width <= 5 ? 'High' : expected.count >= 8 && width <= 12 ? 'Medium' : 'Low';
  if (row.confidence !== confidence) valueErrors.push(row.slug + ': confidence differs');
  categoryCounts.add(source.category || 'Uncategorized');
}
check('peer calibration and row arithmetic', valueErrors.length === 0 && radar.peer_universe_size === peers.length,
  peers.length + ' eligible peers; ' + valueErrors.length + ' row-level discrepancies');
check('confidence differentiation', distribution.High > 0 && distribution.Medium > 0 && distribution.Low > 0,
  'High ' + (distribution.High || 0) + ' / Medium ' + (distribution.Medium || 0) + ' / Low ' + (distribution.Low || 0));

const dispositionValid = ledger.length === snapshot.protocols.length && ledgerBySlug.size === snapshot.protocols.length &&
  snapshot.protocols.every((p) => ledgerBySlug.has(p.slug)) &&
  ledger.filter((p) => p.disposition === 'ranked').length === expectedRanked.length &&
  ledger.filter((p) => p.disposition === 'live-token').length === expectedLive.length &&
  ledger.filter((p) => p.disposition === 'excluded').length === expectedExcluded &&
  ledger.every((p) => (p.disposition === 'ranked') === rowBySlug.has(p.slug));
check('758/758 exclusion reconciliation', dispositionValid && ledgerDoc.snapshot_protocols === 758 &&
  ledgerDoc.reconciled === 758 && ledgerDoc.excluded === expectedExcluded && ledgerDoc.live_token === expectedLive.length,
  'ranked ' + expectedRanked.length + ' / token on record ' + expectedLive.length + ' / excluded ' + expectedExcluded + ' = ' + ledger.length);

const shotDir = join(output, 'screenshots');
const shots = readdirSync(shotDir).filter((name) => /\.(png|jpe?g)$/i.test(name)).sort();
const imageCheck = shots.length >= 3 && shots.length <= 4 && shots.every((name) => {
  const bytes = readFileSync(join(shotDir, name));
  if (bytes.length > 512 * 1024 || bytes.length < 300_000 || bytes.length > 350_000) return false;
  try {
    const result = spawnSync('python3', ['-c', 'from PIL import Image;import sys;im=Image.open(sys.argv[1]);print(*im.size)', join(shotDir, name)], { encoding: 'utf8' });
    if (result.status !== 0) return false;
    const [width, height] = result.stdout.trim().split(/\s+/).map(Number);
    return Math.max(width, height) <= 1440 && Math.min(width, height) >= 800;
  } catch { return false; }
});
check('screenshots size and geometry', imageCheck, shots.length + ' screenshots; each 300–350 KB and 800–1440 px on its short/long side');

const dashboardFiles = fileTree(join(output, 'dashboard'));
const sourceOk = dashboardFiles.some((f) => f.path === 'index.html') && dashboardFiles.some((f) => f.path.endsWith('.css')) &&
  dashboardFiles.some((f) => f.path.endsWith('.js')) && dashboardFiles.length <= 400 &&
  dashboardFiles.reduce((sum, f) => sum + f.bytes.length, 0) <= 4 * 1024 * 1024 &&
  dashboardFiles.every((file) => !/https?:\/\//i.test(file.bytes.toString('utf8')));
check('offline dashboard files', sourceOk, dashboardFiles.length + ' local files, ' + dashboardFiles.reduce((sum, f) => sum + f.bytes.length, 0) + ' bytes');

const officialVendor = readFileSync(join(kit, 'starter/vendor/makefun-board.ts'));
const submittedVendor = readFileSync(join(root, 'vendor/makefun-board.ts'));
check('official dossier library byte match', officialVendor.equals(submittedVendor),
  'submitted vendor sha256 ' + hash(submittedVendor));

const dossier = readFileSync(join(output, 'dossier.json'));
const rebuilt = Buffer.from(buildOfficialDossier(output, { text_max_bytes: 65_536 }));
check('official dossier byte equality', dossier.equals(rebuilt), dossier.length + ' bytes; official rebuild ' + rebuilt.length + ' bytes; sha256 ' + hash(dossier));

const temporary = mkdtempSync(join(tmpdir(), 'token-radar-audit-'));
try {
  const first = join(temporary, 'first');
  const second = join(temporary, 'second');
  for (const target of [first, second]) execFileSync(process.execPath, [
    join(root, 'main.ts'), '--input', snapshotPath, '--output', target,
  ], { cwd: root, stdio: 'ignore' });
  check('repeatable complete output', sameTrees(first, second), 'two fresh executions have byte-identical output trees');
  check('rebuild matches audited artifact', sameTrees(first, output), 'fresh result equals ' + output);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
assertAll();
