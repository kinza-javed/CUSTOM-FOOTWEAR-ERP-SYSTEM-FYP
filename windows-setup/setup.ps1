# One-time setup of the ERP on this computer: Python packages, database with demo data,
# a test login, and the web and mobile packages. Safe to run again. Log: setup-log.txt
$ErrorActionPreference = "Continue"
$env:PYTHONUTF8 = "1"
Start-Transcript -Path (Join-Path $PSScriptRoot "setup-log.txt") -Force | Out-Null
. (Join-Path $PSScriptRoot "common.ps1")
try {
  $py = Find-Python
  if (-not $py) { throw "Python 3.12 or 3.13 not found. Install it from python.org (tick 'Add python.exe to PATH') and run setup again." }
  if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw "Node.js not found. Install Node.js 22 LTS or newer from nodejs.org and run setup again." }
  Write-Host "Python: $py"
  Write-Host "Node:   $(node --version)"
  $ip = Write-EnvFiles
  Write-Host "Wi-Fi address: $ip"

  Set-Location $Backend
  if (-not (Test-Path $VenvPy)) { Step "Create Python environment" { & $py -m venv .venv } }
  Step "Install API packages" { & $VenvPy -m pip install --disable-pip-version-check -q -r requirements.txt }
  Step "Create / update database" { & $VenvPy manage.py migrate --noinput }

  $login = Join-Path $PSScriptRoot "LOGIN.txt"
  if (-not (Test-Path $login)) {
    $email = "owner@footwear-erp.test"
    $chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"
    $pw = "Erp-" + (-join (1..10 | ForEach-Object { $chars[(Get-Random -Maximum $chars.Length)] })) + "-26!"
    $env:DJANGO_SUPERUSER_EMAIL = $email
    $env:DJANGO_SUPERUSER_PASSWORD = $pw
    $env:DJANGO_SUPERUSER_FIRST_NAME = "Owner"
    Step "Create test login" { & $VenvPy manage.py createsuperuser --noinput }
    Remove-Item Env:DJANGO_SUPERUSER_PASSWORD
    Set-Content -Encoding ASCII $login @(
      "Custom Footwear ERP - local test login (web app and mobile app)",
      "Email:    $email",
      "Password: $pw",
      "",
      "This file stays on this computer (it is not committed to git).",
      "Change the password after signing in: Settings > Change password.")
    Step "Load demo data" { & $VenvPy manage.py seed_demo --user $email }
  } else { Write-Host "Test login already exists (LOGIN.txt) - demo data left as it is." }

  Set-Location $Frontend
  Step "Install web app packages" { & npm.cmd ci --no-audit --no-fund }
  Step "Build web app" { & npm.cmd run build }

  Set-Location $Mobile
  Step "Install mobile app packages" { & npm.cmd ci --no-audit --no-fund }

  Write-Host ""
  Write-Host "SETUP-DONE  -  now double-click start-erp.cmd" -ForegroundColor Green
} catch {
  Write-Host "SETUP-ERROR: $_" -ForegroundColor Red
} finally {
  Stop-Transcript | Out-Null
  Read-Host "Press Enter to close"
}
