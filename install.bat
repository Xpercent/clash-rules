@echo off
setlocal

set "SRC=%~dp0Script.js"
set "DST=%APPDATA%\io.github.clash-verge-rev.clash-verge-rev\profiles"

if not exist "%SRC%" (
    echo [ERROR] Script.js not found in "%~dp0"
    pause
    exit /b 1
)

if not exist "%DST%" mkdir "%DST%"

copy /Y "%SRC%" "%DST%\Script.js" >nul
if errorlevel 1 (
    echo [ERROR] Failed to copy Script.js to:
    echo         %DST%
    pause
    exit /b 1
)

echo [OK] Script.js copied to:
echo      %DST%
pause
endlocal
