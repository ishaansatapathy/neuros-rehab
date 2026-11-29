import { Link } from 'react-router-dom'
import { POSES } from '../lib/poses'
import { getProfile, getSessions, nextPlan, type SessionRecord } from '../lib/store'

function TrendChart({ sessions }: { sessions: SessionRecord[] }) {
  const W = 640
  const H = 220
  const pad = { l: 40, r: 16, t: 16, b: 28 }
  const n = sessions.length
  const x = (i: number) => pad.l + (n === 1 ? (W - pad.l - pad.r) / 2 : (i / (n - 1)) * (W - pad.l - pad.r))
  const y = (v: number) => pad.t + (1 - v / 100) * (H - pad.t - pad.b)
  const line = (key: 'avgScore' | 'successRate') => sessions.map((s, i) => `${i ? 'L' : 'M'}${x(i)},${y(s[key])}`).join(' ')

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Match and pass rate per session">
      {[0, 25, 50, 75, 100].map(v => (
        <g key={v}>
          <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="grid" />
          <text x={pad.l - 8} y={y(v) + 4} textAnchor="end" className="axis">{v}%</text>
        </g>
      ))}
      <path d={line('successRate')} className="line secondary" />
      <path d={line('avgScore')} className="line primary" />
      {sessions.map((s, i) => (
        <g key={s.id}>
          <circle cx={x(i)} cy={y(s.avgScore)} r={4.5} className="dot primary"><title>{`Session ${i + 1}: ${s.avgScore}% match`}</title></circle>
          <circle cx={x(i)} cy={y(s.successRate)} r={3.5} className="dot secondary"><title>{`Session ${i + 1}: ${s.successRate}% passed`}</title></circle>
          <text x={x(i)} y={H - 8} textAnchor="middle" className="axis">{i + 1}</text>
        </g>
      ))}
    </svg>
  )
}

export default function Progress() {
  const profile = getProfile()!
  const sessions = getSessions()
  const plan = nextPlan(profile, sessions)

  if (sessions.length === 0) {
    return (
      <div className="page narrow">
        <div className="panel">
          <h1>No sessions yet</h1>
          <p>Complete your first session and your progress will appear here.</p>
          <Link to="/session" className="btn primary">Start a session</Link>
        </div>
      </div>
    )
  }

  const last = sessions[sessions.length - 1]
  const first = sessions[0]
  const change = last.avgScore - first.avgScore
  const totalMin = Math.round(sessions.reduce((s, x) => s + x.durationSec, 0) / 60)

  // Best match per pose over all sessions, to show which movements are improving.
  const perPose = new Map<string, number[]>()
  for (const s of sessions) for (const r of s.results) if (r.attempts > 0) perPose.set(r.poseId, [...(perPose.get(r.poseId) ?? []), r.best])

  return (
    <div className="page">
      <h1>{profile.name}'s progress</h1>
      <div className="stats wide">
        <div><span>{sessions.length}</span><small>sessions</small></div>
        <div><span>{last.avgScore}%</span><small>latest match</small></div>
        <div><span>{change >= 0 ? '+' : ''}{change}</span><small>points since first session</small></div>
        <div><span>{totalMin} min</span><small>total practice</small></div>
      </div>

      <div className="two-col">
        <section className="panel">
          <h2>Trend</h2>
          <TrendChart sessions={sessions} />
          <div className="legend"><span className="key primary" /> average best match <span className="key secondary" /> attempts passed</div>
        </section>

        <section className="panel">
          <p className="eyebrow">Next session</p>
          <h2>{plan.title} · {plan.difficulty}</h2>
          <ul className="reasons">{plan.reasons.map(r => <li key={r}>{r}</li>)}</ul>
          <div className="pose-list compact">
            {plan.poses.map((id, i) => <span className="tag" key={`${id}-${i}`}>{POSES[id].emoji} {POSES[id].name}</span>)}
          </div>
          <Link to="/session" className="btn primary">Start next session</Link>
        </section>
      </div>

      <section className="panel">
        <h2>By movement</h2>
        <table className="table">
          <thead><tr><th>Pose</th><th>First</th><th>Latest</th><th>Best ever</th></tr></thead>
          <tbody>
            {[...perPose.entries()].map(([id, scores]) => (
              <tr key={id}>
                <td>{POSES[id].emoji} {POSES[id].name}</td>
                <td>{scores[0]}%</td>
                <td>{scores[scores.length - 1]}%</td>
                <td>{Math.max(...scores)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2>Session log</h2>
        <table className="table">
          <thead><tr><th>#</th><th>Date</th><th>Difficulty</th><th>Match</th><th>Passed</th><th>Time</th></tr></thead>
          <tbody>
            {[...sessions].reverse().map((s, i) => (
              <tr key={s.id}>
                <td>{sessions.length - i}</td>
                <td>{new Date(s.date).toLocaleString()}</td>
                <td>{s.difficulty}</td>
                <td>{s.avgScore}%</td>
                <td>{s.successRate}%</td>
                <td>{Math.round(s.durationSec / 60)} min</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
