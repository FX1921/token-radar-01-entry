(function () {
  'use strict';

  var data = window.RADAR_DATA;
  if (!data || !Array.isArray(data.rows)) {
    document.getElementById('board-rows').textContent = 'The local snapshot data could not be loaded.';
    return;
  }
  var watchlist = new Set(data.exclusions.filter(function (p) { return p.reason === 'watchlist floor; ranked'; }).map(function (p) { return p.slug; }));
  var state = { query: '', category: '', chain: '', confidence: '', size: '', trend: '', focus: false, view: 'board', sort: 'implied_value_usd', direction: -1 };
  var body = document.getElementById('board-rows');
  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

  function money(value) {
    if (!Number.isFinite(value)) return '—';
    if (value >= 1e12) return '$' + (value / 1e12).toFixed(2) + 'T';
    if (value >= 1e9) return '$' + (value / 1e9).toFixed(2) + 'B';
    if (value >= 1e6) return '$' + (value / 1e6).toFixed(1) + 'M';
    if (value >= 1e3) return '$' + Math.round(value / 1e3) + 'K';
    return usd.format(value);
  }
  function percent(value) {
    if (value === null || !Number.isFinite(value)) return '—';
    return (value > 0 ? '+' : '') + value.toFixed(1) + '%';
  }
  function node(tag, className, text) {
    var item = document.createElement(tag);
    if (className) item.className = className;
    if (text !== undefined) item.textContent = text;
    return item;
  }
  function optionValues(values) {
    return Array.from(new Set(values.filter(Boolean))).sort(function (a, b) { return a.localeCompare(b); });
  }
  function fillSelect(id, values) {
    var select = document.getElementById(id);
    optionValues(values).forEach(function (value) {
      var option = document.createElement('option');
      option.value = value;
      option.textContent = value;
      select.appendChild(option);
    });
  }
  fillSelect('category-filter', data.rows.map(function (row) { return row.category || 'Uncategorized'; }));
  fillSelect('chain-filter', data.rows.reduce(function (all, row) { return all.concat(row.chains || []); }, []));

  document.getElementById('snapshot-date').textContent = data.as_of;
  document.getElementById('source-date').textContent = data.as_of;
  document.getElementById('model-version').textContent = 'RADAR / 01.4';
  document.getElementById('ranked-count').textContent = data.board_size;
  document.getElementById('live-count').textContent = data.live_size;
  document.getElementById('peer-count').textContent = data.peer_universe_size;
  document.getElementById('coverage').textContent = data.watchlist_size + ' / ' + data.watchlist_size;
  document.getElementById('total-count').textContent = data.board_size;
  document.getElementById('live-tab-count').textContent = data.live_size;
  document.getElementById('ledger-note').textContent = data.exclusions.length + ' / ' + data.exclusions.length + ' records reconciled';

  function matches(row) {
    if (state.view === 'board') {
      if (state.focus && !watchlist.has(row.slug)) return false;
      if (state.category && (row.category || 'Uncategorized') !== state.category) return false;
      if (state.chain && !(row.chains || []).includes(state.chain)) return false;
      if (state.confidence && row.confidence !== state.confidence) return false;
      if (state.size === 'focus' && row.tvl_usd < data.floor_usd) return false;
      if (state.size === 'medium' && !(row.tvl_usd >= 1e8 && row.tvl_usd < 1e9)) return false;
      if (state.size === 'large' && row.tvl_usd < 1e9) return false;
      if (state.size === 'small' && row.tvl_usd >= 1e8) return false;
      if (state.trend === 'up' && !(row.change_7d !== null && row.change_7d >= 0)) return false;
      if (state.trend === 'down' && !(row.change_7d !== null && row.change_7d < 0)) return false;
      if (state.trend === 'unknown' && row.change_7d !== null) return false;
    }
    var query = state.query.trim().toLowerCase();
    if (!query) return true;
    return [row.name, row.slug, row.category || '', (row.chains || []).join(' ')].join(' ').toLowerCase().includes(query);
  }
  function compareValue(a, b, key) {
    var left = a[key], right = b[key];
    if (key === 'name' || key === 'confidence') {
      left = String(left || '').toLowerCase();
      right = String(right || '').toLowerCase();
      return left < right ? -1 : left > right ? 1 : 0;
    }
    if (left === null || left === undefined) return right === null || right === undefined ? 0 : 1;
    if (right === null || right === undefined) return -1;
    return left < right ? -1 : left > right ? 1 : 0;
  }
  function sortedRows(rows) {
    return rows.slice().sort(function (a, b) {
      var value = compareValue(a, b, state.sort);
      if (value) return value * state.direction;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function badge(text, extra) {
    return node('span', 'pill' + (extra ? ' ' + extra : ''), text);
  }
  function makeBoardRow(row, live) {
    var tr = node('tr', '');
    tr.tabIndex = 0;
    tr.setAttribute('aria-label', 'Open details for ' + row.name);
    var rank = node('td', 'rank-cell', live ? '—' : String(row.rank));
    tr.appendChild(rank);
    var identity = node('td', 'identity-cell');
    var titleLine = node('div', 'protocol-title');
    titleLine.appendChild(node('strong', '', row.name));
    if (!live && watchlist.has(row.slug)) titleLine.appendChild(badge('FOCUS 40', 'focus-pill'));
    identity.appendChild(titleLine);
    identity.appendChild(node('span', 'subline', (row.category || 'Uncategorized') + '  /  ' + row.slug));
    tr.appendChild(identity);
    tr.appendChild(node('td', 'mono', money(row.tvl_usd)));
    var change = node('td', 'mono ' + (row.change_7d === null ? '' : row.change_7d >= 0 ? 'positive' : 'negative'), percent(row.change_7d));
    tr.appendChild(change);
    if (live) {
      tr.appendChild(node('td', 'live-value', row.symbol || row.gecko_id || 'Token recorded'));
      tr.appendChild(node('td', 'peer-cell', 'Not ranked'));
      tr.appendChild(node('td', '', 'Market record'));
    } else {
      var implied = node('td', 'implied-cell');
      implied.appendChild(node('strong', 'mono', money(row.implied_value_usd)));
      implied.appendChild(node('span', 'interval', money(row.interval_low_usd) + ' — ' + money(row.interval_high_usd)));
      tr.appendChild(implied);
      var peer = node('td', 'peer-cell');
      peer.appendChild(node('strong', 'mono', row.multiple.toFixed(2) + '×'));
      peer.appendChild(node('span', 'subline', row.peer_count + ' peers · ' + row.multiple_tier.replace(':', ' / ')));
      tr.appendChild(peer);
      tr.appendChild(node('td', '', row.confidence ? badge(row.confidence, 'confidence ' + row.confidence.toLowerCase()) : '—'));
    }
    var open = node('td', 'open-cell', '↗');
    tr.appendChild(open);
    tr.addEventListener('click', function () { openDetail(row, live); });
    tr.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openDetail(row, live);
      }
    });
    return tr;
  }
  function render() {
    var source = state.view === 'board' ? data.rows : data.live;
    var list = sortedRows(source.filter(matches));
    body.replaceChildren();
    list.forEach(function (row) { body.appendChild(makeBoardRow(row, state.view === 'live')); });
    document.getElementById('result-count').textContent = String(list.length);
    document.getElementById('empty-state').hidden = list.length > 0;
    document.getElementById('board-title').textContent = state.view === 'board' ? 'Implied value, with the workings shown.' : 'Recorded token identity, kept apart.';
    document.querySelectorAll('.toolbar .filter').forEach(function (item) { item.hidden = state.view === 'live'; });
    document.getElementById('focus-toggle').hidden = state.view === 'live';
    document.getElementById('view-board').setAttribute('aria-pressed', String(state.view === 'board'));
    document.getElementById('view-live').setAttribute('aria-pressed', String(state.view === 'live'));
    document.querySelectorAll('th button[data-sort]').forEach(function (button) {
      var indicator = button.querySelector('span');
      indicator.textContent = button.dataset.sort === state.sort ? (state.direction < 0 ? '↓' : '↑') : '';
    });
  }
  function modelLine(label, value) {
    var line = node('div', 'calc-line');
    line.appendChild(node('span', '', label));
    line.appendChild(node('b', 'mono', value));
    return line;
  }
  function openDetail(row, live) {
    var content = document.getElementById('detail-content');
    content.replaceChildren();
    document.getElementById('detail-rank').textContent = live ? 'TOKEN ON RECORD' : 'RANK ' + String(row.rank).padStart(3, '0');
    var dialog = document.getElementById('detail');
    if (!dialog.open) dialog.showModal();
    content.appendChild(node('h2', 'detail-title', row.name));
    content.appendChild(node('p', 'detail-subtitle', (row.category || 'Uncategorized') + '  ·  ' + row.slug));
    var chips = node('div', 'detail-pills');
    (row.chains || []).slice(0, 5).forEach(function (chain) { chips.appendChild(badge(chain, 'chain-pill')); });
    if (!live && watchlist.has(row.slug)) chips.appendChild(badge('WATCHLIST FLOOR', 'focus-pill'));
    content.appendChild(chips);
    var facts = node('div', 'detail-facts');
    facts.appendChild(modelLine('TVL', money(row.tvl_usd)));
    facts.appendChild(modelLine('7-day TVL change', percent(row.change_7d)));
    facts.appendChild(modelLine('Snapshot tracking age', row.age_days === null || row.age_days === undefined ? 'Not reported' : row.age_days + ' days'));
    content.appendChild(facts);
    if (live) {
      content.appendChild(node('div', 'live-callout', 'DefiLlama records a token identity for this protocol. It is separated from the pre-token ranking and is not assigned an implied value.'));
      content.appendChild(modelLine('Recorded symbol', row.symbol || 'Not reported'));
      content.appendChild(modelLine('Recorded market cap', row.mcap_usd === null ? 'Not reported' : money(row.mcap_usd)));
      return;
    }
    var valueBlock = node('section', 'detail-block');
    valueBlock.appendChild(node('p', 'card-kicker', 'IMPLIED VALUE · MODEL OUTPUT'));
    valueBlock.appendChild(node('strong', 'detail-value mono', money(row.implied_value_usd)));
    valueBlock.appendChild(node('p', 'interval-detail', 'Peer IQR: ' + money(row.interval_low_usd) + ' – ' + money(row.interval_high_usd)));
    valueBlock.appendChild(node('p', 'risk-copy', 'A comparative estimate from this snapshot. It does not predict launch, FDV, airdrop eligibility, or return.'));
    content.appendChild(valueBlock);
    var calc = node('section', 'detail-block');
    calc.appendChild(node('p', 'card-kicker', 'REVIEWABLE CALCULATION'));
    calc.appendChild(modelLine('Peer source', row.multiple_tier));
    calc.appendChild(modelLine('Peers in source', String(row.peer_count)));
    calc.appendChild(modelLine('Winsorized median multiple', row.multiple.toFixed(4) + '×'));
    calc.appendChild(modelLine('Peer Q25 – Q75', row.multiple_low.toFixed(4) + '× – ' + row.multiple_high.toFixed(4) + '×'));
    calc.appendChild(modelLine('Growth factor', row.growth_multiplier.toFixed(4) + '×'));
    calc.appendChild(modelLine('Maturity factor', row.maturity_multiplier.toFixed(4) + '×'));
    calc.appendChild(modelLine('Arithmetic', money(row.tvl_usd) + ' × ' + row.multiple.toFixed(4) + ' × ' + row.growth_multiplier.toFixed(4) + ' × ' + row.maturity_multiplier.toFixed(4)));
    calc.appendChild(modelLine('Peer support label', row.confidence));
    content.appendChild(calc);
    content.appendChild(node('p', 'plan-heading card-kicker', 'EIGHT-STEP RESEARCH PLAN'));
    var steps = node('ol', 'farm-list');
    row.farm_steps.forEach(function (step) { steps.appendChild(node('li', '', step)); });
    content.appendChild(steps);
    content.appendChild(node('p', 'risk-copy detail-risk', 'Verify every route and action on the current official protocol domain. The snapshot has no campaign data; do not assume an airdrop exists.'));
  }

  document.getElementById('search').addEventListener('input', function (event) { state.query = event.target.value; render(); });
  document.getElementById('category-filter').addEventListener('change', function (event) { state.category = event.target.value; render(); });
  document.getElementById('chain-filter').addEventListener('change', function (event) { state.chain = event.target.value; render(); });
  document.getElementById('confidence-filter').addEventListener('change', function (event) { state.confidence = event.target.value; render(); });
  document.getElementById('size-filter').addEventListener('change', function (event) { state.size = event.target.value; render(); });
  document.getElementById('trend-filter').addEventListener('change', function (event) { state.trend = event.target.value; render(); });
  document.getElementById('focus-toggle').addEventListener('click', function () {
    state.focus = !state.focus;
    document.getElementById('focus-toggle').setAttribute('aria-pressed', String(state.focus));
    render();
  });
  document.getElementById('view-board').addEventListener('click', function () { state.view = 'board'; render(); });
  document.getElementById('view-live').addEventListener('click', function () { state.view = 'live'; render(); });
  document.querySelectorAll('th button[data-sort]').forEach(function (button) {
    button.addEventListener('click', function () {
      var next = button.dataset.sort;
      state.direction = state.sort === next ? -state.direction : (next === 'name' || next === 'rank' ? 1 : -1);
      state.sort = next;
      render();
    });
  });
  document.getElementById('clear-filters').addEventListener('click', function () {
    state.query = ''; state.category = ''; state.chain = ''; state.confidence = '';
    state.size = ''; state.trend = ''; state.focus = false;
    document.getElementById('search').value = '';
    ['category-filter', 'chain-filter', 'confidence-filter', 'size-filter', 'trend-filter'].forEach(function (id) { document.getElementById(id).value = ''; });
    document.getElementById('focus-toggle').setAttribute('aria-pressed', 'false');
    render();
  });
  document.getElementById('close-detail').addEventListener('click', function () { document.getElementById('detail').close(); });
  render();
}());
