@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Flipkart Suite - Pull and Run
color 0A

:: Docker Desktop bin is often missing from PATH when double-clicking .bat
if exist "%ProgramFiles%\Docker\Docker\resources\bin\docker.exe" (
  set "PATH=%PATH%;%ProgramFiles%\Docker\Docker\resources\bin"
)

for %%I in ("%~dp0..") do set "ROOT=%%~fI"
cd /d "!ROOT!"

if not exist "!ROOT!\.git" (
  echo [ERROR] Not a git repo: !ROOT!
  echo        Clone repo first, then run team\INSTALL.bat
  pause
  exit /b 1
)

echo.
echo  ============================================================
echo   PULL LATEST CODE + START APP
echo  ============================================================
echo   Repo: !ROOT!
echo.

where git >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Git not found.
  pause
  exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js not found.
  pause
  exit /b 1
)

where docker >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Docker not found.
  pause
  exit /b 1
)

docker info >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Docker Desktop is not running. Start it and retry.
  pause
  exit /b 1
)

if not exist ".env" (
  echo Creating .env from .env.example ...
  copy /Y ".env.example" ".env" >nul
)

echo [1/7] Fetching from GitHub...
git fetch origin
if errorlevel 1 (
  echo [ERROR] git fetch failed.
  pause
  exit /b 1
)

for /f "delims=" %%b in ('git rev-parse --abbrev-ref HEAD') do set "BRANCH=%%b"
echo Current branch: %BRANCH%

if /i "%BRANCH%"=="main" (
  echo [2/7] Pulling main...
  git pull origin main
) else (
  echo [2/7] Merging latest main into %BRANCH% ...
  git merge origin/main
  if errorlevel 1 (
    echo [ERROR] Merge conflict. Ask Virender - do not force push.
    pause
    exit /b 1
  )
)

echo [3/7] npm ci ...
call npm ci
if errorlevel 1 (
  echo [ERROR] npm ci failed.
  pause
  exit /b 1
)

echo [4/7] Git hooks ...
call npm run hooks:install

echo [5/7] Docker Postgres + Redis ...
docker compose up -d postgres redis
timeout /t 5 /nobreak >nul

echo [6/7] Database sync ...
call npm run db:push
if errorlevel 1 (
  echo [ERROR] db:push failed.
  pause
  exit /b 1
)

echo [7/7] Starting API + Web ...
start "Flipkart API + Worker" cmd /k cd /d "!ROOT!" ^&^& npm run dev -w @flipkart/api -- --worker
timeout /t 3 /nobreak >nul
start "Flipkart Web" cmd /k cd /d "!ROOT!" ^&^& npm run dev -w @flipkart/web
timeout /t 2 /nobreak >nul
start "" "http://localhost:3000"

echo.
echo  ============================================================
echo   RUNNING - http://localhost:3000
echo   Login: admin@flipkart-suite.local / Admin@12345
echo   When done: team\PUSH.bat
echo  ============================================================
echo.
pause
