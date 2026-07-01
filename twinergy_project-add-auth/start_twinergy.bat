@echo off
echo ========================================
echo    TWINERGY
echo    AI-Powered Energy Optimization
echo ========================================
echo.
echo Starting Twinergy Desktop App...
echo Please wait 20 seconds for startup...
echo.

:: ELECTRON_RUN_AS_NODE must be unset or Electron runs as plain Node
:: and the app/BrowserWindow API is unavailable
SET ELECTRON_RUN_AS_NODE=

cd /d "%~dp0frontend"
npx electron .
pause
