@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Flipkart Suite - Start DB (Postgres + Redis)
color 0B
call "%~dp0_common.bat"

echo.
echo  ============================================================
echo   START LOCAL DATABASE  (localhost:5432)
echo  ============================================================
echo   Repo: %REPO_ROOT%
echo.

set "HAS_DOCKER=0"
where docker >nul 2>&1 && (
  docker info >nul 2>&1 && set "HAS_DOCKER=1"
)

if "!HAS_DOCKER!"=="1" (
  echo [1/3] Docker available — starting postgres + redis containers...
  docker compose up -d postgres redis
  if errorlevel 1 (
    echo [ERROR] docker compose failed.
    pause
    exit /b 1
  )
  echo [2/3] Waiting for Postgres...
  set READY=0
  for /L %%i in (1,1,30) do (
    docker compose exec -T postgres pg_isready -U postgres >nul 2>&1
    if not errorlevel 1 (
      set READY=1
      goto :ready
    )
    timeout /t 2 /nobreak >nul
  )
  :ready
  if "!READY!"=="0" echo [WARN] pg_isready timed out — trying db:push anyway...
) else (
  echo [1/3] Docker not running — trying Windows PostgreSQL service...
  sc query postgresql-x64-17 >nul 2>&1
  if not errorlevel 1 (
    echo        Found service postgresql-x64-17
    net start postgresql-x64-17
    if errorlevel 1 (
      echo [ERROR] Could not start PostgreSQL service.
      echo        Right-click START-DB.bat → Run as administrator
      echo        OR install/start Docker Desktop and retry.
      pause
      exit /b 1
    )
  ) else (
    echo [ERROR] No Docker and no postgresql-x64-17 service.
    echo        Install Docker Desktop OR PostgreSQL, then retry.
    echo        Needed: DATABASE_URL ...@localhost:5432/flipkart_suite
    pause
    exit /b 1
  )
  echo [2/3] Ensure database flipkart_suite exists ^(create if missing^)...
  if exist "%ProgramFiles%\PostgreSQL\17\bin\psql.exe" (
    "%ProgramFiles%\PostgreSQL\17\bin\psql.exe" -U postgres -h 127.0.0.1 -tc "SELECT 1 FROM pg_database WHERE datname='flipkart_suite'" | findstr /r "1" >nul
    if errorlevel 1 (
      "%ProgramFiles%\PostgreSQL\17\bin\psql.exe" -U postgres -h 127.0.0.1 -c "CREATE DATABASE flipkart_suite;"
    )
  )
  echo        Also start Redis if your .env uses REDIS_URL ^(Docker redis or local Redis^).
)

if not exist ".env" (
  echo Creating .env from .env.example ...
  copy /Y ".env.example" ".env" >nul
)

echo [3/3] Prisma db:push ^(schema sync, includes AccountType.Rediff^)...
call npm run db:push
if errorlevel 1 (
  echo [ERROR] db:push failed.
  echo        Check .env DATABASE_URL and that Postgres accepts password "postgres"
  echo        ^(Docker compose default^). Windows Postgres may use a different password.
  pause
  exit /b 1
)

echo.
echo  ============================================================
echo   DB READY
echo  ============================================================
echo   Next: team\PULL-AND-RUN.bat
echo  ============================================================
pause
