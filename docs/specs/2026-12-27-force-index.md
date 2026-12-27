# Force index v0.1.0

## Goal

Provide a keyless ESM library and CLI comparing raw force and its 13-period EMA on a common closed candle across Gate.io, KuCoin, Coinbase, Hyperliquid, Kraken, HTX, Binance, Bybit, OKX and Bitget.

## Decisions

- Use the ten published Siebly REST clients directly with default broker settings. Read public spot markets only. Start with BTC, hourly UTC candles and explicit venue pairs.
- Capture the clock once, normalize and sort by bucket start, and exclude open candles. Compare a bounded, contiguous window ending at the latest common closed bucket. Report the actual timestamp, pair, signs and any unavailable venues.
- Multiply the close change by the current base volume. Seed EMA(13) with the mean of the first 13 force values, then use weight 2/14. Never bridge gaps or invent volume.
- Provide human and JSON output, including diagnostics. Use no account features, credentials or trading methods.

## Acceptance criteria

- Both entry points agree on values and signs. Reversed rows, missing data, venue errors and partially formed candles cannot cause a silently misaligned comparison.
- A gated live check exercises all ten SDKs and reports PASS or FAIL per venue, including Coinbase. Default tests stay offline.
- Provide MIT licensing, reproducible commands, actual sample output, SDK links and a scanned tarball that installs in isolation.

## Test plan

Test indicator arithmetic, time boundaries, alignment, gaps, volume, failures and CLI output. Intercept HTTP beneath each real client with representative payloads. Run typecheck, lint, build, offline tests and package verification. Check the live gate without enabling production traffic under standing rule 6.
