@echo off
rem Starts scripts\install-all.ps1 with administrator rights. Keep this file in the package folder.
setlocal DisableDelayedExpansion
title CHR-Nexus - INSTALL-ALL
set "CHW_SELF=%~f0"
set "CHW_ARGS=%*"
set "CHW_PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%~dp0scripts\install-all.ps1" goto missing
"%SystemRoot%\System32\fltmc.exe" >nul 2>&1
if not errorlevel 1 goto run
echo Asking for administrator rights. Please choose Yes.
"%CHW_PS%" -NoProfile -ExecutionPolicy Bypass -Command "try { Start-Process -FilePath $env:ComSpec -Verb RunAs -ArgumentList ('/c \"\"{0}\" {1}\"' -f $env:CHW_SELF, $env:CHW_ARGS) -ErrorAction Stop } catch { exit 1 }"
if not errorlevel 1 exit /b 0
echo.
echo No administrator rights. Nothing was done. Run this file again and choose Yes.
pause
exit /b 1

:run
"%CHW_PS%" -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-all.ps1" %*
set "CHW_EXIT=%ERRORLEVEL%"
echo.
pause
exit /b %CHW_EXIT%

:missing
echo File not found: scripts\install-all.ps1
echo Extract the whole ZIP first, for example to the Desktop of the administrator, and run this file from there.
pause
exit /b 1
