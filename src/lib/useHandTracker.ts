/**
 * Webcam + MediaPipe Hand Landmarker, running entirely in the browser. Video never leaves the device.
 */
import { useEffect, useRef, useState } from 'react'
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import type { Point } from './handMath'

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.34/wasm'
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

export type HandFrame = {
  time: number
  /** Normalised image coordinates (0-1), for drawing. */
  image: Point[] | null
  /** Metric 3D coordinates centred on the hand, for angles. */
  world: Point[] | null
}

export type TrackerStatus = 'loading' | 'ready' | 'no-camera' | 'error'

let landmarkerPromise: Promise<HandLandmarker> | null = null

function getLandmarker(): Promise<HandLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = FilesetResolver.forVisionTasks(WASM_URL).then(fileset =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5,
      }),
    )
    landmarkerPromise.catch(() => {
      landmarkerPromise = null
    })
  }
  return landmarkerPromise
}

/**
 * Starts the camera and calls `onFrame` for every processed video frame.
 * The callback is read through a ref, so it can change on every render without restarting the camera.
 */
export function useHandTracker(onFrame: (f: HandFrame) => void) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const callback = useRef(onFrame)
  const [status, setStatus] = useState<TrackerStatus>('loading')
  const [message, setMessage] = useState('Loading hand tracking model…')

  useEffect(() => {
    callback.current = onFrame
  })

  useEffect(() => {
    let stream: MediaStream | null = null
    let raf = 0
    let cancelled = false
    let lastVideoTime = -1

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: false,
        })
      } catch {
        setStatus('no-camera')
        setMessage('Camera not available. Allow camera access in your browser and reload the page.')
        return
      }
      const video = videoRef.current
      if (!video || cancelled) return
      video.srcObject = stream
      await video.play().catch(() => undefined)

      let landmarker: HandLandmarker
      try {
        landmarker = await getLandmarker()
      } catch {
        setStatus('error')
        setMessage('Could not load the hand tracking model. Check the internet connection and reload.')
        return
      }
      if (cancelled) return
      setStatus('ready')
      setMessage('')

      const loop = () => {
        if (cancelled) return
        if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime
          const now = performance.now()
          const res = landmarker.detectForVideo(video, now)
          callback.current({
            time: now,
            image: res.landmarks[0] ?? null,
            world: res.worldLandmarks[0] ?? null,
          })
        }
        raf = requestAnimationFrame(loop)
      }
      raf = requestAnimationFrame(loop)
    }

    start()
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach(t => t.stop())
    }
  }, [])

  return { videoRef, status, message }
}
