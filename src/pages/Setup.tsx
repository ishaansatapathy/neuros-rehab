import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { LANGS, useI18n, type Lang } from '../i18n'
import { getProfile, getSessions, nextPlan, reasonText, resetAll, saveProfile, type Profile } from '../lib/store'
import { DIFFICULTY, POSES, planTitle, poseCue, poseName } from '../lib/poses'

const EMPTY: Profile = { name: '', affectedHand: 'right', stroke: 'ischemic', severity: 'moderate' }

export default function Setup() {
  const { t, lang, setLang } = useI18n()
  const [profile, setProfile] = useState<Profile>(() => getProfile() ?? EMPTY)
  const [saved, setSaved] = useState<boolean>(() => getProfile() !== null)

  function update<K extends keyof Profile>(key: K, value: Profile[K]) {
    setProfile(p => ({ ...p, [key]: value }))
    setSaved(false)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    saveProfile({ ...profile, name: profile.name.trim() || t('setup.defaultName') })
    setSaved(true)
  }

  function reset() {
    if (!window.confirm(t('setup.resetConfirm'))) return
    resetAll()
    setProfile(EMPTY)
    setSaved(false)
  }

  const plan = nextPlan(profile, saved ? getSessions() : [])
  const d = DIFFICULTY[plan.difficulty]

  return (
    <div className="page two-col">
      <form className="panel" onSubmit={submit}>
        <h1>{t('setup.title')}</h1>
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
