# Shared helpers for the Windows setup scripts.
$Root = Split-Path $PSScriptRoot -Parent
$Backend = Join-Path $Root "Website\backend"
$Frontend = Join-Path $Root "Website\frontend"
$Mobile = Join-Path $Root "Mobile"
$VenvPy = Join-Path $Backend ".venv\Scripts\python.exe"

function Find-Python {
  # Python 3.12 or 3.13 is required (Django 5.2). Avoid pre-release versions such as 3.15 alpha.
  foreach ($v in @("3.12", "3.13")) {
    if (Get-Command py -ErrorAction SilentlyContinue) {
      $exe = & py "-$v" -c "import sys; print(sys.executable)" 2>$null
      if ($LASTEXITCODE -eq 0 -and $exe) { return $exe.Trim() }
    }
  }
  foreach ($c in @("python", "python3")) {
    $cmd = Get-Command $c -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source -notlike "*WindowsApps*") {
      $ver = & $cmd.Source -c "import sys; print('%d.%d' % sys.version_info[:2])" 2>$null
      if ($ver -in @("3.12", "3.13")) { return $cmd.Source }
    }
  }
  return $null
}

function Get-LanIp {
  $ip = Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias "Wi-Fi*" -ErrorAction SilentlyContinue |
        Where-Object { $_.IPAddress -notlike "169.254*" } | Select-Object -First 1 -ExpandProperty IPAddress
  if (-not $ip) {
    $ip = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.PrefixOrigin -eq "Dhcp" } |
          Select-Object -First 1 -ExpandProperty IPAddress
  }
  return $ip
}

function Write-EnvFiles {
  $ip = Get-LanIp
  $hosts = "localhost,127.0.0.1,10.0.2.2"
  if ($ip) { $hosts = "$hosts,$ip" }
  $origins = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:8081,http://127.0.0.1:8081"
  if ($ip) { $origins = "$origins,http://${ip}:3000,http://${ip}:8081" }
  Set-Content -Encoding ASCII (Join-Path $Backend ".env") @(
    "# Written by windows-setup scripts for local testing. Not committed.",
    "DJANGO_DEBUG=True",
    "DJANGO_ALLOWED_HOSTS=$hosts",
    "CORS_ALLOWED_ORIGINS=$origins")
  Set-Content -Encoding ASCII (Join-Path $Frontend ".env.local") "NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1"
  $api = if ($ip) { "http://${ip}:8000/api/v1" } else { "http://10.0.2.2:8000/api/v1" }
  Set-Content -Encoding ASCII (Join-Path $Mobile ".env") "EXPO_PUBLIC_API_URL=$api"
  return $ip
}

function Step([string]$name, [scriptblock]$body) {
  Write-Host ""
  Write-Host "=== $name ===" -ForegroundColor Cyan
  & $body
  if ($LASTEXITCODE -ne 0) { throw "$name failed (exit $LASTEXITCODE)" }
}
