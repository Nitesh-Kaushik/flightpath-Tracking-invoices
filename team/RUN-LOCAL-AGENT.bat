@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Flipkart Suite - Local Desktop Agent
color 0A
call "%~dp0_common.bat"

echo.
echo  ============================================================
echo   LOCAL DESKTOP AGENT — Chrome opens on THIS PC
echo   Jobs: Login, SuperCoin refresh, Gift cards, Checkout, Tracking
echo   Portal / EXE data stay on the API database
echo  ============================================================
echo.

where node >nul 2>&1 || (echo [ERROR] Node.js 20 required. && pause && exit /b 1)

set "AGENT_JSON=%APPDATA%\FlipkartSuite\agent.json"
if not exist "%AGENT_JSON%" (
  echo Create %%APPDATA%%\FlipkartSuite\agent.json with:
  echo   { "apiUrl": "...", "email": "...", "password": "..." }
  echo Optional for Checkout/Tracking against VPS DB:
  echo   "databaseUrl": "postgresql://..."
  echo Or launch team\RUN-EXE.bat and enter credentials there.
  pause
  exit /b 1
)

echo Using: %AGENT_JSON%
echo HEADLESS=false  ^(you will see Chrome^)
echo Login / gift / SuperCoin: no DATABASE_URL needed ^(persist API^).
echo Checkout / tracking: set databaseUrl in agent.json if using VPS DB.
echo.

set HEADLESS=false

call npm run start -w @flipkart/desktop-agent
pause
