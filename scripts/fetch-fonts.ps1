# Downloads official SIL OFL variable WOFF2 fonts (Manrope & Noto Sans)
# locally into browser/assets/fonts/ so SUTEMI NEVER calls Google Fonts at runtime.
# Run once before building/testing with custom fonts.

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$FontsDir = Join-Path $RepoRoot "browser\assets\fonts"
New-Item -ItemType Directory -Force -Path $FontsDir | Out-Null

$Downloads = @(
  @{
    Name = "Manrope-Variable.woff2"
    Url  = "https://github.com/sharanda/manrope/raw/master/fonts/web/Manrope%5Bwght%5D.woff2"
  }
)

Write-Host "Downloading local OFL fonts into $FontsDir ..."
foreach ($item in $Downloads) {
  $dest = Join-Path $FontsDir $item.Name
  try {
    Invoke-WebRequest -Uri $item.Url -OutFile $dest -UseBasicParsing
    Write-Host "  OK: $($item.Name)" -ForegroundColor Green
  } catch {
    Write-Warning "Failed to download $($item.Name): $($_.Exception.Message)"
  }
}

Write-Host ""
Write-Host "Для Noto Sans (SIL OFL, Cyrillic+Latin) скачайте NotoSans[wdth,wght].woff2 с https://github.com/notofonts/latin-greek-cyrillic/releases и положите как:"
Write-Host "  $FontsDir\NotoSans-Variable.woff2"
Write-Host "Без этих файлов браузер безопасно откатится на системные шрифты Windows."
