@echo off
echo ========================================
echo  NeRF Studio - Starting All Services
echo ========================================
echo.

echo [1/3] Starting Python AI service (port 8000)...
start "Python AI Service" cmd /k "cd python && python -m uvicorn main:app --host 0.0.0.0 --port 8000"

timeout /t 5 /nobreak >nul

echo [2/3] Starting Node.js API server (port 3001)...
start "Node.js API Server" cmd /k "npm run server:dev"

timeout /t 3 /nobreak >nul

echo [3/3] Starting frontend dev server (port 5173)...
start "Frontend Dev Server" cmd /k "npm run client:dev"

echo.
echo All services started!
echo.
echo   Frontend:     http://localhost:5173
echo   Node API:     http://localhost:3001
echo   Python API:   http://localhost:8000
echo   API Docs:     http://localhost:8000/docs
echo.
echo Press any key to exit...
pause >nul
