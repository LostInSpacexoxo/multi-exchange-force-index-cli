import { compare, venues } from "../dist/index.js";

if (process.env.RUN_LIVE_TESTS !== "1") {
  console.log("SKIP live reads (requires RUN_LIVE_TESTS=1)");
} else {
  const report = await compare();
  for (const venue of venues) {
    const row = report.results.find((r) => r.venue === venue);
    if (
      !row ||
      row.error ||
      !report.candleStart ||
      !Number.isFinite(row.raw) ||
      !Number.isFinite(row.ema13)
    ) {
      console.log(`FAIL ${venue} ${row?.error ?? "invalid candle or indicator"}`);
      process.exitCode = 1;
    } else {
      console.log(
        `PASS ${venue} ${row.pair} ${report.candleStart} raw=${row.raw} (${row.rawSign}) ema13=${row.ema13} (${row.ema13Sign})`,
      );
    }
  }
}
