@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if not exist ".venv\Scripts\python.exe" (
  call setup.cmd
  if errorlevel 1 exit /b 1
)
".venv\Scripts\python.exe" -m researchvault.launcher start %*
if errorlevel 1 (
  if not defined CI pause
  exit /b 1
)
