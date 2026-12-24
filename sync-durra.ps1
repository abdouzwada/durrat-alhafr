$ErrorActionPreference = "Stop"
$ProjectDir = "C:\Users\dell\my-project"
Set-Location $ProjectDir

$SourceHtml = "$env:USERPROFILE\Downloads\index.html"
New-Item -ItemType Directory -Force -Path "$ProjectDir\public" | Out-Null
if (Test-Path $SourceHtml) {
  Copy-Item -Path $SourceHtml -Destination "$ProjectDir\public\index.html" -Force
  Write-Host "Copied index.html to public\index.html" -ForegroundColor Green
}

$portLine = Get-Content .env -ErrorAction SilentlyContinue | Select-String '^PORT=' | Select-Object -First 1
$port = if ($portLine) { ($portLine.Line -split '=')[1].Trim() } else { "3000" }

$running = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -eq [int]$port }
if (-not $running) {
  $entry = if (Test-Path "$ProjectDir\server.js") { "server.js" } elseif (Test-Path "$ProjectDir\server\index.js") { "server\index.js" } else { "server" }
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$ProjectDir'; node $entry"
  Start-Sleep -Seconds 3
}

$state = Invoke-RestMethod -Uri "http://localhost:$port/api/site-state" -TimeoutSec 5
$preview = $state.state.apartments | Select-Object -First 3 branch, apartmentNumber, content | Out-String
$preview | Set-Clipboard
$preview
