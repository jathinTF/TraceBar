/**
 * Next.js standalone: copy static assets and server deps for portable mode.
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const standalone = path.join(root, ".next", "standalone");

if (!fs.existsSync(path.join(standalone, "server.js"))) {
  console.log("sync-standalone-assets: no standalone build, skipping.");
  process.exit(0);
}

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return false;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true, force: true });
  return true;
}

if (copyDir(path.join(root, ".next", "static"), path.join(standalone, ".next", "static"))) {
  console.log("sync-standalone-assets: copied .next/static");
}
if (copyDir(path.join(root, "public"), path.join(standalone, "public"))) {
  console.log("sync-standalone-assets: copied public/");
}

// Save Turbopack server modules for USB copy to another PC (no rebuild there)
const turbopackSrc = path.join(root, ".next", "node_modules");
const turbopackPortable = path.join(root, "portable", "turbopack-node_modules");
if (fs.existsSync(turbopackSrc)) {
  const names = fs.readdirSync(turbopackSrc);
  if (names.some((n) => n === "pg" || n.startsWith("pg-"))) {
    if (fs.existsSync(turbopackPortable)) {
      fs.rmSync(turbopackPortable, { recursive: true, force: true });
    }
    copyDir(turbopackSrc, turbopackPortable);
    console.log("sync-standalone-assets: saved portable/turbopack-node_modules for offline PCs");
  }
}

const ensure = path.join(__dirname, "ensure-standalone-server-deps.cjs");
spawnSync(process.execPath, [ensure], { stdio: "inherit", cwd: root });

console.log("sync-standalone-assets: done.");
