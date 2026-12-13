@echo off
REM ============================================================
REM  Salonyar - FIRST-TIME setup (run only once)
REM  Connects this folder to your empty GitHub repository "salonyar"
REM  and uploads the code. GitHub may open a browser window:
REM  sign in there yourself. Never force-pushes.
REM ============================================================
chcp 65001 >nul
cd /d "%~dp0"
title Salonyar first-time setup

where git >nul 2>nul || (echo [X] Git is not installed. Install it from https://git-scm.com and run this again. & goto fail)
where npm >nul 2>nul || (echo [X] Node.js is not installed. Install the LTS version from https://nodejs.org and run this again. & goto fail)

if exist ".git" (
  echo This folder is already connected to Git. Use DEPLOY.bat to publish.
  goto done
)

echo Moving old files from the first (Gemini) version into _to_delete ...
if not exist "_to_delete" mkdir "_to_delete"
if exist "src\app\api" move "src\app\api" "_to_delete\old-api" >nul
if exist "src\app\s\[slug]" move "src\app\s\[slug]" "_to_delete\old-s-slug" >nul
if exist "src\lib\db.ts" move "src\lib\db.ts" "_to_delete\old-db.ts" >nul
if exist ".next" rmdir /s /q ".next"
echo.
set GHUSER=aminrahmani95-source
echo GitHub account: %GHUSER%

git init -b main || goto fail
git config user.name >nul 2>nul || git config user.name "%GHUSER%"
git config user.email >nul 2>nul || git config user.email "%GHUSER%@users.noreply.github.com"
git add -A
git reset -q -- .env .env.local .env.production .env.development 2>nul
git reset -q -- "*-backup-*" "*.zip" "*.bak" 2>nul
git commit -q -m "Salonyar: first version" || goto fail
git remote add origin https://github.com/%GHUSER%/salonyar.git || goto fail
echo Uploading code to GitHub (sign in if a window opens)...
git push -u origin main
if errorlevel 1 (
  echo [X] Upload failed. Is the repository "salonyar" created and EMPTY (no README)?
  goto fail
)

:done
echo.
echo ============================================================
echo   DONE. Now double-click DEPLOY.bat to publish the website.
echo ============================================================
pause
exit /b 0

:fail
echo.
echo   [X] STOPPED. Take a screenshot of this window and send it to Claude.
pause
exit /b 1
