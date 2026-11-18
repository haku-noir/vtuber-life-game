@echo off
rem Open VTuber-life: start the local server and the default browser (UI D12).
chcp 65001 >nul
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo Node が見つかりません。Node 22 以上を入れてから、もう一度開いてください。
  pause
  exit /b 1
)
node tools\serve.js --open
if errorlevel 1 pause
