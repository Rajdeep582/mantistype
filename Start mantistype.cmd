@echo off
setlocal
cd /d "%~dp0"
title mantistype
where node.exe >nul 2>nul
if errorlevel 1 (
 echo To run mantistype locally, install Node.js 24.12 or later.
 pause
 exit /b 1
)
node -e "fetch('http://127.0.0.1:4173/',{signal:AbortSignal.timeout(1200)}).then(r=>r.text()).then(t=>process.exit(t.includes('mantistype')?0:2)).catch(()=>process.exit(1))"
if not errorlevel 1 (
 if /i "%~1"=="--check" exit /b 0
 start "" "http://127.0.0.1:4173/"
 exit /b 0
)
if not exist "node_modules\mongodb\package.json" (
 call npm.cmd ci
 if errorlevel 1 goto fail
)
if not exist "dist\index.html" (
 call npm.cmd run build
 if errorlevel 1 goto fail
)
if /i "%~1"=="--check" exit /b 0
echo mantistype will open in your browser. Keep this window open while practicing.
set "PORT=4173"
call npm.cmd start -- --open
if errorlevel 1 goto fail
exit /b 0
:fail
echo mantistype could not start. See the message above.
pause
exit /b 1
