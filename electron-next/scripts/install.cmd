@echo off
setlocal
chcp 65001 >nul
title Xiaochao Installer
echo Starting Xiaochao installer...
set "installer=host116\install-host.ps1"
if /i "%~1"=="-TargetDirectory" set "installer=install.ps1"
if /i "%~1"=="-ArchivePath" set "installer=install.ps1"
set "progress="
if /i "%installer%"=="install.ps1" set "progress=-ShowProgress"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0%installer%" %progress% %*
set "xcInstallExit=%errorlevel%"
chcp 65001 >nul
echo.
if not "%xcInstallExit%"=="0" echo Installation failed. Exit code: %xcInstallExit%. See the error above.
if not defined XC_RELEASE_NO_PAUSE pause
exit /b %xcInstallExit%
