import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import en, { type MessageKey } from './en'
import hi from './hi'
import bn from './bn'
import ta from './ta'
import te from './te'
import mr from './mr'

export type { MessageKey }

export const LANGS = [
  { code: 'en', label: 'English', speech: 'en-IN' },
  { code: 'hi', label: 'हिन्दी', speech: 'hi-IN' },
  { code: 'bn', label: 'বাংলা', speech: 'bn-IN' },
  { code: 'ta', label: 'தமிழ்', speech: 'ta-IN' },
  { code: 'te', label: 'తెలుగు', speech: 'te-IN' },
  { code: 'mr', label: 'मराठी', speech: 'mr-IN' },
] as const

export type Lang = (typeof LANGS)[number]['code']

const DICTS: Record<Lang, Record<MessageKey, string>> = { en, hi, bn, ta, te, mr }

export type Vars = Record<string, string | number>
export type T = (key: MessageKey, vars?: Vars) => string

export function translate(lang: Lang, key: MessageKey, vars: Vars = {}): string {
  let text = DICTS[lang][key] ?? en[key]
  for (const [k, v] of Object.entries(vars)) text = text.split(`{${k}}`).join(String(v))
  return text
}

const STORAGE_KEY = 'neuros.lang'

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && saved in DICTS) return saved as Lang
  } catch {
    /* storage blocked */
  }
  const nav = (navigator.language || 'en').slice(0, 2)
  return nav in DICTS ? (nav as Lang) : 'en'
}

/** Speech code for a language, e.g. hi → hi-IN. */
export function speechCode(lang: Lang): string {
  return LANGS.find(l => l.code === lang)!.speech
}

/** True when the browser has a voice installed for this language. */
export function hasVoice(lang: Lang): boolean {
  if (!('speechSynthesis' in window)) return false
  const prefix = lang.toLowerCase()
  return window.speechSynthesis.getVoices().some(v => v.lang.toLowerCase().replace('_', '-').startsWith(prefix))
}

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: T; voiceAvailable: boolean }

const I18nContext = createContext<Ctx | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)
  const [voicesTick, setVoicesTick] = useState(0)

  // Voices load asynchronously in most browsers.
  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const onChange = () => setVoicesTick(n => n + 1)
    window.speechSynthesis.addEventListener('voiceschanged', onChange)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', onChange)
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const value = useMemo<Ctx>(() => {
    void voicesTick
    return {
      lang,
      setLang: (l: Lang) => {
        setLangState(l)
        try {
          localStorage.setItem(STORAGE_KEY, l)
        } catch {
          /* ignore */
        }
      },
      t: (key, vars) => translate(lang, key, vars),
      voiceAvailable: hasVoice(lang),
    }
  }, [lang, voicesTick])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): Ctx {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider')
  return ctx
}

export function LanguageSelect() {
  const { lang, setLang, t } = useI18n()
  return (
    <label className="lang-select">
      <span className="sr-only">{t('lang.label')}</span>
      <span aria-hidden>🌐</span>
      <select value={lang} onChange={e => setLang(e.target.value as Lang)} aria-label={t('lang.label')}>
        {LANGS.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
      </select>
    </label>
  )
}
