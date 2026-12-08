/**
 * Start bundled PostgreSQL from runtime/postgres (port 54329). Used by portable .bat files.
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const pgBin = path.join(root, "runtime", "postgres", "pgsql", "bin");
const pgData = path.join(root, "data", "postgres");
const pgLog = path.join(root, "data", "postgres-server.log");
const port = "54329";
const user = "tracebar";

const initdb = path.join(pgBin, "initdb.exe");
const pgCtl = path.join(pgBin, "pg_ctl.exe");
const pgIsready = path.join(pgBin, "pg_isready.exe");

if (!fs.existsSync(initdb)) {
  console.error("Bundled PostgreSQL not found: runtime/postgres");
  process.exit(1);
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: "inherit", cwd: root, env: { ...process.env, PGPASSWORD: "" } });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

fs.mkdirSync(pgData, { recursive: true });
if (!fs.existsSync(path.join(pgData, "PG_VERSION"))) {
  console.log("First run: creating database cluster...");
  run(initdb, ["-D", pgData, "-U", user, "-A", "trust", "--encoding=UTF8", "--locale=C"]);
}

const status = spawnSync(pgCtl, ["-D", pgData, "status"], { stdio: "pipe" });
if (status.status !== 0) {
  console.log(`Starting bundled PostgreSQL on port ${port}...`);
  run(pgCtl, ["-D", pgData, "-l", pgLog, "-o", `-p ${port}`, "start"]);
} else {
  console.log("Bundled PostgreSQL already running.");
}

for (let i = 0; i < 30; i++) {
  const ready = spawnSync(pgIsready, ["-h", "127.0.0.1", "-p", port, "-U", user, "-q"], { stdio: "pipe" });
  if (ready.status === 0) {
    console.log("PostgreSQL ready.");
    process.exit(0);
  }
  spawnSync("powershell", ["-Command", "Start-Sleep -Seconds 1"], { stdio: "pipe" });
}

console.error("Bundled PostgreSQL did not become ready. See data/postgres-server.log");
process.exit(1);
