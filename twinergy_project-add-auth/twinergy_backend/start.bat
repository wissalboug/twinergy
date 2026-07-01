@echo off
cd /d "%~dp0"
echo Starting Twinergy backend...
"C:\Users\laptop caba\anaconda3\python.exe" -m uvicorn main:app --host 0.0.0.0 --port 8000
pause
