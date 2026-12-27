// Builds the Windows installer (.exe) of the fork from the latest `dev`.
//
// Usage: pnpm fork:exe [--no-update] [--plain-template]
//   --no-update       build the checkout as it is, without moving to origin/dev
//   --plain-template  build without the SoftGrid template for the PDF export, if there is none
//
// Meant for the separate release worktree (C:\Claude\embroiderly-release), so that a running
// `tauri dev` in the main checkout is not disturbed. Needs Typst for the help PDFs.
// Makes no commits, tags or GitHub releases.

import fs from "node:fs";
import path from "node:path";

import { ROOT, currentVersion, output, run } from "./lib.mjs";

const HELP_DIR = "app/src-tauri/help";
const DOCS_DIST = "docs/.vitepress/dist";
const HELP_FILES = ["embroiderly.en.pdf", "embroiderly.uk.pdf"];

/** Not in the repository, because it is public (see app/src/pdf-export/lib/default-template/). */
const PDF_TEMPLATE = "app/private/default-template.sgtpl";

const args = new Set(process.argv.slice(2));

/** Tracked changes other than the generated Wasm typings, which every build rewrites. */
function localChanges() {
  return output("git status --porcelain --untracked-files=no")
    .split("\n")
    .filter((line) => line && !line.includes("/pkg/"));
}

if (!args.has("--no-update")) {
  const changes = localChanges();
  if (changes.length > 0) {
    console.error("This checkout has local changes, so it was not moved to origin/dev:");
    console.error(changes.join("\n"));
    console.error("Commit or discard them, or run with --no-update.");
    process.exit(1);
  }
  run("git fetch origin dev");
  // The generated typings would block the switch; the build writes them again.
  run("git checkout -- app/src-wasm/pkg packages/image-import/src-wasm/pkg packages/pdf-export/src-wasm/pkg");
  run("git switch --detach origin/dev");
  run("pnpm install --frozen-lockfile");
}

// The template is kept in the main checkout; a release worktree gets a fresh copy of it.
const mainCheckout = /^worktree (.+)$/mu.exec(output("git worktree list --porcelain"))?.[1] ?? ROOT;
const templateSource = path.join(mainCheckout, PDF_TEMPLATE);
const templateTarget = path.join(ROOT, PDF_TEMPLATE);
if (path.resolve(templateSource) !== path.resolve(templateTarget) && fs.existsSync(templateSource)) {
  fs.mkdirSync(path.dirname(templateTarget), { recursive: true });
  fs.copyFileSync(templateSource, templateTarget);
}
if (!fs.existsSync(templateTarget)) {
  if (!args.has("--plain-template")) {
    console.error(`No SoftGrid template for the PDF export: ${templateSource}`);
    console.error("Put it there, or run with --plain-template to build with the plain template of the app.");
    process.exit(1);
  }
  console.warn("Building with the plain PDF template.");
}

const version = currentVersion(fs.readFileSync(path.join(ROOT, "Cargo.toml"), "utf8"));
const commit = output("git rev-parse --short HEAD");
console.log(`\nBuilding Embroiderly ${version} (${commit})`);

const started = Date.now();
try {
  // The docs build writes the help PDFs, then may fail on the PWA step; only the PDFs matter here.
  run("pnpm docs:build", { allowFailure: true });
  for (const file of HELP_FILES) {
    const source = path.join(ROOT, DOCS_DIST, file);
    const builtAt = fs.statSync(source, { throwIfNoEntry: false })?.mtimeMs ?? 0;
    if (builtAt < started) {
      throw new Error(`The docs build did not produce ${DOCS_DIST}/${file} (is Typst installed?)`);
    }
    fs.copyFileSync(source, path.join(ROOT, HELP_DIR, file));
  }

  const config = {
    build: {
      // Rebuild only the Wasm packages that changed; tauri runs this with its target env vars set.
      beforeBuildCommand: "pnpm -w fork:wasm --release && pnpm -F @embroiderly/app build",
      // The help PDFs are already in place.
      beforeBundleCommand: "",
    },
    // The fork has no updater signing key and does not use the updater.
    bundle: { createUpdaterArtifacts: false },
  };
  const configPath = path.join(ROOT, "target", "fork-tauri-build.json");
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2));

  run(`pnpm tauri build --bundles nsis --config "${configPath}"`);
} finally {
  // The help PDFs are tracked as empty placeholders.
  run(`git checkout -- ${HELP_DIR}`, { allowFailure: true });
}

const installer = path.join(ROOT, "target", "release", "bundle", "nsis", `Embroiderly_${version}_x64-setup.exe`);
const minutes = ((Date.now() - started) / 60_000).toFixed(1);
console.log(`\nInstaller (${minutes} min): ${installer}`);
