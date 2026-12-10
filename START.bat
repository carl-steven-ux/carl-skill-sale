@echo off
title Carl Skill Sale
cd /d "%~dp0"

echo ============================================
echo   CARL SKILL SALE - pagsisimula
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [PROBLEMA] Wala pang Node.js sa computer mo.
  echo.
  echo  1. Pumunta sa:  https://nodejs.org
  echo  2. I-download ang "LTS" version
  echo  3. I-install (Next, Next, Install lang)
  echo  4. Pagkatapos, i-double-click ulit itong START.bat
  echo.
  pause
  exit /b
)

if not exist node_modules (
  echo Nag-iinstall ng mga kailangan... ^(isang beses lang ito^)
  call npm install
  echo.
)

echo Sinisimulan ang website...
echo.
echo   WEBSITE :  http://localhost:3000
echo   ADMIN   :  http://localhost:3000/admin
echo   Password:  tingnan ang .env  ^(ADMIN_TOKEN^)
echo.
echo  ^(Huwag isara itong itim na window habang ginagamit ang site^)
echo.

start "" http://localhost:3000
node server/index.js
pause
