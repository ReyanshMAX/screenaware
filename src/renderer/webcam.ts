import { createFace, openCamera } from './face'

declare global { interface Window { cam: { send(s: unknown): void; state(s: string): void } } }

// Frames are read straight from the video element and never copied, stored or sent. Only these four values leave this window.
async function run() {
  const v = document.getElementById('v') as HTMLVideoElement
  await openCamera(v)
  const detect = await createFace()
  window.cam.state('on')
  setInterval(() => {
    const s = detect(v)
    window.cam.send({ present: s.facePresent, yaw: Math.round(s.yaw), pitch: Math.round(s.pitch), t: s.t })
  }, 500)
}
run().catch(() => window.cam.state('failed'))
