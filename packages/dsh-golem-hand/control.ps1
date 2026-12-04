param(
  [Parameter(Mandatory = $true)][string]$Action,
  [string]$Name = "",
  [string]$Text = "",
  [switch]$Submit,
  [switch]$Click,
  [switch]$Fit,
  [double]$ClickX = 0.5,
  [double]$ClickY = 0.88,
  [int]$X = 0,
  [int]$Y = 0,
  [int]$Delta = 0
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [Console]::OutputEncoding
Add-Type -AssemblyName System.Windows.Forms

Add-Type @"
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

public class DshWin {
  private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
  [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] private static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int max);
  [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hWnd, int cmd);
  [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] private static extern bool MoveWindow(IntPtr hWnd, int x, int y, int w, int h, bool repaint);
  [DllImport("user32.dll")] private static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] private static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extra);

  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left, Top, Right, Bottom; }

  public static IntPtr FindLargest(string processName) {
    var pids = new HashSet<uint>();
    foreach (var p in Process.GetProcessesByName(processName)) pids.Add((uint)p.Id);
    IntPtr best = IntPtr.Zero;
    long bestScore = 0;
    EnumWindows((h, l) => {
      uint pid;
      GetWindowThreadProcessId(h, out pid);
      if (!pids.Contains(pid)) return true;
      RECT r;
      if (!GetWindowRect(h, out r)) return true;
      long w = Math.Max(0, r.Right - r.Left);
      long hh = Math.Max(0, r.Bottom - r.Top);
      var sb = new StringBuilder(512);
      GetWindowText(h, sb, 512);
      string title = sb.ToString();
      bool meaningful = title.Length > 0 && !title.Contains("IME") && !title.Contains("MSCTF");
      long score = w * hh + (meaningful ? 5000000 : 0);
      if (score > bestScore) { bestScore = score; best = h; }
      return true;
    }, IntPtr.Zero);
    return best;
  }

  public static string Title(IntPtr h) {
    var sb = new StringBuilder(512);
    GetWindowText(h, sb, 512);
    return sb.ToString();
  }

  public static int Pid(IntPtr h) {
    uint pid;
    GetWindowThreadProcessId(h, out pid);
    return (int)pid;
  }

  public static bool Focus(IntPtr h) {
    ShowWindow(h, 9);
    return SetForegroundWindow(h);
  }

  public static void Fit(IntPtr h) {
    MoveWindow(h, 80, 60, 1100, 850, true);
  }

  public static bool Click(IntPtr h, double rx, double ry) {
    RECT r;
    if (!GetWindowRect(h, out r)) return false;
    int x = r.Left + (int)((r.Right - r.Left) * rx);
    int y = r.Top + (int)((r.Bottom - r.Top) * ry);
    SetCursorPos(x, y);
    mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero);
    mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero);
    return true;
  }

  public static bool ClickAt(int x, int y) {
    SetCursorPos(x, y);
    mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero);
    mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero);
    return true;
  }

  public static bool ScrollAt(int x, int y, int delta) {
    SetCursorPos(x, y);
    mouse_event(0x0800, 0, 0, (uint)delta, UIntPtr.Zero);
    return true;
  }
}
"@

function Focus-Process([string]$ProcessName) {
  $h = [DshWin]::FindLargest($ProcessName)
  for ($i = 0; $i -lt 10 -and $h -eq [IntPtr]::Zero; $i++) {
    Start-Sleep -Milliseconds 300
    $h = [DshWin]::FindLargest($ProcessName)
  }
  if ($h -eq [IntPtr]::Zero) { throw "no window for process: $ProcessName" }
  [DshWin]::Focus($h) | Out-Null
  Start-Sleep -Milliseconds 500
  return [pscustomobject]@{
    handle = $h
    pid = [DshWin]::Pid($h)
    title = [DshWin]::Title($h)
    process = $ProcessName
  }
}

if ($Action -eq "focus") {
  $p = Focus-Process $Name
  @{ ok = $true; process = $p.process; id = $p.pid; title = $p.title } | ConvertTo-Json -Compress
  exit 0
}

if ($Action -eq "type") {
  if (-not $Text) { throw "Text 为空" }
  $p = Focus-Process $Name
  if ($Fit) { [DshWin]::Fit($p.handle) | Out-Null; Start-Sleep -Milliseconds 500 }
  if ($Click) { [DshWin]::Click($p.handle, $ClickX, $ClickY) | Out-Null; Start-Sleep -Milliseconds 400 }
  Set-Clipboard -Value $Text
  Start-Sleep -Milliseconds 300
  [System.Windows.Forms.SendKeys]::SendWait("^v")
  if ($Submit) {
    Start-Sleep -Milliseconds 700
    [System.Windows.Forms.SendKeys]::SendWait("{ENTER}")
  }
  @{ ok = $true; process = $p.process; title = $p.title; submitted = [bool]$Submit; clicked = [bool]$Click } | ConvertTo-Json -Compress
  exit 0
}

if ($Action -eq "click") {
  $p = Focus-Process $Name
  [DshWin]::Click($p.handle, $ClickX, $ClickY) | Out-Null
  @{ ok = $true; process = $p.process; title = $p.title; x = $ClickX; y = $ClickY } | ConvertTo-Json -Compress
  exit 0
}

if ($Action -eq "clickAt") {
  [DshWin]::ClickAt($X, $Y) | Out-Null
  @{ ok = $true; x = $X; y = $Y; screen = $true } | ConvertTo-Json -Compress
  exit 0
}

if ($Action -eq "scrollAt") {
  [DshWin]::ScrollAt($X, $Y, $Delta) | Out-Null
  @{ ok = $true; x = $X; y = $Y; delta = $Delta; screen = $true } | ConvertTo-Json -Compress
  exit 0
}

if ($Action -eq "key") {
  $p = Focus-Process $Name
  [System.Windows.Forms.SendKeys]::SendWait($Text)
  @{ ok = $true; process = $p.process; keys = $Text } | ConvertTo-Json -Compress
  exit 0
}

throw "unknown action: $Action"
