/**
 * Portable / standalone: ensure pg and related packages exist before starting the server.
 * Run from Start-TraceBar.bat and after npm run build.
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const standalone = path.join(root, ".next", "standalone");
const serverJs = path.join(standalone, "server.js");

const SERVER_PACKAGES = [
  "pg",
  "pg-connection-string",
  "pg-pool",
  "pg-protocol",
  "pg-types",
  "pg-int8",
  "pgpass",
  "postgres-array",
  "postgres-bytea",
  "postgres-date",
  "postgres-interval",
  "split2",
  "xtend",
  "bcryptjs",
  "nodemailer",
];

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return false;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true, force: true });
  return true;
}

function copyPackagesFrom(srcRoot, destRoot, label) {
  if (!fs.existsSync(srcRoot)) return 0;
  fs.mkdirSync(destRoot, { recursive: true });
  let n = 0;
  for (const pkg of SERVER_PACKAGES) {
    const src = path.join(srcRoot, pkg);
    const dest = path.join(destRoot, pkg);
    if (fs.existsSync(src) && copyDir(src, dest)) n += 1;
  }
  if (n > 0) console.log(`ensure-standalone-server-deps: ${label} (${n} packages)`);
  return n;
}

function copyTurbopackModules(srcRoot, destRoot, label) {
  if (!fs.existsSync(srcRoot)) return false;
  const entries = fs.readdirSync(srcRoot, { withFileTypes: true });
  const hasPg = entries.some(
    (e) => e.isDirectory() && (e.name === "pg" || e.name.startsWith("pg-")),
  );
  if (!hasPg) return false;
  copyDir(srcRoot, destRoot);
  console.log(`ensure-standalone-server-deps: ${label}`);
  return true;
}

if (!fs.existsSync(serverJs)) {
  console.log("ensure-standalone-server-deps: no standalone build, skipping.");
  process.exit(0);
}

const standaloneNm = path.join(standalone, "node_modules");
const standaloneTurbopackNm = path.join(standalone, ".next", "node_modules");

// 1) Shipped with portable package (works on target PC with no dev node_modules)
copyPackagesFrom(path.join(root, "portable", "server-deps"), standaloneNm, "portable/server-deps → standalone/node_modules");

// 2) Dev/build machine node_modules
copyPackagesFrom(path.join(root, "node_modules"), standaloneNm, "node_modules → standalone/node_modules");

// 3) Turbopack hashed packages (pg-xxxxxxxx)
copyTurbopackModules(
  path.join(root, "portable", "turbopack-node_modules"),
  standaloneTurbopackNm,
  "portable/turbopack-node_modules → standalone/.next/node_modules",
);
copyTurbopackModules(
  path.join(root, ".next", "node_modules"),
  standaloneTurbopackNm,
  ".next/node_modules → standalone/.next/node_modules",
);

const pgOk =
  fs.existsSync(path.join(standaloneNm, "pg")) ||
  (fs.existsSync(standaloneTurbopackNm) &&
    fs.readdirSync(standaloneTurbopackNm).some((n) => n === "pg" || n.startsWith("pg-")));

if (!pgOk) {
  console.error("");
  console.error("  ERROR: PostgreSQL driver (pg) is missing from the standalone bundle.");
  console.error("  On a PC with Node.js and internet, run:");
  console.error("    npm install");
  console.error("    npm run build");
  console.error("  Then copy the whole project again, or at least:");
  console.error("    .next\\standalone\\");
  console.error("    portable\\server-deps\\");
  console.error("    portable\\turbopack-node_modules\\  (if present)");
  console.error("");
  process.exit(1);
}

console.log("ensure-standalone-server-deps: pg is present.");
