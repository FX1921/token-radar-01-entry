# Valuation model

## Universe

The model reads the frozen snapshot only. A record is treated as pre-token when mcap_usd, gecko_id and symbol are all null. Every watchlist slug is included. The watchlist rule is applied below its floor too: excluded categories are Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC and CEX; wrapped/staked/staking names, names beginning with the named exchange list, and names ending in the kit's version marker pattern are not ranked. A bare integer at the end of a name is not a version marker, so Project 0 remains in the board.

Every eligible snapshot protocol is ranked, including eligible protocols below the $50m watchlist floor. The board does not stop at 100, 160 or 200 rows. Already-recorded token identities are kept in live-tokens.json, not mixed into this pre-token ordering.

## Peer ratio

For each protocol with positive TVL and positive recorded market cap, compute:

    raw ratio = market cap / TVL

Exclude the CEX category from calibration and clip every remaining ratio to [0.02, 3.00]. That boundary limits the effect of extreme cross-sectional observations; it does not make a future fully diluted valuation forecast.

Each ranked protocol uses the first peer band with enough observations:

1. Same snapshot category: at least 5 observations.
2. Functional group: at least 8.
3. TVL size bucket: at least 8.
4. Global pool: at least 20.

Bands contain the interpolated Q25, median and Q75 of the clipped ratios. Every row exposes the selected source, peer count, three multiples, and the final factors. The dashboard's interval is the peer interquartile band multiplied by the same snapshot factors as its point estimate; it is a sensitivity range, not a calibrated prediction interval.

## Adjustments and estimate

Seven-day TVL change is clamped to −60% through +60% and adjusted gently:

    growth factor = 1 + 0.003 × clamped seven-day change

Missing change contributes a neutral factor of 1. The snapshot tracking-age factor is:

    age factor = 0.82 + 0.18 × min(age in days, 730) / 730

Missing age uses 0.91. Then:

    implied value = round(TVL × peer median × growth factor × age factor)

The low and high values use peer Q25 and Q75 in place of the median. This makes the peer assumption visible while retaining modest context from recent TVL direction and tracking duration. The age field means time tracked in this snapshot's source; it is not necessarily protocol launch age.

## Confidence

- High: at least 8 same-category peers and Q75/Q25 no wider than 5×.
- Medium: at least 8 selected peers and Q75/Q25 no wider than 12×.
- Low: fewer peers, a wider band, or fallback support.

These labels describe the number and spread of calibration peers only. They do not describe token-launch probability, safety, eligibility or expected return.

## Limits

Market cap/TVL is a mixed-universe cross-sectional proxy, not a verified FDV-to-TVL law. TVL can be incentive-driven, duplicated or volatile; change_7d is only one week; age can be missing or reflect tracker coverage. Functional groups and cutoffs are analyst choices. No out-of-sample test exists in the supplied snapshot. The complete arithmetic is in each row so readers can replace or challenge the assumptions.
