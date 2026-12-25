"""The HUD must stay where it is through resizes, and stay where the user drags it.
Needs a build. python tests/tools/hud-still.py   (Windows, best at a fractional display scale)"""
import ctypes, json, os, subprocess, sys, tempfile, threading, time
from ctypes import wintypes
from pathlib import Path
import win32api, win32gui, win32process
ctypes.windll.shcore.SetProcessDpiAwareness(2)
ROOT = Path(__file__).resolve().parents[2]; PORT = '9371'
data = tempfile.mkdtemp(prefix='wr-hud-'); sim = Path(data) / 'sim.json'
img = os.path.relpath(ROOT / 'kill-tests/images/prog1a.png', data)
sim.write_text(json.dumps([{'sec': 999, 'app': 'Microsoft Word', 'title': 'Essay - Word', 'image': img}]))
app = subprocess.Popen([str(ROOT / 'node_modules/electron/dist/electron.exe'), str(ROOT), '--data=' + data, '--remote-debugging-port=' + PORT],
                       env={**os.environ, 'WR_SIM': str(sim)}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def js(match, code):
    s = f"import {{page}} from {json.dumps((ROOT / 'tests/tools/cdp.mjs').as_uri())};const p=await page('{match}');await p.ev({json.dumps(code)});process.exit(0)"
    subprocess.run(['node', '--input-type=module', '-e', s], env={**os.environ, 'CDP': PORT}, check=True, timeout=30)
def hud():
    found = []
    def cb(h, _):
        if win32process.GetWindowThreadProcessId(h)[1] == app.pid and win32gui.IsWindowVisible(h) and win32gui.GetWindowLong(h, -20) & 8: found.append(h)
    win32gui.EnumWindows(cb, None)
    return found[0]
trace, tracing = [], True
def watch(h):
    # Real mouse input during the run would explain a move the test did not make.
    while tracing:
        try: s = (win32gui.GetWindowRect(h), win32api.GetCursorPos(), win32api.GetAsyncKeyState(1) < 0)
        except Exception: return
        if not trace or trace[-1][1:] != s: trace.append((round(time.time() - T0, 1), *s))
        time.sleep(.05)
T0 = time.time()
bad = 0
def check(name, ok):
    global bad; bad += not ok; print('ok   ' if ok else 'FAIL ', name, flush=True)
try:
    time.sleep(2)
    js('index.html', "window.wr.start({task:'t',criteria:[],plannedMin:5,mode:'off',webcam:false,paper:false,marks:{'Microsoft Word':'on_task'}})")
    time.sleep(3); h = hud(); r0 = win32gui.GetWindowRect(h); threading.Thread(target=watch, args=(h,), daemon=True).start()
    time.sleep(8); r = win32gui.GetWindowRect(h)
    check(f'still for 8s: {r0} -> {r}', r == r0)
    if 'watch' in sys.argv:  # nothing scripted: any move at all is a bug, unless the mouse was down
        time.sleep(32); moves = {x[1] for x in trace}
        check(f'never moved in 40s with nothing driving it: {moves}', moves == {r0})
        raise SystemExit
    # Each forced height is put back by the next render, so this opens and closes like an alert does.
    js('hud.html', "(async()=>{for(let i=0;i<12;i++){window.wr.hudHeight(180+i*7);await new Promise(r=>setTimeout(r,250));window.wr.hudHeight(document.querySelector('.hudbox').offsetHeight);await new Promise(r=>setTimeout(r,250))}})()")
    time.sleep(1.5); r = win32gui.GetWindowRect(h)
    check(f'back in place after 12 resizes: {r}', abs(r[3] - r0[3]) <= 1 and r[0] == r0[0] and abs(r[1] - r0[1]) <= 1)
    # The messages Windows sends for a title-bar drag, without touching the real mouse.
    send, rc = ctypes.windll.user32.SendMessageW, wintypes.RECT(r[0] - 300, r[1] - 200, r[2] - 300, r[3] - 200)
    send(h, 0x0231, 0, 0); send(h, 0x0216, 0, ctypes.byref(rc))
    win32gui.SetWindowPos(h, 0, r[0] - 300, r[1] - 200, 0, 0, 0x0001 | 0x0004 | 0x0010); send(h, 0x0232, 0, 0)
    time.sleep(1); d = win32gui.GetWindowRect(h)
    js('hud.html', "(async()=>{window.wr.hudHeight(240);await new Promise(r=>setTimeout(r,300));window.wr.hudHeight(document.querySelector('.hudbox').offsetHeight)})()")
    time.sleep(6); e = win32gui.GetWindowRect(h)
    # Up to 2px of rounding when a drag ends is fine: it happens once and never adds up.
    check(f'stays where it was dragged: {d} -> {e}', abs(e[0] - d[0]) <= 2 and abs(e[3] - d[3]) <= 2 and abs(e[0] - (r[0] - 300)) <= 2)
except SystemExit: pass
except Exception as x: check(repr(x), False)
subprocess.run(['taskkill', '/PID', str(app.pid), '/T', '/F'], capture_output=True)
tracing = False
if any(x[3] for x in trace): print('note: the mouse button was pressed during this run, so a move may have been a person')
if bad:
    for x in trace[:60]: print(x)
sys.exit(bad)
