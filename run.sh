#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "============================================================"
echo "  VideoShow Studio | فيديو شو ستوديو - تشغيل وتثبيت بضغطة واحدة"
echo "============================================================"
echo ""

# 1) Auto-check / install Node.js 22+
if ! command -v node >/dev/null 2>&1; then
  echo "[إعداد 1/4] لم يتم العثور على Node.js — جارٍ محاولة التثبيت التلقائي..."
  if [[ "$OSTYPE" == "darwin"* ]] && command -v brew >/dev/null 2>&1; then
    brew install node
  else
    echo "[خطأ] لم يتم العثور على Node.js في النظام."
    echo "السبب: يتطلب VideoShow Studio وجود Node.js 22.0.0 أو أحدث للتشغيل."
    echo "الحل: ثبّت Node.js 22+ (مثلاً عبر nvm install 22 أو brew install node) ثم أعد تشغيل ./run.sh."
    exit 1
  fi
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if (( NODE_MAJOR < 22 )); then
  echo "[تحذير] إصدار Node.js الحالي ($(node -v)) أقدم من 22.0.0. يُنصح بالترقية إلى v22+."
fi

# 2) Auto-install npm dependencies if extracted fresh or incomplete
if [[ ! -d "node_modules/tsx" || ! -d "node_modules/express" ]]; then
  echo "[إعداد 2/4] جارٍ تسطيب حزم المشروع بعد فك الضغط للمرة الأولى..."
  npm install --no-audit --no-fund
fi

# 3) Auto-bootstrap folders, local engines, Python venv, and device tool bindings
echo "[إعداد 3/4] جارٍ تهيئة الأداة والتعرف على أدوات الجهاز تلقائياً..."
npx tsx server/bootstrap.ts || echo "[تحذير] حدث تنبيه أثناء الفحص الأولي — يمكنك المتابعة وإكمال أي أداة من داخل التطبيق."

# 4) Start VideoShow Studio on dedicated non-conflicting port (8120+)
export HOST="127.0.0.1"
export PORT="8120"
export AUTO_PORT="1"
export AUTO_OPEN_BROWSER="1"

echo ""
echo "[تشغيل 4/4] بدء تشغيل VideoShow Studio وفتح المتصفح تلقائياً..."
exec npx tsx server.ts
