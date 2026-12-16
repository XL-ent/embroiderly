// Rebuilds only the Wasm packages whose Rust sources changed since their last build.
//
// Usage: pnpm fork:wasm [--release] [--force]
//   --release  release build (the default is a dev build, as for `tauri dev`)
//   --force    rebuild every package
//
// A stamp in target/fork-wasm/ remembers a hash of each package's inputs and the build mode.

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { ROOT, run } from "./lib.mjs";

const PACKAGES = [
  { name: "@embroiderly/app", dir: "app/src-wasm" },
  { name: "@embroiderly/image-import", dir: "packages/image-import/src-wasm" },
  { name: "@embroiderly/pdf-export", dir: "packages/pdf-export/src-wasm" },
];

/** Inputs every package depends on: the shared crates and the workspace manifest. */
const SHARED_INPUTS = ["crates", "Cargo.toml", "Cargo.lock"];

const SKIPPED_DIRS = new Set(["pkg", "target", "node_modules", "testdata", ".git"]);

const STAMP_DIR = path.join(ROOT, "target", "fork-wasm");

/** Adds every file under `entry` to the hash, in a stable order. */
function hashEntry(hash, entry) {
  const absolute = path.join(ROOT, entry);
  let names;
  try {
    names = fs.readdirSync(absolute);
  } catch (error) {
    if (error.code === "ENOENT") return;
    if (error.code !== "ENOTDIR") throw error;
    hash.update(entry.replaceAll("\\", "/"));
    // Line endings depend on the checkout, not on the code.
    hash.update(fs.readFileSync(absolute).toString("latin1").replaceAll("\r\n", "\n"));
    return;
  }
  for (const name of names.toSorted()) {
    if (SKIPPED_DIRS.has(name)) continue;
    hashEntry(hash, path.join(entry, name));
  }
}

function inputsHash(pkg) {
  const hash = createHash("sha256");
  for (const entry of [pkg.dir, ...SHARED_INPUTS]) hashEntry(hash, entry);
  return hash.digest("hex");
}

function stampPath(pkg) {
  return path.join(STAMP_DIR, `${pkg.dir.replaceAll("/", "_")}.json`);
}

function readStamp(pkg) {
  try {
    return JSON.parse(fs.readFileSync(stampPath(pkg), "utf8"));
  } catch {
    return null;
  }
}

function hasBuiltWasm(pkg) {
  try {
    return fs.readdirSync(path.join(ROOT, pkg.dir, "pkg")).some((name) => name.endsWith(".wasm"));
  } catch {
    return false;
  }
}

const args = new Set(process.argv.slice(2));
const mode = args.has("--release") ? "release" : "dev";
const force = args.has("--force");

let rebuilt = 0;
for (const pkg of PACKAGES) {
  const hash = inputsHash(pkg);
  const stamp = readStamp(pkg);
  const upToDate = !force && hasBuiltWasm(pkg) && stamp?.hash === hash && stamp?.mode === mode;
  if (upToDate) {
    console.log(`${pkg.name}: up to date (${mode}), skipped`);
    continue;
  }

  run(`pnpm -F ${pkg.name} ${mode === "release" ? "wasm:build" : "wasm:build-dev"}`);
  fs.mkdirSync(STAMP_DIR, { recursive: true });
  fs.writeFileSync(stampPath(pkg), JSON.stringify({ hash, mode }, null, 2));
  rebuilt += 1;
}

console.log(`\nWasm: ${rebuilt} of ${PACKAGES.length} packages rebuilt (${mode}).`);
