// Shared helpers for the fork's build scripts (see scripts/fork/README.md).

import { spawnSync } from "node:child_process";
import path from "node:path";

/** The root of the checkout the script was started from. */
export const ROOT = path.resolve(import.meta.dirname, "../..");

/** The fork on GitHub. Pull requests and the changelog come from here. */
export const FORK_REPO = "XL-ent/embroiderly";

/**
 * Runs a command in the repository root and stops the script if it fails.
 * @param {string} command
 * @param {{ env?: Record<string, string>, allowFailure?: boolean, capture?: boolean }} [options]
 * @returns {{ status: number | null, stdout: string }}
 */
export function run(command, options = {}) {
  const { env = {}, allowFailure = false, capture = false } = options;
  if (!capture) console.log(`\n> ${command}`);
  const result = spawnSync(command, {
    cwd: ROOT,
    shell: true,
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    env: { ...process.env, ...env },
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0 && !allowFailure) {
    console.error(`\nCommand failed (exit code ${result.status}): ${command}`);
    process.exit(result.status ?? 1);
  }
  return { status: result.status, stdout: result.stdout ?? "" };
}

/**
 * Runs a command and returns its standard output without the trailing newline.
 * @param {string} command
 */
export function output(command) {
  return run(command, { capture: true }).stdout.trimEnd();
}

/** Reads the workspace version from the text of Cargo.toml, or null if it has none. */
export function findVersion(cargoToml) {
  return /^\[workspace\.package\][^[]*?^version = "([^"]+)"/msu.exec(cargoToml)?.[1] ?? null;
}

/** Reads the workspace version from the text of Cargo.toml. */
export function currentVersion(cargoToml) {
  const version = findVersion(cargoToml);
  if (!version) throw new Error("Could not find the workspace version in Cargo.toml");
  return version;
}
