#!/usr/bin/env bash
set -euo pipefail

echo "=== 1. Python syntax check ==="
python3 -m py_compile \
  apps/api/app/main.py \
  apps/api/alembic/env.py \
  apps/bot/main.py \
  apps/bot/config.py \
  apps/bot/handlers/admin.py \
  apps/bot/handlers/order.py \
  apps/bot/handlers/parent.py \
  apps/bot/services/api.py

echo "=== 2. Web build (apps/web) ==="
(cd apps/web && npm run build)

echo "=== 3. Pytest ==="
pytest -v

echo "=== ALL CHECKS PASSED ==="
