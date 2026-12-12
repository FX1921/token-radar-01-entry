# token-radar-01-entry

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/FX1921/token-radar-01-entry/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/FX1921/token-radar-01-entry/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar is a reproducible research dashboard for the frozen token-radar-01 protocol snapshot. It ranks protocols whose snapshot records no token, separates recorded-token protocols into their own view, explains the peer valuation on every row, and attaches an eight-step, cost-aware research plan.

## Run it

From this directory, using Node.js 22.18 or later, with the competition kit's snapshot at the path shown:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
node scripts/audit.mjs
```

For the competition runtime, the program reads /input/snapshot.json and writes the board, audit ledger, dashboard data, page assets, screenshots and dossier under /output. No network access or third-party package is used.

Open out/dashboard/index.html in a browser after running the program. The dashboard loads its generated out/data.js beside the page and works offline.

## Files

- main.ts validates the input and writes the complete, deterministic output set.
- lib/model.ts implements eligibility, robust peer valuation and tailored farm plans.
- dashboard/ holds the offline research terminal.
- scripts/audit.mjs runs the program twice and independently checks output invariants and dossier bytes.
- ITERATIONS.md, docs/MODEL.md and docs/EXCLUSIONS.md record design choices and audit scope.

The data is a snapshot, not a live feed. A missing token field does not prove that no token exists. An implied value is a model output, not a forecast, recommendation, or promise of an airdrop.

---

<sub>Entered on [make.fun](https://make.fun/?ref=fx1921&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
