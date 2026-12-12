export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}
export interface Snapshot { as_of: string; source: string; floor_usd: number; protocols: Protocol[]; watchlist: string[] }
export interface PeerBand { source: string; tier: string; count: number; low: number; median: number; high: number }
export interface BoardRow extends Protocol {
  rank: number; implied_value_usd: number; interval_low_usd: number; interval_high_usd: number;
  confidence: 'High' | 'Medium' | 'Low'; peer_count: number; multiple: number; multiple_low: number;
  multiple_high: number; multiple_tier: string; growth_multiplier: number; maturity_multiplier: number;
  age_days: number | null; farm_steps: string[];
}
export interface LedgerRow extends Protocol {
  disposition: 'ranked' | 'live-token' | 'excluded';
  reason: string;
}
export interface Radar {
  schema: string; as_of: string; source: string; floor_usd: number; watchlist_size: number;
  board_size: number; eligible_size: number; live_size: number; excluded_size: number;
  peer_universe_size: number; winsor: { low: number; high: number }; rows: BoardRow[];
  live: Protocol[]; exclusions: LedgerRow[];
  model: { peer_universe: string; selection_order: string[]; interval: string; growth: string; maturity: string; confidence: string };
}

const RATIO_MIN = 0.02;
const RATIO_MAX = 3;
const DAY_MS = 86_400_000;
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)(?:\b|$)/i;
const PRODUCT_WORD = /\b(wrapped|staked|staking)\b/i;
const VERSION_SUFFIX = /\s(V\d+(?:\.\d+)?|v\d+(?:\.\d+)?|\d+\.\d+)$/;
const GROUPS: Record<string, string[]> = {
  'Credit & collateral': ['Lending', 'CDP', 'Collateral Markets', 'Collateral Management', 'Basis Trading'],
  'Trading & liquidity': ['Dexs', 'Derivatives', 'Perpetuals', 'Options', 'Prediction Market', 'Leveraged Farming'],
  'Yield & allocation': ['Yield', 'Yield Aggregator', 'Onchain Capital Allocator', 'Risk Curators', 'Liquidity Manager', 'Indexes'],
  'Staking & security': ['Restaking', 'Staking Pool', 'Shared Security'],
  'Stable assets & RWA': ['RWA', 'Stablecoin', 'Dual-Token Stablecoin'],
  'Networks & services': ['Chain', 'Payments', 'Privacy', 'AI Agents', 'Decentralized AI', 'DOR'],
};
const GAS_USD: Record<string, number> = {
  Ethereum: 5.5, Solana: 0.02, Base: 0.08, Arbitrum: 0.12, Optimism: 0.1, Polygon: 0.03,
  'Polygon zkEVM': 0.12, 'BNB Chain': 0.12, Binance: 0.12, Avalanche: 0.15, Sonic: 0.08,
  Sui: 0.02, Aptos: 0.03, Hyperliquid: 0.08, 'Hyperliquid L1': 0.08, Monad: 0.1,
  Bitcoin: 1.8, Starknet: 0.18, Linea: 0.14, Scroll: 0.12, Mantle: 0.09, Ink: 0.08,
  Plasma: 0.08, Berachain: 0.1,
};
const rounded = (n: number, digits = 4): number => Number(n.toFixed(digits));
const bySlug = (a: { slug: string }, b: { slug: string }): number => a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
const isNoTokenRecord = (p: Protocol): boolean => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;

function ageDays(asOf: string, listedAt: string | null): number | null {
  if (!listedAt || !Number.isFinite(Date.parse(listedAt + 'T00:00:00Z'))) return null;
  return Math.max(0, Math.floor((Date.parse(asOf + 'T00:00:00Z') - Date.parse(listedAt + 'T00:00:00Z')) / DAY_MS));
}
function categoryGroup(category: string | null): string {
  for (const [name, categories] of Object.entries(GROUPS)) if (category && categories.includes(category)) return name;
  return 'Other';
}
function bucket(tvl: number): string {
  if (tvl < 25_000_000) return 'under-25m';
  if (tvl < 100_000_000) return '25m-100m';
  if (tvl < 500_000_000) return '100m-500m';
  if (tvl < 2_000_000_000) return '500m-2b';
  return '2b-plus';
}
function percentile(sorted: number[], q: number): number {
  if (!sorted.length) return 0.25;
  const position = (sorted.length - 1) * q;
  const lower = Math.floor(position);
  const fraction = position - lower;
  return sorted[lower]! * (1 - fraction) + sorted[Math.min(lower + 1, sorted.length - 1)]! * fraction;
}
function categoryFor(p: Protocol): string { return p.category || 'Uncategorized'; }

function buildPeerBands(protocols: Protocol[]): { peers: Protocol[]; bands: PeerBand[] } {
  const peers = protocols
    .filter((p) => !isNoTokenRecord(p) && p.tvl_usd > 0 && p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX')
    .sort(bySlug);
  const groups: Record<string, Protocol[]> = Object.create(null);
  const add = (key: string, p: Protocol) => (groups[key] ||= []).push(p);
  for (const p of peers) {
    add('global', p);
    add('category:' + categoryFor(p), p);
    add('function:' + categoryGroup(p.category), p);
    add('scale:' + bucket(p.tvl_usd), p);
  }
  const bands = Object.keys(groups).sort().map((key): PeerBand => {
    const values = groups[key]!.map((p) => Math.min(RATIO_MAX, Math.max(RATIO_MIN, (p.mcap_usd as number) / p.tvl_usd))).sort((a, b) => a - b);
    return {
      source: key,
      tier: key.startsWith('category:') ? 'category' : key.startsWith('function:') ? 'functional group' : key.startsWith('scale:') ? 'TVL scale' : 'global',
      count: values.length,
      low: rounded(percentile(values, 0.25)),
      median: rounded(percentile(values, 0.5)),
      high: rounded(percentile(values, 0.75)),
    };
  });
  return { peers, bands };
}
function chooseBand(p: Protocol, bands: PeerBand[]): PeerBand {
  const keys = ['category:' + categoryFor(p), 'function:' + categoryGroup(p.category), 'scale:' + bucket(p.tvl_usd), 'global'];
  for (const key of keys) {
    const band = bands.find((candidate) => candidate.source === key);
    const minimum = key.startsWith('category:') ? 5 : key === 'global' ? 20 : 8;
    if (band && band.count >= minimum) return band;
  }
  return bands.find((candidate) => candidate.source === 'global')!;
}
function confidence(band: PeerBand): BoardRow['confidence'] {
  const width = band.high / Math.max(band.low, RATIO_MIN);
  if (band.count >= 8 && band.tier === 'category' && width <= 5) return 'High';
  if (band.count >= 8 && width <= 12) return 'Medium';
  return 'Low';
}
function gasEstimate(chain: string): number { return GAS_USD[chain] ?? 0.35; }
function capitalFor(tvl: number): number {
  if (tvl >= 5_000_000_000) return 500;
  if (tvl >= 1_000_000_000) return 250;
  if (tvl >= 250_000_000) return 125;
  if (tvl >= 75_000_000) return 75;
  return 40;
}

function makeFarmPlan(p: Protocol, age: number | null): string[] {
  const chain = p.chains[0] || 'the listed destination';
  const category = (p.category || 'uncategorized utility').toLowerCase();
  const capital = capitalFor(p.tvl_usd);
  const gas = gasEstimate(chain);
  const ageText = age === null ? 'unreported tracking age' : age < 120 ? 'new (<120 days)' : age < 730 ? 'established (<2 years)' : 'long tracked (>2 years)';
  const delta = p.change_7d;
  const trend = delta === null
    ? 'The 7-day change is missing; do not treat missing data as growth, and keep the first position to one small test.'
    : delta >= 8
      ? 'TVL rose ' + delta.toFixed(1) + '% in seven days; wait for a second weekly reading before adding capital, so one inflow spike does not set your size.'
      : delta <= -8
        ? 'TVL fell ' + Math.abs(delta).toFixed(1) + '% in seven days; pause new deposits and check withdrawals, incentives, and liquidity before repeating.'
        : 'TVL moved ' + (delta > 0 ? 'up ' : 'down ') + Math.abs(delta).toFixed(1) + '% in seven days; keep size flat and reassess after the next weekly snapshot.';
  let primary: string;
  let secondary: string;
  if (/lend|cdp|collateral|credit/.test(category)) {
    primary = 'After verifying the official app supports ' + chain + ', supply up to $' + capital + ' of a liquid asset; inspect borrow utilization and withdrawal terms first.';
    secondary = 'If the interface supports it without leverage, make one small borrow-and-repay cycle of at most $' + Math.min(25, capital) + ' and retain both receipts.';
  } else if (/dex|trading|basis|derivative|perpetual|option|prediction|market/.test(category)) {
    primary = 'After confirming the official market exists on ' + chain + ', make one spot swap or low-notional market action capped at $' + Math.min(30, capital) + '.';
    secondary = 'If a supported pool is liquid, provide at most $' + capital + ' in its base pair; check depth and withdrawal friction before adding the second asset.';
  } else if (/yield|curator|allocator|vault|index|liquidity manager/.test(category)) {
    primary = 'Inspect the ' + chain + ' vault strategy and withdrawal queue; if the official route is clear, deposit up to $' + capital + ' and keep the receipt token.';
    secondary = 'Use a second strategy only if the protocol lists it as supported; split no more than $' + Math.floor(capital / 2) + ' there and record each vault address shown in-app.';
  } else if (/staking|restak|security/.test(category)) {
    primary = 'Confirm the official staking asset, lockup, and slashing terms for ' + chain + '; if acceptable, stake no more than $' + capital + ' equivalent.';
    secondary = 'Keep the receipt or delegation record and avoid a second validator or restaking layer until its withdrawal path is understood.';
  } else if (/rwa|stable/.test(category)) {
    primary = 'Check issuer, redemption terms, and ' + chain + ' support; if eligible, test at most $' + Math.min(50, capital) + ' before minting or subscribing at full size.';
    secondary = 'Read the asset reserve and redemption cadence, then make one small transfer or redemption test if the official interface permits it.';
  } else if (/bridge|cross chain/.test(category)) {
    primary = 'Confirm the canonical ' + chain + ' route and destination chain in official documentation; test a transfer of at most $' + Math.min(25, capital) + ' first.';
    secondary = 'After finality, use the received asset in one supported destination action; do not bridge back merely to create volume.';
  } else {
    primary = 'Read the official ' + chain + ' product guide and identify its main user action; try one non-leveraged action with at most $' + Math.min(50, capital) + '.';
    secondary = 'Repeat a distinct supported feature only if it produces a real receipt or state change; do not create wash activity or pay a third party for access.';
  }
  const exit = age === null
    ? 'Review after 30 days; tracking age is unknown, so keep funds liquid and use the published exit terms.'
    : age < 180
      ? 'Review after 45 days; young tracking history is uncertain, so do not lock funds beyond the published exit terms.'
      : 'Review after 30 days; longer tracking history does not prove eligibility, and the position should remain easy to unwind.';
  const plan = [
    'Create a separate wallet for this test, enable a hardware or offline recovery backup, and set a maximum loss of $' + Math.min(capital, 50) + '. Cost: $0. Time: 5 minutes.',
    'Open the project from its verified official domain; confirm the listed ' + chain + ' route, current terms, and that the interface is the protocol rather than a look-alike. Cost: $0. Time: 10 minutes.',
    primary + ' Cost: up to $' + capital + ' principal plus about $' + gas.toFixed(2) + ' network fee for one action. Time: 10–20 minutes.',
    secondary + ' Cost: no more than $' + Math.min(capital, 50) + ' additional exposure plus about $' + (gas * 2).toFixed(2) + ' for up to two transactions. Time: 10–20 minutes.',
    'Use only the lowest-cost supported route on ' + chain + '; batch nothing through an unverified bridge and leave enough native gas for withdrawal. Cost: reserve about $' + (gas * 3).toFixed(2) + '. Time: 5 minutes.',
    trend + ' Cost: $0 to review; add at most $' + Math.min(25, capital) + ' only after confirmation. Time: 5 minutes weekly.',
    'This snapshot shows ' + ageText + '; ' + exit + ' Cost: $0 to review; committed capital stays within the published withdrawal window. Time: 5 minutes monthly.',
    'Record wallet, chain, date, transaction links, fees, and the exit route; check official announcements for eligibility rules and unwind if risk or costs change. No airdrop is promised. Cost: $0 log plus exit gas if used. Time: 5 minutes monthly.',
  ];
  return plan.map((step) => step.length > 600 ? step.slice(0, 596) + '...' : step);
}

function exclusionReason(p: Protocol, watch: Set<string>): string | null {
  if (!isNoTokenRecord(p)) return 'snapshot records token identity or market-cap data';
  if (watch.has(p.slug)) return null;
  if (p.category && EXCLUDED_CATEGORIES.has(p.category)) return 'excluded category: ' + p.category;
  if (PRODUCT_WORD.test(p.name)) return 'name marks a wrapped or staked product';
  if (VERSION_SUFFIX.test(p.name)) return 'name ends with a version marker';
  if (EXCHANGE_PREFIX.test(p.name)) return 'name begins with an exchange name';
  return null;
}

function scoreRow(p: Protocol, asOf: string, bands: PeerBand[]): BoardRow {
  const band = chooseBand(p, bands);
  const age = ageDays(asOf, p.listed_at);
  const growthPct = p.change_7d === null ? 0 : Math.min(60, Math.max(-60, p.change_7d));
  const growth = rounded(1 + growthPct / 100 * 0.3);
  const maturity = rounded(age === null ? 0.91 : 0.82 + Math.min(age, 730) / 730 * 0.18);
  const factor = growth * maturity;
  return {
    ...p, rank: 0,
    implied_value_usd: Math.max(1, Math.round(p.tvl_usd * band.median * factor)),
    interval_low_usd: Math.max(1, Math.round(p.tvl_usd * band.low * factor)),
    interval_high_usd: Math.max(1, Math.round(p.tvl_usd * band.high * factor)),
    confidence: confidence(band), peer_count: band.count, multiple: band.median,
    multiple_low: band.low, multiple_high: band.high, multiple_tier: band.source,
    growth_multiplier: growth, maturity_multiplier: maturity, age_days: age,
    farm_steps: makeFarmPlan(p, age),
  };
}

export function buildRadar(snapshot: Snapshot): Radar {
  const watch = new Set(snapshot.watchlist);
  const indexed = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  for (const slug of snapshot.watchlist) if (!indexed.has(slug)) throw new Error('Watchlist slug is absent from the protocol snapshot: ' + slug);
  const eligible: Protocol[] = [];
  const live: Protocol[] = [];
  const excluded: LedgerRow[] = [];
  for (const p of [...snapshot.protocols].sort(bySlug)) {
    const reason = exclusionReason(p, watch);
    if (!isNoTokenRecord(p)) {
      live.push(p);
      excluded.push({ ...p, disposition: 'live-token', reason: 'snapshot records a token; shown separately from the pre-token ranking' });
    } else if (reason !== null) {
      excluded.push({ ...p, disposition: 'excluded', reason });
    } else eligible.push(p);
  }
  const { peers, bands } = buildPeerBands(snapshot.protocols);
  const rows = eligible.map((p) => scoreRow(p, snapshot.as_of, bands));
  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || bySlug(a, b));
  rows.forEach((row, index) => { row.rank = index + 1; });
  for (const row of rows) if (row.farm_steps.length !== 8) throw new Error('A ranked protocol must have exactly eight steps: ' + row.slug);
  const ledger: LedgerRow[] = [
    ...rows.map((p) => ({ ...p, disposition: 'ranked' as const, reason: watch.has(p.slug) ? 'watchlist floor; ranked' : 'eligible pre-token snapshot record; ranked' })),
    ...live.map((p) => ({ ...p, disposition: 'live-token' as const, reason: 'snapshot records a token; shown separately from the pre-token ranking' })),
    ...excluded.filter((p) => p.disposition === 'excluded'),
  ].sort(bySlug);
  const excludedSize = ledger.filter((p) => p.disposition === 'excluded').length;
  return {
    schema: 'token-radar/v1', as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd,
    watchlist_size: snapshot.watchlist.length, board_size: rows.length, eligible_size: eligible.length,
    live_size: live.length, excluded_size: excludedSize, peer_universe_size: peers.length,
    winsor: { low: RATIO_MIN, high: RATIO_MAX }, rows, live: live.sort(bySlug), exclusions: ledger,
    model: {
      peer_universe: 'Snapshot protocols with recorded positive market cap and positive TVL; CEX excluded; one row per protocol.',
      selection_order: ['same category', 'functional group', 'TVL scale', 'global'],
      interval: 'Interquartile (Q25–Q75) peer multiple range after each peer ratio is clipped to 0.02–3.00.',
      growth: 'Multiply by 1 + clamp(change_7d, −60%, +60%) × 0.003; missing is neutral.',
      maturity: 'Multiply by 0.82 + min(tracked age, 730 days) / 730 × 0.18; missing age uses 0.91.',
      confidence: 'High: ≥8 same-category peers and Q75/Q25 ≤5; Medium: ≥8 selected peers and ratio ≤12; otherwise Low.',
    },
  };
}

export function validateSnapshot(value: unknown): Snapshot {
  if (!value || typeof value !== 'object') throw new Error('Snapshot root must be an object');
  const doc = value as Partial<Snapshot>;
  if (!Array.isArray(doc.protocols) || !Array.isArray(doc.watchlist) || typeof doc.as_of !== 'string' || typeof doc.source !== 'string') throw new Error('Snapshot is missing required fields');
  const slugs = new Set<string>();
  for (const p of doc.protocols) {
    if (!p || typeof p.slug !== 'string' || slugs.has(p.slug) || !Number.isFinite(p.tvl_usd) || !Array.isArray(p.chains)) throw new Error('Snapshot has a malformed or duplicate protocol record');
    slugs.add(p.slug);
  }
  return doc as Snapshot;
}

export function verifyBoard(board: BoardRow[], snapshot: Snapshot): string[] {
  const errors: string[] = [];
  const protocols = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const slugs = new Set<string>();
  const ordered = [...board].sort((a, b) => a.rank - b.rank);
  for (const row of board) {
    if (!protocols.has(row.slug)) errors.push('unknown slug ' + row.slug);
    if (slugs.has(row.slug)) errors.push('duplicate slug ' + row.slug);
    slugs.add(row.slug);
    if (row.farm_steps.length !== 8 || row.farm_steps.some((s) => s.trim().length < 20 || s.trim().length > 600)) errors.push('invalid farm steps ' + row.slug);
  }
  for (const slug of snapshot.watchlist) if (!slugs.has(slug)) errors.push('watchlist gap ' + slug);
  ordered.forEach((row, index) => {
    if (row.rank !== index + 1) errors.push('rank sequence error at ' + row.slug);
    if (index && row.implied_value_usd > ordered[index - 1]!.implied_value_usd) errors.push('value rises at rank ' + row.rank);
  });
  if (board.length < 100 || board.length > 4000) errors.push('board row count is outside 100–4000');
  if (board.length && board.every((row) => row.implied_value_usd === board[0]!.implied_value_usd)) errors.push('all implied values are identical');
  return errors;
}
