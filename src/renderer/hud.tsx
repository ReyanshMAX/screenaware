import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { LiveStatus } from '../shared/types'
import '../shared/api'
import { HudView } from './parts'
import './fonts'
import './ui.css'

function Hud() {
  const [s, set] = useState<LiveStatus | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { void window.wr.getStatus().then(set); return window.wr.onStatus(set) }, [])
  useLayoutEffect(() => { if (ref.current) window.wr.hudHeight(ref.current.offsetHeight) })
  if (!s) return null
  return <div ref={ref}><HudView s={s} on={{ act: (a) => void window.wr.act(a), toggleBreak: () => void window.wr.toggleBreak(), end: () => void window.wr.requestEnd(), mark: (a, v) => void window.wr.mark(a, v) }} /></div>
}
createRoot(document.getElementById('root')!).render(<Hud />)
