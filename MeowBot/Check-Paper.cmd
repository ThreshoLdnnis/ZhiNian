@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Start MeowBot first.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" -m tools.field_check
pause
