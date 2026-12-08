/**
 * Standalone Next.js does not load .env.local automatically.
 * Load project .env.local, then start .next/standalone/server.js.
 */
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const root = path.resolve(__dirname, "..");
const standaloneDir = path.join(root, ".next", "standalone");
const serverJs = path.join(standaloneDir, "server.js");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    console.warn(`Env file not found: ${filePath}`);
    return;
  }
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    process.env[key] = val;
  }
}

/** Bundled DB from Start-TraceBar.bat / portable package (port 54329, user tracebar). */
function applyBundledPostgresEnv() {
  process.env.USE_BUNDLED_POSTGRES = "1";
  process.env.POSTGRES_HOST = "127.0.0.1";
  process.env.POSTGRES_PORT = "54329";
  process.env.POSTGRES_USER = "tracebar";
  process.env.POSTGRES_PASSWORD = "";
  process.env.POSTGRES_DB = "tracebar_db";
}

if (!fs.existsSync(serverJs)) {
  console.error("Missing standalone build. Run: npm run build");
  process.exit(1);
}

const ensureDeps = path.join(__dirname, "ensure-standalone-server-deps.cjs");
const ensureRun = require("child_process").spawnSync(process.execPath, [ensureDeps], {
  stdio: "inherit",
  cwd: root,
});
if (ensureRun.status !== 0) {
  process.exit(ensureRun.status ?? 1);
}

loadEnvFile(path.join(root, ".env.local"));

const useBundled =
  process.env.USE_BUNDLED_POSTGRES === "1" ||
  process.env.USE_BUNDLED_POSTGRES === "true";
if (useBundled) {
  applyBundledPostgresEnv();
}

process.env.NODE_ENV = process.env.NODE_ENV || "production";
process.env.TRACEBAR_DATA_DIR = process.env.TRACEBAR_DATA_DIR || root;
if (!process.env.TRACEBAR_COOKIE_SECURE) process.env.TRACEBAR_COOKIE_SECURE = "0";
if (!process.env.HOSTNAME) process.env.HOSTNAME = "localhost";
if (!process.env.PORT) process.env.PORT = "3000";

const secret = process.env.SESSION_SECRET?.trim() ?? "";
if (secret.length < 16) {
  process.env.SESSION_SECRET = "tracebar-portable-session-secret";
}

const required = ["POSTGRES_HOST", "POSTGRES_USER", "POSTGRES_DB"];
const missing = required.filter((k) => !process.env[k]?.trim());
if (process.env.POSTGRES_PASSWORD === undefined) {
  process.env.POSTGRES_PASSWORD = "";
}
if (missing.length) {
  console.error(
    `Missing in .env.local: ${missing.join(", ")}. Copy .env.example to .env.local and set PostgreSQL.`,
  );
  process.exit(1);
}

console.log(
  `Database: ${process.env.POSTGRES_USER}@${process.env.POSTGRES_HOST}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB}`,
);

const nodePath = [
  path.join(standaloneDir, "node_modules"),
  path.join(standaloneDir, ".next", "node_modules"),
  path.join(root, "node_modules"),
]
  .filter((p) => fs.existsSync(p))
  .join(path.delimiter);

const childEnv = { ...process.env };
if (nodePath) {
  childEnv.NODE_PATH = childEnv.NODE_PATH ? `${nodePath}${path.delimiter}${childEnv.NODE_PATH}` : nodePath;
}

const child = spawn(process.execPath, [serverJs], {
  cwd: standaloneDir,
  env: childEnv,
  stdio: "inherit",
});

child.on("exit", (code) => process.exit(code ?? 0));
