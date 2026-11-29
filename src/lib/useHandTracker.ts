/**
 * Webcam + MediaPipe, running entirely in the browser. Video never leaves the device.
 * One hook for both trackers: the hand (21 landmarks) and the face (478 landmarks + 52 expression blendshapes).
 */
import { useEffect, useRef, useState } from 'react'
import { FaceLandmarker, FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import type { Point } from './handMath'
import type { MessageKey } from '../i18n'

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.34/wasm'
const HAND_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'

export type TrackerKind = 'hand' | 'face'

export type HandFrame = {
  time: number
  /** Normalised image coordinates (0-1), for drawing. */
  image: Point[] | null
  /** Hand only: metric 3D coordinates centred on the hand, for angles. */
  world: Point[] | null
  /** Face only: expression strengths 0-1 by name (mouthSmileLeft, jawOpen, …). */
  blend: Record<string, number> | null
}

export type TrackerStatus = 'loading' | 'ready' | 'no-camera' | 'error'

type Detector = { detect(video: HTMLVideoElement, now: number): Omit<HandFrame, 'time'> }

const cache: Partial<Record<TrackerKind, Promise<Detector>>> = {}

function load(kind: TrackerKind): Promise<Detector> {
  if (!cache[kind]) {
    cache[kind] = FilesetResolver.forVisionTasks(WASM_URL).then(async fileset => {
      if (kind === 'hand') {
        const hand = await HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: HAND_MODEL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 1,
        })
        return {
          detect: (video, now) => {
            const r = hand.detectForVideo(video, now)
            return { image: r.landmarks[0] ?? null, world: r.worldLandmarks[0] ?? null, blend: null }
          },
        }
      }
      const face = await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
      })
      return {
        detect: (video, now) => {
          const r = face.detectForVideo(video, now)
          const cats = r.faceBlendshapes?.[0]?.categories
          const blend = cats ? Object.fromEntries(cats.map(c => [c.categoryName, c.score])) : null
          return { image: r.faceLandmarks[0] ?? null, world: null, blend }
        },
      }
    })
    cache[kind]!.catch(() => {
      delete cache[kind]
    })
  }
  return cache[kind]!
}

/**
 * Starts the camera and calls `onFrame` for every processed video frame.
 * The callback is read through a ref, so it can change on every render without restarting the camera.
 */
export function useHandTracker(onFrame: (f: HandFrame) => void, kind: TrackerKind = 'hand') {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const callback = useRef(onFrame)
  const [status, setStatus] = useState<TrackerStatus>('loading')
  const [message, setMessage] = useState<MessageKey | ''>('cam.loading')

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
        setMessage('cam.noCamera')
        return
      }
      const video = videoRef.current
      if (!video || cancelled) return
      video.srcObject = stream
      await video.play().catch(() => undefined)

      let detector: Detector
      try {
        detector = await load(kind)
      } catch {
        setStatus('error')
        setMessage('cam.modelError')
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
          callback.current({ time: now, ...detector.detect(video, now) })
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
  }, [kind])

  return { videoRef, status, message }
}
