import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';
import { buildRadar, validateSnapshot, verifyBoard } from './lib/model.ts';

const root = dirname(fileURLToPath(import.meta.url));
function argument(name: string, fallback: string): string {
  const flag = '--' + name;
  const at = process.argv.indexOf(flag);
  if (at >= 0 && process.argv[at + 1]) return process.argv[at + 1]!;
  const equal = process.argv.find((entry) => entry.startsWith(flag + '='));
  return equal ? equal.slice(flag.length + 1) : fallback;
}
const inputArg = argument('input', '/input');
const input = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
const out = argument('output', process.env.MAKEFUN_OUTPUT_DIR || '/output');
if (!existsSync(input)) {
  process.stderr.write('token radar: snapshot not found at ' + input + '\n');
  process.exit(2);
}

const snapshot = validateSnapshot(JSON.parse(readFileSync(input, 'utf8')));
const radar = buildRadar(snapshot);
const issues = verifyBoard(radar.rows, snapshot);
if (issues.length) {
  process.stderr.write('token radar: board validation failed: ' + issues.slice(0, 8).join('; ') + '\n');
  process.exit(1);
}
if (radar.exclusions.length !== snapshot.protocols.length) {
  process.stderr.write('token radar: the disposition ledger does not reconcile to the snapshot\n');
  process.exit(1);
}
const outputRadar = {
  schema: radar.schema,
  as_of: radar.as_of,
  source: radar.source,
  floor_usd: radar.floor_usd,
  watchlist_size: radar.watchlist_size,
  board_size: radar.board_size,
  eligible_size: radar.eligible_size,
  live_size: radar.live_size,
  excluded_size: radar.excluded_size,
  peer_universe_size: radar.peer_universe_size,
  winsor: radar.winsor,
  model: radar.model,
  rows: radar.rows,
};
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), JSON.stringify({ rows: radar.rows }) + '\n');
writeFileSync(join(out, 'radar.json'), JSON.stringify(outputRadar, null, 2) + '\n');
writeFileSync(join(out, 'exclusions.json'), JSON.stringify({
  schema: 'token-radar-ledger/v1',
  as_of: snapshot.as_of,
  snapshot_protocols: snapshot.protocols.length,
  reconciled: radar.exclusions.length,
  ranked: radar.board_size,
  live_token: radar.live_size,
  excluded: radar.excluded_size,
  protocols: radar.exclusions,
}, null, 2) + '\n');
writeFileSync(join(out, 'live-tokens.json'), JSON.stringify({ rows: radar.live }) + '\n');
writeFileSync(join(out, 'data.js'), 'window.RADAR_DATA=' + JSON.stringify(radar) + ';\n');

function copyFiles(from: string, to: string): string[] {
  mkdirSync(to, { recursive: true });
  const names: string[] = [];
  for (const name of readdirSync(from).sort()) {
    const source = join(from, name);
    if (statSync(source).isFile()) {
      copyFileSync(source, join(to, name));
      names.push(name);
    }
  }
  return names;
}
const copiedDashboard = copyFiles(join(root, 'dashboard'), join(out, 'dashboard'));
const copiedShots = copyFiles(join(root, 'screenshots'), join(out, 'screenshots'));
if (!copiedDashboard.includes('index.html') || !copiedDashboard.some((name) => name.endsWith('.css')) || !copiedDashboard.some((name) => name.endsWith('.js'))) {
  process.stderr.write('token radar: dashboard needs index.html, a stylesheet, and a script\n');
  process.exit(1);
}
if (copiedShots.length < 3) {
  process.stderr.write('token radar: supply three screenshots in screenshots/\n');
  process.exit(1);
}
writeFileSync(join(out, 'dossier.json'), buildDossier(out, {
  text_max_bytes: 65_536,
  screenshots: { max: 4, max_bytes: 524_288 },
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
}));
process.stdout.write(
  'token radar: ' + snapshot.protocols.length + ' protocols reconciled; ' +
  radar.board_size + ' ranked; ' + snapshot.watchlist.length + '/' + snapshot.watchlist.length +
  ' watchlist; ' + radar.live_size + ' live-token records; ' + radar.excluded_size + ' excluded.\n' +
  'token radar: wrote board.json, radar.json, exclusions.json, live-tokens.json, dashboard/, screenshots/, dossier.json.\n',
);
