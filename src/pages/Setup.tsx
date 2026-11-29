import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { getProfile, getSessions, nextPlan, resetAll, saveProfile, type Profile } from '../lib/store'
import { DIFFICULTY, POSES } from '../lib/poses'

const EMPTY: Profile = { name: '', affectedHand: 'right', stroke: 'ischemic', severity: 'moderate', language: 'en' }

export default function Setup() {
  const [profile, setProfile] = useState<Profile>(() => getProfile() ?? EMPTY)
  const [saved, setSaved] = useState<boolean>(() => getProfile() !== null)

  function update<K extends keyof Profile>(key: K, value: Profile[K]) {
    setProfile(p => ({ ...p, [key]: value }))
    setSaved(false)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    saveProfile({ ...profile, name: profile.name.trim() || 'Patient' })
    setSaved(true)
  }

  function reset() {
    if (!window.confirm('Delete the profile, healthy-hand recordings and all sessions on this device?')) return
    resetAll()
    setProfile(EMPTY)
    setSaved(false)
  }

  const plan = nextPlan(profile, saved ? getSessions() : [])
  const d = DIFFICULTY[plan.difficulty]

  return (
    <div className="page two-col">
      <form className="panel" onSubmit={submit}>
        <h1>Patient profile</h1>
        <label>
          Name
          <input value={profile.name} onChange={e => update('name', e.target.value)} placeholder="e.g. Asha" />
        </label>
        <fieldset>
          <legend>Affected hand</legend>
          <div className="segmented">
            {(['left', 'right'] as const).map(h => (
              <button type="button" key={h} className={profile.affectedHand === h ? 'active' : ''} onClick={() => update('affectedHand', h)}>
                {h === 'left' ? 'Left' : 'Right'}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Stroke type
          <select value={profile.stroke} onChange={e => update('stroke', e.target.value as Profile['stroke'])}>
            <option value="ischemic">Ischemic (clot)</option>
            <option value="hemorrhagic">Hemorrhagic (bleed)</option>
            <option value="unknown">Not sure</option>
          </select>
        </label>
        <label>
          Hand weakness
          <select value={profile.severity} onChange={e => update('severity', e.target.value as Profile['severity'])}>
            <option value="mild">Mild: most movements possible</option>
            <option value="moderate">Moderate: some movements are hard</option>
            <option value="severe">Severe: very little movement</option>
          </select>
        </label>
        <label>
          Coach language
          <select value={profile.language} onChange={e => update('language', e.target.value as Profile['language'])}>
            <option value="en">English</option>
            <option value="hi">हिन्दी (Hindi)</option>
          </select>
        </label>
        <div className="row">
          <button className="btn primary" type="submit">{saved ? 'Saved ✓' : 'Save profile'}</button>
          {saved && <button className="btn ghost" type="button" onClick={reset}>Reset all data</button>}
        </div>
      </form>

      <section className="panel">
        <p className="eyebrow">Your plan</p>
        <h2>{plan.title}</h2>
        <ul className="reasons">{plan.reasons.map(r => <li key={r}>{r}</li>)}</ul>
        <div className="pose-list">
          {plan.poses.map((id, i) => (
            <div className="pose-chip" key={`${id}-${i}`}>
              <span className="pose-emoji">{POSES[id].emoji}</span>
              <div><strong>{POSES[id].name}</strong><small>{POSES[id].cue}</small></div>
            </div>
          ))}
        </div>
        <div className="stats">
          <div><span>{plan.difficulty}</span><small>difficulty</small></div>
          <div><span>{d.passBar}%</span><small>match to pass</small></div>
          <div><span>{d.holdMs / 1000}s</span><small>hold</small></div>
          <div><span>×{d.reps}</span><small>rounds</small></div>
        </div>
        {saved ? (
          <div className="row">
            <Link to="/calibrate" className="btn primary">Next: record healthy hand</Link>
            <Link to="/session" className="btn ghost">Skip to session</Link>
          </div>
        ) : (
          <p className="muted">Save the profile to continue.</p>
        )}
      </section>
    </div>
  )
}
