param(
  [string]$Process = "Weixin",
  [Parameter(Mandatory = $true)][string]$Contact,
  [Parameter(Mandatory = $true)][string]$Text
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
public class DshWeChatWin {
  private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
  [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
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
      long s = w * hh;
      if (s > score) { score = s; best = h; }
      return true;
    }, IntPtr.Zero);
    return best;
  }
  public static void Focus(IntPtr h) { ShowWindow(h, 9); SetForegroundWindow(h); }
}
"@

$h = [DshWeChatWin]::Find($Process)
if ($h -eq [IntPtr]::Zero) { throw "no WeChat window for process: $Process" }
[DshWeChatWin]::Focus($h)
Start-Sleep -Milliseconds 600

# 搜索联系人
[System.Windows.Forms.SendKeys]::SendWait("^f")
Start-Sleep -Milliseconds 300
Set-Clipboard -Value $Contact
[System.Windows.Forms.SendKeys]::SendWait("^v")
Start-Sleep -Milliseconds 700
[System.Windows.Forms.SendKeys]::SendWait("{ENTER}")
Start-Sleep -Milliseconds 900

# 发送消息
Set-Clipboard -Value $Text
[System.Windows.Forms.SendKeys]::SendWait("^v")
Start-Sleep -Milliseconds 350
[System.Windows.Forms.SendKeys]::SendWait("{ENTER}")
Start-Sleep -Milliseconds 500

@{ ok = $true; contact = $Contact; text = $Text; process = $Process } | ConvertTo-Json -Compress
