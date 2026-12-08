@echo off
setlocal EnableExtensions EnableDelayedExpansion
title TraceBar

cd /d "%~dp0"
set "ROOT=%CD%"
set "NODE=%ROOT%\runtime\node\node.exe"
set "NPM=%ROOT%\runtime\node\npm.cmd"
set "PG_BIN=%ROOT%\runtime\postgres\pgsql\bin"
set "PG_DATA=%ROOT%\data\postgres"
set "PG_LOG=%ROOT%\data\postgres-server.log"
set "PG_PORT=54329"
set "APP_PORT=3000"
set "INIT_FLAG=%ROOT%\data\.tracebar-db-initialized"
set "PRODUCT_MIG_FLAG=%ROOT%\data\.tracebar-product-migrations"
set "ENV_DEFAULTS=%ROOT%\portable\env.defaults"
set "ENV_LOCAL=%ROOT%\.env.local"
set "USE_BUNDLED_POSTGRES=0"
set "BUNDLED_PG_AVAILABLE=0"
if exist "%PG_BIN%\initdb.exe" set "BUNDLED_PG_AVAILABLE=1"

if not exist "%NODE%" (
  echo.
  echo  Portable runtime not found: runtime\node
  echo.
  echo  On a PC with Node.js installed, run once:
  echo    powershell -ExecutionPolicy Bypass -File scripts\prepare-portable-package.ps1
  echo.
  pause
  exit /b 1
)

if not exist "%ENV_LOCAL%" (
  if exist "%ENV_DEFAULTS%" (
    copy /Y "%ENV_DEFAULTS%" "%ENV_LOCAL%" >nul
  )
)

if exist "%ENV_LOCAL%" (
  findstr /B /C:"USE_BUNDLED_POSTGRES=1" "%ENV_LOCAL%" >nul 2>&1
  if not errorlevel 1 set "USE_BUNDLED_POSTGRES=1"
  findstr /B /C:"USE_BUNDLED_POSTGRES=0" "%ENV_LOCAL%" >nul 2>&1
  if not errorlevel 1 set "USE_BUNDLED_POSTGRES=0"
)
rem Portable folder includes bundled PostgreSQL: use it unless .env.local sets USE_BUNDLED_POSTGRES=0
if "%USE_BUNDLED_POSTGRES%"=="0" goto :bundled_check_done
if "%BUNDLED_PG_AVAILABLE%"=="1" set "USE_BUNDLED_POSTGRES=1"
:bundled_check_done

set "PATH=%ROOT%\runtime\node;%PATH%"

if "%USE_BUNDLED_POSTGRES%"=="1" (
  set "PATH=%PG_BIN%;%PATH%"
  if not exist "%PG_BIN%\initdb.exe" (
    echo.
    echo  Bundled PostgreSQL not found. Run prepare-portable-package.ps1
    echo  or set USE_BUNDLED_POSTGRES=0 in .env.local to use port 5432.
    echo.
    pause
    exit /b 1
  )
  call :start_bundled_postgres
  if errorlevel 1 exit /b 1
) else (
  echo.
  echo  [1/2] Using PostgreSQL from .env.local ^(port 5432 by default^) ...
  echo        Ensure PostgreSQL is running and tracebar_db exists.
  echo.
)

echo  [2/2] Starting TraceBar on http://localhost:%APP_PORT% ...
set "NODE_ENV=production"
set "PORT=%APP_PORT%"
set "HOSTNAME=localhost"
set "TRACEBAR_COOKIE_SECURE=0"
set "TRACEBAR_DATA_DIR=%ROOT%"
if not defined SESSION_SECRET set "SESSION_SECRET=tracebar-portable-session-secret"
if "%USE_BUNDLED_POSTGRES%"=="1" (
  set "USE_BUNDLED_POSTGRES=1"
  set "POSTGRES_HOST=127.0.0.1"
  set "POSTGRES_PORT=%PG_PORT%"
  set "POSTGRES_USER=tracebar"
  set "POSTGRES_PASSWORD="
  set "POSTGRES_DB=tracebar_db"
)

if not exist "%ROOT%\data\receipt-attachments" mkdir "%ROOT%\data\receipt-attachments"
if not exist "%ROOT%\data\hierarchy-attachments" mkdir "%ROOT%\data\hierarchy-attachments"

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:%APP_PORT%/"

set "STANDALONE=%ROOT%\.next\standalone\server.js"
if exist "%STANDALONE%" (
  call :sync_standalone_assets
  echo        Checking server dependencies ^(pg^) ...
  "%NODE%" "%ROOT%\scripts\ensure-standalone-server-deps.cjs"
  if errorlevel 1 (
    pause
    exit /b 1
  )
  echo        Running production server - standalone ...
  "%NODE%" "%ROOT%\scripts\run-standalone-server.cjs"
) else if exist "%ROOT%\.next\BUILD_ID" (
  cd /d "%ROOT%"
  "%NPM%" run start
) else (
  echo.
  echo  App is not built yet. Run: npm run build
  echo.
  pause
  exit /b 1
)

echo.
echo  TraceBar stopped.
pause
exit /b 0

:start_bundled_postgres
echo  [1/2] Starting bundled PostgreSQL on port %PG_PORT% ...
if not exist "%PG_DATA%" mkdir "%PG_DATA%"

if not exist "%PG_DATA%\PG_VERSION" (
  echo        First run: creating database cluster ...
  "%PG_BIN%\initdb.exe" -D "%PG_DATA%" -U tracebar -A trust --encoding=UTF8 --locale=C
  if errorlevel 1 (
    echo  initdb failed.
    pause
    exit /b 1
  )
)

"%PG_BIN%\pg_ctl.exe" -D "%PG_DATA%" -l "%PG_LOG%" status >nul 2>&1
if errorlevel 1 (
  "%PG_BIN%\pg_ctl.exe" -D "%PG_DATA%" -l "%PG_LOG%" -o "-p %PG_PORT%" start
  if errorlevel 1 (
    echo  Could not start bundled PostgreSQL. See %PG_LOG%
    pause
    exit /b 1
  )
) else (
  echo        Bundled PostgreSQL already running.
)

call :wait_for_postgres
if errorlevel 1 (
  echo  Bundled PostgreSQL did not become ready. See %PG_LOG%
  pause
  exit /b 1
)

if not exist "%INIT_FLAG%" (
  echo        Creating database and schema - first run only ...
  set "PGPASSWORD="
  "%PG_BIN%\createdb.exe" -h 127.0.0.1 -p %PG_PORT% -U tracebar tracebar_db 2>nul
  "%PG_BIN%\psql.exe" -h 127.0.0.1 -p %PG_PORT% -U tracebar -d tracebar_db -v ON_ERROR_STOP=1 -f "%ROOT%\database\schema-complete.sql"
  if errorlevel 1 (
    echo  Schema setup failed.
    pause
    exit /b 1
  )
  echo.> "%INIT_FLAG%"
  if exist "%PRODUCT_MIG_FLAG%" del /f /q "%PRODUCT_MIG_FLAG%"
)

call :apply_product_migrations
if errorlevel 1 (
  pause
  exit /b 1
)
exit /b 0

:apply_product_migrations
if exist "%PRODUCT_MIG_FLAG%" exit /b 0
if not exist "%PG_BIN%\psql.exe" exit /b 0
echo        Applying full product structure ^(one-time^) ...
set "PGPASSWORD="
call :run_sql "database\migration-product-hierarchy.sql" "Product hierarchy"
if errorlevel 1 exit /b 1
call :run_sql "database\migration-product-item-code-receipt-trace.sql" "Product item codes"
if errorlevel 1 exit /b 1
call :run_legacy_product_tree
if errorlevel 1 exit /b 1
call :run_sql "database\migration-product-node-part-number.sql" "Product part numbers"
if errorlevel 1 exit /b 1
call :run_sql "database\migration-product-node-url.sql" "Product URLs"
if errorlevel 1 exit /b 1
call :run_sql "database\migration-product-urls-attachments.sql" "Product files and links"
if errorlevel 1 exit /b 1
echo.> "%PRODUCT_MIG_FLAG%"
exit /b 0

:run_sql
echo        %~2 ...
"%PG_BIN%\psql.exe" -h 127.0.0.1 -p %PG_PORT% -U tracebar -d tracebar_db -v ON_ERROR_STOP=1 -f "%ROOT%\%~1"
if errorlevel 1 (
  echo  %~2 failed.
  exit /b 1
)
exit /b 0

:run_legacy_product_tree
set "HAS_LEGACY_PRODUCT="
for /f "usebackq delims=" %%A in (`"%PG_BIN%\psql.exe" -h 127.0.0.1 -p %PG_PORT% -U tracebar -d tracebar_db -tAc "SELECT CASE WHEN to_regclass^('public.product_ss'^) IS NULL THEN 'no' ELSE 'yes' END"`) do set "HAS_LEGACY_PRODUCT=%%A"
set "HAS_LEGACY_PRODUCT=!HAS_LEGACY_PRODUCT: =!"
if /I "!HAS_LEGACY_PRODUCT!"=="no" exit /b 0
call :run_sql "database\migration-product-node-tree.sql" "Product tree"
if errorlevel 1 exit /b 1
exit /b 0

:sync_standalone_assets
echo        Syncing CSS, JS, and images ...
if exist "%ROOT%\.next\static" (
  if not exist "%ROOT%\.next\standalone\.next\static" mkdir "%ROOT%\.next\standalone\.next\static"
  robocopy "%ROOT%\.next\static" "%ROOT%\.next\standalone\.next\static" /E /NFL /NDL /NJH /NJS /NC /NS >nul
)
if exist "%ROOT%\public" (
  if not exist "%ROOT%\.next\standalone\public" mkdir "%ROOT%\.next\standalone\public"
  robocopy "%ROOT%\public" "%ROOT%\.next\standalone\public" /E /NFL /NDL /NJH /NJS /NC /NS >nul
)
exit /b 0

:wait_for_postgres
set /a _tries=0
:wait_loop
set /a _tries+=1
"%PG_BIN%\pg_isready.exe" -h 127.0.0.1 -p %PG_PORT% -U tracebar -q
if not errorlevel 1 exit /b 0
if !_tries! geq 30 exit /b 1
timeout /t 1 /nobreak >nul
goto wait_loop
