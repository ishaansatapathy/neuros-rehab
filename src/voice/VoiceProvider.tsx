/**
 * Voice-first input for the whole app.
 *
 * One microphone, always the same flow:
 *   speech → transcript (live, shown in the voice dock)
 *     1. a pending question (voice setup) gets the answer, or else
 *     2. the current page's command handler, or else
 *     3. global commands: navigation, language change, help, mute.
 *
 * Fast by design:
 *   - Commands and answers are acted on from the live (interim) transcript as soon as they are recognisable, instead
 *     of waiting for the browser's final result, which only arrives after a pause.
 *   - The microphone restarts the moment the app stops talking.
 *   - The dock shows whether the app is talking or listening, so people know when to speak.
 * While the app is speaking the microphone is paused, so the app never hears itself.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { LANGS, speechCode, translate, useI18n, type Lang } from '../i18n'
import type { MessageKey } from '../i18n'
import { onSpeakingChange, setVoice, speak } from '../lib/coach'
import { getProfile } from '../lib/store'
import { parseCommand, type Parsed } from './intents'
import { createRecognizer, recognitionSupported, type Recognizer } from './recognition'

/** A page handler returns true when it used the command. */
export type CommandHandler = (cmd: Parsed, raw: string) => boolean

export type MicPhase = 'off' | 'speaking' | 'starting' | 'listening'

/** Turns heard text into an answer; null = not an answer (yet). */
export type AnswerParser = (text: string) => string | null

type Ctx = {
  supported: boolean
  enabled: boolean
  phase: MicPhase
  setEnabled: (on: boolean) => void
  interim: string
  heard: string
  assistant: string
  errorKey: MessageKey | null
  /** Show and speak a message from the assistant; resolves when it has been said. */
  say: (text: string) => Promise<void>
  /** Show a message without speaking it. */
  show: (text: string) => void
  /**
   * Turn the mic on if needed and wait for an answer. With a parser, the answer is accepted the moment the live
   * transcript contains it. Resolves with the parsed value, '' when something was said but not understood, or null
   * when nothing was said before the timeout.
   */
  listenForAnswer: (parse?: AnswerParser, timeoutMs?: number) => Promise<string | null>
  registerHandler: (h: CommandHandler) => () => void
}

const VoiceContext = createContext<Ctx | null>(null)

/** A name has no keyword to wait for: accept the live transcript once it has been stable this long. */
const STABLE_MS = 900

type Waiter = { parse?: AnswerParser; resolve: (v: string | null) => void }

export function VoiceProvider({ children }: { children: ReactNode }) {
  const { lang, setLang, t } = useI18n()
  const navigate = useNavigate()
  const supported = recognitionSupported()

  const [enabled, setEnabledState] = useState(false)
  const [phase, setPhase] = useState<MicPhase>('off')
  const [interim, setInterim] = useState('')
  const [heard, setHeard] = useState('')
  const [assistant, setAssistant] = useState('')
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null)

  const rec = useRef<Recognizer | null>(null)
  const enabledRef = useRef(false)
  const speakingRef = useRef(false)
  const handlers = useRef<CommandHandler[]>([])
  const waiter = useRef<Waiter | null>(null)
  const stableTimer = useRef<number | undefined>(undefined)
  const langRef = useRef(lang)
  /** Result indexes of the current recognizer that were already acted on (from interim text). */
  const consumed = useRef(new Set<number>())
  const onTextRef = useRef<(text: string, final: boolean, index: number) => void>(() => undefined)

  const startRec = useCallback(() => {
    if (!enabledRef.current || speakingRef.current || rec.current) return
    const r = createRecognizer(speechCode(langRef.current))
    if (!r) return
    consumed.current = new Set()
    r.onstart = () => {
      if (rec.current === r) setPhase('listening')
    }
    r.onresult = e => {
      if (rec.current !== r) return
      let live = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        const text = res[0].transcript.trim()
        if (!text || consumed.current.has(i)) continue
        if (!res.isFinal) live += `${text} `
        onTextRef.current(text, res.isFinal, i)
      }
      setInterim(live.trim())
    }
    r.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setErrorKey('voice.micDenied')
        enabledRef.current = false
        setEnabledState(false)
        setPhase('off')
      } else if (e.error === 'network') {
        setErrorKey('voice.network')
      }
    }
    r.onend = () => {
      // An aborted, replaced recognizer must not touch the current one.
      if (rec.current !== r) return
      rec.current = null
      setInterim('')
      // Recognition stops by itself after silence; keep listening while the mic is on.
      if (enabledRef.current && !speakingRef.current) startRec()
      else setPhase(enabledRef.current ? 'speaking' : 'off')
    }
    rec.current = r
    setPhase('starting')
    try {
      r.start()
    } catch {
      rec.current = null
    }
  }, [])

  const stopRec = useCallback(() => {
    const r = rec.current
    rec.current = null
    r?.abort()
    setInterim('')
  }, [])

  const setEnabled = useCallback((on: boolean) => {
    enabledRef.current = on
    setEnabledState(on)
    setErrorKey(null)
    if (on) {
      startRec()
    } else {
      stopRec()
      setPhase('off')
      window.clearTimeout(stableTimer.current)
      waiter.current?.resolve(null)
      waiter.current = null
    }
  }, [startRec, stopRec])

  // Pause the mic while the app talks, and reopen it the moment it stops.
  useEffect(() => onSpeakingChange(speaking => {
    speakingRef.current = speaking
    if (speaking) {
      stopRec()
      if (enabledRef.current) setPhase('speaking')
    } else if (enabledRef.current) {
      startRec()
    }
  }), [startRec, stopRec])

  // Listen in the new language as soon as it changes.
  useEffect(() => {
    langRef.current = lang
    if (rec.current) {
      stopRec()
      startRec()
    }
  }, [lang, startRec, stopRec])

  useEffect(() => () => stopRec(), [stopRec])

  const say = useCallback((text: string) => {
    setAssistant(text)
    return speak(text, langRef.current)
  }, [])

  const show = useCallback((text: string) => setAssistant(text), [])

  const listenForAnswer = useCallback((parse?: AnswerParser, timeoutMs = 10000) => {
    if (!enabledRef.current) setEnabled(true)
    return new Promise<string | null>(resolve => {
      const timer = window.setTimeout(() => finish(null), timeoutMs)
      function finish(v: string | null) {
        window.clearTimeout(timer)
        window.clearTimeout(stableTimer.current)
        if (waiter.current?.resolve === finish) waiter.current = null
        resolve(v)
      }
      waiter.current = { parse, resolve: finish }
    })
  }, [setEnabled])

  const registerHandler = useCallback((h: CommandHandler) => {
    handlers.current.push(h)
    return () => {
      handlers.current = handlers.current.filter(x => x !== h)
    }
  }, [])

  // Global commands, used when the page did not handle the command.
  const handleGlobal = (cmd: Parsed): boolean => {
    const best = cmd.best
    if (!best) return false
    if (best.startsWith('lang:')) {
      const code = best.slice(5) as Lang
      setLang(code)
      langRef.current = code
      const name = LANGS.find(l => l.code === code)!.label
      void say(translate(code, 'voice.languageChanged', { lang: name }))
      return true
    }
    const needsProfile = (path: string) => (getProfile() ? path : '/setup?voice=1')
    switch (best) {
      case 'home': navigate('/'); return true
      case 'setup': navigate('/setup?voice=1'); return true
      case 'calibrate': navigate(needsProfile('/calibrate')); return true
      case 'session': navigate(needsProfile('/session')); return true
      case 'face': navigate('/face'); return true
      case 'progress': navigate(needsProfile('/progress')); return true
      case 'start': navigate(needsProfile('/session')); return true
      case 'help': void say(t('voice.help')); return true
      case 'mute': setVoice(false); setAssistant(t('voice.muted')); return true
      case 'unmute': setVoice(true); void say(t('voice.unmuted')); return true
      default: return false
    }
  }

  /** Command from heard text; true when something acted on it. */
  const runCommand = (text: string, final: boolean): boolean => {
    const cmd = parseCommand(text, langRef.current)
    for (const h of [...handlers.current].reverse()) if (h(cmd, text)) return true
    if (handleGlobal(cmd)) return true
    if (final) setAssistant(t('voice.notUnderstood'))
    return false
  }

  onTextRef.current = (text, final, index) => {
    const w = waiter.current
    if (w) {
      // Answering a question.
      if (w.parse) {
        const v = w.parse(text)
        if (v !== null) {
          consumed.current.add(index)
          setHeard(text)
          w.resolve(v)
        } else if (final) {
          setHeard(text)
          w.resolve('')
        }
        return
      }
      // Free answer (a name): take the final text, or the live text once it stops changing.
      window.clearTimeout(stableTimer.current)
      const accept = () => {
        consumed.current.add(index)
        setHeard(text)
        w.resolve(text)
      }
      if (final) accept()
      else stableTimer.current = window.setTimeout(accept, STABLE_MS)
      return
    }
    // A command: act as soon as one is recognisable in the live text, and ignore the rest of that phrase.
    if (runCommand(text, final)) {
      consumed.current.add(index)
      setHeard(text)
    } else if (final) {
      setHeard(text)
    }
  }

  const value: Ctx = { supported, enabled, phase, setEnabled, interim, heard, assistant, errorKey, say, show, listenForAnswer, registerHandler }
  return <VoiceContext.Provider value={value}>{children}</VoiceContext.Provider>
}

export function useVoice(): Ctx {
  const ctx = useContext(VoiceContext)
  if (!ctx) throw new Error('useVoice must be used inside VoiceProvider')
  return ctx
}

/** Register page-level voice commands. The latest handler is always used, without re-registering. */
export function useVoiceCommands(handler: CommandHandler): void {
  const { registerHandler } = useVoice()
  const ref = useRef(handler)
  useEffect(() => {
    ref.current = handler
  })
  useEffect(() => registerHandler((cmd, raw) => ref.current(cmd, raw)), [registerHandler])
}
