import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'

export interface FaceSample { facePresent: boolean; yaw: number; pitch: number; t: number }

export async function createFace(): Promise<(v: HTMLVideoElement) => FaceSample> {
  const base = new URL('mediapipe', location.href).href
  const fileset = await FilesetResolver.forVisionTasks(`${base}/wasm`)
  const lm = await FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: `${base}/face_landmarker.task`, delegate: 'CPU' },
    runningMode: 'VIDEO', numFaces: 1, outputFacialTransformationMatrixes: true
  })
  return (v) => {
    const t = Date.now()
    const m = lm.detectForVideo(v, performance.now()).facialTransformationMatrixes?.[0]?.data
    if (!m) return { facePresent: false, yaw: 0, pitch: 0, t }
    // Column-major. The third column is where the face points.
    const x = m[8]!, y = m[9]!, z = m[10]!
    const deg = 180 / Math.PI
    return { facePresent: true, yaw: Math.atan2(x, z) * deg, pitch: Math.atan2(-y, Math.hypot(x, z)) * deg, t }
  }
}

export async function openCamera(v: HTMLVideoElement): Promise<void> {
  v.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false })
  await v.play()
}

/** Fixed before the trials ran. */
export const YAW_LIMIT = 20
export const PITCH_LIMIT = 15
export const headAway = (s: FaceSample, c: { yaw: number; pitch: number }): boolean =>
  Math.abs(s.yaw - c.yaw) > YAW_LIMIT || Math.abs(s.pitch - c.pitch) > PITCH_LIMIT
