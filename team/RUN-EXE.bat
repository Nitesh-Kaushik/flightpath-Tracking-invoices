@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Flipkart Suite - Run Desktop (same UI as VPS)
color 0A
call "%~dp0_common.bat"

echo.
echo  ============================================================
echo   RUN FlipkartSuite — same dashboard as VPS
echo   Chrome Login / Gift / Checkout on THIS PC (local agent)
echo   Data stays on VPS — VPS does NOT open Chromium profiles
echo  ============================================================
echo.

set "AGENT_JSON=%APPDATA%\FlipkartSuite\agent.json"
set "API_URL=https://api.flipkart.flightpath.co.in"
set "WEB_URL=https://flipkart.flightpath.co.in"

if /i "%~1"=="--local" (
  set "API_URL=http://127.0.0.1:4000"
  set "WEB_URL=http://127.0.0.1:3000"
  echo Target: LOCAL API
) else (
  echo Target: VPS production
)

if not exist "%APPDATA%\FlipkartSuite" mkdir "%APPDATA%\FlipkartSuite" >nul 2>&1

if not exist "%AGENT_JSON%" (
  echo.
  echo  First run: save Member/Admin credentials for the LOCAL agent
  echo  ^(same email/password you use on the website^)
  echo.
  set /p AGENT_EMAIL=Email: 
  set /p AGENT_PASS=Password: 
  if "!AGENT_EMAIL!"=="" (
    echo [ERROR] Email required.
    pause
    exit /b 1
  )
  if "!AGENT_PASS!"=="" (
    echo [ERROR] Password required.
    pause
    exit /b 1
  )
  > "%AGENT_JSON%" (
    echo {
    echo   "apiUrl": "!API_URL!",
    echo   "email": "!AGENT_EMAIL!",
    echo   "password": "!AGENT_PASS!",
    echo   "label": "%COMPUTERNAME%"
    echo }
  )
  echo Wrote %AGENT_JSON%
  echo.
)

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js 20 required for the local agent ^(Chrome on this PC^).
  echo        Install Node LTS, then retry — otherwise Login stays queued.
  pause
  exit /b 1
)

echo Starting local desktop-agent in a new window...
start "Flipkart local agent" cmd /k "cd /d \"%REPO_ROOT%\" && set HEADLESS=false && call npm run start -w @flipkart/desktop-agent"

timeout /t 2 /nobreak >nul

set "EXE=%REPO_ROOT%\team\dist\FlipkartSuite.exe"
if not exist "%EXE%" set "EXE=%REPO_ROOT%\desktop-client\dist\FlipkartSuite.exe"

if exist "%EXE%" (
  echo Opening dashboard ^(same as VPS web UI^)...
  if /i "%~1"=="--local" (
    start "" "%EXE%" --url "%WEB_URL%" --api "%API_URL%" --no-agent
  ) else (
    start "" "%EXE%" --url "%WEB_URL%" --api "%API_URL%" --no-agent
  )
  echo.
  echo  Agent window must stay open while you Login accounts.
  echo  Rebuild EXE: team\BUILD-EXE.bat
  exit /b 0
)

echo EXE not built yet — starting Python WebView...
echo ^(Run team\BUILD-EXE.bat once for FlipkartSuite.exe^)
echo.

where py >nul 2>&1
if not errorlevel 1 (
  if /i "%~1"=="--local" (
    start "Flipkart Suite" cmd /k cd /d "%REPO_ROOT%\desktop-client" ^&^& py -3 -m pip install -q -r requirements.txt ^&^& py -3 main.py --local --no-agent
  ) else (
    start "Flipkart Suite" cmd /k cd /d "%REPO_ROOT%\desktop-client" ^&^& py -3 -m pip install -q -r requirements.txt ^&^& py -3 main.py --vps --no-agent
  )
  exit /b 0
)
where python >nul 2>&1
if not errorlevel 1 (
  if /i "%~1"=="--local" (
    start "Flipkart Suite" cmd /k cd /d "%REPO_ROOT%\desktop-client" ^&^& python -m pip install -q -r requirements.txt ^&^& python main.py --local --no-agent
  ) else (
    start "Flipkart Suite" cmd /k cd /d "%REPO_ROOT%\desktop-client" ^&^& python -m pip install -q -r requirements.txt ^&^& python main.py --vps --no-agent
  )
  exit /b 0
)

echo [ERROR] No EXE and no Python.
pause
exit /b 1
