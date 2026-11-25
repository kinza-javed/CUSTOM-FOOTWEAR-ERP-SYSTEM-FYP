# Starts the API (port 8000) and the web app (port 3000) in their own windows and opens the browser.
# Close those two windows to stop the ERP.
. (Join-Path $PSScriptRoot "common.ps1")
if (-not (Test-Path $VenvPy)) { Write-Host "Run setup.cmd first."; Read-Host "Press Enter to close"; exit 1 }
$ip = Write-EnvFiles
Start-Process cmd.exe -ArgumentList "/k", "title ERP API (close to stop) && cd /d `"$Backend`" && .venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000"
$env:PORT = "3000"; $env:HOSTNAME = "0.0.0.0"
Start-Process cmd.exe -ArgumentList "/k", "title ERP Web (close to stop) && cd /d `"$Frontend`" && npm.cmd start"
Start-Sleep -Seconds 8
Start-Process "http://localhost:3000"
Set-Content -Encoding ASCII (Join-Path $PSScriptRoot "start-log.txt") @(
  "Started $(Get-Date -Format s)",
  "Web app: http://localhost:3000",
  "Phone server address: http://${ip}:8000/api/v1")
