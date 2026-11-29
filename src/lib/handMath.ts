/**
 * Hand geometry from MediaPipe's 21 landmarks.
 *
 * Landmark ids: 0 wrist · 1-4 thumb (CMC, MCP, IP, TIP) · 5-8 index · 9-12 middle · 13-16 ring · 17-20 pinky
 *
 * Every finger is reduced to one number, its "curl": 0 = fully straight, 1 = fully bent. Curl is computed from joint
 * angles, so it does not depend on where the hand is, how far it is from the camera, or which hand it is.
 */

export type Point = { x: number; y: number; z: number }
export type Curls = [number, number, number, number, number]

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const
export type Finger = (typeof FINGERS)[number]

/** Joint chains per finger, starting from the wrist. */
const CHAINS: number[][] = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [0, 9, 10, 11, 12],
  [0, 13, 14, 15, 16],
  [0, 17, 18, 19, 20],
]

/** Total bend (degrees) that counts as a fully curled finger. The thumb bends far less than the others. */
const FULL_BEND = [70, 220, 220, 220, 200]

/** Lines to draw for the skeleton overlay. */
export const HAND_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
]

/** Which finger a landmark belongs to (0 thumb … 4 pinky), or -1 for the wrist. */
export function fingerOfJoint(id: number): number {
  return id === 0 ? -1 : Math.floor((id - 1) / 4)
}

function sub(a: Point, b: Point): Point {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}

function len(v: Point): number {
  return Math.hypot(v.x, v.y, v.z)
}

export function distance(a: Point, b: Point): number {
  return len(sub(a, b))
}

/** Angle ABC in degrees: arccos((BA · BC) / (|BA| |BC|)). 180 means a straight joint. */
export function jointAngle(a: Point, b: Point, c: Point): number {
  const ba = sub(a, b)
  const bc = sub(c, b)
  const denom = len(ba) * len(bc)
  if (denom === 0) return 180
  const cos = (ba.x * bc.x + ba.y * bc.y + ba.z * bc.z) / denom
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v))
}

/** Curl of each finger, 0 (straight) to 1 (curled). Thumb skips the CMC joint, which barely flexes. */
export function fingerCurls(lm: Point[]): Curls {
  return CHAINS.map((chain, f) => {
    const start = f === 0 ? 1 : 0
    let bend = 0
    for (let i = start + 1; i < chain.length - 1; i++) {
      bend += 180 - jointAngle(lm[chain[i - 1]], lm[chain[i]], lm[chain[i + 1]])
    }
    return clamp01(bend / FULL_BEND[f])
  }) as Curls
}

/** Thumb tip to index tip, divided by palm length (wrist to middle knuckle), so it is scale-free. */
export function pinchGap(lm: Point[]): number {
  const palm = distance(lm[0], lm[9]) || 1
  return distance(lm[4], lm[8]) / palm
}

/** Average speed of the fingertips between two frames, in palm lengths per second. */
export function tipSpeed(prev: Point[], next: Point[], dtMs: number): number {
  if (dtMs <= 0) return 0
  const palm = distance(next[0], next[9]) || 1
  const tips = [4, 8, 12, 16, 20]
  const moved = tips.reduce((s, i) => s + distance(prev[i], next[i]), 0) / tips.length
  return moved / palm / (dtMs / 1000)
}

export function averageCurls(samples: Curls[]): Curls {
  const out: Curls = [0, 0, 0, 0, 0]
  if (samples.length === 0) return out
  for (const s of samples) for (let i = 0; i < 5; i++) out[i] += s[i]
  return out.map(v => v / samples.length) as Curls
}
