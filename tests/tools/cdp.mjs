// Drives the running app over the DevTools port. Dev tool only.
import { writeFileSync } from 'node:fs'
const base = `http://127.0.0.1:${process.env.CDP ?? 9333}`
export async function page(match) {
  for (let i = 0; i < 60; i++) {
    try {
      const t = (await (await fetch(`${base}/json`)).json()).find((x) => x.type === 'page' && x.url.includes(match))
      if (t) return attach(t)
    } catch { /* not up yet */ }
    await sleep(300)
  }
  throw new Error('no page ' + match)
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function attach(t) {
  const ws = new WebSocket(t.webSocketDebuggerUrl)
  await new Promise((r) => { ws.onopen = r })
  let id = 0
  const pending = new Map()
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data)
    if (d.id) { pending.get(d.id)?.(d); pending.delete(d.id) }
    else if (d.method === 'Runtime.exceptionThrown') console.log('PAGE ERROR', d.params.exceptionDetails.exception?.description?.slice(0, 400))
  }
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
  await send('Runtime.enable')
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'eval failed')
    return r.result?.result?.value
  }
  return {
    ev, send, close: () => ws.close(),
    text: () => ev('document.body.innerText'),
    click: (label) => ev(`(()=>{const b=[...document.querySelectorAll('button,summary,label')].find(x=>x.innerText.trim().startsWith(${JSON.stringify(label)}));if(!b)throw new Error('no button '+${JSON.stringify(label)});b.click()})()`),
    fill: (sel, v) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)throw new Error('no field '+${JSON.stringify(sel)});const p=e.tagName==='TEXTAREA'?HTMLTextAreaElement:HTMLInputElement;Object.getOwnPropertyDescriptor(p.prototype,'value').set.call(e,${JSON.stringify(v)});e.dispatchEvent(new Event('input',{bubbles:true}))})()`),
    shot: async (file) => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(file, Buffer.from(r.result.data, 'base64')) }
  }
}
