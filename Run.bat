@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
cd /d "%~dp0"
title VideoShow Studio - فيديو شو ستوديو

echo ============================================================
echo   VideoShow Studio ^| فيديو شو ستوديو - تشغيل وتثبيت بضغطة واحدة
echo ============================================================
echo.

REM 1) Auto-check / install Node.js 22+
where node >nul 2>&1
if errorlevel 1 (
  echo [إعداد 1/4] لم يتم العثور على Node.js — جارٍ التثبيت التلقائي عبر winget...
  where winget >nul 2>&1
  if errorlevel 1 (
    echo [خطأ] لم يتم العثور على Node.js أو أداة winget على الجهاز.
    echo السبب: يتطلب VideoShow Studio وجود Node.js 22.0.0 أو أحدث للتشغيل.
    echo الحل: نزّل Node.js LTS من https://nodejs.org ثم أعد تشغيل Run.bat.
    pause
    exit /b 1
  )
  winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
  set "PATH=%ProgramFiles%\nodejs;%LOCALAPPDATA%\Programs\nodejs;%PATH%"
  where node >nul 2>&1
  if errorlevel 1 (
    echo [تنبيه] تم تثبيت Node.js! أغلق هذه النافذة وأعد فتح Run.bat ليقرأ النظام المسار الجديد.
    pause
    exit /b 0
  )
)

set "NODE_RAW="
for /f "tokens=1 delims=." %%a in ('node -v 2^>nul') do set "NODE_RAW=%%a"
set "NODE_MAJOR=%NODE_RAW:v=%"
if defined NODE_MAJOR if %NODE_MAJOR% LSS 22 (
  echo [تحذير] إصدار Node.js الحالي أقدم من 22.0.0. جارٍ التحديث التلقائي عبر winget...
  where winget >nul 2>&1
  if not errorlevel 1 (
    winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    set "PATH=%ProgramFiles%\nodejs;%PATH%"
  )
)

REM 2) Auto-install npm dependencies if extracted fresh or incomplete
if not exist "node_modules\tsx" (
  echo [إعداد 2/4] جارٍ تسطيب حزم المشروع بعد فك الضغط للمرة الأولى...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [خطأ] فشل تسطيب الحزم عبر npm install.
    echo السبب: تعذر تحميل الحزم من الإنترنت أو وجود مشكلة في الصلاحيات.
    echo الحل: تأكد من اتصال الإنترنت وشغّل Run.bat كمسؤول أو نفّذ npm install يدوياً.
    pause
    exit /b 1
  )
)

REM 3) Auto-bootstrap folders, local engines, Python venv, and device tool bindings
echo [إعداد 3/4] جارٍ تهيئة الأداة والتعرف على أدوات الجهاز تلقائياً...
call npx tsx server/bootstrap.ts
if errorlevel 1 (
  echo [تحذير] حدث تنبيه أثناء الفحص الأولي — يمكنك المتابعة وإكمال أي أداة من داخل التطبيق.
)

REM 4) Start VideoShow Studio on dedicated non-conflicting port (8120+)
set "HOST=127.0.0.1"
set "PORT=8120"
set "AUTO_PORT=1"
set "AUTO_OPEN_BROWSER=1"

echo.
echo [تشغيل 4/4] بدء تشغيل VideoShow Studio وفتح المتصفح تلقائياً...
npx tsx server.ts
pause
