@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Flipkart Suite - Build Desktop EXE
color 0A
call "%~dp0_common.bat"

echo.
echo  ============================================================
echo   BUILD FlipkartSuite.exe  (full dashboard shell)
echo  ============================================================
echo   Same UI as the website. Data on Local or VPS server.
echo   Member login = own data only. Admin = all data.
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
:: Keep old smoke name as copy for docs that still mention it
copy /Y "dist\FlipkartSuite.exe" "%REPO_ROOT%\team\dist\FlipkartSuite-Smoke.exe" >nul

echo.
echo  ============================================================
echo   BUILD OK
echo  ============================================================
echo   EXE: team\dist\FlipkartSuite.exe
echo   Run: team\RUN-EXE.bat
echo  ============================================================
pause
