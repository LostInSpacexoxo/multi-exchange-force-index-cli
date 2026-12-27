import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

function run(...args) {
  const result = spawnSync(
    process.execPath,
    ["--import", "./test/offline.mjs", "dist/cli.js", ...args],
    { encoding: "utf8" },
  );
  assert.ifError(result.error);
  return result;
}

test("CLI compares ten closed candles in the table", () => {
  const { status, stdout, stderr } = run();
  assert.equal(status, 0, stderr);
  assert.match(stdout, /2026-03-10T11:00:00.000Z/);
  assert.match(stdout, /coinbase\s+BTC\/USD\s+16\s+positive\s+10\s+positive/);
  assert.equal(stdout.trim().split("\n").length, 12);
});

test("CLI supports JSON and preserves requested order", () => {
  const { status, stdout } = run("--venues", "coinbase,gateio", "--json");
  assert.equal(status, 0);
  const report = JSON.parse(stdout);
  assert.deepEqual(
    report.results.map((r) => r.venue),
    ["coinbase", "gateio"],
  );
  assert.equal(report.results[0].volume, 16);
});

test("CLI reports unavailable venues and exits nonzero", () => {
  const { status, stdout } = run("--asset", "ETH", "--venues", "coinbase");
  assert.equal(status, 1);
  assert.match(stdout, /coinbase\s+ETH\/USD\s+ERROR/);
});

test("CLI help and argument validation", () => {
  assert.match(run("--help").stdout, /--venues/);
  assert.match(run("--asset", "LTC").stderr, /BTC or ETH/);
  assert.equal(run("--venues", "invalid").status, 1);
  assert.equal(run("--unknown").status, 1);
});

test("live runner is gated and reports all ten results under HTTP interception", () => {
  function intercepted(gate) {
    return spawnSync(process.execPath, ["--import", "./test/offline.mjs", "scripts/live.mjs"], {
      env: { ...process.env, RUN_LIVE_TESTS: gate },
      encoding: "utf8",
    });
  }
  assert.match(intercepted("0").stdout, /^SKIP/);
  const { status, stdout, stderr } = intercepted("1");
  assert.equal(status, 0, stderr);
  assert.equal(stdout.match(/^PASS /gm)?.length, 10);
  assert.match(stdout, /PASS coinbase BTC\/USD 2026-03-10T11:00:00.000Z/);
});
