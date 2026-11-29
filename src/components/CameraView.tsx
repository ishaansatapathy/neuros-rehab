import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { fingerOfJoint, HAND_EDGES, type Point } from '../lib/handMath'

type Props = {
  videoRef: RefObject<HTMLVideoElement | null>
  landmarks: Point[] | null
  /** Colour per landmark id (e.g. amber for fingers that are off target). */
  jointColor?: (id: number) => string
  overlay?: ReactNode
  message?: string
}

/** Mirrored webcam view with the tracked hand skeleton drawn on top. */
export default function CameraView({ videoRef, landmarks, jointColor, overlay, message }: Props) {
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

    ctx.lineWidth = Math.max(3, w / 220)
    ctx.lineCap = 'round'
    for (const [a, b] of HAND_EDGES) {
      ctx.strokeStyle = jointColor ? jointColor(b) : '#5eead4'
      ctx.beginPath()
      ctx.moveTo(landmarks[a].x * w, landmarks[a].y * h)
      ctx.lineTo(landmarks[b].x * w, landmarks[b].y * h)
      ctx.stroke()
    }
    landmarks.forEach((p, id) => {
      ctx.fillStyle = jointColor ? jointColor(id) : '#ffffff'
      ctx.beginPath()
      ctx.arc(p.x * w, p.y * h, fingerOfJoint(id) === -1 ? 7 : 5, 0, Math.PI * 2)
      ctx.fill()
    })
  }, [landmarks, jointColor, videoRef])

  return (
    <div className="camera">
      <video ref={videoRef} playsInline muted />
      <canvas ref={canvasRef} />
      {message && <div className="camera-message">{message}</div>}
      {overlay}
    </div>
  )
}
