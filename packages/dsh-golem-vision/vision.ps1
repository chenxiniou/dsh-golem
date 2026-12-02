param(
  [Parameter(Mandatory = $true)][string]$Action,
  [string]$Path = ""
)

$ErrorActionPreference = "Stop"

if ($Action -eq "window") {
  Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class DshWin32 {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
}
"@
  $h = [DshWin32]::GetForegroundWindow()
  $sb = New-Object System.Text.StringBuilder 512
  [DshWin32]::GetWindowText($h, $sb, 512) | Out-Null
  $procId = 0
  [DshWin32]::GetWindowThreadProcessId($h, [ref]$procId) | Out-Null
  $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
  $name = if ($p) { $p.ProcessName } else { "" }
  [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
  @{ process = $name; title = $sb.ToString(); at = (Get-Date).ToString("o") } | ConvertTo-Json -Compress
  exit 0
}

if ($Action -eq "shot") {
  if (-not $Path) { throw "Path required" }
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bmp = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
  $dir = Split-Path -Parent $Path
  if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
  @{ ok = $true; path = $Path; width = $bounds.Width; height = $bounds.Height } | ConvertTo-Json -Compress
  exit 0
}

throw "unknown action: $Action"
