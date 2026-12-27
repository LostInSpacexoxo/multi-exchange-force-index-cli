export { type Candle, forceIndex };

import { type Candle, forceIndex, HOUR, invalidCandle, PERIOD } from "./force.js";

export const venues = Object.freeze([
  "gateio",
  "kucoin",
  "coinbase",
  "hyperliquid",
  "kraken",
  "htx",
  "binance",
  "bybit",
  "okx",
  "bitget",
] as const);
export type Venue = (typeof venues)[number];
export type Asset = "BTC" | "ETH";
export interface Options {
  asset?: Asset;
  venues?: readonly Venue[];
}

function market(venue: Venue, asset: Asset) {
  switch (venue) {
    case "coinbase":
      return `${asset}/USD`;
    case "kraken":
      return asset === "BTC" ? "XBT/USD" : "ETH/USD";
    case "hyperliquid":
      return `U${asset}/USDC`;
    default:
      return `${asset}/USDT`;
  }
}

const history = 100;
const maxLag = 2;

interface Feed {
  venue: Venue;
  pair: string;
  hours: Map<number, Candle>;
  error?: string;
}

function indexHours(rows: Candle[], boundary: number) {
  const hours = new Map<number, Candle>();
  for (const row of rows) {
    if (row.start >= boundary || !Number.isSafeInteger(row.start) || row.start % HOUR !== 0)
      continue;
    const previous = hours.get(row.start);
    if (previous && (previous.close !== row.close || previous.volume !== row.volume)) {
      throw new Error("Conflicting candles");
    }
    hours.set(row.start, row);
  }
  return hours;
}

function windowAt(feed: Feed, start: number) {
  const candles: Candle[] = [];
  let error = feed.error;
  for (let t = start; !error && candles.length < history; t -= HOUR) {
    const row = feed.hours.get(t);
    const reason = row ? invalidCandle(row) : "missing candle";
    if (!row || reason) {
      error = `${reason} at ${new Date(t).toISOString()}`;
      break;
    }
    candles.push(row);
  }
  return { venue: feed.venue, pair: feed.pair, candles: candles.reverse(), error };
}

function aligned(feeds: Feed[], latest: number) {
  // Prefer full coverage, then recency. Never search back indefinitely.
  let best: ReturnType<typeof windowAt>[] = [];
  let coverage = -1;
  let start = latest;
  for (let lag = 0; lag <= maxLag; lag++) {
    const candidate = latest - lag * HOUR;
    const windows = feeds.map((feed) => windowAt(feed, candidate));
    const valid = windows.filter((w) => w.candles.length > PERIOD).length;
    if (valid > coverage) {
      best = windows;
      start = candidate;
      coverage = valid;
    }
    if (coverage === feeds.length) break;
  }
  const length = coverage
    ? Math.min(...best.map((w) => w.candles.length).filter((n) => n > PERIOD))
    : 0;
  const results = best.map(({ venue, pair, candles, error }) => {
    if (candles.length <= PERIOD) return { venue, pair, error: error ?? "insufficient history" };
    const series = candles.slice(-length);
    const last = series[length - 1];
    try {
      return {
        venue,
        pair,
        close: last.close,
        previousClose: series[length - 2].close,
        volume: last.volume,
        ...forceIndex(series),
      };
    } catch {
      return { venue, pair, error: "invalid force index" };
    }
  });
  return {
    candleStart: coverage ? new Date(start).toISOString() : null,
    lagHours: coverage ? (latest - start) / HOUR : null,
    candleCount: length,
    results,
  };
}

function requestError(error: unknown) {
  // Avoid printing raw SDK errors, which can include request options and headers.
  if (error && typeof error === "object") {
    const code = "status" in error ? error.status : "code" in error ? error.code : undefined;
    if (typeof code === "number" && code >= 400 && code <= 599)
      return `public candle request failed (HTTP ${code})`;
    if (code === "ECONNABORTED" || code === "ETIMEDOUT") return "public candle request timed out";
  }
  return "public candle request failed or malformed response";
}

/** Read the selected public spot markets using one snapshot of the local clock. */
export async function compare(options: Options = {}) {
  const { asset = "BTC", venues: selected = venues } = options;
  if (asset !== "BTC" && asset !== "ETH") throw new Error("Asset must be BTC or ETH");
  if (
    !selected.length ||
    selected.some((v) => !venues.includes(v)) ||
    new Set(selected).size !== selected.length
  )
    throw new Error(`Select distinct venues from ${venues.join(", ")}`);
  const boundary = Math.floor(Date.now() / HOUR) * HOUR;
  const { fetchCandles } = await import("./venues.js");
  const feeds = await Promise.all(
    selected.map(async (venue): Promise<Feed> => {
      const pair = market(venue, asset);
      try {
        const rows = await fetchCandles(venue, asset, pair, boundary, history + maxLag);
        return { venue, pair, hours: indexHours(rows, boundary) };
      } catch (error) {
        return {
          venue,
          pair,
          hours: new Map(),
          error: requestError(error),
        };
      }
    }),
  );
  return { asset, interval: "1h", ...aligned(feeds, boundary - HOUR) };
}
