param(
  [int]$Depth = 4,
  [int]$Max = 200
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [Console]::OutputEncoding
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class DshEyeWin {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
}
"@

$handle = [DshEyeWin]::GetForegroundWindow()
if ($handle -eq [IntPtr]::Zero) { throw "no foreground window" }
$root = [System.Windows.Automation.AutomationElement]::FromHandle($handle)
if (-not $root) { throw "UI Automation unavailable" }

$walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
$items = New-Object System.Collections.ArrayList

function Walk($element, $level) {
  if ($null -eq $element -or $items.Count -ge $Max) { return }
  try {
    $current = $element.Current
    $rect = $current.BoundingRectangle
    $null = $items.Add([pscustomobject]@{
      level = $level
      name = $current.Name
      type = ($current.ControlType.ProgrammaticName -replace '^ControlType\.', '')
      automationId = $current.AutomationId
      className = $current.ClassName
      enabled = $current.IsEnabled
      offscreen = $current.IsOffscreen
      x = [math]::Round($rect.X, 1)
      y = [math]::Round($rect.Y, 1)
      w = [math]::Round($rect.Width, 1)
      h = [math]::Round($rect.Height, 1)
    })
  } catch { return }
  if ($level -ge $Depth) { return }
  try {
    $child = $walker.GetFirstChild($element)
    while ($null -ne $child -and $items.Count -lt $Max) {
      Walk $child ($level + 1)
      $child = $walker.GetNextSibling($child)
    }
  } catch { }
}

Walk $root 0
@{ ok = $true; window = $root.Current.Name; process = $root.Current.ClassName; count = $items.Count; nodes = $items } | ConvertTo-Json -Depth 5 -Compress
