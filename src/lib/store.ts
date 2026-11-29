/**
 * Everything is stored in the browser (localStorage). No account, no server, no keys.
 */
import type { T } from '../i18n'
import type { Curls } from './handMath'
import {
  DIFFICULTY_ORDER, planFor, planWhy, poseName, progressPoses,
  type Difficulty, type Plan, type Severity, type StrokeType,
} from './poses'

export type Profile = {
  name: string
  affectedHand: 'left' | 'right'
  stroke: StrokeType
  severity: Severity
}

export type PoseResult = { poseId: string; best: number; success: boolean; attempts: number }

export type SessionRecord = {
  id: string
  date: string
  difficulty: Difficulty
  avgScore: number
  successRate: number
  durationSec: number
  results: PoseResult[]
}

export type FaceSessionRecord = {
  id: string
  date: string
  avgScore: number
  /** Best smile symmetry reached, 0-100 (100 = both sides equal). */
  smileSymmetry: number | null
  results: { id: string; best: number; success: boolean }[]
}

const KEYS = { profile: 'neuros.profile', refs: 'neuros.references', sessions: 'neuros.sessions', face: 'neuros.faceSessions' }

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full or blocked: the app keeps working for this visit */
  }
}

export const getProfile = () => read<Profile | null>(KEYS.profile, null)
export const saveProfile = (p: Profile) => write(KEYS.profile, p)

export const getReferences = () => read<Record<string, Curls>>(KEYS.refs, {})
export function saveReference(poseId: string, curls: Curls): void {
  write(KEYS.refs, { ...getReferences(), [poseId]: curls })
}

export const getSessions = () => read<SessionRecord[]>(KEYS.sessions, [])
export function saveSession(s: SessionRecord): void {
  write(KEYS.sessions, [...getSessions(), s])
}

export const getFaceSessions = () => read<FaceSessionRecord[]>(KEYS.face, [])
export function saveFaceSession(s: FaceSessionRecord): void {
  write(KEYS.face, [...getFaceSessions(), s])
}

export function resetAll(): void {
  try {
    Object.values(KEYS).forEach(k => localStorage.removeItem(k))
  } catch {
    /* ignore */
  }
}

/** Why the plan looks the way it does. Stored as data and turned into text in the viewer's language. */
export type Reason =
  | { kind: 'base' }
  | { kind: 'up'; a: number; b: number; level: Difficulty }
  | { kind: 'down'; score: number; level: Difficulty }
  | { kind: 'keep'; score: number; level: Difficulty }
  | { kind: 'ladder'; upgrades: [string, string][] }

export type NextPlan = Plan & { reasons: Reason[] }

export function reasonText(t: T, plan: Plan, r: Reason): string {
  switch (r.kind) {
    case 'base': return planWhy(t, plan.id)
    case 'up': return t('reason.up', { a: r.a, b: r.b, level: t(`difficulty.${r.level}`) })
    case 'down': return t('reason.down', { score: r.score, level: t(`difficulty.${r.level}`) })
    case 'keep': return t('reason.keep', { score: r.score, level: t(`difficulty.${r.level}`) })
    case 'ladder': return t('reason.ladder', { list: r.upgrades.map(([a, b]) => `${poseName(t, a)} → ${poseName(t, b)}`).join(', ') })
  }
}

/**
 * The plan for the next session: the profile's base plan, adapted by history.
 *  - average score ≥ 85 in each of the last two sessions → one difficulty step up
 *  - average score < 50 in the last session → one step down (struggling hurts motor learning)
 *  - a pose passed on every rep with a best score ≥ 90 in the last two sessions → replaced by the next pose on its ladder
 */
export function nextPlan(profile: Profile, sessions: SessionRecord[]): NextPlan {
  const base = planFor(profile.stroke, profile.severity)
  const reasons: Reason[] = [{ kind: 'base' }]
  if (sessions.length === 0) return { ...base, reasons }

  const last = sessions[sessions.length - 1]
  let level = DIFFICULTY_ORDER.indexOf(last.difficulty)
  const lastTwo = sessions.slice(-2)

  if (lastTwo.length === 2 && lastTwo.every(s => s.avgScore >= 85) && level < 2) {
    level += 1
    reasons.push({ kind: 'up', a: lastTwo[0].avgScore, b: lastTwo[1].avgScore, level: DIFFICULTY_ORDER[level] })
  } else if (last.avgScore < 50 && level > 0) {
    level -= 1
    reasons.push({ kind: 'down', score: last.avgScore, level: DIFFICULTY_ORDER[level] })
  } else {
    reasons.push({ kind: 'keep', score: last.avgScore, level: DIFFICULTY_ORDER[level] })
  }

  const mastered = new Set<string>()
  if (lastTwo.length === 2) {
    for (const id of base.poses) {
      const ok = lastTwo.every(s => s.results.some(r => r.poseId === id && r.success && r.best >= 90))
      if (ok) mastered.add(id)
    }
  }
  const { poses, upgrades } = progressPoses(base.poses, mastered)
  if (upgrades.length) reasons.push({ kind: 'ladder', upgrades })

  return { ...base, poses, difficulty: DIFFICULTY_ORDER[level], reasons }
}
