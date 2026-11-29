import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { POSES, planTitle, poseName } from '../lib/poses'
import { getFaceSessions, getProfile, getSessions, nextPlan, reasonText, type SessionRecord } from '../lib/store'

function TrendChart({ sessions, label }: { sessions: SessionRecord[]; label: string }) {
  const W = 640
  const H = 220
  const pad = { l: 40, r: 16, t: 16, b: 28 }
  const n = sessions.length
  const x = (i: number) => pad.l + (n === 1 ? (W - pad.l - pad.r) / 2 : (i / (n - 1)) * (W - pad.l - pad.r))
  const y = (v: number) => pad.t + (1 - v / 100) * (H - pad.t - pad.b)
  const line = (key: 'avgScore' | 'successRate') => sessions.map((s, i) => `${i ? 'L' : 'M'}${x(i)},${y(s[key])}`).join(' ')

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={label}>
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
          <circle cx={x(i)} cy={y(s.avgScore)} r={4.5} className="dot primary"><title>{`${i + 1}: ${s.avgScore}%`}</title></circle>
          <circle cx={x(i)} cy={y(s.successRate)} r={3.5} className="dot secondary"><title>{`${i + 1}: ${s.successRate}%`}</title></circle>
          <text x={x(i)} y={H - 8} textAnchor="middle" className="axis">{i + 1}</text>
        </g>
      ))}
    </svg>
  )
}

function FaceProgress() {
  const { t, lang } = useI18n()
  const face = getFaceSessions()
  return (
    <section className="panel">
      <h2>😁 {t('progress.face')}</h2>
      {face.length === 0 ? (
        <>
          <p className="muted">{t('progress.faceEmpty')}</p>
          <Link to="/face" className="btn ghost">{t('landing.face.button')}</Link>
        </>
      ) : (
        <table className="table">
          <thead><tr><th>#</th><th>{t('table.date')}</th><th>{t('table.match')}</th><th>{t('table.symmetry')}</th></tr></thead>
          <tbody>
            {[...face].reverse().map((s, i) => (
              <tr key={s.id}>
                <td>{face.length - i}</td>
                <td>{new Date(s.date).toLocaleString(`${lang}-IN`)}</td>
                <td>{s.avgScore}%</td>
                <td>{s.smileSymmetry === null ? '–' : `${s.smileSymmetry}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

export default function Progress() {
  const { t, lang } = useI18n()
  const profile = getProfile()!
  const sessions = getSessions()
  const plan = nextPlan(profile, sessions)

  if (sessions.length === 0) {
    return (
      <div className="page narrow">
        <div className="panel">
          <h1>{t('progress.emptyTitle')}</h1>
          <p>{t('progress.emptyText')}</p>
          <Link to="/session" className="btn primary">{t('progress.start')}</Link>
        </div>
        <FaceProgress />
      </div>
    )
  }

  const last = sessions[sessions.length - 1]
  const change = last.avgScore - sessions[0].avgScore
  const totalMin = Math.round(sessions.reduce((s, x) => s + x.durationSec, 0) / 60)

  // Best match per pose over all sessions, to show which movements are improving.
  const perPose = new Map<string, number[]>()
  for (const s of sessions) for (const r of s.results) if (r.attempts > 0) perPose.set(r.poseId, [...(perPose.get(r.poseId) ?? []), r.best])

  return (
    <div className="page">
      <h1>{t('progress.title', { name: profile.name })}</h1>
      <div className="stats wide">
        <div><span>{sessions.length}</span><small>{t('progress.sessions')}</small></div>
        <div><span>{last.avgScore}%</span><small>{t('progress.latest')}</small></div>
        <div><span>{change >= 0 ? '+' : ''}{change}</span><small>{t('progress.change')}</small></div>
        <div><span>{t('unit.minutes', { n: totalMin })}</span><small>{t('progress.total')}</small></div>
      </div>

      <div className="two-col">
        <section className="panel">
          <h2>{t('progress.trend')}</h2>
          <TrendChart sessions={sessions} label={t('progress.trend')} />
          <div className="legend">
            <span className="key primary" /> {t('progress.legendMatch')} <span className="key secondary" /> {t('progress.legendPassed')}
          </div>
        </section>

        <section className="panel">
          <p className="eyebrow">{t('progress.next')}</p>
          <h2>{planTitle(t, plan.id)} · {t(`difficulty.${plan.difficulty}`)}</h2>
          <ul className="reasons">{plan.reasons.map((r, i) => <li key={i}>{reasonText(t, plan, r)}</li>)}</ul>
          <div className="pose-list compact">
            {plan.poses.map((id, i) => <span className="tag" key={`${id}-${i}`}>{POSES[id].emoji} {poseName(t, id)}</span>)}
          </div>
          <Link to="/session" className="btn primary">{t('progress.startNext')}</Link>
        </section>
      </div>

      <section className="panel">
        <h2>{t('progress.byMovement')}</h2>
        <table className="table">
          <thead><tr><th>{t('table.pose')}</th><th>{t('table.first')}</th><th>{t('table.latest')}</th><th>{t('table.bestEver')}</th></tr></thead>
          <tbody>
            {[...perPose.entries()].map(([id, scores]) => (
              <tr key={id}>
                <td>{POSES[id].emoji} {poseName(t, id)}</td>
                <td>{scores[0]}%</td>
                <td>{scores[scores.length - 1]}%</td>
                <td>{Math.max(...scores)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <FaceProgress />

      <section className="panel">
        <h2>{t('progress.log')}</h2>
        <table className="table">
          <thead>
            <tr><th>#</th><th>{t('table.date')}</th><th>{t('table.difficulty')}</th><th>{t('table.match')}</th><th>{t('table.passed')}</th><th>{t('table.time')}</th></tr>
          </thead>
          <tbody>
            {[...sessions].reverse().map((s, i) => (
              <tr key={s.id}>
                <td>{sessions.length - i}</td>
                <td>{new Date(s.date).toLocaleString(`${lang}-IN`)}</td>
                <td>{t(`difficulty.${s.difficulty}`)}</td>
                <td>{s.avgScore}%</td>
                <td>{s.successRate}%</td>
                <td>{t('unit.minutes', { n: Math.round(s.durationSec / 60) })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
