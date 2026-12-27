import assert from "node:assert/strict";
import { after, afterEach, beforeEach, test } from "node:test";
import nock from "nock";
import { compare, venues } from "../dist/index.js";

import { boundary, coinbase, mockAll, mockBinance, mockCoinbase } from "./fixtures.mjs";

nock.disableNetConnect();
beforeEach((t) => {
  t.mock.timers.enable({ apis: ["Date"], now: boundary });
});
afterEach(() => {
  const pending = nock.pendingMocks();
  nock.cleanAll();
  assert.deepEqual(pending, []);
});
after(() => nock.enableNetConnect());

test("all real clients request hourly spot data and agree on the latest closed candle", async () => {
  mockAll();
  const report = await compare();
  assert.equal(report.candleStart, "2026-03-10T11:00:00.000Z");
  assert.equal(report.lagHours, 0);
  assert.equal(report.candleCount, 17);
  assert.deepEqual(
    report.results.map((r) => r.venue),
    venues,
  );
  assert.equal(report.results.length, 10);
  for (const result of report.results) {
    assert.equal(result.error, undefined, result.venue);
    assert.equal(result.previousClose, 115);
    assert.equal(result.close, 116);
    assert.equal(result.raw, 16);
    assert.equal(result.ema13, 10);
    assert.equal(result.rawSign, "positive");
    assert.equal(result.ema13Sign, "positive");
  }
});

test("a delayed Coinbase response rolls every venue back to the same bucket", async () => {
  mockCoinbase(coinbase.slice(2));
  mockBinance();
  const report = await compare({ venues: ["coinbase", "binance"] });
  assert.equal(report.candleStart, "2026-03-10T10:00:00.000Z");
  assert.equal(report.lagHours, 1);
  assert.deepEqual(
    report.results.map((r) => r.raw),
    [15, 15],
  );
});

test("missing volume is not zero, missing hours cannot be spanned", async () => {
  for (const volume of ["", null, undefined, -1]) {
    mockCoinbase(coinbase.map((r, i) => (i === 4 ? { ...r, volume } : r)));
    mockBinance();
    const report = await compare({ venues: ["coinbase", "binance"] });
    assert.match(report.results[0].error, /volume/);
    assert.equal(report.results[1].raw, 16);
  }
  mockCoinbase(
    coinbase.filter((_, i) => i !== 6),
    "ETH",
  );
  const report = await compare({ venues: ["coinbase"], asset: "ETH" });
  assert.match(report.results[0].error, /missing candle/);
  assert.equal(report.candleStart, null);
});

test("a gap before enough contiguous history shortens all windows equally", async () => {
  mockCoinbase(coinbase.filter((_, i) => i !== 15));
  mockBinance();
  const report = await compare({ venues: ["binance", "coinbase"] });
  assert.equal(report.candleCount, 14);
  assert.deepEqual(
    report.results.map((r) => r.ema13),
    [10, 10],
  );
});

test("HTTP errors stay local to the failing venue", async () => {
  nock("https://api.coinbase.com")
    .get(/candles/)
    .reply(503);
  mockBinance();
  const report = await compare({ venues: ["coinbase", "binance"] });
  assert.match(report.results[0].error, /failed/);
  assert.equal(report.results[1].raw, 16);
});

test("invalid inputs fail before requests", async () => {
  for (const options of [
    { venues: [] },
    { venues: ["coinbase", "coinbase"] },
    { venues: ["unknown"] },
    { asset: "USD" },
  ]) {
    await assert.rejects(compare(options));
  }
});

test("conflicting duplicate hours fail and identical duplicates are harmless", async () => {
  mockCoinbase([...coinbase, coinbase[1]]);
  assert.equal((await compare({ venues: ["coinbase"] })).results[0].raw, 16);
  mockCoinbase([...coinbase, { ...coinbase[1], close: "222" }]);
  assert.match((await compare({ venues: ["coinbase"] })).results[0].error, /malformed/);
});

test("explicitly unconfirmed candles and hours beyond the lag limit are excluded", async () => {
  nock("https://www.okx.com")
    .get("/api/v5/market/candles")
    .query(true)
    .reply(200, {
      code: "0",
      msg: "",
      data: coinbase.map((r, i) => [
        String(Number(r.start) * 1000),
        "99",
        "120",
        "90",
        r.close,
        r.volume,
        "99",
        "99",
        i <= 3 ? "0" : "1",
      ]),
    });
  const report = await compare({ venues: ["okx"] });
  assert.equal(report.candleStart, null);
  assert.match(report.results[0].error, /missing candle/);
});
