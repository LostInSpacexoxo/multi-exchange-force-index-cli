import assert from "node:assert/strict";
import test from "node:test";
import { forceIndex } from "../dist/index.js";

const hour = 3600000;
const rising = Array.from({ length: 14 }, (_, i) => ({
  start: i * hour,
  close: 100 + i,
  volume: i,
}));

test("seed uses 13 changes with current base volumes", () => {
  assert.deepEqual(forceIndex(rising), {
    raw: 13,
    ema13: 7,
    rawSign: "positive",
    ema13Sign: "positive",
  });
});
test("EMA updates with alpha 1/7 and signs are independent", () => {
  const falling = [...rising, { start: 14 * hour, close: 106, volume: 2 }];
  assert.deepEqual(forceIndex(falling), {
    raw: -14,
    ema13: 4,
    rawSign: "negative",
    ema13Sign: "positive",
  });
  assert.equal(
    forceIndex([...falling, { start: 15 * hour, close: 100, volume: 10 }]).ema13Sign,
    "negative",
  );
});
test("zero volume and flat closes give zero force", () => {
  const flat = rising.map((c) => ({ ...c, close: 100 }));
  assert.deepEqual(forceIndex(flat), { raw: 0, ema13: 0, rawSign: "zero", ema13Sign: "zero" });
  assert.equal(forceIndex([...rising, { start: 14 * hour, close: 1, volume: 0 }]).raw, 0);
});
test("rejects short, gapped, invalid and unordered series", () => {
  assert.throws(() => forceIndex(rising.slice(1)), /14/);
  assert.throws(() => forceIndex(rising.toReversed()), /consecutive/);
  assert.throws(
    () => forceIndex([...rising, { start: 15 * hour, close: 100, volume: 5 }]),
    /consecutive/,
  );
  for (const volume of [undefined, null, NaN, -1, Infinity, ""]) {
    assert.throws(
      () => forceIndex([...rising, { start: 14 * hour, close: 100, volume }]),
      /volume/,
    );
  }
  assert.throws(
    () => forceIndex([...rising, { start: 14 * hour, close: Infinity, volume: 1 }]),
    /close/,
  );
});
