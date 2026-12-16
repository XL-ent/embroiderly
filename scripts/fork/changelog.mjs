// Writes CHANGELOG.md from the pull requests merged into `dev` of the fork.
//
// Usage: pnpm fork:changelog [--release-as <version>]
//   --release-as  name the pull requests merged after the last version bump as this version
//                 (fork:version passes it); without it they go under "Unreleased".
//
// A pull request belongs to the first version bump of Cargo.toml at or after its merge commit
// on the first-parent history of the current branch. Needs the GitHub CLI (`gh`).

import fs from "node:fs";
import path from "node:path";

import { FORK_REPO, ROOT, findVersion, output } from "./lib.mjs";

const SECTIONS = [
  { title: "Нове", types: ["feat"] },
  { title: "Виправлення", types: ["fix"] },
  { title: "Інше", types: [] },
];

function parseArgs(argv) {
  const index = argv.indexOf("--release-as");
  return { releaseAs: index === -1 ? null : argv[index + 1] };
}

/** Version bumps on the first-parent history: `[{ index, version, date }]`, oldest first. */
function versionBumps(firstParentIndex) {
  const commits = output("git log --first-parent --reverse --format=%H%x09%cs -- Cargo.toml")
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t"));

  const bumps = [];
  let previous = null;
  for (const [sha, date] of commits) {
    const version = findVersion(output(`git show ${sha}:Cargo.toml`));
    if (version && version !== previous && firstParentIndex.has(sha)) {
      bumps.push({ index: firstParentIndex.get(sha), version, date });
    }
    previous = version;
  }
  return bumps;
}

const [FEATURES, FIXES, OTHER] = SECTIONS;

/** Conventional commit type first; plain titles: "Fix …" is a fix, maintenance is other, the rest is new. */
function sectionOf(title) {
  const type = /^(\w+)(?:\([^)]*\))?!?:/u.exec(title)?.[1];
  if (type) return SECTIONS.find((section) => section.types.includes(type)) ?? OTHER;
  if (/^(fix|виправ)/iu.test(title)) return FIXES;
  if (/^(docs|build|ci|chore|dev|refactor|test|style)\b/iu.test(title)) return OTHER;
  return FEATURES;
}

function renderRelease(key, heading, prs) {
  const lines = [`## ${heading}`, ""];
  for (const section of SECTIONS) {
    const items = prs.filter((pr) => sectionOf(pr.title) === section);
    if (items.length === 0) continue;
    // The version in the subheading keeps headings unique (markdownlint MD024).
    lines.push(`### ${section.title} (${key})`, "");
    for (const pr of items) lines.push(`- ${pr.title} ([#${pr.number}](${pr.url}))`);
    lines.push("");
  }
  return lines;
}

const { releaseAs } = parseArgs(process.argv.slice(2));

const firstParent = output("git rev-list --first-parent --reverse HEAD").split("\n");
const firstParentIndex = new Map(firstParent.map((sha, index) => [sha, index]));
const bumps = versionBumps(firstParentIndex);

const prs = JSON.parse(
  output(`gh pr list -R ${FORK_REPO} --state merged --base dev --limit 1000 --json number,title,url,mergeCommit`),
);

const releases = new Map();
let skipped = 0;
for (const pr of prs) {
  const index = firstParentIndex.get(pr.mergeCommit?.oid);
  if (index === undefined) {
    // Merged into dev but not on this branch (yet).
    skipped += 1;
    continue;
  }
  const bump = bumps.find((candidate) => candidate.index >= index);
  const key = bump ? bump.version : (releaseAs ?? "Unreleased");
  if (!releases.has(key)) releases.set(key, { date: bump?.date ?? null, prs: [] });
  releases.get(key).prs.push(pr);
}

const today = new Date().toISOString().slice(0, 10);
// Newest first; the release without a bump yet has no date and goes on top.
const ordered = [...releases.entries()].toSorted(([, a], [, b]) => (b.date ?? "9999").localeCompare(a.date ?? "9999"));

const lines = [
  "# Changelog",
  "",
  `Changes in the fork ${FORK_REPO}, made from the pull requests merged into \`dev\`.`,
  "Do not edit by hand: run `pnpm fork:changelog`.",
  "",
];
for (const [key, release] of ordered) {
  const heading = key === "Unreleased" ? key : `${key} (${release.date ?? today})`;
  release.prs.sort((a, b) => a.number - b.number);
  lines.push(...renderRelease(key, heading, release.prs));
}

fs.writeFileSync(path.join(ROOT, "CHANGELOG.md"), `${lines.join("\n").trimEnd()}\n`);
console.log(`CHANGELOG.md: ${prs.length - skipped} pull requests in ${ordered.length} versions.`);
if (skipped > 0) console.log(`${skipped} merged pull requests are not on this branch yet and were left out.`);
