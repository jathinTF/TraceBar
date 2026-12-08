@echo off

setlocal EnableExtensions EnableDelayedExpansion

title TraceBar - Apply product tables



cd /d "%~dp0"

set "ROOT=%CD%"

set "NODE=%ROOT%\runtime\node\node.exe"

set "USE_BUNDLED=0"



if not exist "%NODE%" (

  where node >nul 2>&1

  if errorlevel 1 (

    echo.

    echo  Node not found. Use the portable folder with runtime\node or install Node.js.

    echo.

    pause

    exit /b 1

  )

  set "NODE=node"

)



if exist "%ROOT%\.env.local" (

  findstr /B /C:"USE_BUNDLED_POSTGRES=1" "%ROOT%\.env.local" >nul 2>&1

  if not errorlevel 1 set "USE_BUNDLED=1"

)



if "%USE_BUNDLED%"=="1" (

  echo.

  echo  Bundled PostgreSQL mode ^(port 54329^) — starting database if needed ...

  "%NODE%" "%ROOT%\scripts\start-bundled-postgres.cjs"

  if errorlevel 1 (

    pause

    exit /b 1

  )

) else (

  echo.

  echo  Using PostgreSQL settings from .env.local ^(e.g. port 5432^).

  echo  Ensure PostgreSQL is running before continuing.

  echo.

  timeout /t 2 /nobreak >nul

)



set "NODE_PATH=%ROOT%\node_modules;%ROOT%\portable\server-deps"

echo  Applying product tables ...

"%NODE%" "%ROOT%\scripts\apply-product-migrations.cjs"

if errorlevel 1 (

  echo.

  pause

  exit /b 1

)



echo.

pause

exit /b 0


