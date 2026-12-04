$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$dirs = @(
  (Join-Path $env:ProgramData "Microsoft\Windows\Start Menu\Programs"),
  (Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs")
)
$shell = New-Object -ComObject WScript.Shell
$apps = @{}
foreach ($dir in $dirs) {
  if (-not (Test-Path $dir)) { continue }
  Get-ChildItem $dir -Recurse -Filter *.lnk -ErrorAction SilentlyContinue | ForEach-Object {
    try {
      $sc = $shell.CreateShortcut($_.FullName)
      $target = $sc.TargetPath
      if (-not $target -or $target -notlike "*.exe") { return }
      if (-not (Test-Path $target)) { return }
      $name = [System.IO.Path]::GetFileNameWithoutExtension($_.Name)
      $key = $target.ToLower()
      if (-not $apps.ContainsKey($key)) {
        $apps[$key] = [pscustomobject]@{ name = $name; path = $target; source = "start-menu" }
      }
    } catch { }
  }
}

$running = @()
Get-Process -ErrorAction SilentlyContinue |
  Where-Object { $_.MainWindowHandle -ne 0 } |
  ForEach-Object {
    $running += [pscustomobject]@{
      name = $_.ProcessName
      process = $_.ProcessName
      title = $_.MainWindowTitle
      path = $_.Path
    }
  }

@{ apps = @($apps.Values | Sort-Object name); running = @($running | Sort-Object name) } | ConvertTo-Json -Depth 4 -Compress
