@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Flipkart Suite - First Time Install
color 0B

:: Docker Desktop bin is often missing from PATH when double-clicking .bat
if exist "%ProgramFiles%\Docker\Docker\resources\bin\docker.exe" (
  set "PATH=%PATH%;%ProgramFiles%\Docker\Docker\resources\bin"
)
if exist "%ProgramFiles%\Docker\Docker\resources\bin\docker-compose.exe" (
  set "PATH=%PATH%;%ProgramFiles%\Docker\Docker\resources\bin"
)

echo.
echo  ============================================================
echo   FLIPKART AUTOMATION SUITE - FIRST TIME INSTALL
echo  ============================================================
echo.

set "REPO_URL=https://github.com/FlightPath-Infogain/flipkart-automation-suite.git"

:: Resolve full path to repo root (folder that contains team\)
for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"

:: If already inside a clone, install HERE (no USERPROFILE needed)
if exist "!REPO_ROOT!\.git" (
  echo Found repo: !REPO_ROOT!
  goto :setup
)

:: Not inside a clone - pick install folder (avoid broken USERPROFILE)
set "CLONE_DIR="
if defined USERPROFILE set "CLONE_DIR=!USERPROFILE!\flipkart-automation-suite"
if not defined CLONE_DIR if defined HOMEDRIVE if defined HOMEPATH (
  set "CLONE_DIR=!HOMEDRIVE!!HOMEPATH!\flipkart-automation-suite"
)
if not defined CLONE_DIR (
  for %%I in ("%~dp0..\flipkart-automation-suite") do set "CLONE_DIR=%%~fI"
)

if not defined CLONE_DIR (
  echo [ERROR] Could not determine install folder.
  echo        Set USERPROFILE or run INSTALL.bat from inside a cloned repo.
  pause
  exit /b 1
)

set "REPO_ROOT=!CLONE_DIR!"
echo Install folder: !REPO_ROOT!

where git >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Git not found. Install from https://git-scm.com/
  pause
  exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js not found. Install Node 20 LTS from https://nodejs.org/
  pause
  exit /b 1
)

where docker >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Docker not found. Install Docker Desktop and start it.
  pause
  exit /b 1
)

docker info >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Docker Desktop is not running.
  echo        Open Docker Desktop, wait until Running, then retry.
  pause
  exit /b 1
)

if exist "!REPO_ROOT!\.git" (
  echo Using existing repo.
) else (
  if exist "!REPO_ROOT!" (
    echo [ERROR] Folder exists but is not a git repo:
    echo        !REPO_ROOT!
    echo        Delete or rename it, then run INSTALL.bat again.
    pause
    exit /b 1
  )
  echo Cloning from GitHub...
  git clone "%REPO_URL%" "!REPO_ROOT!"
  if errorlevel 1 (
    echo [ERROR] Clone failed. Check internet and GitHub access.
    pause
    exit /b 1
  )
)

:setup
where git >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Git not found. Install from https://git-scm.com/
  pause
  exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js not found. Install Node 20 LTS from https://nodejs.org/
  pause
  exit /b 1
)

where docker >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Docker not found. Install Docker Desktop and start it.
  pause
  exit /b 1
)

docker info >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Docker Desktop is not running.
  echo        Open Docker Desktop, wait until Running, then retry.
  pause
  exit /b 1
)

cd /d "!REPO_ROOT!"
if errorlevel 1 (
  echo [ERROR] Cannot open folder: !REPO_ROOT!
  pause
  exit /b 1
)

if not exist "scripts\setup-dev.ps1" (
  echo [ERROR] scripts\setup-dev.ps1 not found.
  echo        Run INSTALL.bat from the team\ folder inside the repo.
  pause
  exit /b 1
)

echo.
echo Running setup in: !REPO_ROOT!
echo.

powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "!REPO_ROOT!\scripts\setup-dev.ps1"
if errorlevel 1 (
  echo.
  echo [ERROR] Setup failed. See message above.
  echo        - Start Docker Desktop
  echo        - Use Node 20 LTS
  pause
  exit /b 1
)

echo.
echo  ============================================================
echo   INSTALL DONE
echo  ============================================================
echo   Project: !REPO_ROOT!
echo   Daily:   team\PULL-AND-RUN.bat
echo   DB only: team\START-DB.bat
echo   Merge:   team\MERGE.bat
echo   Push:    team\PUSH.bat
echo   Smoke:   team\BUILD-EXE.bat  then  team\RUN-EXE.bat
echo   Lead:    team\UPLOAD-GIT-VPS.bat
echo   Guide:   docs\TEAM_DEV_PLAYBOOK.md
echo  ============================================================
echo.
pause
