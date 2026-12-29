@echo off
cd /d "%~dp0"
set PY=py -3
%PY% --version >nul 2>&1 || set PY=python
%PY% --version >nul 2>&1 || (echo Python install karein: https://python.org ^(Add to PATH tick karein^) & pause & exit /b 1)
if not exist .venv-win %PY% -m venv .venv-win
call .venv-win\Scripts\activate.bat
if not exist .venv-win\ready (
  python -m pip install flask pandas numpy "scikit-learn>=1.4" || (echo Install fail hua. Internet check karein. & pause & exit /b 1)
  echo ok> .venv-win\ready
)
python server.py
pause