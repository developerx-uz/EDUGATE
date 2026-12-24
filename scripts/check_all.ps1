$ErrorActionPreference = "Stop"

Write-Host "=== 1. Python syntax check ===" -ForegroundColor Cyan
& .venv\Scripts\python.exe -m py_compile `
    apps\api\app\main.py `
    apps\api\alembic\env.py `
    apps\bot\main.py `
    apps\bot\config.py `
    apps\bot\handlers\admin.py `
    apps\bot\handlers\order.py `
    apps\bot\handlers\parent.py `
    apps\bot\services\api.py

Write-Host "=== 2. Web build (apps/web) ===" -ForegroundColor Cyan
Push-Location apps\web
try {
    npm run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
    Pop-Location
}

Write-Host "=== 3. Pytest ===" -ForegroundColor Cyan
& .venv\Scripts\pytest.exe -v
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "=== ALL CHECKS PASSED ===" -ForegroundColor Green
