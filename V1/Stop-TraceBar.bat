@echo off
setlocal
cd /d "%~dp0"
set "PG_BIN=%CD%\runtime\postgres\pgsql\bin"
set "PG_DATA=%CD%\data\postgres"

if not exist "%PG_BIN%\pg_ctl.exe" (
  echo Portable PostgreSQL not found.
  pause
  exit /b 1
)

echo Stopping TraceBar PostgreSQL ...
"%PG_BIN%\pg_ctl.exe" -D "%PG_DATA%" stop
echo Done.
pause
