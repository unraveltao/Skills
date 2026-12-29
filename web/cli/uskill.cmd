@echo off
setlocal
if exist "%~dp0runtime\node.exe" (
  "%~dp0runtime\node.exe" "%~dp0app\cli\uskill.js" %*
) else (
  node "%~dp0uskill.ts" %*
)
exit /b %errorlevel%
