import { Link } from 'react-router-dom'

const STEPS = [
  { n: '1', title: 'Tell us about the stroke', text: 'Affected hand, stroke type and severity set the exercise plan and the starting difficulty.' },
  { n: '2', title: 'Record your healthy hand', text: 'Hold each pose with your unaffected hand. That shape becomes your personal target.' },
  { n: '3', title: 'Practise with a live coach', text: 'The webcam tracks 21 points on your hand. Every finger is scored and the coach tells you what to fix.' },
  { n: '4', title: 'See progress, get a smarter plan', text: 'Each session adapts the next: difficulty steps up or down, mastered poses are replaced by harder ones.' },
]

const PRINCIPLES = [
  { title: 'Repetition', text: 'The brain rewires through many repetitions. Neuros makes daily practice at home possible.' },
  { title: 'Specificity', text: 'The skill you train is the skill you regain: real grasp, pinch and finger movements.' },
  { title: 'Feedback', text: 'Knowing what went right or wrong drives learning: live per-finger scores and spoken cues.' },
  { title: 'Right challenge', text: 'Too easy does nothing, too hard discourages. Difficulty adapts to every session.' },
]

export default function Landing() {
  return (
    <div className="landing">
      <section className="hero">
        <p className="eyebrow">Stroke hand rehabilitation · webcam only</p>
        <h1>Your healthy hand teaches your recovering hand.</h1>
        <p className="lead">
          Neuros turns any laptop webcam into a rehab coach. It records the shape of your healthy hand, then guides the
          affected hand towards it, finger by finger, with live feedback and spoken instructions in English or Hindi.
        </p>
        <div className="hero-actions">
          <Link to="/setup" className="btn primary">Start now</Link>
          <a href="#how" className="btn ghost">How it works</a>
        </div>
      </section>

      <section className="card-grid problem">
        <div className="card"><h3>2–3 sessions a week</h3><p>is what most patients get with a physiotherapist. Recovery needs daily practice.</p></div>
        <div className="card"><h3>No feedback at home</h3><p>Exercises from a printed sheet are often done wrong, or not at all.</p></div>
        <div className="card"><h3>Few therapists</h3><p>Outside big cities, skilled rehab is scarce and expensive.</p></div>
      </section>

      <section>
        <h2>Built on neuroplasticity</h2>
        <p className="section-lead">
          After a stroke, the brain can form new connections and let healthy areas take over lost functions. That
          rewiring is driven by practice, and these four principles shape every part of Neuros.
        </p>
        <div className="card-grid four">
          {PRINCIPLES.map(p => (
            <div className="card" key={p.title}><h3>{p.title}</h3><p>{p.text}</p></div>
          ))}
        </div>
      </section>

      <section id="how">
        <h2>How it works</h2>
        <div className="steps">
          {STEPS.map(s => (
            <div className="step" key={s.n}>
              <span className="step-n">{s.n}</span>
              <div><h3>{s.title}</h3><p>{s.text}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section className="cta">
        <h2>Ready in under a minute</h2>
        <p>No account, no install, no data upload. All you need is a webcam.</p>
        <Link to="/setup" className="btn primary">Create my plan</Link>
      </section>
    </div>
  )
}
