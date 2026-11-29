import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { LANGS, useI18n, type Lang } from '../i18n'
import { getProfile, getSessions, nextPlan, reasonText, resetAll, saveProfile, type Profile } from '../lib/store'
import { DIFFICULTY, POSES, planTitle, poseCue, poseName } from '../lib/poses'
import { extractName, parseAnswer, type Slot } from '../voice/intents'
import { useVoice, useVoiceCommands } from '../voice/VoiceProvider'

const EMPTY: Profile = { name: '', affectedHand: 'right', stroke: 'ischemic', severity: 'moderate' }
const MAX_TRIES = 3

export default function Setup() {
  const { t, lang, setLang } = useI18n()
  const voice = useVoice()
  const [params, setParams] = useSearchParams()
  const [profile, setProfile] = useState<Profile>(() => getProfile() ?? EMPTY)
  const [saved, setSaved] = useState<boolean>(() => getProfile() !== null)
  const [talking, setTalking] = useState(false)
  const busy = useRef(false)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  function update<K extends keyof Profile>(key: K, value: Profile[K]) {
    setProfile(p => ({ ...p, [key]: value }))
    setSaved(false)
  }

  function commit(p: Profile) {
    saveProfile({ ...p, name: p.name.trim() || t('setup.defaultName') })
    setSaved(true)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    commit(profile)
  }

  function reset() {
    if (!window.confirm(t('setup.resetConfirm'))) return
    resetAll()
    setProfile(EMPTY)
    setSaved(false)
  }

  /**
   * Ask a question out loud and wait for a usable spoken answer. Choices ("left", "yes"…) are accepted the moment they
   * appear in the live transcript. Null means the user went quiet.
   */
  async function ask(question: string, slot: Slot | 'name'): Promise<string | null> {
    for (let attempt = 0; attempt < MAX_TRIES && alive.current; attempt++) {
      await voice.say(attempt === 0 ? question : `${t('ob.retry')} ${question}`)
      const parse = slot === 'name' ? undefined : (text: string) => parseAnswer(text, lang, slot)
      const heard = await voice.listenForAnswer(parse)
      if (heard === null) return null
      const value = slot === 'name' ? extractName(heard) : heard
      if (value) return value
    }
    return null
  }

  /** Spoken setup: name → affected hand → stroke type → severity → confirm. Every field fills in on screen as it is answered. */
  async function runVoiceSetup() {
    if (busy.current) return
    busy.current = true
    setTalking(true)
    try {
      let p: Profile = { ...profile }
      // The intro is shown, not spoken: the first thing the patient hears is the first question.
      voice.show(t('ob.intro'))

      const name = await ask(t('ob.name'), 'name')
      if (name === null) return void voice.say(t('ob.timeout'))
      p = { ...p, name }
      setProfile(p)

      const hand = await ask(t('ob.hand'), 'hand')
      if (hand === null) return void voice.say(t('ob.timeout'))
      p = { ...p, affectedHand: hand as Profile['affectedHand'] }
      setProfile(p)

      const stroke = await ask(t('ob.stroke'), 'stroke')
      if (stroke === null) return void voice.say(t('ob.timeout'))
      p = { ...p, stroke: stroke as Profile['stroke'] }
      setProfile(p)

      const severity = await ask(t('ob.severity'), 'severity')
      if (severity === null) return void voice.say(t('ob.timeout'))
      p = { ...p, severity: severity as Profile['severity'] }
      setProfile(p)

      const summary = t('ob.confirm', {
        name: p.name,
        hand: t(`hand.${p.affectedHand}`),
        stroke: t(`stroke.${p.stroke}`),
        severity: t(`severity.${p.severity}`).split(':')[0],
      })
      const answer = await ask(summary, 'yesno')
      if (answer === 'yes') {
        commit(p)
        await voice.say(t('ob.saved'))
      } else if (answer === 'no') {
        await voice.say(t('ob.cancelled'))
      } else {
        await voice.say(t('ob.timeout'))
      }
    } finally {
      busy.current = false
      if (alive.current) setTalking(false)
    }
  }

  // Arriving from "Start by voice" (or a spoken "start"): begin the spoken setup straight away.
  useEffect(() => {
    if (params.get('voice') === '1') {
      setParams({}, { replace: true })
      void runVoiceSetup()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Turning the microphone on here, with no saved profile, starts the spoken setup: the app asks, the patient answers.
  useEffect(() => {
    if (voice.enabled && !saved && !busy.current) void runVoiceSetup()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.enabled])

  useVoiceCommands(cmd => {
    if (busy.current) return false
    if (cmd.all.has('start') || cmd.all.has('setup')) {
      void runVoiceSetup()
      return true
    }
    // Anything else said here before the profile exists (for example just a name) means "set me up": start asking.
    if (!saved && !cmd.best) {
      void runVoiceSetup()
      return true
    }
    return false
  })

  const plan = nextPlan(profile, saved ? getSessions() : [])
  const d = DIFFICULTY[plan.difficulty]

  return (
    <div className="page two-col">
      <form className="panel" onSubmit={submit}>
        <h1>{t('setup.title')}</h1>
        {voice.supported && (
          <>
            <button type="button" className={`btn primary wide voice-cta ${talking ? 'live' : ''}`} onClick={() => void runVoiceSetup()} disabled={talking}>
              {talking ? t('voice.micOn') : t('ob.button')}
            </button>
            <p className="muted voice-hint-line">🎤 {t('hint.setup')}</p>
          </>
        )}
        <label>
          {t('setup.name')}
          <input value={profile.name} onChange={e => update('name', e.target.value)} placeholder={t('setup.namePlaceholder')} />
        </label>
        <fieldset>
          <legend>{t('setup.hand')}</legend>
          <div className="segmented">
            {(['left', 'right'] as const).map(h => (
              <button type="button" key={h} className={profile.affectedHand === h ? 'active' : ''} onClick={() => update('affectedHand', h)}>
                {t(`hand.${h}`)}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          {t('setup.stroke')}
          <select value={profile.stroke} onChange={e => update('stroke', e.target.value as Profile['stroke'])}>
            {(['ischemic', 'hemorrhagic', 'unknown'] as const).map(s => <option key={s} value={s}>{t(`stroke.${s}`)}</option>)}
          </select>
        </label>
        <label>
          {t('setup.severity')}
          <select value={profile.severity} onChange={e => update('severity', e.target.value as Profile['severity'])}>
            {(['mild', 'moderate', 'severe'] as const).map(s => <option key={s} value={s}>{t(`severity.${s}`)}</option>)}
          </select>
        </label>
        <label>
          {t('lang.label')}
          <select value={lang} onChange={e => setLang(e.target.value as Lang)}>
            {LANGS.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </label>
        <div className="row">
          <button className="btn primary" type="submit">{saved ? t('setup.saved') : t('setup.save')}</button>
          {saved && <button className="btn ghost" type="button" onClick={reset}>{t('setup.reset')}</button>}
        </div>
      </form>

      <section className="panel">
        <p className="eyebrow">{t('setup.yourPlan')}</p>
        <h2>{planTitle(t, plan.id)}</h2>
        <ul className="reasons">{plan.reasons.map((r, i) => <li key={i}>{reasonText(t, plan, r)}</li>)}</ul>
        <div className="pose-list">
          {plan.poses.map((id, i) => (
            <div className="pose-chip" key={`${id}-${i}`}>
              <span className="pose-emoji">{POSES[id].emoji}</span>
              <div><strong>{poseName(t, id)}</strong><small>{poseCue(t, id)}</small></div>
            </div>
          ))}
        </div>
        <div className="stats">
          <div><span>{t(`difficulty.${plan.difficulty}`)}</span><small>{t('stat.difficulty')}</small></div>
          <div><span>{d.passBar}%</span><small>{t('stat.pass')}</small></div>
          <div><span>{t('unit.seconds', { n: d.holdMs / 1000 })}</span><small>{t('stat.hold')}</small></div>
          <div><span>×{d.reps}</span><small>{t('stat.rounds')}</small></div>
        </div>
        {saved ? (
          <div className="row">
            <Link to="/calibrate" className="btn primary">{t('setup.nextRecord')}</Link>
            <Link to="/session" className="btn ghost">{t('setup.skip')}</Link>
          </div>
        ) : (
          <p className="muted">{t('setup.saveFirst')}</p>
        )}
      </section>
    </div>
  )
}
