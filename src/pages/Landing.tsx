import { Link, useNavigate } from 'react-router-dom'
import { useI18n, type MessageKey } from '../i18n'
import { getProfile } from '../lib/store'
import { useVoice } from '../voice/VoiceProvider'

const PROBLEMS = [1, 2, 3] as const
const PRINCIPLES = ['rep', 'spec', 'fb', 'chal'] as const
const STEPS = [1, 2, 3, 4] as const

export default function Landing() {
  const { t } = useI18n()
  const voice = useVoice()
  const navigate = useNavigate()
  const k = (s: string) => t(s as MessageKey)

  // Voice-first entry: turn the microphone on and go straight into the spoken setup (or the session if set up).
  function startByVoice() {
    voice.setEnabled(true)
    navigate(getProfile() ? '/session' : '/setup?voice=1')
  }
  return (
    <div className="landing">
      <section className="hero">
        <p className="eyebrow">{t('landing.eyebrow')}</p>
        <h1>{t('landing.title')}</h1>
        <p className="lead">{t('landing.lead')}</p>
        <div className="hero-actions">
          {voice.supported && (
            <button className="btn primary big" onClick={startByVoice}>{t('landing.voiceButton')}</button>
          )}
          <Link to="/setup" className="btn ghost">{t('landing.start')}</Link>
          <a href="#how" className="btn ghost">{t('landing.how')}</a>
        </div>
        <p className="voice-note">{voice.supported ? t('landing.voiceHint') : t('voice.unsupported')}</p>
      </section>

      <section className="card-grid problem">
        {PROBLEMS.map(n => (
          <div className="card" key={n}><h3>{k(`problem.${n}.title`)}</h3><p>{k(`problem.${n}.text`)}</p></div>
        ))}
      </section>

      <section>
        <h2>{t('neuro.title')}</h2>
        <p className="section-lead">{t('neuro.lead')}</p>
        <div className="card-grid four">
          {PRINCIPLES.map(p => (
            <div className="card" key={p}><h3>{k(`neuro.${p}.title`)}</h3><p>{k(`neuro.${p}.text`)}</p></div>
          ))}
        </div>
      </section>

      <section id="how">
        <h2>{t('how.title')}</h2>
        <div className="steps">
          {STEPS.map(n => (
            <div className="step" key={n}>
              <span className="step-n">{n}</span>
              <div><h3>{k(`how.${n}.title`)}</h3><p>{k(`how.${n}.text`)}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section className="feature-face">
        <div className="feature-emoji" aria-hidden>😁 😗 😮</div>
        <div>
          <h2>{t('landing.face.title')}</h2>
          <p>{t('landing.face.text')}</p>
          <Link to="/face" className="btn ghost">{t('landing.face.button')}</Link>
        </div>
      </section>

      <section className="cta">
        <h2>{t('cta.title')}</h2>
        <p>{t('cta.text')}</p>
        <Link to="/setup" className="btn primary">{t('cta.button')}</Link>
      </section>
    </div>
  )
}
