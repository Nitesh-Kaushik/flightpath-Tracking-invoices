@echo off
setlocal EnableExtensions
title Flipkart Suite - Run Smoke Client
color 0A
call "%~dp0_common.bat"

echo.
echo  ============================================================
echo   RUN desktop smoke client ^(login + load accounts^)
echo  ============================================================
echo.

set "EXE=%REPO_ROOT%\team\dist\FlipkartSuite-Smoke.exe"
if not exist "%EXE%" set "EXE=%REPO_ROOT%\desktop-client\dist\FlipkartSuite-Smoke.exe"

if exist "%EXE%" (
  echo Starting EXE: %EXE%
  start "" "%EXE%"
  exit /b 0
)

echo EXE not built yet. Starting with Python instead...
echo ^(Run team\BUILD-EXE.bat once to create the .exe^)
echo.

where py >nul 2>&1
if not errorlevel 1 (
  start "Flipkart Smoke" cmd /k cd /d "%REPO_ROOT%\desktop-client" ^&^& py -3 smoke_client.py
  exit /b 0
)
where python >nul 2>&1
if not errorlevel 1 (
  start "Flipkart Smoke" cmd /k cd /d "%REPO_ROOT%\desktop-client" ^&^& python smoke_client.py
  exit /b 0
)

echo [ERROR] No EXE and no Python. Install Python or run BUILD-EXE.bat after installing Python.
pause
exit /b 1
