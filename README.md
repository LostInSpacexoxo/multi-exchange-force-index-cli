# multi-exchange-force-index-cli

Compare raw force index and its 13-period exponential moving average (EMA) across ten spot markets on the same closed UTC hour. Both the CLI and the ESM library read public candles without keys. There are no account or order operations.

## Install and run

Use Node.js 22.12 or newer and npm. From the repository root, build and run the CLI with the following commands. The comparison commands make public network requests.

```sh
npm ci
npm run build
node dist/cli.js --help
node dist/cli.js
node dist/cli.js --asset ETH --venues coinbase,kraken,binance --json
```

To install v0.1.0 from this checkout into a separate project, run these commands from the same root after `npm ci`.

```sh
npm pack
mkdir -p .local/example
cd .local/example
npm init -y
npm install ../../multi-exchange-force-index-cli-0.1.0.tgz
npx --no-install multi-exchange-force-index-cli --version
npx --no-install multi-exchange-force-index-cli --asset BTC --venues coinbase,gateio
```

The default asset is BTC. Use `--asset ETH` for ether. Omit `--venues` for all ten venues or supply comma-separated names from the table below. The CLI exits with status 1 for invalid arguments or any unavailable venue and preserves successful rows in a partial comparison.

## Reproduce the output offline

This is captured CLI output from a deterministic test run. The fixtures give each SDK the same underlying candles in its venue's wire format, so matching values are expected. The preload fixes the clock and blocks external HTTP. These values are synthetic.

```sh
node --import ./test/offline.mjs dist/cli.js
```

```text
BTC 1h | start 2026-03-10T11:00:00.000Z | lag 0h | 17 candles
Venue         Pair                    Raw  Sign              EMA(13)  Sign
gateio        BTC/USDT                 16  positive               10  positive
kucoin        BTC/USDT                 16  positive               10  positive
coinbase      BTC/USD                  16  positive               10  positive
hyperliquid   UBTC/USDC                16  positive               10  positive
kraken        XBT/USD                  16  positive               10  positive
htx           BTC/USDT                 16  positive               10  positive
binance       BTC/USDT                 16  positive               10  positive
bybit         BTC/USDT                 16  positive               10  positive
okx           BTC/USDT                 16  positive               10  positive
bitget        BTC/USDT                 16  positive               10  positive
```

Here the last two closes are 115 and 116. The final base volume is 16, so raw force is (116 − 115) × 16 = 16. The first 13 force values average 7. Updating the EMA with 14, 15 and 16 gives 8, 9 and 10.

## Reading a comparison

- **Calculation.** Raw force equals the change from the previous close multiplied by the current candle's base volume. Seed the EMA with the first 13 raw values, then add one seventh of the difference between the new raw value and the previous EMA. Each value has its own positive, negative or zero sign.
- **Timing.** The scanner takes the local clock once, discards the forming hour and respects explicit venue close flags. It indexes candles by start time regardless of response order. In particular, [Coinbase public candles](https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/get-public-product-candles) use a bounded range in Unix seconds and can arrive newest first.
- **Alignment.** Of the last three completed hours, choose the one with the most usable venues, preferring the latest in a tie. A late feed can move the entire comparison back by one or two hours. All successful rows use the same contiguous history of 14 to 100 candles, limited by the shortest usable series. Missing buckets, invalid closes and missing or negative volumes break a series. Zero volume is valid. Conflicting duplicates invalidate that feed.
- **Units.** The pair column shows the base and quote assets. Kraken uses XBT for BTC. The Hyperliquid SDK resolves the [spot pair](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint) from metadata. Magnitudes reflect local volume and quote currency. USD, USDT and USDC are not converted.
- **JSON.** `--json` returns the unrounded numbers, including `previousClose`, `close`, `volume`, `raw`, `ema13`, `rawSign` and `ema13Sign`. The table rounds to eight significant digits. `candleStart` is the UTC bucket start, `lagHours` counts hours behind the latest completed bucket and `candleCount` includes the initial close. If no venue qualifies, the start and lag are null, the count is zero and each result has an `error`.

## ESM library

After installing the tarball, save the following as `example.mjs` in the consuming project and run `node example.mjs`.

```js
import { compare, forceIndex } from "multi-exchange-force-index-cli";

const candles = Array.from({ length: 14 }, (_, i) => ({
  start: Date.UTC(2026, 0, 1, i),
  close: 100 + i,
  volume: i,
}));
console.log(forceIndex(candles));

const report = await compare({ asset: "BTC", venues: ["coinbase", "kraken"] });
console.log(report.candleStart, report.results);
```

`forceIndex` works offline with at least 14 consecutive, already closed hourly candles, oldest first. Supply numeric UTC start times in milliseconds, positive closes and nonnegative base volumes. Invalid series throw a RangeError. `compare()` uses the CLI defaults and returns the same structure as `--json`. The package also exports `venues` and TypeScript declarations.

## SDKs

This project uses the Siebly SDKs because their typed clients make it easy to check request parameters and response shapes. The SDKs handle signing for authenticated methods. This scanner uses only public methods and leaves broker and referral settings at their defaults.

| Venue | BTC spot pair | npm | GitHub |
| --- | --- | --- | --- |
| gateio | BTC/USDT | [gateio-api](https://www.npmjs.com/package/gateio-api) | [Source](https://github.com/sieblyio/gateio-api) |
| kucoin | BTC/USDT | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [Source](https://github.com/sieblyio/kucoin-api) |
| coinbase | BTC/USD | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [Source](https://github.com/sieblyio/coinbase-api) |
| hyperliquid | UBTC/USDC | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [Source](https://github.com/sieblyio/hyperliquid-api) |
| kraken | XBT/USD | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [Source](https://github.com/sieblyio/kraken-api) |
| htx | BTC/USDT | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [Source](https://github.com/sieblyio/htx-api) |
| binance | BTC/USDT | [binance](https://www.npmjs.com/package/binance) | [Source](https://github.com/sieblyio/binance) |
| bybit | BTC/USDT | [bybit-api](https://www.npmjs.com/package/bybit-api) | [Source](https://github.com/sieblyio/bybit-api) |
| okx | BTC/USDT | [okx-api](https://www.npmjs.com/package/okx-api) | [Source](https://github.com/sieblyio/okx-api) |
| bitget | BTC/USDT | [bitget-api](https://www.npmjs.com/package/bitget-api) | [Source](https://github.com/sieblyio/bitget-api) |

## Development checks

Run these from the repository root. Tests intercept HTTP below all ten real clients. Package verification requires npm and tar, scans every packed file for private paths and credential patterns, then installs the archive in a fresh directory and checks the CLI and ESM library.

```sh
npm run typecheck
npm run build
npm run lint
npm test
npm run verify:package
npm run test:live
```

The last command skips network access by default. To run the keyless public production check, use the following command only where production reads are allowed.

```sh
RUN_LIVE_TESTS=1 npm run test:live
```

The live check prints PASS or FAIL for every venue and exits nonzero on any failure. Network restrictions, regional availability and rate limits can affect results.

## License

MIT. See [LICENSE](LICENSE).
