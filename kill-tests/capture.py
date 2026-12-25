"""Builds kill-tests/images from cases.json. Captures only windows it opened itself,
each in a throwaway profile or its own Office instance, positioned off-screen."""
import ctypes, json, subprocess, sys, tempfile, time
from pathlib import Path
import win32gui, win32ui, win32con, win32com.client
from PIL import Image

ctypes.windll.shcore.SetProcessDpiAwareness(2)
HERE = Path(__file__).parent
OUT = HERE / 'images'; OUT.mkdir(exist_ok=True)
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
CODE = str(Path.home() / 'AppData/Local/Programs/Microsoft VS Code/Code.exe')
X, W, H = -5000, 1920, 1140

def visible():
    s = set()
    win32gui.EnumWindows(lambda h, _: s.add(h) if win32gui.IsWindowVisible(h) and win32gui.GetWindowText(h) else None, None)
    return s

def grab(h, name):
    l, t, r, b = win32gui.GetWindowRect(h); w, hh = r - l, b - t
    dc = win32gui.GetWindowDC(h); m = win32ui.CreateDCFromHandle(dc); s = m.CreateCompatibleDC()
    bm = win32ui.CreateBitmap(); bm.CreateCompatibleBitmap(m, w, hh); s.SelectObject(bm)
    ctypes.windll.user32.PrintWindow(h, s.GetSafeHdc(), 2)
    im = Image.frombuffer('RGB', (w, hh), bm.GetBitmapBits(True), 'raw', 'BGRX', 0, 1)
    win32gui.DeleteObject(bm.GetHandle()); s.DeleteDC(); m.DeleteDC(); win32gui.ReleaseDC(h, dc)
    im.save(OUT / f'{name}.png')
    return win32gui.GetWindowText(h)

def spawn(args, name, wait, move):
    before = visible()
    p = subprocess.Popen(args)
    end, h = time.time() + 25, None
    while time.time() < end and not h:
        time.sleep(.3)
        new = [x for x in visible() - before if win32gui.GetClassName(x) == 'Chrome_WidgetWin_1']
        h = new[0] if new else None
    if not h: raise RuntimeError('no window for ' + name)
    if move: win32gui.SetWindowPos(h, 0, X, 0, W, H, win32con.SWP_NOZORDER | win32con.SWP_NOACTIVATE)
    time.sleep(wait)
    title = grab(h, name)
    subprocess.run(['taskkill', '/PID', str(p.pid), '/T', '/F'], capture_output=True)
    time.sleep(1)
    return title

def chrome(url, name):
    return spawn([CHROME, '--user-data-dir=' + tempfile.mkdtemp(prefix='wrk'), '--no-first-run', '--no-default-browser-check',
        '--mute-audio', '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows',
        '--window-position=-3333,0', '--window-size=1280,760', url], name, 9, False)

def vscode(spec, name):
    d = Path(tempfile.mkdtemp(prefix='wrk')); (d / 'User').mkdir()
    (d / 'User/settings.json').write_text(json.dumps({'workbench.startupEditor': 'none', 'security.workspace.trust.enabled': False,
        'telemetry.telemetryLevel': 'off', 'chat.disableAIFeatures': True, 'update.mode': 'none', 'editor.fontSize': 15}))
    f, _, line = spec.partition(':')
    src = HERE / 'samples' / ('parser.py' if f == 'parser_fixed.py' else f)
    proj = d / 'project'; proj.mkdir()
    dst = proj / src.name; dst.write_text((HERE / 'samples' / f).read_text())
    return spawn([CODE, '--user-data-dir', str(d), '--extensions-dir', str(d / 'ext'), '--disable-extensions', '--disable-gpu',
        '--new-window', '--goto', f'{dst}:{line or 1}'], name, 10, True)

ESSAY = ['Causes of the French Revolution',
 'The French Revolution did not have a single cause. It grew out of a fiscal crisis that the monarchy could not solve without giving up political control. By 1788 roughly half of royal revenue went to servicing debt, much of it from the American war.',
 'The tax system made this worse. The nobility and clergy held many exemptions, so the burden fell on the Third Estate, who had the least ability to pay. Attempts at reform by Turgot, Necker and Calonne were each blocked by privileged groups.']
MORE = 'Food prices turned a political crisis into a popular one. After the failed harvest of 1788, bread took up most of a Paris labourer\'s wages by the spring of 1789. When the Estates-General met in May, delegates arrived with lists of grievances and a hungry public behind them, which made compromise over voting much harder.'

def word(kind, name):
    a = win32com.client.DispatchEx('Word.Application'); a.DisplayAlerts = 0
    try:
        d = a.Documents.Add()
        for i, p in enumerate(ESSAY + ([MORE] if kind == 'essay2' else ['Bread prices also rose sharply.'] if kind == 'sentence' else [])):
            r = d.Content; r.InsertAfter(p + '\r')
        d.Content.Font.Size = 14; d.Paragraphs(1).Range.Font.Size = 24
        d.SaveAs(str(Path(tempfile.mkdtemp(prefix='wrk')) / 'French Revolution essay.docx'))
        a.Visible = True; a.WindowState = 0
        h = a.ActiveWindow.Hwnd
        win32gui.SetWindowPos(h, 0, X, 0, W, H, win32con.SWP_NOZORDER | win32con.SWP_NOACTIVATE)
        a.Selection.EndKey(6)
        if kind == 'essay1scroll': a.ActiveWindow.SmallScroll(Down=4)
        time.sleep(4)
        return grab(h, name)
    finally: a.Quit(0)

def excel(kind, name):
    a = win32com.client.DispatchEx('Excel.Application'); a.DisplayAlerts = False
    try:
        wb = a.Workbooks.Add(); s = wb.ActiveSheet
        if kind == 'trip':
            rows, fn = [['Spring break trip', '', ''], ['Item', 'Cost', 'Booked'], ['Flights to Cancun', 412, 'yes'], ['Hotel, 4 nights', 560, 'no'], ['Snorkeling tour', 75, 'no'], ['Sunscreen', 14, ''], ['Swimsuit', 38, ''], ['Airport parking', 60, 'no']], 'Spring break.xlsx'
        else:
            data = [[.2, 9.02], [.3, 11.01], [.4, 12.72], [.5, 14.21], [.6, 15.55], [.7, 16.82]]
            n = 6 if kind == 'pendulum2' else 3
            rows = [['Pendulum lab: period vs length', '', '', ''], ['Length (m)', 'Time for 10 swings (s)', 'Period T (s)', 'g = 4 pi^2 L / T^2']]
            for i, (l, t) in enumerate(data): rows.append([l, t, round(t / 10, 3), round(39.478 * l / (t / 10) ** 2, 2)] if i < n else [l, '', '', ''])
            if kind == 'pendulum2': rows.append(['Mean g (m/s^2)', '', '', 9.75])
            fn = 'Pendulum lab.xlsx'
        for i, r in enumerate(rows):
            for j, v in enumerate(r): s.Cells(i + 1, j + 1).Value = v
        s.Columns.AutoFit(); wb.SaveAs(str(Path(tempfile.mkdtemp(prefix='wrk')) / fn))
        s.Range('F9' if kind == 'pendulum1cell' else 'A6').Select()
        a.Visible = True; a.WindowState = -4143
        h = a.Hwnd
        win32gui.SetWindowPos(h, 0, X, 0, W, H, win32con.SWP_NOZORDER | win32con.SWP_NOACTIVATE)
        time.sleep(4)
        return grab(h, name)
    finally: a.Quit()

def ppt(kind, name):
    # PowerPoint is single-instance: refuse rather than touch the user's open decks.
    if 'POWERPNT.EXE' in subprocess.run(['tasklist'], capture_output=True, text=True).stdout: raise RuntimeError('PowerPoint already open')
    a = win32com.client.DispatchEx('PowerPoint.Application')
    try:
        a.Visible = True
        d = a.Presentations.Add()
        for t, b in [('Photosynthesis', 'How plants store sunlight'), ('Light reactions', 'Happen in the thylakoid\rSplit water, release oxygen\rMake ATP and NADPH'), ('The Calvin cycle', 'Happens in the stroma\rFixes carbon dioxide')]:
            s = d.Slides.Add(d.Slides.Count + 1, 1 if d.Slides.Count == 0 else 2)
            s.Shapes(1).TextFrame.TextRange.Text = t; s.Shapes(2).TextFrame.TextRange.Text = b
        d.SaveAs(str(Path(tempfile.mkdtemp(prefix='wrk')) / 'Photosynthesis.pptx'))
        a.ActiveWindow.View.GotoSlide(2)
        h = win32gui.FindWindow('PPTFrameClass', None)
        win32gui.ShowWindow(h, 4)
        win32gui.SetWindowPos(h, 0, X, 0, W, H, win32con.SWP_NOZORDER | win32con.SWP_NOACTIVATE)
        time.sleep(4)
        return grab(h, name)
    finally:
        for p in list(a.Presentations): p.Close()
        a.Quit()

APPS = {'word': (word, 'Microsoft Word'), 'excel': (excel, 'Microsoft Excel'), 'ppt': (ppt, 'Microsoft PowerPoint'), 'code': (vscode, 'Visual Studio Code')}
def shoot(spec, name):
    if spec.startswith('http'): return ['Google Chrome', chrome(spec, name)]
    k, _, rest = spec.partition(':'); f, app = APPS[k]
    return [app, f(rest, name)]

if __name__ == '__main__':
    cases = json.loads((HERE / 'cases.json').read_text()); only = sys.argv[1:]
    mp = OUT / 'titles.json'; titles = json.loads(mp.read_text()) if mp.exists() else {}
    if only and only[0] == 'moved':  # one short sentence added, and the same document twice
        print(shoot('word:essay1', 'mv0'), shoot('word:essay1', 'mv1'), shoot('word:sentence', 'mv2')); sys.exit()
    jobs = [(c[0], c[3]) for k in ('dev', 'images') for c in cases[k]] + [(p[0] + s, p[3 + i]) for p in cases['pairs'] for i, s in enumerate('ab')]
    for name, spec in jobs:
        if (only and name not in only) or (not only and name in titles): continue
        try: titles[name] = shoot(spec, name); print(name, titles[name], flush=True)
        except Exception as e: print(name, 'FAILED', repr(e)[:200], flush=True)
        mp.write_text(json.dumps(titles, indent=1))
