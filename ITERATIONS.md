# Iteration record

## Pass 1 — Coverage and an explicit baseline

Read the competition rules, the full machine-readable requirements, the frozen input and the independent comparison report before implementation. Made the watchlist the guaranteed floor and chose to rank every eligible snapshot record rather than only a capped number of below-floor entries. Applied the documented suffix expression so a bare trailing number such as Project 0 stays eligible.

## Pass 2 — Robust valuation and row-level evidence

Defined the calibration cohort from positive market-cap / positive-TVL snapshot records, excluding CEX. Clipped each ratio to 0.02×–3.00× before calculating category, functional-group, TVL-scale and global bands. Used Q25/median/Q75 and a deterministic category-to-function mapping. Added peer count, selected tier, multiples, growth adjustment, maturity adjustment, range and confidence on every row. Confidence is tied to peer sample size and band dispersion.

## Pass 3 — Farm plans and full reconciliation

Generated eight steps for every ranked protocol. Protocol category chooses the core actions; the chain sets estimated transaction cost; TVL sets suggested test size; seven-day TVL direction changes whether the plan pauses, holds size, or waits for confirmation; and tracking age changes review timing. Every step names an indicative cost and duration. All plans call for checking current official documentation and make no airdrop promise.

Added a per-protocol disposition for all 758 records: ranked, token on record, or excluded with a concrete reason. Added a separate list for recorded-token protocols. Kept source rows and tie breaks stable by slug to make repeated runs byte-identical.

## Pass 4 — Reader experience and audit

Built a dark local research terminal with full-board default, a Focus 40 toggle, text search, category/chain/confidence/size/trend filters, sortable columns, a detail dialog with recomputable arithmetic and the eight steps, and an isolated token-on-record view. Wrote the peer model, source caveats and exclusion semantics as separate documentation. Added an independent audit that runs two fresh builds, checks deterministic bytes, rechecks peer bands and outputs, and rebuilds the dossier for byte comparison.

## Pass 5 — Verification

The final pass checks the 40/40 focus set, Project 0 inclusion, 758/758 disposition coverage, row and step limits, multiple-source thresholds, confidence distribution, image dimensions/bytes, local dashboard resource references and exact dossier bytes. Any failure is treated as a build defect and corrected before delivery.

## Pass 6 — Official dossier compatibility

An independent comparison found the initially authored dossier helper differed from the toolkit helper by two trailing bytes in the source text. Replaced vendor/makefun-board.ts with the toolkit's official file byte for byte. Regenerated the output and changed the independent audit to import buildDossier from the toolkit itself, verify the vendored file's exact bytes, and compare the submitted dossier to the official rebuild.
