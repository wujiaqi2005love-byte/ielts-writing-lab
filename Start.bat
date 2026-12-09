@echo off
setlocal
pushd "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start.ps1" %*
set "LAB_EXIT=%ERRORLEVEL%"
popd
if not "%LAB_EXIT%"=="0" pause
exit /b %LAB_EXIT%
