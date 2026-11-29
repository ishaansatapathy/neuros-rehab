import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { HAND_EDGES, type Point } from '../lib/handMath'

type Props = {
  videoRef: RefObject<HTMLVideoElement | null>
  landmarks: Point[] | null
  /** Which landmarks to connect. Defaults to the hand skeleton; the face page passes the lip outline. */
  edges?: [number, number][]
  /** Colour per landmark id (e.g. amber for fingers that are off target). */
  jointColor?: (id: number) => string
  overlay?: ReactNode
  message?: string
}

/** Mirrored webcam view with the tracked skeleton (hand) or outline (lips) drawn on top. */
export default function CameraView({ videoRef, landmarks, edges = HAND_EDGES, jointColor, overlay, message }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const video = videoRef.current
    if (!canvas || !video) return
    const w = video.videoWidth || 640
    const h = video.videoHeight || 480
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    if (!landmarks) return

    const color = (id: number) => (jointColor ? jointColor(id) : '#5eead4')
    ctx.lineWidth = Math.max(3, w / 220)
    ctx.lineCap = 'round'
    const used = new Set<number>()
    for (const [a, b] of edges) {
      used.add(a)
      used.add(b)
      ctx.strokeStyle = color(b)
      ctx.beginPath()
      ctx.moveTo(landmarks[a].x * w, landmarks[a].y * h)
      ctx.lineTo(landmarks[b].x * w, landmarks[b].y * h)
      ctx.stroke()
    }
    for (const id of used) {
      ctx.fillStyle = color(id)
      ctx.beginPath()
      ctx.arc(landmarks[id].x * w, landmarks[id].y * h, id === 0 ? 7 : 5, 0, Math.PI * 2)
      ctx.fill()
    }
  }, [landmarks, edges, jointColor, videoRef])

  return (
    <div className="camera">
      <video ref={videoRef} playsInline muted />
      <canvas ref={canvasRef} />
      {message && <div className="camera-message">{message}</div>}
      {overlay}
    </div>
  )
}
