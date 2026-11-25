# Optional: runs the mobile app with Expo (scan the QR code with the Expo Go app on a phone on the same Wi-Fi).
. (Join-Path $PSScriptRoot "common.ps1")
$ip = Write-EnvFiles
Start-Process cmd.exe -ArgumentList "/k", "title ERP Mobile - Expo && cd /d `"$Mobile`" && npx.cmd expo start --lan"
