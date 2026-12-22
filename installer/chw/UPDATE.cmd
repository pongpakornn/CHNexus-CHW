@echo off
rem Starts scripts\update.ps1 with administrator rights. Keep this file in the package folder.
setlocal DisableDelayedExpansion
title CHR-Nexus - UPDATE
set "CHW_SELF=%~f0"
set "CHW_ARGS=%*"
set "CHW_PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%~dp0scripts\update.ps1" goto missing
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
"%CHW_PS%" -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\update.ps1" %*
set "CHW_EXIT=%ERRORLEVEL%"
echo.
set "CHW_VERDICT=UPDATE NOT COMPLETED - read the messages above. Logs: C:\ProgramData\CHR-Nexus\logs"
if "%CHW_EXIT%"=="0" set "CHW_VERDICT=UPDATE OK"
if "%CHW_EXIT%"=="2" set "CHW_VERDICT=UPDATE OK - BACKUP FILE NOT VERIFIED"
if "%CHW_EXIT%"=="3" set "CHW_VERDICT=UPDATE DONE - FIREWALL RULE MISSING, other PCs may not reach the web"
echo %CHW_VERDICT%
pause
exit /b %CHW_EXIT%

:missing
echo File not found: scripts\update.ps1
echo Extract the whole ZIP first, for example to the Desktop of the administrator, and run this file from there.
pause
exit /b 1
