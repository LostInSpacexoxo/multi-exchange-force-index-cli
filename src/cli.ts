#!/usr/bin/env node
import { parseArgs } from "node:util";
import { type Asset, compare, type Venue, venues } from "./index.js";

const help = `Usage: multi-exchange-force-index-cli [--asset BTC|ETH] [--venues LIST] [--json]

Compare raw force and EMA(13) on one closed UTC hour of public spot data.

  --asset     BTC (default) or ETH
  --venues    Comma-separated list (default all)
              ${venues.join(", ")}
  --json      Print the full comparison as JSON
  --help      Show this help
  --version   Show the package version`;

function table(report: Awaited<ReturnType<typeof compare>>) {
  const title = report.candleStart
    ? `${report.asset} 1h | start ${report.candleStart} | lag ${report.lagHours}h | ${report.candleCount} candles`
    : `${report.asset} 1h | No comparable closed candles`;
  const lines = [title];
  const format = (value: number) => Number(value.toPrecision(8)).toString().padStart(15);
  lines.push(
    [
      "Venue".padEnd(12),
      "Pair".padEnd(10),
      "Raw".padStart(15),
      "Sign".padEnd(8),
      "EMA(13)".padStart(15),
      "Sign",
    ].join("  "),
  );
  for (const row of report.results) {
    const prefix = [row.venue.padEnd(12), row.pair.padEnd(10)];
    if (row.error !== undefined) {
      lines.push([...prefix, "ERROR", row.error].join("  "));
    } else {
      lines.push(
        [...prefix, format(row.raw), row.rawSign.padEnd(8), format(row.ema13), row.ema13Sign].join(
          "  ",
        ),
      );
    }
  }
  return lines.join("\n");
}

async function main() {
  const { values } = parseArgs({
    options: {
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
      asset: { type: "string" },
      venues: { type: "string" },
      json: { type: "boolean" },
    },
  });
  if (values.help) return console.log(help);
  if (values.version) return console.log("0.1.0");
  // compare validates both options before loading any SDK.
  const report = await compare({
    asset: values.asset?.toUpperCase() as Asset | undefined,
    venues: values.venues
      ?.toLowerCase()
      .split(",")
      .map((v) => v.trim()) as Venue[] | undefined,
  });
  console.log(values.json ? JSON.stringify(report) : table(report));
  if (report.results.some((r) => r.error)) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
