@echo off
:: Shared helpers for team\*.bat
:: Usage from other bats:  call "%~dp0_common.bat"
:: Adds Docker Desktop bin to PATH (often missing when double-clicking .bat).

if exist "%ProgramFiles%\Docker\Docker\resources\bin\docker.exe" (
  set "PATH=%PATH%;%ProgramFiles%\Docker\Docker\resources\bin"
)
if exist "%LOCALAPPDATA%\Programs\Docker\Docker\resources\bin\docker.exe" (
  set "PATH=%PATH%;%LOCALAPPDATA%\Programs\Docker\Docker\resources\bin"
)

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
cd /d "%REPO_ROOT%"
