@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Flipkart Suite - Upload Git + VPS
color 0E
call "%~dp0_common.bat"

echo.
echo  ============================================================
echo   UPLOAD: commit → push GitHub → deploy VPS
echo  ============================================================
echo   Lead / integrator use. Requires GitHub + SSH flightpath-vps.
echo   Cursor attribution is stripped by .githooks
echo  ============================================================
echo.

where git >nul 2>&1 || (echo [ERROR] Git not found. && pause && exit /b 1)

for /f "delims=" %%b in ('git rev-parse --abbrev-ref HEAD') do set "BRANCH=%%b"
echo Branch: !BRANCH!

git status --short
echo.

set /p DOCOMMIT=Commit local changes first? ^(Y/n^): 
if /i "!DOCOMMIT!"=="n" goto :push

for /f %%c in ('git status --porcelain ^| find /c /v ""') do set CHANGES=%%c
if "!CHANGES!"=="0" (
  echo No file changes to commit.
  goto :push
)

echo Building before commit...
call npm run build -w @flipkart/database
if errorlevel 1 (echo [ERROR] database build failed. && pause && exit /b 1)
call npm run build -w @flipkart/api
if errorlevel 1 (echo [ERROR] api build failed. && pause && exit /b 1)

git add -A
git reset HEAD -- .env 2>nul

set /p COMMITMSG=Commit message: 
if "!COMMITMSG!"=="" (
  echo [ERROR] Message required.
  pause
  exit /b 1
)

git commit -m "!COMMITMSG!"
if errorlevel 1 (
  echo [ERROR] Commit failed.
  pause
  exit /b 1
)

:push
set /p DOPUSH=Push to origin/!BRANCH!? ^(Y/n^): 
if /i "!DOPUSH!"=="n" goto :deploy

git push -u origin !BRANCH!
if errorlevel 1 (
  echo [ERROR] Push failed.
  pause
  exit /b 1
)

:deploy
set /p DODEPLOY=Deploy to VPS now? ^(Y/n^): 
if /i "!DODEPLOY!"=="n" goto :done

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%REPO_ROOT%\scripts\deploy-to-vps.ps1"
if errorlevel 1 (
  echo [ERROR] Deploy failed.
  pause
  exit /b 1
)

:done
echo.
echo  ============================================================
echo   DONE
echo   GitHub: https://github.com/FlightPath-Infogain/flipkart-automation-suite
echo   VPS:    https://flipkart.flightpath.co.in
echo   EXE:    team\BUILD-EXE.bat  then  team\RUN-EXE.bat
echo  ============================================================
pause
