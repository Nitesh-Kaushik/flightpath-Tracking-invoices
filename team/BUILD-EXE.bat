@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Flipkart Suite - Build Desktop Smoke EXE
color 0A
call "%~dp0_common.bat"

echo.
echo  ============================================================
echo   BUILD desktop smoke-test EXE
echo  ============================================================
echo   Tests login + account list against LOCAL or VPS API.
echo   Source: desktop-client\
echo  ============================================================
echo.

where py >nul 2>&1
if errorlevel 1 (
  where python >nul 2>&1
  if errorlevel 1 (
    echo [ERROR] Python not found. Install Python 3.11+ from https://www.python.org/
    echo        Tick "Add python.exe to PATH" during install.
    pause
    exit /b 1
  )
  set "PY=python"
) else (
  set "PY=py -3"
)

cd /d "%REPO_ROOT%\desktop-client"
if errorlevel 1 (
  echo [ERROR] desktop-client folder missing.
  pause
  exit /b 1
)

echo [1/3] Installing build deps ^(pyinstaller^)...
%PY% -m pip install --upgrade pip pyinstaller -q
if errorlevel 1 (
  echo [ERROR] pip install failed.
  pause
  exit /b 1
)

echo [2/3] Building FlipkartSuite-Smoke.exe ...
%PY% -m PyInstaller --noconfirm --onefile --windowed --name "FlipkartSuite-Smoke" smoke_client.py
if errorlevel 1 (
  echo [ERROR] PyInstaller failed.
  pause
  exit /b 1
)

if not exist "dist\FlipkartSuite-Smoke.exe" (
  echo [ERROR] EXE not produced.
  pause
  exit /b 1
)

echo [3/3] Copying to team\dist\ ...
if not exist "%REPO_ROOT%\team\dist" mkdir "%REPO_ROOT%\team\dist"
copy /Y "dist\FlipkartSuite-Smoke.exe" "%REPO_ROOT%\team\dist\FlipkartSuite-Smoke.exe" >nul

echo.
echo  ============================================================
echo   BUILD OK
echo  ============================================================
echo   EXE: team\dist\FlipkartSuite-Smoke.exe
echo   Or:  desktop-client\dist\FlipkartSuite-Smoke.exe
echo.
echo   Run: team\RUN-EXE.bat
echo   Pick Local ^(http://127.0.0.1:4000^) or VPS
echo   ^(https://flipkart.flightpath.co.in^)
echo  ============================================================
pause
