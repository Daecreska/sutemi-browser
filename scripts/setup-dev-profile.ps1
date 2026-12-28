<#
.SYNOPSIS
  Creates or updates an isolated local Firefox/Zen dev profile with SUTEMI's
  Dark Monochrome theme, Stage 2 Betterfox/AI-Kill-Switch user.js, New Tab,
  Anime Edition Settings & Privacy UI, and uBlock/Container catalogs.
#>
param(
  [string]$ProfileDir = (Join-Path $env:LOCALAPPDATA "SutemiDevProfile")
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot

$ChromeDir = Join-Path $ProfileDir "chrome"
$BrowserDir = Join-Path $ProfileDir "sutemi-browser"
$SharedDir = Join-Path $BrowserDir "shared"
$NewTabDir = Join-Path $BrowserDir "newtab"
$SettingsDir = Join-Path $BrowserDir "settings"
$UpdatesDir = Join-Path $BrowserDir "updates"
$BrowserChromeDir = Join-Path $BrowserDir "chrome"
$ConfigsDir = Join-Path $ProfileDir "configs"
$FontsDir = Join-Path $BrowserDir "assets\fonts"

New-Item -ItemType Directory -Force -Path $ChromeDir, $SharedDir, $NewTabDir, $SettingsDir, $UpdatesDir, $BrowserChromeDir, $ConfigsDir, $FontsDir | Out-Null

# 1. userChrome / userContent / tokens for Firefox profile chrome/
Copy-Item -Path (Join-Path $RepoRoot "browser\chrome\*") -Destination $ChromeDir -Recurse -Force
Copy-Item -Path (Join-Path $RepoRoot "browser\chrome\*") -Destination $BrowserChromeDir -Recurse -Force

# 2. Local variable fonts if downloaded via scripts\fetch-fonts.ps1
$RepoFonts = Join-Path $RepoRoot "browser\assets\fonts"
if (Test-Path $RepoFonts) {
  Copy-Item -Path "$RepoFonts\*" -Destination $FontsDir -Recurse -Force
}

# 3. Shared state + New Tab + Settings + Updates UI (keeps relative links working)
Copy-Item -Path (Join-Path $RepoRoot "browser\shared\*") -Destination $SharedDir -Recurse -Force
Copy-Item -Path (Join-Path $RepoRoot "browser\newtab\*") -Destination $NewTabDir -Recurse -Force
Copy-Item -Path (Join-Path $RepoRoot "browser\settings\*") -Destination $SettingsDir -Recurse -Force
Copy-Item -Path (Join-Path $RepoRoot "browser\updates\*") -Destination $UpdatesDir -Recurse -Force
Copy-Item -Path (Join-Path $RepoRoot "configs\ublock") -Destination (Join-Path $ConfigsDir "ublock") -Recurse -Force
Copy-Item -Path (Join-Path $RepoRoot "configs\containers") -Destination (Join-Path $ConfigsDir "containers") -Recurse -Force
Copy-Item -Path (Join-Path $RepoRoot "configs\updates") -Destination (Join-Path $ConfigsDir "updates") -Recurse -Force

# 4. Stage 4 user.js (Firefox 162.0.2 prefs: GPC, toggleable AI Controls incl. generatedWidgets, AMD iGPU tuning)
Copy-Item -Path (Join-Path $RepoRoot "configs\prefs\user.js") -Destination (Join-Path $ProfileDir "user.js") -Force

$NewTabUrl = "file:///" + ($NewTabDir -replace '\\', '/') + "/index.html"
$SettingsUrl = "file:///" + ($SettingsDir -replace '\\', '/') + "/index.html"
$UpdatesUrl = "file:///" + ($UpdatesDir -replace '\\', '/') + "/index.html"
Write-Host ""
Write-Host "SUTEMI Stage 4 dev-профиль готов:" -ForegroundColor Green
Write-Host "  Профиль:      $ProfileDir"
Write-Host "  New Tab URL:  $NewTabUrl"
Write-Host "  Settings URL: $SettingsUrl"
Write-Host "  Updates URL:  $UpdatesUrl"
Write-Host ""
Write-Host "Запуск на установленном Firefox:"
Write-Host "  firefox.exe -no-remote -profile `"$ProfileDir`" `"$NewTabUrl`" `"$SettingsUrl`" `"$UpdatesUrl`""
Write-Host ""
Write-Host "Для автоустановки uBlock Origin (+ инкогнито) скопируйте:"
Write-Host "  configs\policies\policies.json -> <папка Firefox>\distribution\policies.json"
