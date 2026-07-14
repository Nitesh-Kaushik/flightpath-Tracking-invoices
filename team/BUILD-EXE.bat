@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Flipkart Suite - Build Desktop EXE
color 0A
call "%~dp0_common.bat"

echo.
echo  ============================================================
echo   BUILD FlipkartSuite.exe  (same UI as VPS website)
echo  ============================================================
echo   Opens https://flipkart.flightpath.co.in in a native window.
echo   No separate Tk login screen — use website Member login inside.
echo   Local agent ^(Chrome on PC^) is started by team\RUN-EXE.bat
echo  ============================================================
echo.

where py >nul 2>&1
if errorlevel 1 (
  where python >nul 2>&1
  if errorlevel 1 (
    echo [ERROR] Python not found. Install Python 3.11+ and tick Add to PATH.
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

echo [1/3] Installing pywebview + pyinstaller...
%PY% -m pip install --upgrade pip -q
%PY% -m pip install -r requirements.txt pyinstaller -q
if errorlevel 1 (
  echo [ERROR] pip install failed.
  pause
  exit /b 1
)

echo [2/3] Building FlipkartSuite.exe ...
%PY% -m PyInstaller --noconfirm --onefile --windowed --name "FlipkartSuite" ^
  --hidden-import webview --hidden-import config ^
  main.py
if errorlevel 1 (
  echo [ERROR] PyInstaller failed.
  pause
  exit /b 1
)

if not exist "dist\FlipkartSuite.exe" (
  echo [ERROR] EXE not produced.
  pause
  exit /b 1
)

echo [3/3] Copying to team\dist\ ...
if not exist "%REPO_ROOT%\team\dist" mkdir "%REPO_ROOT%\team\dist"
copy /Y "dist\FlipkartSuite.exe" "%REPO_ROOT%\team\dist\FlipkartSuite.exe" >nul
copy /Y "dist\FlipkartSuite.exe" "%REPO_ROOT%\team\dist\FlipkartSuite-Smoke.exe" >nul

echo.
echo  ============================================================
echo   BUILD OK
echo  ============================================================
echo   EXE: team\dist\FlipkartSuite.exe
echo   Run: team\RUN-EXE.bat
echo        ^(starts local agent + opens VPS UI — same as browser^)
echo   Optional setup only: FlipkartSuite.exe --launcher
echo  ============================================================
pause
