#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "=================================================="
echo "  AutoCut Studio - Local Launch"
echo "=================================================="

if ! command -v node >/dev/null 2>&1; then
  echo "[خطأ] لم يتم العثور على Node.js في النظام."
  echo "السبب: يتطلب تشغيل خادم AutoCut Studio وجود Node.js 22.0.0 أو أحدث."
  echo "الحل:"
  if [[ "$OSTYPE" == "darwin"* ]]; then
    echo "  brew install node"
  else
    echo "  استخدم nvm (nvm install 22) أو مدير حزم نظامك."
  fi
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if (( NODE_MAJOR < 22 )); then
  echo "[تحذير] إصدار Node.js الحالي ($(node -v)) أقدم من 22.0.0. يُنصح بالترقية إلى v22+."
fi

if [[ ! -d "node_modules" ]]; then
  echo "[إعداد] جارٍ تثبيت حزم المشروع للمرة الأولى..."
  npm install
fi

export HOST="127.0.0.1"
export PORT="8000"
URL="http://127.0.0.1:8000"

echo "[تشغيل] بدء خادم AutoCut Studio على $URL ..."

(
  sleep 2
  if command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$URL" >/dev/null 2>&1 || true
  elif command -v open >/dev/null 2>&1; then
    open "$URL" >/dev/null 2>&1 || true
  fi
) &

exec npx tsx server.ts
