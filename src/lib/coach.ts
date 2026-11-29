/**
 * The session coach: decides what to say, and when, from what the camera sees.
 *
 * Rules, in priority order (at most one message every few seconds, so it never nags):
 *   hand missing for 2 s                    → "bring your hand into view"
 *   hand visible but not moving, off target → "start with a small movement"
 *   one finger clearly off                  → "bend / straighten your <finger> a little more"
 *   matching or improving                   → stay quiet
 * Across attempts of the same pose:
 *   2 missed attempts → assist: the pass bar drops 10 points (partial movement counts)
 *   a success while assisted → back to the full bar
 */
import type { Finger } from './handMath'
import type { FingerResult } from './poses'

export type Lang = 'en' | 'hi'

const FINGER_NAMES: Record<Lang, Record<Finger, string>> = {
  en: { thumb: 'thumb', index: 'index finger', middle: 'middle finger', ring: 'ring finger', pinky: 'little finger' },
  hi: { thumb: 'अंगूठा', index: 'तर्जनी', middle: 'बीच की उंगली', ring: 'अनामिका', pinky: 'छोटी उंगली' },
}

const PHRASES: Record<Lang, Record<string, string>> = {
  en: {
    showHand: 'Bring your hand into view of the camera.',
    moveSmall: 'Start with a small movement. Any movement helps.',
    bend: 'Bend your {f} a little more.',
    straighten: 'Straighten your {f} a little more.',
    hold: 'Good! Hold it there.',
    success: 'Well done!',
    assist: 'Let us make this one a bit easier. Partial movement counts.',
    next: 'Next: {p}.',
    done: 'Session complete. Great work today.',
  },
  hi: {
    showHand: 'अपना हाथ कैमरे के सामने लाइए।',
    moveSmall: 'छोटी सी हरकत से शुरू कीजिए। हर हरकत मदद करती है।',
    bend: 'अपनी {f} थोड़ा और मोड़िए।',
    straighten: 'अपनी {f} थोड़ा और सीधी कीजिए।',
    hold: 'बहुत अच्छे! ऐसे ही रोकिए।',
    success: 'शाबाश!',
    assist: 'इसे थोड़ा आसान करते हैं। थोड़ी हरकत भी गिनी जाएगी।',
    next: 'अगला: {p}।',
    done: 'सेशन पूरा हुआ। आज बहुत अच्छा काम किया।',
  },
}

export function phrase(lang: Lang, key: string, vars: Record<string, string> = {}): string {
  let text = PHRASES[lang][key] ?? PHRASES.en[key] ?? key
  for (const [k, v] of Object.entries(vars)) text = text.replace(`{${k}}`, v)
  return text
}

export function fingerName(lang: Lang, f: Finger): string {
  return FINGER_NAMES[lang][f]
}

let voiceOn = true
export function setVoice(on: boolean): void {
  voiceOn = on
  if (!on) window.speechSynthesis?.cancel()
}

/** Speak with the browser's built-in voice. No key and no network needed. */
export function speak(text: string, lang: Lang): void {
  if (!voiceOn || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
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
export function coachTick(input: CoachInput, state: CoachState, lang: Lang): string | null {
  if (input.now - state.lastSpokeAt < COOLDOWN_MS) return null

  let key: string | null = null
  let vars: Record<string, string> = {}

  if (!input.handVisible) {
    if (input.now - input.lastSeenAt > NO_HAND_MS) key = 'showHand'
  } else if (input.score >= input.passBar) {
    key = null
  } else if (input.speed < STILL_SPEED && input.score < input.passBar - 25) {
    key = 'moveSmall'
  } else if (input.weakest) {
    key = input.weakest.actual < input.weakest.target ? 'bend' : 'straighten'
    vars = { f: fingerName(lang, input.weakest.finger) }
  }

  if (!key) return null
  const text = phrase(lang, key, vars)
  // Same message twice in a row needs a longer gap.
  if (key === state.lastKey && input.now - state.lastSpokeAt < COOLDOWN_MS * 2) return null
  state.lastSpokeAt = input.now
  state.lastKey = key
  return text
}
