/**
 * Exercise library, scoring and the rules that turn a patient profile into a session plan.
 */
import { FINGERS, type Curls, type Finger } from './handMath'

/** Target curl per finger (thumb → pinky); null means "this finger is not judged in this pose". */
export type Targets = [number | null, number | null, number | null, number | null, number | null]

export type Pose = {
  id: string
  name: string
  cue: string
  emoji: string
  targets: Targets
  /** Pinch poses are judged on the thumb-index gap instead of curls alone. */
  pinch?: boolean
}

export const POSES: Record<string, Pose> = {
  open_hand: { id: 'open_hand', name: 'Open hand', emoji: '🖐️', cue: 'Spread your fingers and straighten them fully.', targets: [0.1, 0, 0, 0, 0] },
  half_fist: { id: 'half_fist', name: 'Half fist', emoji: '🤏', cue: 'Bend all four fingers halfway, like holding a cup.', targets: [null, 0.5, 0.5, 0.5, 0.5] },
  fist: { id: 'fist', name: 'Fist', emoji: '✊', cue: 'Close your hand into a full fist.', targets: [null, 1, 1, 1, 1] },
  point: { id: 'point', name: 'Point', emoji: '☝️', cue: 'Point with your index finger, keep the others bent.', targets: [null, 0, 1, 1, 1] },
  peace: { id: 'peace', name: 'Two fingers', emoji: '✌️', cue: 'Raise index and middle fingers, bend the rest.', targets: [null, 0, 0, 1, 1] },
  three: { id: 'three', name: 'Three fingers', emoji: '🤟', cue: 'Raise index, middle and ring fingers; bend the pinky.', targets: [null, 0, 0, 0, 1] },
  thumbs_up: { id: 'thumbs_up', name: 'Thumbs up', emoji: '👍', cue: 'Make a fist and lift your thumb straight.', targets: [0, 1, 1, 1, 1] },
  pinch: { id: 'pinch', name: 'Pinch', emoji: '👌', cue: 'Touch the tip of your thumb to the tip of your index finger.', targets: [null, null, null, null, null], pinch: true },
}

/** Progression ladders: once a pose is mastered, the next one in its family replaces it. */
export const LADDERS: string[][] = [
  ['half_fist', 'fist', 'thumbs_up'],
  ['point', 'peace', 'three'],
]

export type StrokeType = 'ischemic' | 'hemorrhagic' | 'unknown'
export type Severity = 'mild' | 'moderate' | 'severe'
export type Difficulty = 'easy' | 'medium' | 'hard'

export const DIFFICULTY: Record<Difficulty, { passBar: number; holdMs: number; reps: number }> = {
  easy: { passBar: 55, holdMs: 1000, reps: 2 },
  medium: { passBar: 65, holdMs: 1500, reps: 3 },
  hard: { passBar: 75, holdMs: 2000, reps: 3 },
}

export const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'medium', 'hard']

export type Plan = { title: string; why: string; poses: string[]; difficulty: Difficulty }

/**
 * Stroke type sets the emphasis, severity sets the starting difficulty.
 * Hemorrhagic: gross grasp and control first. Ischemic: fine motor and finger isolation.
 * Severe: only large, simple movements to begin with.
 */
export function planFor(stroke: StrokeType, severity: Severity): Plan {
  const difficulty: Difficulty = severity === 'mild' ? 'hard' : severity === 'moderate' ? 'medium' : 'easy'
  if (severity === 'severe') {
    return {
      title: 'Gentle range of motion',
      why: 'Severe weakness: start with large, simple open and close movements to rebuild the basic pattern.',
      poses: ['open_hand', 'half_fist', 'open_hand', 'fist'],
      difficulty,
    }
  }
  if (stroke === 'hemorrhagic') {
    return {
      title: 'Control and grasp',
      why: 'Hemorrhagic stroke: low-load grasping and stable control before fine finger work.',
      poses: ['open_hand', 'half_fist', 'fist', 'thumbs_up'],
      difficulty,
    }
  }
  if (stroke === 'ischemic') {
    return {
      title: 'Fine motor and extension',
      why: 'Ischemic stroke often affects hand dexterity: finger isolation, pinch and extension.',
      poses: ['open_hand', 'point', 'pinch', 'peace'],
      difficulty,
    }
  }
  return {
    title: 'Balanced hand plan',
    why: 'Stroke type not known: a mix of grasp, extension and isolation.',
    poses: ['open_hand', 'fist', 'point', 'pinch'],
    difficulty,
  }
}

export type FingerResult = { finger: Finger; target: number; actual: number; score: number }
export type PoseScore = { score: number; fingers: FingerResult[] }

/** Per-finger score: 1 when on target, 0 when half the full range or more away. */
function fingerScore(actual: number, target: number): number {
  return Math.max(0, 1 - Math.abs(actual - target) / 0.5)
}

/**
 * Score a live hand against a pose, 0-100.
 * When the patient recorded this pose with their healthy hand, that recording is the target for every judged finger:
 * the goal is what this patient's own hand can do, not a textbook hand.
 */
export function scorePose(pose: Pose, curls: Curls, gap: number, reference?: Curls): PoseScore {
  if (pose.pinch) {
    const refGap = 0.25
    const s = Math.max(0, Math.min(1, (0.9 - gap) / (0.9 - refGap)))
    return { score: Math.round(s * 100), fingers: [] }
  }
  const fingers: FingerResult[] = []
  pose.targets.forEach((t, i) => {
    if (t === null) return
    const target = reference ? reference[i] : t
    fingers.push({ finger: FINGERS[i], target, actual: curls[i], score: fingerScore(curls[i], target) })
  })
  const mean = fingers.reduce((s, f) => s + f.score, 0) / (fingers.length || 1)
  return { score: Math.round(mean * 100), fingers }
}

/** The finger furthest from its target, if it is far enough off to be worth naming. */
export function weakestFinger(result: PoseScore): FingerResult | null {
  let worst: FingerResult | null = null
  for (const f of result.fingers) if (!worst || f.score < worst.score) worst = f
  return worst && worst.score < 0.7 ? worst : null
}

/** Replace mastered poses with the next pose on their ladder. */
export function progressPoses(poses: string[], mastered: Set<string>): { poses: string[]; upgrades: string[] } {
  const upgrades: string[] = []
  const out = poses.map(id => {
    if (!mastered.has(id)) return id
    for (const ladder of LADDERS) {
      const i = ladder.indexOf(id)
      if (i >= 0 && i < ladder.length - 1 && !poses.includes(ladder[i + 1])) {
        upgrades.push(`${POSES[id].name} → ${POSES[ladder[i + 1]].name}`)
        return ladder[i + 1]
      }
    }
    return id
  })
  return { poses: out, upgrades }
}
