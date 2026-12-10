@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    where py >nul 2>nul
    if errorlevel 1 (
        python -c "import sys; sys.exit(sys.version_info[:2] != (3,12))"
        if errorlevel 1 (
            echo Install Python 3.12 for Windows, then run again.
            pause
            exit /b 1
        )
        python -m venv ".venv"
    ) else (
        py -3.12 -m venv ".venv"
    )
    if errorlevel 1 goto fail
)
if not exist ".venv\.meowbot-0.2-ready" (
    ".venv\Scripts\python.exe" -m pip install -r requirements.txt
    if errorlevel 1 goto fail
    echo ok>".venv\.meowbot-0.2-ready"
)
".venv\Scripts\python.exe" run.py %*
if errorlevel 1 goto fail
exit /b 0
:fail
echo MeowBot could not start. See the message above.
pause
exit /b 1
