#Requires -Version 5.1
[CmdletBinding()]
param(
    [string]$ProjectRoot = "C:\Users\dell\my-project",
    [string]$EntryFile = "server.js",
    [string]$EnvFile = ".env",
    [string]$HealthUrl = "",
    [int]$MaxRestartsPerWindow = 5,
    [int]$WindowSeconds = 300,
    [int]$BaseBackoffSeconds = 3,
    [int]$MaxBackoffSeconds = 60,
    [int]$MaxLogSizeMB = 10,
    [switch]$StopExisting
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $ProjectRoot -PathType Container)) {
    throw "Project directory not found: $ProjectRoot"
}
Set-Location -LiteralPath $ProjectRoot

$entryPath = Join-Path $ProjectRoot $EntryFile
if (-not (Test-Path -LiteralPath $entryPath -PathType Leaf)) {
    throw "Entry file not found: $entryPath"
}

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    throw "Node.js is not installed or not in PATH."
}

$logsDir = Join-Path $ProjectRoot "logs"
New-Item -ItemType Directory -Force -Path $logsDir | Out-Null

$outLog = Join-Path $logsDir "server-out.log"
$errLog = Join-Path $logsDir "server-err.log"
$supLog = Join-Path $logsDir "supervisor.log"
$lockFile = Join-Path $logsDir "server-supervisor.lock"

function Write-SupervisorLog {
    param([string]$Level, [string]$Message)
    $stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss.fff zzz"
    $line = "[$stamp] [$Level] $Message"
    Add-Content -LiteralPath $supLog -Value $line -Encoding UTF8
    Write-Host $line
}

function Rotate-LogIfLarge {
    param([string]$Path, [int]$MaxMB)
    if (-not (Test-Path -LiteralPath $Path)) { return }
    $sizeMB = (Get-Item -LiteralPath $Path).Length / 1MB
    if ($sizeMB -ge $MaxMB) {
        $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
        Move-Item -LiteralPath $Path -Destination "$Path.$stamp.bak" -Force
    }
}

if (Test-Path -LiteralPath $lockFile) {
    $existingPid = Get-Content -LiteralPath $lockFile -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($existingPid -and (Get-Process -Id $existingPid -ErrorAction SilentlyContinue)) {
        if ($StopExisting) {
            Write-SupervisorLog "WARN" "Stopping existing supervisor PID $existingPid"
            Stop-Process -Id $existingPid -Force -ErrorAction SilentlyContinue
            Start-Sleep -Seconds 2
        } else {
            throw "Another supervisor instance is already running (PID $existingPid). Use -StopExisting to replace it."
        }
    }
}
$PID | Out-File -FilePath $lockFile -Encoding ASCII -Force

$envPath = Join-Path $ProjectRoot $EnvFile
if (Test-Path -LiteralPath $envPath -PathType Leaf) {
    Get-Content -LiteralPath $envPath | ForEach-Object {
        $line = $_.Trim()
        if (-not $line -or $line.StartsWith("#")) { return }
        $parts = $line -split "=", 2
        if ($parts.Count -eq 2) {
            $key = $parts[0].Trim()
            $val = $parts[1].Trim().Trim('"').Trim("'")
            [System.Environment]::SetEnvironmentVariable($key, $val, "Process")
        }
    }
    Write-SupervisorLog "INFO" "Loaded environment variables from $EnvFile"
}

$restartTimestamps = New-Object System.Collections.Generic.List[datetime]
$consecutiveFailures = 0
$currentProc = $null

$cleanup = {
    if ($currentProc -and -not $currentProc.HasExited) {
        Write-SupervisorLog "INFO" "Stopping child Node process (PID $($currentProc.Id))..."
        Stop-Process -Id $currentProc.Id -Force -ErrorAction SilentlyContinue
    }
    if (Test-Path -LiteralPath $lockFile) {
        Remove-Item -LiteralPath $lockFile -Force -ErrorAction SilentlyContinue
    }
}

try {
    while ($true) {
        Rotate-LogIfLarge -Path $outLog -MaxMB $MaxLogSizeMB
        Rotate-LogIfLarge -Path $errLog -MaxMB $MaxLogSizeMB
        Rotate-LogIfLarge -Path $supLog -MaxMB $MaxLogSizeMB

        $startTime = Get-Date
        Write-SupervisorLog "INFO" "Starting Node server: $($nodeCmd.Source) $entryPath"

        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = $nodeCmd.Source
        $psi.Arguments = "`"$entryPath`""
        $psi.WorkingDirectory
    $proc = New-Object System.Diagnostics.Process
    $proc.StartInfo = $psi
    [void]$proc.Start()
    $currentProc = $proc
    $proc.WaitForExit()
    $currentProc = $null
  }
}
catch {
  Write-SupervisorLog "ERROR" "Supervisor error: $($_.Exception.Message)"
  Start-Sleep -Seconds 3
}
finally {
  if ($cleanup -is [scriptblock]) { & $cleanup }
}
