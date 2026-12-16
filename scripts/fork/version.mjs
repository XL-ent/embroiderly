// Sets the app version everywhere it is written and updates what depends on it.
//
// Usage: pnpm fork:version <x.y.z> [--no-snapshot]
//   --no-snapshot  skip refreshing the PDF export snapshot (it embeds the version)
//
// Changes Cargo.toml, Cargo.lock, app/package.json, app/src-tauri/tauri.conf.json5,
// CHANGELOG.md and the PDF snapshot. It does not commit, tag or publish anything.

import fs from "node:fs";
import path from "node:path";

import { ROOT, currentVersion, run } from "./lib.mjs";

const args = process.argv.slice(2);
const version = args.find((arg) => !arg.startsWith("--"));
if (!version || !/^\d+\.\d+\.\d+(?:-[\w.]+)?$/u.test(version)) {
  console.error("Usage: pnpm fork:version <x.y.z> [--no-snapshot]");
  process.exit(1);
}

/** Replaces exactly one match of `pattern` in a file, keeping its line endings. */
function replaceOnce(file, pattern, replacement) {
  const absolute = path.join(ROOT, file);
  const content = fs.readFileSync(absolute, "utf8");
  const matches = content.match(new RegExp(pattern.source, `${pattern.flags}g`)) ?? [];
  if (matches.length !== 1) throw new Error(`${file}: expected one version line, found ${matches.length}`);
  fs.writeFileSync(absolute, content.replace(pattern, replacement));
  console.log(`${file}: ${version}`);
}

const previous = currentVersion(fs.readFileSync(path.join(ROOT, "Cargo.toml"), "utf8"));
if (previous === version) {
  console.error(`The version is already ${version}.`);
  process.exit(1);
}
console.log(`Version: ${previous} -> ${version}`);

replaceOnce("Cargo.toml", /(\[workspace\.package\][^[]*?^version = ")[^"]+(")/msu, `$1${version}$2`);
replaceOnce("app/package.json", /^(  "version": ")[^"]+(")/mu, `$1${version}$2`);
replaceOnce("app/src-tauri/tauri.conf.json5", /^(  version: ")[^"]+(")/mu, `$1${version}$2`);

// Only the workspace crates change in the lock file.
run("cargo update --workspace --offline");

run(`node scripts/fork/changelog.mjs --release-as ${version}`);

if (args.includes("--no-snapshot")) {
  console.log("\nSkipped the PDF snapshot. The pdf-export test fails until it is refreshed.");
} else {
  // The exported PDF names the app version, so the snapshot changes with it.
  run("cargo test --locked -p embroiderly_pdf_export exports_pattern", { env: { INSTA_UPDATE: "always" } });
}

console.log(`\nDone. Review \`git diff\`, then commit the bump to ${version} in a pull request into dev.`);
