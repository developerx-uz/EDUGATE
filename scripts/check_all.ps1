$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Python = Join-Path $Root ".venv\Scripts\python.exe"

if (-not (Test-Path $Python)) { $Python = "python" }

Push-Location $Root
try {
    Write-Host "=== 1. Python syntax check ===" -ForegroundColor Cyan
    & $Python -m py_compile `
        apps\api\app\main.py `
        apps\api\alembic\env.py `
        apps\bot\main.py `
        apps\bot\config.py `
        apps\bot\handlers\admin.py `
        apps\bot\handlers\order.py `
        apps\bot\handlers\parent.py `
        apps\bot\services\api.py
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "=== 2. Web build (apps/web) ===" -ForegroundColor Cyan
    Push-Location apps\web
    try {
        npm run build
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    } finally {
        Pop-Location
    }

    Write-Host "=== 3. Pytest ===" -ForegroundColor Cyan
    & $Python -m pytest -v
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "=== ALL CHECKS PASSED ===" -ForegroundColor Green
} finally {
    Pop-Location
}
