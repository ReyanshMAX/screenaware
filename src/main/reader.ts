import type { NativeImage } from 'electron'
import { spawn, type ChildProcess } from 'node:child_process'
import { parseLines, type Line } from '../shared/screen-text.ts'

// Windows has text recognition built in. A small PowerShell helper keeps it open, so one screen takes about a tenth of a second.
// Images go in over stdin and text comes back over stdout. Neither touches the disk.
const SCRIPT = `
$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime]
[void][Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Foundation,ContentType=WindowsRuntime]
$m=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'})[0]
function Wait-Op($o,$t){$k=$m.MakeGenericMethod($t).Invoke($null,@($o));$k.Wait();$k.Result}
$e=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
while(($l=[Console]::In.ReadLine()) -ne $null){
  try{
    $b=[Convert]::FromBase64String($l);$s=New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
    $w=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForWrite($s);$w.Write($b,0,$b.Length);$w.Flush();$s.Seek(0)
    $d=Wait-Op ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($s)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $p=Wait-Op ($d.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $r=Wait-Op ($e.RecognizeAsync($p)) ([Windows.Media.Ocr.OcrResult])
    $o=(@(foreach($n in $r.Lines){$q=$null;foreach($x in $n.Words){$q=$x.BoundingRect;break};"$([Math]::Round($q.X)),$([Math]::Round($q.Y)),$([Math]::Round($q.Height))\`t$($n.Text)"}) -join "\`n")
    $s.Dispose();$p.Dispose()
    [Console]::Out.WriteLine('='+[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($o)))
  }catch{[Console]::Out.WriteLine('!')}
  [Console]::Out.Flush()
}`

/** Usually 0.2s. Long, because a busy machine loading a model can hold it up, and that is not a reason to give up on it. */
const TIMEOUT = 30000

/** Reads the text in a window image. One image at a time. */
export class ScreenReader {
  private proc: ChildProcess | null = null
  private buf = ''
  private done: ((l: string | null) => void) | null = null
  private failures = 0

  /** Windows can't do it on this machine. The caller then falls back to showing the model the picture. */
  get broken(): boolean { return this.failures >= 3 }

  async read(img: NativeImage): Promise<Line[] | null> {
    if (this.broken || this.done) return null
    const line = await new Promise<string | null>((res) => {
      const timer = setTimeout(() => { this.stop(); finish(null) }, TIMEOUT)
      const finish = (l: string | null) => { clearTimeout(timer); this.done = null; res(l) }
      this.done = finish
      try { this.open().stdin!.write(`${img.toJPEG(92).toString('base64')}\n`) } catch { finish(null) }
    })
    if (!line?.startsWith('=')) { this.failures++; console.warn(`reading text from the screen failed, ${this.failures} in a row`); return null }
    this.failures = 0
    return parseLines(Buffer.from(line.slice(1), 'base64').toString('utf8'))
  }

  /** Called early, so it is ready before the first window needs it. */
  open(): ChildProcess {
    if (this.proc) return this.proc
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
    this.proc = p
    this.buf = ''
    const gone = () => { if (this.proc === p) { this.proc = null; this.done?.(null) } }
    p.on('error', gone)
    p.on('exit', gone)
    p.stdin!.on('error', () => {})
    p.stdout!.setEncoding('utf8').on('data', (d: string) => {
      if (this.proc !== p) return
      this.buf += d
      const i = this.buf.indexOf('\n')
      if (i < 0) return
      const l = this.buf.slice(0, i).trim()
      this.buf = this.buf.slice(i + 1)
      this.done?.(l)
    })
    return p
  }

  stop(): void { const p = this.proc; this.proc = null; this.buf = ''; p?.kill() }
}
