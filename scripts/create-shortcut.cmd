@echo off
rem Double-click: create a "CHR-Nexus" shortcut (with logo) on this computer's Desktop
set "URL="
set /p URL="CHR-Nexus link (e.g. http://SERVER-NAME:3000): "
if "%URL%"=="" (echo No link entered. & pause & exit /b 1)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0create-shortcut.ps1" -Url "%URL%"
pause
