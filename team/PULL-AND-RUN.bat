@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Flipkart Suite - Pull and Run
color 0A
call "%~dp0_common.bat"

if not exist "%REPO_ROOT%\.git" (
  echo [ERROR] Not a git repo: %REPO_ROOT%
  echo        Clone repo first, then run team\INSTALL.bat
  pause
  exit /b 1
)

echo.
echo  ============================================================
echo   PULL LATEST CODE + START APP
echo  ============================================================
echo   Repo: %REPO_ROOT%
echo.

where git >nul 2>&1 || (echo [ERROR] Git not found. && pause && exit /b 1)
where node >nul 2>&1 || (echo [ERROR] Node.js not found. Install Node 20 LTS. && pause && exit /b 1)

where docker >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Docker not found — needed for Postgres on localhost:5432
  echo        1. Install Docker Desktop
  echo        2. Start it
  echo        3. Or run team\START-DB.bat after Docker is up
  pause
  exit /b 1
)

docker info >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Docker Desktop is not running. Start it and retry.
  echo        Or run team\START-DB.bat once Docker is Running.
  pause
  exit /b 1
)

if not exist ".env" (
  echo Creating .env from .env.example ...
  copy /Y ".env.example" ".env" >nul
)

echo [1/7] Fetching from GitHub...
git fetch origin
if errorlevel 1 (echo [ERROR] git fetch failed. && pause && exit /b 1)

for /f "delims=" %%b in ('git rev-parse --abbrev-ref HEAD') do set "BRANCH=%%b"
echo Current branch: !BRANCH!

if /i "!BRANCH!"=="main" (
  echo [2/7] Pulling main...
  git pull origin main
) else (
  echo [2/7] Merging latest main into !BRANCH! ...
  git merge origin/main
  if errorlevel 1 (
    echo [ERROR] Merge conflict. Fix files or ask Virender — do not force push.
    echo        Tip: team\MERGE.bat does the same merge step alone.
    pause
    exit /b 1
  )
)

echo [3/7] npm ci ...
call npm ci
if errorlevel 1 (echo [ERROR] npm ci failed. && pause && exit /b 1)

echo [4/7] Git hooks ^(strip Cursor attribution^)...
call npm run hooks:install

echo [5/7] Docker Postgres + Redis ^(localhost:5432^)...
docker compose up -d postgres redis
if errorlevel 1 (
  echo [ERROR] docker compose failed. Try team\START-DB.bat
  pause
  exit /b 1
)

echo        Waiting for Postgres...
set READY=0
for /L %%i in (1,1,20) do (
  docker compose exec -T postgres pg_isready -U postgres >nul 2>&1
  if not errorlevel 1 (
    set READY=1
    goto :dbready
  )
  timeout /t 2 /nobreak >nul
)
:dbready
if "!READY!"=="0" echo [WARN] pg_isready timed out — continuing...

echo [6/7] Database sync ^(db:push^)...
call npm run db:push
if errorlevel 1 (
  echo [ERROR] db:push failed — Postgres not reachable at localhost:5432
  echo        Run team\START-DB.bat after Docker is healthy.
  pause
  exit /b 1
)

echo [7/7] Starting API + Web ...
:: Local Excel-style Chrome on this PC (not desktop-agent queue)
set LOGIN_EXECUTION=server
start "Flipkart API + Worker" cmd /k cd /d "%REPO_ROOT%" ^&^& set LOGIN_EXECUTION=server^&^& npm run dev -w @flipkart/api -- --worker
timeout /t 3 /nobreak >nul
start "Flipkart Web" cmd /k cd /d "%REPO_ROOT%" ^&^& npm run dev -w @flipkart/web
timeout /t 2 /nobreak >nul
start "" "http://localhost:3000"

echo.
echo  ============================================================
echo   RUNNING — LOCAL DEV MODE
echo  ============================================================
echo   Web:    http://localhost:3000
echo   API:    http://localhost:4000
echo   Login:  admin@flipkart-suite.local / Admin@12345
echo.
echo   Data + Chrome: THIS PC ^(local Postgres + Playwright^)
echo   EXE + online portal: team\RUN-EXE.bat ^(VPS DB; agent Chrome here^)
echo   When done coding:    team\PUSH.bat
echo  ============================================================
pause
