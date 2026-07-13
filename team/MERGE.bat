@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Flipkart Suite - Merge main into my branch
color 0D
call "%~dp0_common.bat"

echo.
echo  ============================================================
echo   MERGE latest main INTO your feature branch
echo  ============================================================
echo   Use this every day before coding, and before PUSH.bat
echo   Lead still merges your PR on GitHub — this is NOT that.
echo  ============================================================
echo.

where git >nul 2>&1 || (echo [ERROR] Git not found. && pause && exit /b 1)

if not exist ".git" (
  echo [ERROR] Not a git repo. Run team\INSTALL.bat first.
  pause
  exit /b 1
)

for /f "delims=" %%b in ('git rev-parse --abbrev-ref HEAD') do set "BRANCH=%%b"
echo Current branch: !BRANCH!

if /i "!BRANCH!"=="main" (
  echo.
  echo You are on MAIN. Pulling latest main only...
  git fetch origin
  git pull origin main
  if errorlevel 1 (echo [ERROR] pull failed. && pause && exit /b 1)
  echo Done. Create a feature branch before coding.
  pause
  exit /b 0
)

echo [1/3] Fetching origin...
git fetch origin
if errorlevel 1 (echo [ERROR] fetch failed. && pause && exit /b 1)

echo [2/3] Merging origin/main into !BRANCH! ...
git merge origin/main
if errorlevel 1 (
  echo.
  echo [ERROR] Merge conflict. Fix conflicted files, then:
  echo   git add -A
  echo   git commit
  echo Do NOT force-push. Ask @virrdhiman if stuck.
  pause
  exit /b 1
)

echo [3/3] Optional: npm ci + db:push if lockfile/schema changed
set /p DODEPS=Run npm ci + db:push now? ^(y/N^): 
if /i "!DODEPS!"=="y" (
  call npm ci
  if errorlevel 1 (echo [ERROR] npm ci failed. && pause && exit /b 1)
  where docker >nul 2>&1 && docker info >nul 2>&1 && (
    docker compose up -d postgres redis
    call npm run db:push
  )
)

echo.
echo  ============================================================
echo   BRANCH UP TO DATE WITH main
echo  ============================================================
echo   Branch: !BRANCH!
echo   Next: code → team\PUSH.bat → open PR → assign @virrdhiman
echo  ============================================================
pause
