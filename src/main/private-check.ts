import { spawn, type ChildProcess } from 'node:child_process'

// Chrome no longer puts "Incognito" in the window title, only in the accessibility name.
// A small PowerShell helper reads that name. It is asked once per browser window.
const SCRIPT = `
$ErrorActionPreference='Stop'
Add-Type 'using System;using System.Runtime.InteropServices;public class WrAcc{[DllImport("oleacc.dll")]public static extern int AccessibleObjectFromWindow(IntPtr h,uint id,ref Guid g,[MarshalAs(UnmanagedType.IDispatch)]out object o);}'
$g=[Guid]'618736e0-3c3d-11cf-810c-00aa00389b71'
while(($l=[Console]::In.ReadLine()) -ne $null){
  $n='!'
  try{$o=$null;[void][WrAcc]::AccessibleObjectFromWindow([IntPtr][long]$l,4294967292,[ref]$g,[ref]$o);$n='='+[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([string]$o.accName(0)))}catch{}
  [Console]::Out.WriteLine($l+$n);[Console]::Out.Flush()
}`

const BROWSER = /chrome|chromium|edge|brave|vivaldi|opera|comet|firefox|arc/i
const PRIVATE = /incognito|inprivate|private browsing|private window|\(private\)/i

export class PrivateCheck {
  private proc: ChildProcess | null = null
  private known = new Map<string, boolean>()
  private waiting = new Map<string, number>()
  private buf = ''
  private failures = 0

  /** True when the helper can't answer. The user is then told that private windows are recognised by title only. */
  get broken(): boolean { return this.failures >= 3 }

  /** Private until proven otherwise, so the first look at a new browser window waits for the answer. */
  isPrivate(hwnd: number, app: string): boolean {
    if (!BROWSER.test(app) || this.broken) return false
    const id = String(hwnd), k = this.known.get(id)
    if (k !== undefined) return k
    const asked = this.waiting.get(id)
    if (asked === undefined) { this.waiting.set(id, Date.now()); this.ask(id) }
    else if (Date.now() - asked > 8000) { this.failures++; this.waiting.delete(id); this.stop() }
    return true
  }

  private ask(id: string): void {
    if (!this.proc) {
      this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
      this.proc.on('error', () => { this.failures = 3 })
      this.proc.stdin!.on('error', () => {})
      this.proc.stdout!.setEncoding('utf8').on('data', (d: string) => {
        this.buf += d
        for (let i = this.buf.indexOf('\n'); i >= 0; i = this.buf.indexOf('\n')) {
          const m = /^(\d+)([=!])(.*)$/.exec(this.buf.slice(0, i).trim())
          this.buf = this.buf.slice(i + 1)
          if (!m) continue
          this.waiting.delete(m[1]!)
          if (m[2] === '!') { this.failures++; continue }
          this.failures = 0
          this.known.set(m[1]!, PRIVATE.test(Buffer.from(m[3]!, 'base64').toString('utf8')))
        }
      })
    }
    this.proc.stdin!.write(`${id}\n`)
  }

  stop(): void { this.proc?.kill(); this.proc = null; this.buf = '' }
}
