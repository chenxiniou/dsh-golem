param(
  [Parameter(Mandatory = $true)][string]$Action,
  [Parameter(Mandatory = $true)][string]$Process,
  [string]$Text = "",
  [int]$Max = 80
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [Console]::OutputEncoding
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Windows.Forms

Add-Type @"
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
public class DshChatWin {
  private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
  [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] private static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int max);
  [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hWnd, int cmd);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  public static IntPtr Find(string processName) {
    var pids = new HashSet<uint>();
    foreach (var p in Process.GetProcessesByName(processName)) pids.Add((uint)p.Id);
    IntPtr best = IntPtr.Zero; long score = 0;
    EnumWindows((h, l) => {
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (!pids.Contains(pid) || !IsWindowVisible(h)) return true;
      RECT r; if (!GetWindowRect(h, out r)) return true;
      long w = Math.Max(0, r.Right - r.Left), hh = Math.Max(0, r.Bottom - r.Top);
      var sb = new StringBuilder(512); GetWindowText(h, sb, 512);
      long s = w * hh + (sb.Length > 0 ? 5000000 : 0);
      if (s > score) { score = s; best = h; }
      return true;
    }, IntPtr.Zero);
    return best;
  }
  public static string Title(IntPtr h) { var sb = new StringBuilder(512); GetWindowText(h, sb, 512); return sb.ToString(); }
  public static void Focus(IntPtr h) { ShowWindow(h, 9); SetForegroundWindow(h); }
}
"@

$h = [DshChatWin]::Find($Process)
if ($h -eq [IntPtr]::Zero) { throw "no chat window for process: $Process" }
[DshChatWin]::Focus($h)
Start-Sleep -Milliseconds 500
$root = [System.Windows.Automation.AutomationElement]::FromHandle($h)
if (-not $root) { throw "UI Automation unavailable" }

$items = @($root.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition))
$texts = New-Object System.Collections.ArrayList
$editable = New-Object System.Collections.ArrayList
foreach ($item in $items) {
  try {
    $c = $item.Current
    $type = $c.ControlType.ProgrammaticName -replace '^ControlType\.', ''
    $name = [string]$c.Name
    if ($c.IsOffscreen) { continue }
    if ($type -eq 'Text' -and $name.Trim()) {
      if (-not $texts.Contains($name)) { $null = $texts.Add($name.Trim()) }
    }
    if (($type -eq 'Edit' -or $type -eq 'Document') -and $c.IsEnabled) {
      $null = $editable.Add($item)
    }
  } catch { }
}

if ($Action -eq 'send') {
  if (-not $Text) { throw "Text 为空" }
  $target = $editable | Select-Object -First 1
  if ($target) {
    try { $target.SetFocus() } catch { }
  } else {
    # 一些 Electron/新版控件不暴露 Edit/Document，退化为聚焦窗口后直接输入。
    [DshChatWin]::Focus($h)
  }
  Start-Sleep -Milliseconds 300
  Set-Clipboard -Value $Text
  [System.Windows.Forms.SendKeys]::SendWait("^v")
  Start-Sleep -Milliseconds 400
  [System.Windows.Forms.SendKeys]::SendWait("{ENTER}")
  @{ ok = $true; action = 'send'; title = [DshChatWin]::Title($h); text = $Text } | ConvertTo-Json -Compress
  exit 0
}

if ($Action -eq 'read') {
  $tail = $texts | Select-Object -Last $Max
  @{ ok = $true; action = 'read'; title = [DshChatWin]::Title($h); items = @($tail); text = ($tail -join "`n") } | ConvertTo-Json -Depth 4 -Compress
  exit 0
}

throw "unknown action: $Action"
