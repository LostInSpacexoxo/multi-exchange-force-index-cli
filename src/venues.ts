import { SpotClient as Htx } from "@siebly/htx-api";
import { RestClient as Hyperliquid } from "@siebly/hyperliquid-api";
import { SpotClient as Kraken } from "@siebly/kraken-api";
import { MainClient as Binance } from "binance";
import { RestClientV3 as Bitget } from "bitget-api";
import { RestClientV5 as Bybit } from "bybit-api";
import { CBAdvancedTradeClient as Coinbase } from "coinbase-api";
import { RestClient as Gate } from "gateio-api";
import { SpotClient as Kucoin } from "kucoin-api";
import { RestClient as Okx } from "okx-api";
import { type Candle, HOUR } from "./force.js";
import type { Asset, Venue } from "./index.js";

const network = { timeout: 15000 };

function numeric(value: unknown): number {
  if (typeof value === "number") return value;
  return typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
}

function candle(start: unknown, close: unknown, volume: unknown): Candle {
  return { start: numeric(start), close: numeric(close), volume: numeric(volume) };
}

// Binance, Bybit, OKX and Bitget share [ms, open, high, low, close, base volume].
function ohlcv(row: readonly unknown[]) {
  return candle(row[0], row[4], row[5]);
}

export async function fetchCandles(
  venue: Venue,
  asset: Asset,
  pair: string,
  boundary: number,
  count: number,
): Promise<Candle[]> {
  const startTime = boundary - count * HOUR;
  const endTime = boundary - 1;
  const start = startTime / 1000;
  const end = Math.floor(endTime / 1000);
  const limit = count + 2; // Allow a forming candle and a rollover during the request.
  const symbol = `${asset}USDT`;
  switch (venue) {
    case "gateio": {
      const rows = await new Gate({}, network).getSpotCandles({
        currency_pair: `${asset}_USDT`,
        interval: "1h",
        limit,
      });
      return rows
        .filter((r) => !["false", "0"].includes(String(r[7])))
        .map((r) => candle(numeric(r[0]) * 1000, r[2], r[6]));
    }
    case "kucoin": {
      const { data } = await new Kucoin({}, network).getKlines({
        symbol: `${asset}-USDT`,
        type: "1hour",
        startAt: start,
        endAt: end,
      });
      return data.map((r) => candle(numeric(r[0]) * 1000, r[2], r[5]));
    }
    case "coinbase": {
      const { candles } = await new Coinbase({}, network).getPublicProductCandles({
        product_id: `${asset}-USD`,
        granularity: "ONE_HOUR",
        start: String(start),
        end: String(end),
        limit,
      });
      return candles.map((r) => candle(numeric(r.start) * 1000, r.close, r.volume));
    }
    case "hyperliquid": {
      const rows = await new Hyperliquid({}, network).getCandles({
        coin: pair,
        interval: "1h",
        startTime,
        endTime,
      });
      return rows.map((r) => candle(r.t, r.c, r.v));
    }
    case "kraken": {
      const { result } = await new Kraken({}, network).getCandles({
        pair: pair.replace("/", ""),
        interval: 60,
        since: start,
      });
      // Kraken returns an internal pair name alongside a numeric "last" cursor.
      const rows = Object.values(result).find(Array.isArray);
      if (!rows) throw new Error("Missing OHLC rows");
      return rows.map((r) => candle(numeric(r[0]) * 1000, r[4], r[6]));
    }
    case "htx": {
      const { data } = await new Htx({}, network).getKlines({
        symbol: symbol.toLowerCase(),
        period: "60min",
        size: limit,
      });
      return data.map((r) => candle(numeric(r.id) * 1000, r.close, r.amount));
    }
    case "binance": {
      const rows = await new Binance({}, network).getKlines({ symbol, interval: "1h", limit });
      return rows.map(ohlcv);
    }
    case "bybit": {
      const response = await new Bybit({}, network).getKline({
        category: "spot",
        symbol,
        interval: "60",
        limit,
      });
      if (response.retCode !== 0) throw new Error("Kline request failed");
      return response.result.list.map(ohlcv);
    }
    case "okx": {
      const rows = await new Okx({}, network).getCandles({
        instId: `${asset}-USDT`,
        bar: "1H",
        limit: String(limit),
      });
      return rows.filter((r) => String(r[8]) === "1").map(ohlcv);
    }
    case "bitget": {
      const { data } = await new Bitget({}, network).getCandles({
        category: "SPOT",
        symbol,
        interval: "1H",
        limit: String(limit),
      });
      return data.map(ohlcv);
    }
  }
}
