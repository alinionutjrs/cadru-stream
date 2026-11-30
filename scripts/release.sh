#!/usr/bin/env bash
# ============================================================
# Ciclu de release CADRU STREAM — pipeline-ul canonic
#   verificări → commit → PUSH GITHUB → DEPLOY VERCEL (preview → prod)
# Folosire:  scripts/release.sh ["mesaj commit"]
# Token GitHub: se așteaptă în /tmp/gh_token (OAuth device flow,
#   chmod 600, niciodată în repo/conversație; se șterge la finalul sesiunii).
# ============================================================
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== 1. Verificări locale (typecheck + teste) =="
npm run typecheck
npm test

echo "== 2. Commit local (dacă există modificări) =="
if ! git diff --quiet || ! git diff --cached --quiet || ! git ls-files --others --exclude-standard | head -1 | grep -q .; then :; fi
if ! git diff --quiet HEAD || [ -n "$(git ls-files --others --exclude-standard)" ]; then
  git add -A
  git commit -m "${1:-Release: actualizări CADRU STREAM}"
  git log --oneline -1
else
  echo "   (nimic nou de comis)"
fi

echo "== 3. PUSH pe GitHub (alinionutjrs/cadru-stream, main) =="
if [ ! -f /tmp/gh_token ]; then
  echo "!! Lipsește /tmp/gh_token — cere autorizarea OAuth (github.com/login/device) și reia."
  exit 2
fi
export GH_TOKEN
GH_TOKEN=$(cat /tmp/gh_token)
git -c credential.helper='!f() { echo "username=x-access-token"; echo "password=$GH_TOKEN"; }; f' \
  push https://github.com/alinionutjrs/cadru-stream.git main:main
REMOTE=$(git ls-remote https://github.com/alinionutjrs/cadru-stream.git main | cut -f1)
LOCAL=$(git rev-parse HEAD)
[ "$REMOTE" = "$LOCAL" ] && echo "   ✓ GitHub = local ($LOCAL)" || { echo "   ✗ DESYNC: $REMOTE != $LOCAL"; exit 1; }

echo "== 4. Deploy Vercel — PREVIEW =="
PREV_URL=$(npx vercel --yes 2>/dev/null | tail -1)
echo "   Preview: $PREV_URL"

echo "== 5. Deploy Vercel — PRODUCȚIE =="
npx vercel deploy --prod --yes 2>/dev/null | tail -1
echo
echo "GATA — GitHub + Vercel (preview + producție) sincronizate."
