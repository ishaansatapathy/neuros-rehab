/**
 * Voice-first input for the whole app.
 *
 * One microphone, always the same flow:
 *   speech → transcript (live, shown in the voice dock) → final text
 *     1. a pending question (voice onboarding) gets the answer, or else
 *     2. the current page's command handler, or else
 *     3. global commands: navigation, language change, help, mute.
 *
 * While the app is speaking the microphone is paused, so the app never hears itself.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { LANGS, speechCode, translate, useI18n, type Lang, type MessageKey } from '../i18n'
import { onSpeakingChange, setVoice, speak } from '../lib/coach'
import { getProfile } from '../lib/store'
import { parseCommand, type Parsed } from './intents'
import { createRecognizer, recognitionSupported, type Recognizer } from './recognition'

/** A page handler returns true when it used the command. */
export type CommandHandler = (cmd: Parsed) => boolean

type Ctx = {
  supported: boolean
  enabled: boolean
  setEnabled: (on: boolean) => void
  interim: string
  heard: string
  assistant: string
  errorKey: MessageKey | null
  /** Show and speak a message from the assistant; resolves when it has been said. */
  say: (text: string) => Promise<void>
  /** Turn the mic on if needed and return the next thing the user says (null after the timeout). */
  listenForAnswer: (timeoutMs?: number) => Promise<string | null>
  registerHandler: (h: CommandHandler) => () => void
}

const VoiceContext = createContext<Ctx | null>(null)

const RESTART_DELAY_MS = 250

export function VoiceProvider({ children }: { children: ReactNode }) {
  const { lang, setLang, t } = useI18n()
  const navigate = useNavigate()
  const supported = recognitionSupported()

  const [enabled, setEnabledState] = useState(false)
  const [interim, setInterim] = useState('')
  const [heard, setHeard] = useState('')
  const [assistant, setAssistant] = useState('')
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null)

  const rec = useRef<Recognizer | null>(null)
  const enabledRef = useRef(false)
  const speakingRef = useRef(false)
  const runningRef = useRef(false)
  const handlers = useRef<CommandHandler[]>([])
  const answerWaiter = useRef<((text: string | null) => void) | null>(null)
  const langRef = useRef(lang)
  const onFinalRef = useRef<(text: string) => void>(() => undefined)

  const startRec = useCallback(() => {
    if (!enabledRef.current || speakingRef.current || runningRef.current) return
    const r = createRecognizer(speechCode(langRef.current))
    if (!r) return
    r.onresult = e => {
      let live = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        const text = res[0].transcript.trim()
        if (res.isFinal) {
          if (text) onFinalRef.current(text)
        } else {
          live += `${text} `
        }
      }
      setInterim(live.trim())
    }
    r.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setErrorKey('voice.micDenied')
        enabledRef.current = false
        setEnabledState(false)
      } else if (e.error === 'network') {
        setErrorKey('voice.network')
      }
    }
    r.onend = () => {
      // An aborted, replaced recognizer must not touch the current one.
      if (rec.current !== r) return
      rec.current = null
      runningRef.current = false
      setInterim('')
      // Recognition stops by itself after silence; keep listening while the mic is on.
      if (enabledRef.current && !speakingRef.current) window.setTimeout(startRec, RESTART_DELAY_MS)
    }
    try {
      r.start()
      rec.current = r
      runningRef.current = true
    } catch {
      runningRef.current = false
    }
  }, [])

  const stopRec = useCallback(() => {
    rec.current?.abort()
    rec.current = null
    runningRef.current = false
    setInterim('')
  }, [])

  const setEnabled = useCallback((on: boolean) => {
    enabledRef.current = on
    setEnabledState(on)
    setErrorKey(null)
    if (on) startRec()
    else {
      stopRec()
      answerWaiter.current?.(null)
      answerWaiter.current = null
    }
  }, [startRec, stopRec])

  // Pause the mic while the app talks.
  useEffect(() => onSpeakingChange(speaking => {
    speakingRef.current = speaking
    if (speaking) stopRec()
    else if (enabledRef.current) window.setTimeout(startRec, RESTART_DELAY_MS)
  }), [startRec, stopRec])

  // Listen in the new language as soon as it changes.
  useEffect(() => {
    langRef.current = lang
    if (runningRef.current) {
      stopRec()
      window.setTimeout(startRec, RESTART_DELAY_MS)
    }
  }, [lang, startRec, stopRec])

  useEffect(() => () => stopRec(), [stopRec])

  const say = useCallback((text: string) => {
    setAssistant(text)
    return speak(text, langRef.current)
  }, [])

  const listenForAnswer = useCallback((timeoutMs = 9000) => {
    if (!enabledRef.current) setEnabled(true)
    return new Promise<string | null>(resolve => {
      const timer = window.setTimeout(() => {
        if (answerWaiter.current === finish) answerWaiter.current = null
        resolve(null)
      }, timeoutMs)
      function finish(text: string | null) {
        window.clearTimeout(timer)
        resolve(text)
      }
      answerWaiter.current = finish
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
    switch (best) {
      case 'home': navigate('/'); return true
      case 'setup': navigate('/setup'); return true
      case 'calibrate': navigate(getProfile() ? '/calibrate' : '/setup?voice=1'); return true
      case 'session': navigate(getProfile() ? '/session' : '/setup?voice=1'); return true
      case 'face': navigate('/face'); return true
      case 'progress': navigate(getProfile() ? '/progress' : '/setup?voice=1'); return true
      case 'start': navigate(getProfile() ? '/session' : '/setup?voice=1'); return true
      case 'help': void say(t('voice.help')); return true
      case 'mute': setVoice(false); setAssistant(t('voice.muted')); return true
      case 'unmute': setVoice(true); void say(t('voice.unmuted')); return true
      default: return false
    }
  }

  onFinalRef.current = (text: string) => {
    setHeard(text)
    setInterim('')
    if (answerWaiter.current) {
      const w = answerWaiter.current
      answerWaiter.current = null
      w(text)
      return
    }
    const cmd = parseCommand(text, langRef.current)
    for (const h of [...handlers.current].reverse()) if (h(cmd)) return
    if (!handleGlobal(cmd)) setAssistant(t('voice.notUnderstood'))
  }

  const value: Ctx = { supported, enabled, setEnabled, interim, heard, assistant, errorKey, say, listenForAnswer, registerHandler }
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
  useEffect(() => registerHandler(cmd => ref.current(cmd)), [registerHandler])
}
