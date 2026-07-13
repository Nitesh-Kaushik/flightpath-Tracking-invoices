@echo off
setlocal EnableExtensions
title Flipkart Suite - Run Desktop Client
color 0A
call "%~dp0_common.bat"

echo.
echo  ============================================================
echo   RUN FlipkartSuite desktop ^(full dashboard^)
echo  ============================================================
echo.

set "EXE=%REPO_ROOT%\team\dist\FlipkartSuite.exe"
if not exist "%EXE%" set "EXE=%REPO_ROOT%\desktop-client\dist\FlipkartSuite.exe"

if exist "%EXE%" (
  echo Starting: %EXE%
  start "" "%EXE%"
  exit /b 0
)

echo EXE not built yet — starting with Python...
echo ^(Run team\BUILD-EXE.bat once for a standalone .exe^)
echo.

where py >nul 2>&1
if not errorlevel 1 (
  start "Flipkart Suite" cmd /k cd /d "%REPO_ROOT%\desktop-client" ^&^& py -3 -m pip install -q -r requirements.txt ^&^& py -3 main.py
  exit /b 0
)
where python >nul 2>&1
if not errorlevel 1 (
  start "Flipkart Suite" cmd /k cd /d "%REPO_ROOT%\desktop-client" ^&^& python -m pip install -q -r requirements.txt ^&^& python main.py
  exit /b 0
)

echo [ERROR] No EXE and no Python.
pause
exit /b 1
