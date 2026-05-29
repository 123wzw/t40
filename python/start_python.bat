@echo off
echo ========================================
echo  NeRF Python AI Service
echo ========================================
echo.
echo Checking Python environment...
python --version
echo.
echo Installing dependencies...
pip install -r requirements.txt
echo.
echo Starting FastAPI server on port 8000...
echo.
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
pause
