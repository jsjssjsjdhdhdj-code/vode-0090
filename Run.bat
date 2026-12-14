@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title AutoCut Studio

echo ==================================================
echo   AutoCut Studio - Local Launch
echo ==================================================

where node >nul 2>&1
if errorlevel 1 (
  echo [خطأ] لم يتم العثور على Node.js في النظام.
  echo السبب: يتطلب تشغيل خادم AutoCut Studio وجود Node.js 22.0.0 أو أحدث.
  echo الحل: نفّذ الأمر التالي أو نزّله من https://nodejs.org ثم أعد المحاولة:
  echo   winget install OpenJS.NodeJS.LTS
  pause
  exit /b 1
)

for /f "tokens=1 delims=." %%a in ('node -v') do set NODE_RAW=%%a
set NODE_MAJOR=%NODE_RAW:v=%
if %NODE_MAJOR% LSS 22 (
  echo [تحذير] إصدار Node.js الحالي أقدم من 22.0.0. يُنصح بالتحديث عبر:
  echo   winget install OpenJS.NodeJS.LTS
)

if not exist "node_modules" (
  echo [إعداد] جارٍ تثبيت حزم المشروع للمرة الأولى...
  call npm install
  if errorlevel 1 (
    echo [خطأ] فشل تثبيت الحزم عبر npm install.
    pause
    exit /b 1
  )
)

set HOST=127.0.0.1
set PORT=8000
echo [تشغيل] بدء خادم AutoCut Studio على http://127.0.0.1:8000 ...

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://127.0.0.1:8000"
npx tsx server.ts
pause
