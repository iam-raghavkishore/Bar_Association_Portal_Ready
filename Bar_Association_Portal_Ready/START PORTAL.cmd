@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
  echo Install Node.js version 24 or later for Windows, then double-click START PORTAL again.
  start "" "https://nodejs.org/en/download"
  pause
  exit /b 1
)
node scripts\windows-start.mjs
if errorlevel 1 pause
