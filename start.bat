@echo off
setlocal
title Mui UI Library
cd /d "%~dp0web" || goto PROJECT_ERROR
if not exist "package.json" goto PROJECT_ERROR

where node.exe >nul 2>nul || goto NONODE
where npm.cmd >nul 2>nul || goto NONODE
if exist "node_modules\.bin\vite.cmd" goto START

echo [Mui] Installing dependencies. Please wait...
call npm.cmd install --no-audit --no-fund
if errorlevel 1 goto INSTALL_ERROR

:START
rem Windows can reserve entire port ranges. Vite only retries EADDRINUSE.
set "MUI_PORT="
for /f %%P in ('node.exe -e "const net=require('net'); const ports=[5173,6197,0]; function probe(){const s=net.createServer(); s.once('error',()=>{if(ports.length)probe()}); s.listen(ports.shift(),'127.0.0.1',()=>{console.log(s.address().port);s.close()})} probe()"') do set "MUI_PORT=%%P"
if not defined MUI_PORT goto PORT_ERROR

echo [Mui] Keep this window open. Close it to stop the server.
call npm.cmd run dev -- --host 127.0.0.1 --port %MUI_PORT% --open
if errorlevel 1 goto SERVER_ERROR
exit /b 0

:PROJECT_ERROR
echo [ERROR] Cannot find the web project next to start.bat.
goto FAIL

:NONODE
echo [ERROR] Node.js or npm missing from PATH. Install the current Node.js LTS from https://nodejs.org
goto FAIL

:INSTALL_ERROR
echo [ERROR] Dependency installation failed. See the npm output above.
goto FAIL

:PORT_ERROR
echo [ERROR] Cannot bind a local TCP port on 127.0.0.1.
goto FAIL

:SERVER_ERROR
echo [ERROR] Mui dev server failed. See the error above.

:FAIL
pause
exit /b 1
