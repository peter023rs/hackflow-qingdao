@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "UV_BIN=uv.exe"
where uv.exe >nul 2>&1 && goto sync
set "UV_BIN=%LOCALAPPDATA%\ResearchVault\uv-0.14.0\uv.exe"
if exist "%UV_BIN%" goto sync
echo Downloading uv for Windows...
powershell.exe -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $arch=$env:PROCESSOR_ARCHITECTURE; if($env:PROCESSOR_ARCHITEW6432){$arch=$env:PROCESSOR_ARCHITEW6432}; switch($arch){ 'ARM64' {$target='aarch64'; $sha='8499027486706f43a068b484e8ff22cc2eafe84d9207da46de848832544ff404'} 'AMD64' {$target='x86_64'; $sha='4599e5fcab7f4eb1c1524c2ead0a95f825971b5d32015cdc22477193b4b7e27f'} default {throw '64-bit Windows required'} }; $dir=Split-Path $env:UV_BIN; New-Item -ItemType Directory -Force -Path $dir | Out-Null; $zip=Join-Path $dir 'uv.zip'; Invoke-WebRequest -UseBasicParsing -Uri ('https://github.com/astral-sh/uv/releases/download/0.14.0/uv-'+$target+'-pc-windows-msvc.zip') -OutFile $zip; if((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $sha){throw 'uv checksum mismatch'}; Expand-Archive -Force -LiteralPath $zip -DestinationPath $dir; Remove-Item -LiteralPath $zip"
if errorlevel 1 goto failed
:sync
set "RV_EXTRA=--inexact"
for %%A in (%*) do if /I "%%~A"=="--semantic" set "RV_EXTRA=%RV_EXTRA% --extra semantic"
for %%A in (%*) do if /I "%%~A"=="--rag" set "RV_EXTRA=%RV_EXTRA% --extra rag"
"%UV_BIN%" sync --locked --python 3.12 %RV_EXTRA%
if errorlevel 1 goto failed
".venv\Scripts\python.exe" -m researchvault.launcher setup %*
if errorlevel 1 goto failed
exit /b 0
:failed
echo Setup failed. Check the error above and run setup.cmd again.
if not defined CI pause
exit /b 1
