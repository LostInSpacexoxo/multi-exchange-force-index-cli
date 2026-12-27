import nock from "nock";

const hour = 3600000;
export const boundary = Date.parse("2026-03-10T12:00:00Z");
const end = boundary / 1000 - 1;
const start = boundary / 1000 - 102 * 3600;
const rows = Array.from({ length: 18 }, (_, i) => {
  const t = boundary + (i - 17) * hour;
  return { t, s: String(t / 1000), ms: String(t), c: String(100 + i), v: String(i) };
});
const reversed = rows.toReversed();
const standard = rows.map(({ ms, c, v }) => [ms, "99", "120", "90", c, v, "9999"]);
export const coinbase = reversed.map(({ s, c, v }) => ({ start: s, close: c, volume: v }));

export function mockCoinbase(candles, asset = "BTC") {
  return nock("https://api.coinbase.com")
    .get(`/api/v3/brokerage/market/products/${asset}-USD/candles`)
    .query({ start, end, limit: 104, granularity: "ONE_HOUR" })
    .reply(200, { candles });
}

export function mockBinance(data = standard) {
  return nock("https://api.binance.com")
    .get("/api/v3/klines")
    .query({ interval: "1h", symbol: "BTCUSDT", limit: 104 })
    .reply(200, data);
}

export function mockAll() {
  nock("https://api.gateio.ws")
    .get("/api/v4/spot/candlesticks")
    .query({ currency_pair: "BTC_USDT", interval: "1h", limit: 104 })
    .reply(
      200,
      rows.map(({ s, c, v }) => [s, "9999", c, "120", "90", "99", v, "true"]),
    );
  nock("https://api.kucoin.com")
    .get("/api/v1/market/candles")
    .query({ symbol: "BTC-USDT", type: "1hour", startAt: start, endAt: end })
    .reply(200, {
      code: "200000",
      data: reversed.map(({ s, c, v }) => [s, "99", c, "120", "90", v, "9999"]),
    });
  mockCoinbase(coinbase);
  const hyper = nock("https://api.hyperliquid.xyz");
  hyper.post("/info", { type: "allPerpMetas" }).reply(200, [{ universe: [] }]);
  hyper.post("/info", { type: "perpDexs" }).reply(200, [null]);
  hyper.post("/info", { type: "spotMeta" }).reply(200, {
    tokens: [
      { name: "USDC", index: 0 },
      { name: "UBTC", index: 7 },
    ],
    universe: [{ name: "@9", index: 9, tokens: [7, 0] }],
  });
  hyper
    .post("/info", {
      type: "candleSnapshot",
      req: { coin: "@9", interval: "1h", startTime: start * 1000, endTime: boundary - 1 },
    })
    .reply(200, rows);
  nock("https://api.kraken.com")
    .get("/0/public/OHLC")
    .query({ pair: "XBTUSD", interval: 60, since: start })
    .reply(200, {
      error: [],
      result: {
        last: end,
        XXBTZUSD: rows.map(({ s, c, v }) => [Number(s), "99", "120", "90", c, "101", v, 7]),
      },
    });
  nock("https://api-aws.huobi.pro")
    .get("/market/history/kline")
    .query({ symbol: "btcusdt", period: "60min", size: 104 })
    .reply(200, {
      status: "ok",
      data: reversed.map(({ s, c, v }) => ({
        id: Number(s),
        close: Number(c),
        vol: 9999,
        amount: Number(v),
      })),
    });
  mockBinance();
  nock("https://api.bybit.com")
    .get("/v5/market/kline")
    .query({ category: "spot", symbol: "BTCUSDT", interval: 60, limit: 104 })
    .reply(200, { retCode: 0, retMsg: "OK", result: { list: standard.toReversed() } });
  nock("https://www.okx.com")
    .get("/api/v5/market/candles")
    .query({ instId: "BTC-USDT", bar: "1H", limit: 104 })
    .reply(200, {
      code: "0",
      msg: "",
      data: standard.toReversed().map((row) => [...row, "9999", "1"]),
    });
  nock("https://api.bitget.com")
    .get("/api/v3/market/candles")
    .query({ category: "SPOT", symbol: "BTCUSDT", interval: "1H", limit: 104 })
    .reply(200, { code: "00000", msg: "success", data: standard });
}
