/**
 * Thin, typed wrapper around the browser's Web Speech API speech recognition (Chrome, Edge, Safari).
 * No key is needed. Chrome and Edge send audio to their own speech service, so voice input needs an internet connection.
 */

export type RecResultEvent = {
  resultIndex: number
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>
}

export type Recognizer = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: RecResultEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
}

type RecognizerCtor = new () => Recognizer

function ctor(): RecognizerCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function recognitionSupported(): boolean {
  return typeof window !== 'undefined' && ctor() !== null
}

export function createRecognizer(lang: string): Recognizer | null {
  const C = ctor()
  if (!C) return null
  const r = new C()
  r.lang = lang
  r.continuous = true
  r.interimResults = true
  r.maxAlternatives = 1
  return r
}
