import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const { name, version, dependencies } = JSON.parse(readFileSync("package.json", "utf8"));
const allowed = [
  "package.json",
  "LICENSE",
  "README.md",
  ...["cli", "index", "force", "venues"].flatMap((module) => [
    `dist/${module}.js`,
    `dist/${module}.d.ts`,
  ]),
];
const patterns = [
  /\/(?:home|Users|workspaces?|root|tmp|private\/var|mnt|var\/folders)\//i,
  /[A-Z]:[\\/]+Users[\\/]/i,
  /-----BEGIN [\w ]*PRIVATE KEY-----/,
  /\b(?:gh[pousr]_|github_pat_|npm_|sk-live-|sk-proj-|AKIA|ASIA)[\w-]{16,}/,
  /(?:api[_-]?key|secret|password|token|_authToken)["']?\s*[:=]\s*["']?[^\s"',}]{6,}/i,
  /https?:\/\/[^\s/]+:[^\s/]+@/i,
];

mkdirSync(".local", { recursive: true });
const temp = mkdtempSync(resolve(".local", "verify-"));
function run(command, args, cwd = temp) {
  return execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, TMPDIR: temp },
  });
}

try {
  const [pack] = JSON.parse(
    run("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", temp], process.cwd()),
  );
  const archive = join(temp, pack.filename);
  assert.deepEqual(
    pack.files.map((f) => f.path).sort(),
    allowed.sort(),
    "Unexpected package contents",
  );
  for (const file of allowed) {
    const content = run("tar", ["-xOzf", archive, `package/${file}`]);
    if (content.includes(process.cwd()) || patterns.some((pattern) => pattern.test(content)))
      throw new Error(`Potential credential or private path in ${file}`);
  }
  console.log(`PASS ${pack.filename} (${allowed.length} files scanned)`);
  writeFileSync(join(temp, "package.json"), JSON.stringify({ private: true, type: "module" }));
  run("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--omit=dev", archive]);
  // Check dependency placement so the parent checkout cannot mask missing SDKs.
  for (const [sdk, expected] of Object.entries(dependencies)) {
    const installed = JSON.parse(
      readFileSync(join(temp, "node_modules", sdk, "package.json"), "utf8"),
    );
    assert.equal(installed.version, expected);
  }
  const bin = join(temp, "node_modules", ".bin", name);
  assert.equal(run(bin, ["--version"]).trim(), version);
  assert.match(run(bin, ["--help"]), /--venues/);
  const output = run(process.execPath, [
    "--import",
    resolve("test/offline.mjs"),
    "--input-type=module",
    "--eval",
    `
    import {compare,forceIndex} from "${name}";
    if(typeof forceIndex !== "function") throw new Error("Missing library export");
    console.log(JSON.stringify(await compare()));
  `,
  ]);
  const report = JSON.parse(output);
  assert.equal(report.results.length, 10);
  for (const result of report.results) {
    assert.equal(result.raw, 16, result.venue);
    assert.equal(result.ema13, 10, result.venue);
  }
  console.log("PASS isolated install, CLI and ESM comparison across ten mocked markets");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
