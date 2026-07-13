@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Flipkart Suite - Local Login Agent
color 0A
call "%~dp0_common.bat"

echo.
echo  ============================================================
echo   LOCAL LOGIN AGENT — Chrome opens on THIS PC
echo   Data / dashboard stay on VPS (or Local API)
echo  ============================================================
echo.

where node >nul 2>&1 || (echo [ERROR] Node.js 20 required. && pause && exit /b 1)

set "AGENT_JSON=%APPDATA%\FlipkartSuite\agent.json"
if not exist "%AGENT_JSON%" (
  echo Create %%APPDATA%%\FlipkartSuite\agent.json with:
  echo   apiUrl, email, password
  echo Or launch team\RUN-EXE.bat and enter credentials there.
  pause
  exit /b 1
)

echo Using: %AGENT_JSON%
echo HEADLESS=false  ^(you will see Chrome^)
echo.

set HEADLESS=false
set DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/flipkart_suite

call npm run start -w @flipkart/desktop-agent
pause
