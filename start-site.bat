@echo off
setlocal EnableExtensions
cd /d "%~dp0"

rem --- Locate Node.js / npm -------------------------------------------------
set "NODE_EXE=C:\Users\User\nodejs\node.exe"
if not exist "%NODE_EXE%" (
  where node >nul 2>&1
  if errorlevel 1 goto :no_node
  for /f "delims=" %%p in ('where node') do set "NODE_EXE=%%p"
)

for %%d in ("%NODE_EXE%") do set "NODE_BIN_DIR=%%~dpd"
set "NPM_CMD=%NODE_BIN_DIR%npm.cmd"
if not exist "%NPM_CMD%" (
  where npm >nul 2>&1
  if errorlevel 1 goto :no_npm
  for /f "delims=" %%p in ('where npm') do set "NPM_CMD=%%p"
)

set "PATH=%NODE_BIN_DIR%;%PATH%"

rem --- If the site is already up, just open it ------------------------------
set "HTTP_CODE=000"
for /f %%s in ('curl.exe -s -o NUL -w "%%{http_code}" --max-time 3 http://localhost:3000/ru 2^>NUL') do set "HTTP_CODE=%%s"
if "%HTTP_CODE%"=="200" (
  echo Server is already running. Opening http://localhost:3000/ru
  start "" http://localhost:3000/ru
  exit /b 0
)

powershell -NoProfile -Command "$c = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue; if ($c) { exit 1 } else { exit 0 }"
if errorlevel 1 (
  echo ERROR: port 3000 is occupied by another process. Stop it and try again.
  echo You can find it with:
  echo   netstat -ano ^| findstr :3000
  pause
  exit /b 1
)

rem --- Install / build only when needed -------------------------------------
if not exist "node_modules" (
  echo Installing dependencies, please wait...
  call "%NPM_CMD%" ci
  if errorlevel 1 goto :failed
)

if not exist ".next\BUILD_ID" (
  echo Building production bundle, please wait...
  call "%NPM_CMD%" run build
  if errorlevel 1 goto :failed
)

echo.
echo   CLOTHES - starting...
echo   Storefront: http://localhost:3000/ru
echo   Admin panel: http://localhost:3000/admin/login
echo   Mode: demo by default; add --supabase to use .env.local
echo   Keep this window open. Close it to stop the server.
echo.

rem Open the browser after the server has had time to boot
start "" /min powershell -NoProfile -Command "Start-Sleep -Seconds 5; Start-Process 'http://localhost:3000/ru'"

"%NODE_EXE%" "scripts\start-site.mjs" start %*

echo.
echo Server stopped.
pause
exit /b 0

:no_node
echo ERROR: Node.js was not found. Install Node 18.18+ or add it to PATH.
pause
exit /b 1

:no_npm
echo ERROR: npm was not found next to Node.js.
pause
exit /b 1

:failed
echo ERROR: startup preparation failed.
pause
exit /b 1
