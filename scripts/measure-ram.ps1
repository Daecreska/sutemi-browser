<#
.SYNOPSIS
  Measures real RAM usage (WorkingSet64, PrivateMemorySize64, process count)
  for SUTEMI Browser on Windows 11 x64 across 5 standardized scenarios.

.DESCRIPTION
  Does NOT simulate or estimate savings. Samples real Windows process counters
  for the target executable name (default: "sutemi", or "firefox" for dev profile).
  Exports a structured JSON report and prints a console summary table.

.PARAMETER ProcessName
  Process name without .exe extension (default: "sutemi").

.PARAMETER OutJson
  Output path for the JSON measurement report (default: "sutemi-ram-report.json").

.PARAMETER SingleShot
  Capture one immediate snapshot instead of walking through all 5 interactive scenarios.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\measure-ram.ps1
  powershell -ExecutionPolicy Bypass -File scripts\measure-ram.ps1 -ProcessName firefox -SingleShot
#>
[CmdletBinding()]
param(
  [string]$ProcessName = "sutemi",
  [string]$OutJson = "sutemi-ram-report.json",
  [switch]$SingleShot
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Get-BrowserMemorySnapshot {
  param([string]$Name)
  $procs = @(Get-Process -Name $Name -ErrorAction SilentlyContinue)
  if ($procs.Count -eq 0) {
    return [pscustomobject]@{
      timestampUtc     = (Get-Date).ToUniversalTime().ToString("o")
      processName      = $Name
      processCount     = 0
      workingSetMB     = 0.0
      privateBytesMB   = 0.0
      pagedMemoryMB    = 0.0
      peakWorkingSetMB = 0.0
      systemTotalGB    = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 2)
      systemFreeGB     = [math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1MB, 2)
    }
  }

  $ws = ($procs | Measure-Object -Property WorkingSet64 -Sum).Sum
  $priv = ($procs | Measure-Object -Property PrivateMemorySize64 -Sum).Sum
  $paged = ($procs | Measure-Object -Property PagedMemorySize64 -Sum).Sum
  $peak = ($procs | Measure-Object -Property PeakWorkingSet64 -Sum).Sum
  $os = Get-CimInstance Win32_OperatingSystem
  $cs = Get-CimInstance Win32_ComputerSystem

  return [pscustomobject]@{
    timestampUtc     = (Get-Date).ToUniversalTime().ToString("o")
    processName      = $Name
    processCount     = $procs.Count
    workingSetMB     = [math]::Round($ws / 1MB, 2)
    privateBytesMB   = [math]::Round($priv / 1MB, 2)
    pagedMemoryMB    = [math]::Round($paged / 1MB, 2)
    peakWorkingSetMB = [math]::Round($peak / 1MB, 2)
    systemTotalGB    = [math]::Round($cs.TotalPhysicalMemory / 1GB, 2)
    systemFreeGB     = [math]::Round($os.FreePhysicalMemory / 1MB, 2)
  }
}

$scenarios = @(
  @{ id = "1-cold-start-30s"; label = "Cold start + 30s idle on New Tab" },
  @{ id = "2-google-search-images"; label = "Google Search (hl=ru) + Images (udm=2)" },
  @{ id = "3-ten-real-tabs"; label = "10 real tabs open (loaded)" },
  @{ id = "4-twenty-tabs-after-sleep"; label = "20 tabs after Sleeping Tabs / Unload All" },
  @{ id = "5-closed-and-minimized"; label = "Tabs closed + Minimize Memory (about:memory)" }
)

$results = [System.Collections.Generic.List[object]]::new()

if ($SingleShot) {
  $snap = Get-BrowserMemorySnapshot -Name $ProcessName
  $results.Add([pscustomobject]@{
    scenarioId = "single-shot"
    label      = "Single snapshot"
    snapshot   = $snap
  })
} else {
  Write-Host "=== SUTEMI Windows 11 RAM Benchmark ===" -ForegroundColor Cyan
  Write-Host "Target process: $ProcessName.exe"
  Write-Host "Tip: Run once for 'memory-saver', once for 'balanced', once for 'ultra-light' and compare JSON files."
  Write-Host ""

  foreach ($sc in $scenarios) {
    Write-Host "Scenario [$($sc.id)]: $($sc.label)" -ForegroundColor Yellow
    if ($sc.id -eq "1-cold-start-30s") {
      Write-Host "Launch $ProcessName.exe now, leave it on New Tab, then press Enter to wait 30 seconds and measure."
      [void](Read-Host)
      Write-Host "Waiting 30 seconds for startup settle..."
      Start-Sleep -Seconds 30
    } else {
      Write-Host "Prepare the scenario in $ProcessName.exe, then press Enter to capture measurement."
      [void](Read-Host)
    }

    $snap = Get-BrowserMemorySnapshot -Name $ProcessName
    $results.Add([pscustomobject]@{
      scenarioId = $sc.id
      label      = $sc.label
      snapshot   = $snap
    })

    Write-Host ("  -> Procs: {0} | WorkingSet: {1} MB | Private: {2} MB | System Free: {3} GB" -f `
      $snap.processCount, $snap.workingSetMB, $snap.privateBytesMB, $snap.systemFreeGB) -ForegroundColor Green
    Write-Host ""
  }
}

$table = $results | ForEach-Object {
  [pscustomobject]@{
    Scenario       = $_.scenarioId
    Procs          = $_.snapshot.processCount
    WorkingSet_MB  = $_.snapshot.workingSetMB
    Private_MB     = $_.snapshot.privateBytesMB
    PeakWS_MB      = $_.snapshot.peakWorkingSetMB
    SysFree_GB     = $_.snapshot.systemFreeGB
  }
}

Write-Host "=== Summary ===" -ForegroundColor Cyan
$table | Format-Table -AutoSize

$report = [pscustomobject]@{
  generatedAtUtc = (Get-Date).ToUniversalTime().ToString("o")
  processName    = $ProcessName
  osCaption      = (Get-CimInstance Win32_OperatingSystem).Caption
  osBuild        = (Get-CimInstance Win32_OperatingSystem).BuildNumber
  scenarios      = $results
}

$report | ConvertTo-Json -Depth 6 | Set-Content -Path $OutJson -Encoding UTF8
Write-Host "Saved JSON report to: $OutJson" -ForegroundColor Cyan
