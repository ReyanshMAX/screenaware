// Sweeps the mouse along the shelf: the book under it must be the highest and the one named below. Needs seeded data.
// node tests/tools/shelf.mjs <cdpPort>
process.env.CDP = process.argv[2]
const { page, sleep } = await import('./cdp.mjs')
const p = await page('index.html'); await sleep(1500)
await p.send('Emulation.setDeviceMetricsOverride', { width: 1160, height: 740, deviceScaleFactor: 1, mobile: false }); await sleep(400)
let bad = 0
const read = () => p.ev(`(()=>{const b=[...document.querySelectorAll('.book')].slice(0,12);return {lift:b.map(x=>Math.round(-new DOMMatrix(getComputedStyle(x.querySelector('.cover')).transform).m42)),labels:b.map(x=>x.getAttribute('aria-label')),hover:b.findIndex(x=>x.matches(':hover')),cap:document.querySelector('.caption').innerText,wide:document.documentElement.scrollWidth-innerWidth}})()`)
for (let i = 0; i < 11; i++) for (const where of ['middle', 'bottom edge']) {
  const [x, y] = await p.ev(`(()=>{const r=document.querySelectorAll('.book')[${i}].getBoundingClientRect();return [r.x+r.width/2,${where === 'middle' ? 'r.y+r.height/2' : 'r.bottom-3'}]})()`)
  await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await sleep(560)
  const s = await read(), task = s.labels[i].split('. ')[0], when = s.labels[i].split('. ')[1]
  const ok = s.hover === i && s.lift[i] === 26 && s.lift.every((v, k) => k === i || v < 26) && s.cap.startsWith(task) && s.cap.includes(when)
  if (!ok) { bad++; console.log('FAIL', i, where, JSON.stringify({ lift: s.lift, hover: s.hover, cap: s.cap.slice(0, 90) })) } else if (i === 5) console.log('ok   ', where, 'lift', s.lift.join(' '))
  if (s.wide > 0) { bad++; console.log('FAIL page is wider than the window by', s.wide) }
}
void p.ev('window.close()')
console.log(bad ? `${bad} failed` : 'shelf ok'); process.exit(bad ? 1 : 0)
