/**
 * The session coach: decides what to say, and when, from what the camera sees.
 *
 * Rules, in priority order (at most one message every few seconds, so it never nags):
 *   hand missing for 2 s                    → "bring your hand into view"
 *   hand visible but not moving, off target → "start with a small movement"
 *   one finger clearly off                  → "bend / straighten your <finger> a little more"
 *   matching or improving                   → stay quiet
 * Across attempts of the same pose (handled in the session page):
 *   2 missed attempts → assist: the pass bar drops 10 points (partial movement counts)
 *   a success while assisted → back to the full bar
 *
 * All wording comes from the i18n dictionaries, so the coach speaks every supported language.
 */
import { speechCode, type Lang, type T } from '../i18n'
import type { FingerResult } from './poses'

let voiceOn = true
export function setVoice(on: boolean): void {
  voiceOn = on
  if (!on) window.speechSynthesis?.cancel()
}

/** Speak with the browser's built-in voice. No key and no network needed. */
export function speak(text: string, lang: Lang): void {
  if (!voiceOn || !('speechSynthesis' in window)) return
  const code = speechCode(lang)
  const voice = window.speechSynthesis.getVoices().find(v => v.lang.replace('_', '-') === code)
    ?? window.speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith(lang))
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = code
  if (voice) u.voice = voice
  u.rate = 0.95
  window.speechSynthesis.speak(u)
}

export type CoachInput = {
  now: number
  handVisible: boolean
  lastSeenAt: number
  speed: number
  score: number
  passBar: number
  weakest: FingerResult | null
}

export type CoachState = { lastSpokeAt: number; lastKey: string }

const COOLDOWN_MS = 4500
const NO_HAND_MS = 2000
const STILL_SPEED = 0.25

/** Returns the message to give now, or null to stay quiet. */
export function coachTick(input: CoachInput, state: CoachState, t: T): string | null {
  if (input.now - state.lastSpokeAt < COOLDOWN_MS) return null

  let text: string | null = null
  let key = ''

  if (!input.handVisible) {
    if (input.now - input.lastSeenAt > NO_HAND_MS) {
      key = 'showHand'
      text = t('coach.showHand')
    }
  } else if (input.score >= input.passBar) {
    text = null
  } else if (input.speed < STILL_SPEED && input.score < input.passBar - 25) {
    key = 'moveSmall'
    text = t('coach.moveSmall')
  } else if (input.weakest) {
    const f = t(`coachFinger.${input.weakest.finger}`)
    const bend = input.weakest.actual < input.weakest.target
    key = `${bend ? 'bend' : 'straighten'}:${input.weakest.finger}`
    text = t(bend ? 'coach.bend' : 'coach.straighten', { f })
  }

  if (!text) return null
  // The same message twice in a row needs a longer gap.
  if (key === state.lastKey && input.now - state.lastSpokeAt < COOLDOWN_MS * 2) return null
  state.lastSpokeAt = input.now
  state.lastKey = key
  return text
}
