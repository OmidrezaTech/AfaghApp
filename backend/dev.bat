@echo off
chcp 65001 >nul
title AfaghApp Backend - Dev (SQLite)
cd /d "%~dp0"

echo.
echo   🚀 آفاق‌اپ — Backend Dev Server (SQLite - بدون نیاز به دیتابیس)
echo   ───────────────────────────────────────────────────────────────
echo   docs   : http://localhost:8000/docs
echo   health : http://localhost:8000/api/health
echo   OTP    : 12345 (فقط برای اجرای توسعه)
echo.

if exist venv\Scripts\python.exe (
  set PY=venv\Scripts\python.exe
) else (
  set PY=python
)

%PY% -m uvicorn app.main:app --reload --port 8000

pause
