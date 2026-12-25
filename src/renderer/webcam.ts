import { createFace, headAway, openCamera, type FaceSample } from './face'

declare global { interface Window { cam: { send(s: unknown): void; state(s: string): void } } }
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0

// Frames are read straight from the video element and never copied, stored or sent.
async function run() {
  const v = document.getElementById('v') as HTMLVideoElement
  await openCamera(v)
  const detect = await createFace()
  // The first 20 samples with a face, while the user is looking at the screen, set "straight ahead".
  const cal: FaceSample[] = []
  const poses: { yaw: number; pitch: number }[] = []
  const recent: FaceSample[] = []
  const paper = location.search.includes('paper')
  window.cam.state('on')
  setInterval(() => {
    const s = detect(v)
    recent.push(s); if (recent.length > 6) recent.shift()
    if (!poses.length) {
      if (s.facePresent) cal.push(s)
      if (cal.length >= 20) {
        const p = { yaw: median(cal.map((c) => c.yaw)), pitch: median(cal.map((c) => c.pitch)) }
        poses.push(p)
        // Paper mode treats a head bowed towards the desk as attentive too. Looking at a lap measured +34 in kill test 3.
        if (paper) poses.push({ yaw: p.yaw, pitch: p.pitch + 30 })
      }
    }
    const present = recent.filter((r) => r.facePresent)
    const away = poses.length > 0 && present.filter((r) => poses.every((p) => headAway(r, p))).length > present.length / 2
    window.cam.send({ present: present.length * 2 > recent.length, yaw: Math.round(s.yaw), pitch: Math.round(s.pitch), away, t: s.t })
  }, 500)
}
run().catch(() => window.cam.state('failed'))
