@echo off
REM ============================================================
REM  Salonyar - one-click publish
REM  Double-click this file. It saves local changes to GitHub,
REM  checks that everything builds, and publishes the website.
REM  It never force-pushes and never touches the database.
REM ============================================================
chcp 65001 >nul
cd /d "%~dp0"
title Salonyar publish

where git >nul 2>nul || (echo [X] Git is not installed on this computer. & goto fail)
where npm >nul 2>nul || (echo [X] Node.js / npm is not installed on this computer. & goto fail)
if not exist ".git" (
  echo [X] This folder is not connected to GitHub yet. Double-click FIRST_SETUP.bat first.
  goto fail
)

echo Moving old files from the first (Gemini) version into _to_delete ...
if not exist "_to_delete" mkdir "_to_delete"
if exist "src\app\api" move "src\app\api" "_to_delete\old-api" >nul
if exist "src\app\s\[slug]" move "src\app\s\[slug]" "_to_delete\old-s-slug" >nul
if exist "src\lib\db.ts" move "src\lib\db.ts" "_to_delete\old-db.ts" >nul
if exist ".next" rmdir /s /q ".next"
echo.
echo [1/7] Saving local changes...
git add -A
git reset -q -- .env .env.local .env.production .env.development 2>nul
git reset -q -- "*-backup-*" "*.zip" "*.bak" 2>nul
git diff --cached --quiet
if errorlevel 1 (
  git commit -q -m "Update from Claude (local changes)" || goto fail
  echo       saved.
) else (
  echo       nothing new to save.
)

echo [2/7] Getting latest version from GitHub...
git pull --rebase origin main
if errorlevel 1 (
  echo [X] Could not merge with GitHub. Nothing was published.
  git rebase --abort >nul 2>nul
  goto fail
)

echo [3/7] Installing packages (can take a few minutes)...
call npm ci
if errorlevel 1 goto fail

echo [4/7] Type check...
call npx tsc --noEmit
if errorlevel 1 goto fail

echo [5/7] Automatic tests...
call npx vitest run
if errorlevel 1 goto fail

echo [6/7] Sending code to GitHub...
git push origin main
if errorlevel 1 goto fail

echo [7/7] Building and publishing the website...
call npm run deploy
if errorlevel 1 goto fail

echo.
echo ============================================================
echo   DONE. The site will update in 1-2 minutes:
for /f "tokens=*" %%u in ('git remote get-url origin') do set REMOTE=%%u
echo   %REMOTE%
echo   (address of the site: https://YOUR-GITHUB-NAME.github.io/salonyar/)
echo ============================================================
for /f %%h in ('git rev-parse --short HEAD') do echo   commit: %%h
echo.
pause
exit /b 0

:fail
echo.
echo ============================================================
echo   [X] STOPPED. Nothing broken on the live site.
echo   Take a screenshot of this window and send it to Claude.
echo ============================================================
echo.
pause
exit /b 1
