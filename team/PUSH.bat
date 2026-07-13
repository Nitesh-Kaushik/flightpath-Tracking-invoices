@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Flipkart Suite - Push My Work
color 0E
call "%~dp0_common.bat"

echo.
echo  ============================================================
echo   PUSH YOUR WORK TO GITHUB (for Virender to merge)
echo  ============================================================
echo   No Cursor / AI co-author lines in commits ^(hooks strip them^).
echo   Prefer: team\MERGE.bat first so your branch includes latest main.
echo.

where git >nul 2>&1 || (echo [ERROR] Git not found. && pause && exit /b 1)

for /f "delims=" %%b in ('git rev-parse --abbrev-ref HEAD') do set "BRANCH=%%b"
echo Current branch: %BRANCH%

if /i "%BRANCH%"=="main" (
  echo.
  echo You are on MAIN. You must use a feature branch.
  echo.
  set /p TASKBRANCH=Enter new branch name ^(example: feature/accounts-tab^): 
  if "!TASKBRANCH!"=="" (echo Cancelled. && pause && exit /b 1)
  git checkout -b !TASKBRANCH!
  if errorlevel 1 (echo [ERROR] Could not create branch. && pause && exit /b 1)
  for /f "delims=" %%b in ('git rev-parse --abbrev-ref HEAD') do set "BRANCH=%%b"
)

git status --short
echo.
if errorlevel 1 (
  echo [ERROR] Not a git repo. Run INSTALL.bat first.
  pause
  exit /b 1
)

for /f %%c in ('git status --porcelain ^| find /c /v ""') do set CHANGES=%%c
if "%CHANGES%"=="0" (
  echo [INFO] No file changes to commit.
  set /p PUSHONLY=Push branch anyway? ^(y/N^): 
  if /i not "!PUSHONLY!"=="y" (pause && exit /b 0)
  goto :push
)

echo [1/4] Building project ^(must pass before push^)...
call npm run build
if errorlevel 1 (
  echo [ERROR] Build failed. Fix errors, then run PUSH.bat again.
  pause
  exit /b 1
)

echo [2/4] Staging changes ^(.env is never committed^)...
git add -A
git status --short

echo.
set /p COMMITMSG=Enter commit message: 
if "%COMMITMSG%"=="" (
  echo [ERROR] Commit message required.
  pause
  exit /b 1
)

echo [3/4] Committing ^(hooks strip Cursor attribution^)...
git commit -m "%COMMITMSG%"
if errorlevel 1 (
  echo [ERROR] Commit failed. If hooks complained about Cursor lines, remove them and retry.
  pause
  exit /b 1
)

:push
echo [4/4] Pushing to GitHub...
git push -u origin %BRANCH%
if errorlevel 1 (
  echo [ERROR] Push failed. Check GitHub login / permissions.
  pause
  exit /b 1
)

set "PR_URL=https://github.com/FlightPath-Infogain/flipkart-automation-suite/compare/main...%BRANCH%?expand=1"

echo.
echo  ============================================================
echo   PUSHED OK
echo  ============================================================
echo   Branch: %BRANCH%
echo.
echo   NEXT - Open Pull Request in browser:
echo   %PR_URL%
echo.
echo   In PR: assign reviewer @virrdhiman
echo   Link your issue ^(e.g. Closes #4^)
echo  ============================================================
echo.
start "" "%PR_URL%"
pause
