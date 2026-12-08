# Builds a self-contained TraceBar folder for Windows (Node + PostgreSQL + app).
# Run once on a machine with internet. Then copy the whole project folder to another PC
# and double-click Start-TraceBar.bat (no Node/Postgres install required there).

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $Root

$NodeVersion = "22.15.0"
$PgVersion = "16.4-1"
$RuntimeDir = Join-Path $Root "runtime"
$NodeDir = Join-Path $RuntimeDir "node"
$PgDir = Join-Path $RuntimeDir "postgres"
$DataDir = Join-Path $Root "data"

function Ensure-Dir($path) {
  if (-not (Test-Path $path)) { New-Item -ItemType Directory -Path $path -Force | Out-Null }
}

function Expand-Zip($zipPath, $destDir) {
  Ensure-Dir $destDir
  Expand-Archive -Path $zipPath -DestinationPath $destDir -Force
}

Write-Host "`n=== TraceBar portable package builder ===`n" -ForegroundColor Cyan
Write-Host "Project: $Root`n"

Ensure-Dir $RuntimeDir
Ensure-Dir $DataDir

# --- Node.js (portable zip) ---
if (-not (Test-Path (Join-Path $NodeDir "node.exe"))) {
  $nodeZip = Join-Path $env:TEMP "node-v$NodeVersion-win-x64.zip"
  $nodeUrl = "https://nodejs.org/dist/v$NodeVersion/node-v$NodeVersion-win-x64.zip"
  Write-Host "Downloading Node.js $NodeVersion ..."
  Invoke-WebRequest -Uri $nodeUrl -OutFile $nodeZip -UseBasicParsing
  $nodeExtract = Join-Path $env:TEMP "node-extract"
  if (Test-Path $nodeExtract) { Remove-Item $nodeExtract -Recurse -Force }
  Expand-Zip $nodeZip $nodeExtract
  $inner = Get-ChildItem $nodeExtract -Directory | Select-Object -First 1
  if (Test-Path $NodeDir) { Remove-Item $NodeDir -Recurse -Force }
  Move-Item $inner.FullName $NodeDir
  Remove-Item $nodeZip -Force -ErrorAction SilentlyContinue
  Write-Host "Node.js installed to runtime\node"
} else {
  Write-Host "Node.js already present in runtime\node"
}

$nodeExe = Join-Path $NodeDir "node.exe"
$npmCmd = Join-Path $NodeDir "npm.cmd"
$env:Path = "$NodeDir;$env:Path"

# --- PostgreSQL binaries (EDB zip, no installer) ---
$pgBin = Join-Path $PgDir "pgsql\bin\initdb.exe"
if (-not (Test-Path $pgBin)) {
  $pgZip = Join-Path $env:TEMP "postgresql-$PgVersion-windows-x64-binaries.zip"
  $pgUrl = "https://get.enterprisedb.com/postgresql/postgresql-$PgVersion-windows-x64-binaries.zip"
  Write-Host "Downloading PostgreSQL $PgVersion (this may take a few minutes) ..."
  Invoke-WebRequest -Uri $pgUrl -OutFile $pgZip -UseBasicParsing
  if (Test-Path $PgDir) { Remove-Item $PgDir -Recurse -Force }
  Ensure-Dir $PgDir
  Expand-Zip $pgZip $PgDir
  Remove-Item $pgZip -Force -ErrorAction SilentlyContinue
  Write-Host "PostgreSQL installed to runtime\postgres"
} else {
  Write-Host "PostgreSQL already present in runtime\postgres"
}

# --- App dependencies and production build ---
Write-Host "`nInstalling npm dependencies ..."
& $npmCmd ci
if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }

Write-Host "Building Next.js (standalone output) ..."
& $npmCmd run build
if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }

$standalone = Join-Path $Root ".next\standalone"
$staticSrc = Join-Path $Root ".next\static"
$staticDst = Join-Path $standalone ".next\static"
$publicSrc = Join-Path $Root "public"
$publicDst = Join-Path $standalone "public"

if (Test-Path $standalone) {
  Write-Host "Copying static assets into standalone bundle ..."
  if (Test-Path $staticSrc) {
    if (Test-Path $staticDst) { Remove-Item $staticDst -Recurse -Force }
    Copy-Item $staticSrc $staticDst -Recurse -Force
  }
  if (Test-Path $publicSrc) {
    if (Test-Path $publicDst) { Remove-Item $publicDst -Recurse -Force }
    Copy-Item $publicSrc $publicDst -Recurse -Force
  }
}

# Ship pg + API deps for target PCs (no dev node_modules there)
$serverPkgs = @(
  "pg", "pg-connection-string", "pg-pool", "pg-protocol", "pg-types", "pg-int8",
  "pgpass", "postgres-array", "postgres-bytea", "postgres-date", "postgres-interval",
  "split2", "xtend", "bcryptjs", "nodemailer"
)
$serverDepsDest = Join-Path $Root "portable\server-deps"
if (Test-Path $serverDepsDest) { Remove-Item $serverDepsDest -Recurse -Force }
New-Item -ItemType Directory -Path $serverDepsDest -Force | Out-Null
Write-Host "Copying server dependencies to portable\server-deps ..."
foreach ($pkg in $serverPkgs) {
  $src = Join-Path $Root "node_modules\$pkg"
  if (Test-Path $src) {
    Copy-Item $src (Join-Path $serverDepsDest $pkg) -Recurse -Force
  }
}

& $nodeExe (Join-Path $Root "scripts\ensure-standalone-server-deps.cjs")
if ($LASTEXITCODE -ne 0) { throw "ensure-standalone-server-deps failed" }

# Portable env template for target machines
$envDefaults = Join-Path $Root "portable\env.defaults"
if (-not (Test-Path $envDefaults)) {
  throw "Missing portable\env.defaults"
}

Write-Host "`n=== Done ===" -ForegroundColor Green
Write-Host @"

Portable package is ready.

To run on THIS or ANOTHER Windows laptop (no Node/PostgreSQL install needed):
  1. Copy the entire folder: $Root
  2. Double-click Start-TraceBar.bat
  3. Browser opens http://127.0.0.1:3000

To stop PostgreSQL: Stop-TraceBar.bat

Folder size is large (~500MB+) because it includes Node + PostgreSQL + node_modules.

"@
