// Updates this checkout to the latest `dev` and (re)starts the desktop app in dev mode.
//
// Usage: pnpm fork:dev [--no-update] [--restart]
//   --no-update  run the checkout as it is, on its current branch
//   --restart    restart even if this commit is already running
//
// Unsaved patterns in the running dev app are lost: only test copies are opened there.
//
// Windows only. Touches only the dev run of this checkout: the installed app, other programs and
// terminals opened by hand stay as they are. The new run gets its own minimized console and
// outlives the shell that started it. Its output goes to target/fork-dev/dev.log.

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { ROOT, output, run } from "./lib.mjs";

const SCRIPT = path.join(ROOT, "scripts", "fork", "dev.mjs");
const APP_EXE = path.join(ROOT, "target", "debug", "embroiderly.exe");
const STATE_DIR = path.join(ROOT, "target", "fork-dev");
const LOG_FILE = path.join(STATE_DIR, "dev.log");
const LOCK_FILE = path.join(STATE_DIR, "lock");
const RUN_FILE = path.join(STATE_DIR, "run.json");

const DEV_PORT = 1420;
const CLOSE_TIMEOUT_MS = 15_000;
const START_TIMEOUT_MS = 20 * 60_000;

/** Stops the script with a message for the person or agent who started it. */
class Stop extends Error {}

/** Runs a PowerShell snippet and returns its JSON output as an array. */
function powershell(snippet) {
  const script = `$ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; ${snippet}`;
  const encoded = Buffer.from(script, "utf16le").toString("base64");
  const args = ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded];
  const result = spawnSync("powershell.exe", args, {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) throw new Error(`PowerShell failed: ${result.stderr || result.error}`);
  const text = result.stdout.trim();
  return text ? [JSON.parse(text)].flat() : [];
}

const normalize = (text) => (text ?? "").replaceAll("/", "\\").toLowerCase();

/** Every process, by its id. `started` tells a process from a later one with a reused id. */
function listProcesses() {
  const rows = powershell(
    "Get-CimInstance Win32_Process | ForEach-Object { [pscustomobject]@{ pid=$_.ProcessId; parent=$_.ParentProcessId; " +
      "exe=$_.ExecutablePath; command=$_.CommandLine; started=$(if ($_.CreationDate) { $_.CreationDate.Ticks.ToString() } else { '0' }) } } | " +
      "ConvertTo-Json -Compress",
  );
  return new Map(rows.map((row) => [row.pid, { ...row, started: BigInt(row.started) }]));
}

const isApp = (process_) => normalize(process_.exe) === normalize(APP_EXE);
const isRunner = (process_) =>
  normalize(process_.command).includes(normalize(SCRIPT)) && / --run\s*$/u.test(process_.command);
const isTauriDev = (process_) => /\btauri(?:\.js|\.cmd|\.exe)?["']?\s+dev\b/iu.test(process_.command ?? "");
/** The Tauri CLI of this checkout: it runs before the app exists, while Rust still compiles. */
const isOwnTauriDev = (process_) =>
  isTauriDev(process_) && normalize(process_.command).includes(`${normalize(ROOT)}\\node_modules\\`);

function parentOf(process_, processes) {
  const parent = processes.get(process_.parent);
  return parent && parent.started <= process_.started ? parent : null;
}

/** The dev run of this checkout: the app, if it is up, and every process that belongs to the run. */
function findDevRun() {
  const processes = listProcesses();
  const all = [...processes.values()];

  // Climb from what surely belongs to this checkout to the topmost `tauri dev`. A console that was opened
  // only for the run has the command in its own command line, a console opened by hand does not.
  const roots = new Map();
  for (const seed of all.filter((item) => isApp(item) || isRunner(item) || isOwnTauriDev(item))) {
    let top = seed;
    for (let item = seed; item; item = parentOf(item, processes)) {
      if (isTauriDev(item) || isRunner(item)) top = item;
    }
    roots.set(top.pid, top);
  }

  const members = new Map(roots);
  for (const item of members.values()) {
    // A Map visits the entries added while it is iterated, so this walks the whole tree.
    for (const child of all) if (parentOf(child, processes) === item) members.set(child.pid, child);
  }
  return { app: all.find((item) => isApp(item)) ?? null, members: [...members.values()] };
}

/** Members of a run that are still alive. */
function survivors(members) {
  const processes = listProcesses();
  return members.filter((item) => processes.get(item.pid)?.started === item.started);
}

async function closeDevRun({ app, members }) {
  if (members.length === 0) return;
  console.log(`\nClosing the previous dev run (${members.length} processes)`);

  if (app) {
    // The same as clicking the close button, so the app can save its state.
    // If it asks about unsaved patterns instead of closing, it is stopped below.
    powershell(`$p = Get-Process -Id ${app.pid} -ErrorAction SilentlyContinue; if ($p) { [void]$p.CloseMainWindow() }`);
    const deadline = Date.now() + CLOSE_TIMEOUT_MS;
    while (survivors([app]).length > 0 && Date.now() < deadline) await sleep(1000);
  }

  await sleep(2000);
  for (const item of survivors(members)) {
    spawnSync("taskkill", ["/PID", String(item.pid), "/F"], { stdio: "ignore", windowsHide: true });
  }
  await sleep(1000);
  const left = survivors(members);
  if (left.length > 0) throw new Stop(`Could not stop these processes: ${left.map((item) => item.pid).join(", ")}`);
}

/** Tracked changes other than the generated Wasm typings, which every build rewrites. */
function localChanges() {
  return output("git status --porcelain --untracked-files=no")
    .split("\n")
    .filter((line) => line && !line.includes("/pkg/"));
}

function checkCanUpdate() {
  const changes = localChanges();
  if (changes.length > 0) {
    throw new Stop(
      `This checkout has local changes, so it was not updated:\n${changes.join("\n")}\n` +
        "Commit or discard them, or run with --no-update.",
    );
  }
  run("git fetch origin dev");
  const ahead = output("git rev-list --count origin/dev..refs/heads/dev");
  if (ahead !== "0")
    throw new Stop(`The local dev has ${ahead} commits that are not in origin/dev. Nothing was updated.`);
}

function update() {
  const typings = output("git diff --name-only HEAD origin/dev")
    .split("\n")
    .filter((file) => file.includes("/pkg/"));
  // The generated typings would block the update; the build writes them again.
  if (typings.length > 0) run(`git checkout -- ${typings.map((file) => `"${file}"`).join(" ")}`);
  if (output("git branch --show-current") !== "dev") run("git switch dev");
  run("git merge --ff-only origin/dev");
}

function portOwner() {
  return powershell(
    `Get-NetTCPConnection -State Listen -LocalPort ${DEV_PORT} -ErrorAction SilentlyContinue | ` +
      "Select-Object -First 1 -ExpandProperty OwningProcess | ConvertTo-Json; exit 0",
  )[0];
}

function readRun() {
  try {
    return JSON.parse(fs.readFileSync(RUN_FILE, "utf8"));
  } catch {
    return null;
  }
}

/** Starts this script with --run outside of the current process tree and returns its process id. */
function startRunner() {
  const quote = (text) => `'${text.replaceAll("'", "''")}'`;
  const command = `"${process.execPath}" "${SCRIPT}" --run`;
  const [result] = powershell(
    "$startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]7 }; " +
      "$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments " +
      `@{ CommandLine = ${quote(command)}; CurrentDirectory = ${quote(ROOT)}; ProcessStartupInformation = $startup }; ` +
      "[pscustomobject]@{ code = $r.ReturnValue; pid = $r.ProcessId } | ConvertTo-Json -Compress",
  );
  if (result.code !== 0) throw new Error(`Could not start the dev run (code ${result.code})`);
  return result.pid;
}

function logTail(lines = 40) {
  try {
    return fs.readFileSync(LOG_FILE, "utf8").trimEnd().split("\n").slice(-lines).join("\n");
  } catch {
    return "(no log)";
  }
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

/** Waits for the window. The app shows it only after its page has loaded. */
async function waitForWindow(runner) {
  const deadline = Date.now() + START_TIMEOUT_MS;
  const query =
    `Get-Process -Name embroiderly -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq '${APP_EXE.replaceAll("'", "''")}' ` +
    "-and $_.MainWindowHandle -ne 0 } | Select-Object -First 1 @{n='pid';e={$_.Id}}, @{n='title';e={$_.MainWindowTitle}}, " +
    "@{n='responding';e={$_.Responding}} | ConvertTo-Json -Compress; exit 0";
  while (Date.now() < deadline) {
    if (!isAlive(runner))
      throw new Stop(`The dev run ended before its window opened. The end of ${LOG_FILE}:\n${logTail()}`);
    if (powershell(query)[0]) {
      // Look again after a moment: a window that crashes or hangs at once is not a success.
      await sleep(5000);
      const [window] = powershell(query);
      if (window?.responding) return window;
    }
    await sleep(2000);
  }
  throw new Stop(`No window after ${START_TIMEOUT_MS / 60_000} minutes. The end of ${LOG_FILE}:\n${logTail()}`);
}

/** Two sessions must not restart the same app at once. */
function takeLock() {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      fs.writeFileSync(LOCK_FILE, String(process.pid), { flag: "wx" });
      process.on("exit", () => fs.rmSync(LOCK_FILE, { force: true }));
      return;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const owner = Number(fs.readFileSync(LOCK_FILE, "utf8"));
      if (owner && isAlive(owner))
        throw new Stop(`Another fork:dev is already working (PID ${owner}). Wait for it to finish.`);
      fs.rmSync(LOCK_FILE, { force: true });
    }
  }
  throw new Stop("Another fork:dev has just started. Wait for it to finish.");
}

/** The process behind the console of the dev run: runs `tauri dev` and copies its output to the log. */
function runDev() {
  process.title = "Embroiderly dev";
  const log = fs.createWriteStream(LOG_FILE);
  const child = spawn("pnpm tauri dev", { cwd: ROOT, shell: true, stdio: ["ignore", "pipe", "pipe"] });
  for (const [stream, target] of [
    [child.stdout, process.stdout],
    [child.stderr, process.stderr],
  ]) {
    stream.on("data", (chunk) => {
      target.write(chunk);
      log.write(chunk);
    });
  }
  child.on("close", (code) => log.end(`\n[tauri dev ended with code ${code}]\n`, () => process.exit(code ?? 1)));
}

async function main(args) {
  if (process.platform !== "win32") throw new Stop("fork:dev works only on Windows.");
  const started = Date.now();
  takeLock();

  const shouldUpdate = !args.has("--no-update");
  if (shouldUpdate) checkCanUpdate();

  const current = findDevRun();
  const target = output(`git rev-parse ${shouldUpdate ? "origin/dev" : "HEAD"}`);
  const previous = readRun();
  const isCurrent =
    current.app && previous?.commit === target && current.members.some((item) => item.pid === previous.pid);
  if (shouldUpdate && isCurrent && !args.has("--restart")) {
    console.log(`\nAlready running ${target.slice(0, 7)} (PID ${current.app.pid}). Use --restart to restart it.`);
    return;
  }

  await closeDevRun(current);
  const owner = portOwner();
  if (owner) throw new Stop(`Port ${DEV_PORT} is taken by PID ${owner}, which is not a dev run of this checkout.`);

  if (shouldUpdate) update();
  run("pnpm install --frozen-lockfile");
  run("pnpm fork:wasm");

  console.log("\nStarting the app, a rebuild of the Rust code can take several minutes");
  fs.rmSync(LOG_FILE, { force: true });
  const runner = startRunner();
  const window = await waitForWindow(runner);
  fs.writeFileSync(RUN_FILE, JSON.stringify({ commit: target, pid: runner }, null, 2));

  const minutes = ((Date.now() - started) / 60_000).toFixed(1);
  console.log(`\nRunning ${output("git log -1 --oneline")}`);
  console.log(`Window "${window.title}", PID ${window.pid}; console PID ${runner} (${minutes} min)`);
  console.log(`Log: ${LOG_FILE}`);
}

const KNOWN = new Set(["--no-update", "--restart"]);
const args = new Set(process.argv.slice(2));
if (args.has("--run")) {
  runDev();
} else {
  try {
    const unknown = [...args].filter((arg) => !KNOWN.has(arg));
    if (unknown.length > 0) throw new Stop(`Unknown option: ${unknown.join(", ")}`);
    await main(args);
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    console.error(`\n${error.message}`);
    process.exitCode = 1;
  }
}
