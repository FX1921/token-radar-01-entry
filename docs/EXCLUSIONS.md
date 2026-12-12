# Snapshot disposition ledger

out/exclusions.json assigns exactly one disposition to every protocol slug in the 758-row frozen snapshot:

- ranked: an eligible pre-token snapshot record, including every one of the 40 watchlist slugs.
- live-token: at least one of mcap_usd, gecko_id or symbol is recorded; these entries are available separately in the dashboard's token-on-record view and out/live-tokens.json.
- excluded: all three token identity fields are null, but the record meets an explicit exclusion condition.

Each ledger record retains the slug, name, category, chains, TVL, seven-day change, market cap, token identifiers, tracking date, disposition and reason. The file has one row per input slug, no duplicates and no missing records. Totals at the top make the accounting easy to reconcile.

The exclusion rule follows the kit's written watchlist definitions wherever snapshot fields allow: the listed categories, wrapped/staked/staking whole words, exchange-name prefixes and the exact version suffix pattern. Parent-protocol metadata is not present in this frozen ten-field protocol record, so the precomputed watchlist is treated as authoritative for its 40 members. A separate token-bearing reason keeps all recorded-token identities visible rather than implying they vanished.

The suffix pattern requires a version form such as V2, v2 or 2.0; a trailing bare integer does not match. Thus Project 0 (Lending) is retained.
