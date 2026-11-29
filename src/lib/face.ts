/**
 * Face and mouth exercises after stroke.
 *
 * A stroke often weakens one side of the face: the mouth droops, smiling is lopsided, and speaking, eating and closing
 * the lips get harder. Facial exercises follow the same neuroplasticity principles as the hand.
 *
 * MediaPipe's Face Landmarker gives 52 expression "blendshapes" (0-1), several of them per side of the face
 * (mouthSmileLeft / mouthSmileRight follow the ARKit convention: the user's own left and right).
 * Just as the healthy hand is the target for the weak hand, for the face **the healthy side is the target for the weak
 * side**: symmetry is part of the score.
 */
import type { MessageKey, T } from '../i18n'

export type Side = 'left' | 'right'

export type FaceExercise = {
  id: 'smile' | 'pucker' | 'open' | 'side'
  emoji: string
  /** Whether the exercise has a left and a right part to compare. */
  sided: boolean
}

export const FACE_EXERCISES: FaceExercise[] = [
  { id: 'smile', emoji: '😁', sided: true },
  { id: 'pucker', emoji: '😗', sided: false },
  { id: 'open', emoji: '😮', sided: false },
  { id: 'side', emoji: '😏', sided: true },
]

export const faceName = (t: T, id: FaceExercise['id']) => t(`face.ex.${id}.name` as MessageKey)
export const faceCue = (t: T, id: FaceExercise['id']) => t(`face.ex.${id}.cue` as MessageKey)

export type FaceScore = {
  score: number
  /** Movement strength per side, 0-1 (sided exercises only). */
  left?: number
  right?: number
  /** 0-1: 1 = both sides move equally. */
  symmetry?: number
  weakSide?: Side
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/** Value of a blendshape that counts as a full movement (MediaPipe rarely reaches 1.0). */
const FULL = { smile: 0.6, pucker: 0.6, jawOpen: 0.5, side: 0.45 }

function sided(left: number, right: number, full: number): FaceScore {
  const l = clamp01(left / full)
  const r = clamp01(right / full)
  const strength = (l + r) / 2
  const symmetry = Math.max(l, r) < 0.1 ? 0 : Math.min(l, r) / Math.max(l, r)
  // Strength counts most, but a lopsided movement cannot score full marks: the healthy side sets the bar.
  const score = Math.round(100 * strength * (0.6 + 0.4 * symmetry))
  return { score, left: l, right: r, symmetry, weakSide: l < r ? 'left' : 'right' }
}

export function scoreFace(id: FaceExercise['id'], b: Record<string, number>): FaceScore {
  const v = (k: string) => b[k] ?? 0
  switch (id) {
    case 'smile':
      return sided(v('mouthSmileLeft'), v('mouthSmileRight'), FULL.smile)
    case 'side': {
      // Lips pulled to one side, then the other. Whichever side is moving now is scored; both are tracked.
      const s = sided(v('mouthLeft'), v('mouthRight'), FULL.side)
      const best = Math.max(s.left ?? 0, s.right ?? 0)
      return { ...s, score: Math.round(100 * best), symmetry: undefined }
    }
    case 'pucker':
      return { score: Math.round(100 * clamp01(v('mouthPucker') / FULL.pucker)) }
    case 'open':
      return { score: Math.round(100 * clamp01(v('jawOpen') / FULL.jawOpen)) }
  }
}

/** Outer lip outline from MediaPipe's 478-point face mesh, as consecutive pairs. */
const LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185]
export const LIP_EDGES: [number, number][] = LIPS.map((p, i) => [p, LIPS[(i + 1) % LIPS.length]])

/** Landmark ids on the user's left half of the lips (image right before mirroring): used to colour the weak side. */
export const LEFT_LIP_POINTS = new Set([291, 375, 321, 405, 314, 409, 270, 269, 267])
