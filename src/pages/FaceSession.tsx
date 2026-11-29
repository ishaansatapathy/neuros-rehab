import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import CameraView from '../components/CameraView'
import { useI18n } from '../i18n'
import { speak } from '../lib/coach'
import { FACE_EXERCISES, faceCue, faceName, LEFT_LIP_POINTS, LIP_EDGES, scoreFace, type FaceExercise, type FaceScore } from '../lib/face'
import type { Point } from '../lib/handMath'
import { DIFFICULTY, planFor } from '../lib/poses'
import { getProfile, saveFaceSession, type FaceSessionRecord } from '../lib/store'
import { useHandTracker, type HandFrame } from '../lib/useHandTracker'
import { useVoice, useVoiceCommands } from '../voice/VoiceProvider'

const ATTEMPT_MS = 15000
const COOLDOWN_MS = 4500
const NO_FACE_MS = 2000

type Stage = 'ready' | 'running' | 'done'
type Tally = { best: number; successes: number; attempts: number }

export default function FaceSession() {
  const { t, lang } = useI18n()
  const voice = useVoice()
  const [profile] = useState(getProfile)
  const difficulty = profile ? planFor(profile.stroke, profile.severity).difficulty : 'medium'
  const diff = DIFFICULTY[difficulty]
  const [queue] = useState<FaceExercise[]>(() => Array.from({ length: diff.reps }, () => FACE_EXERCISES).flat())

  const [stage, setStage] = useState<Stage>('ready')
  const [index, setIndex] = useState(0)
  const [view, setView] = useState<{ landmarks: Point[] | null; result: FaceScore | null; holdPct: number; timeLeft: number; coach: string }>({
    landmarks: null, result: null, holdPct: 0, timeLeft: ATTEMPT_MS, coach: '',
  })
  const [summary, setSummary] = useState<FaceSessionRecord | null>(null)

  const live = useRef({
    stage: 'ready' as Stage,
    index: 0,
    attemptStart: 0,
    holdStart: null as number | null,
    lastSeen: 0,
    sawFace: false,
    lastSpoke: 0,
    lastUi: 0,
    coachText: '',
    bestSymmetry: null as number | null,
    tallies: {} as Record<string, Tally>,
  })

  const tally = (id: string) => (live.current.tallies[id] ??= { best: 0, successes: 0, attempts: 0 })

  function say(text: string) {
    live.current.coachText = text
    live.current.lastSpoke = performance.now()
    void speak(text, lang)
  }

  function finish() {
    const l = live.current
    if (l.stage === 'done') return
    l.stage = 'done'
    const results = FACE_EXERCISES.map(ex => {
      const tl = tally(ex.id)
      return { id: ex.id, best: tl.best, success: tl.successes > 0, attempts: tl.attempts }
    })
    const tried = results.filter(r => r.attempts > 0)
    const record: FaceSessionRecord = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      date: new Date().toISOString(),
      avgScore: tried.length ? Math.round(tried.reduce((s, r) => s + r.best, 0) / tried.length) : 0,
      smileSymmetry: l.bestSymmetry === null ? null : Math.round(l.bestSymmetry * 100),
      results: results.map(({ id, best, success }) => ({ id, best, success })),
    }
    if (tried.length) saveFaceSession(record)
    setSummary(record)
    setStage('done')
    say(t('coach.done'))
  }

  function advance(success: boolean, now: number) {
    const l = live.current
    const tl = tally(queue[l.index].id)
    if (l.sawFace) {
      tl.attempts += 1
      if (success) tl.successes += 1
    }
    l.index += 1
    l.attemptStart = now
    l.holdStart = null
    l.sawFace = false
    if (l.index >= queue.length) return finish()
    setIndex(l.index)
    const next = t('coach.next', { p: faceName(t, queue[l.index].id) })
    say(success ? `${t('coach.success')} ${next}` : next)
  }

  function onFrame(f: HandFrame) {
    const l = live.current
    const now = f.time
    let result: FaceScore | null = null

    if (l.stage === 'running') {
      const ex = queue[l.index]
      if (f.blend) {
        result = scoreFace(ex.id, f.blend)
        l.lastSeen = now
        l.sawFace = true
        const tl = tally(ex.id)
        tl.best = Math.max(tl.best, result.score)
        if (ex.id === 'smile' && result.symmetry !== undefined && result.score >= diff.passBar) {
          l.bestSymmetry = Math.max(l.bestSymmetry ?? 0, result.symmetry)
        }
        if (result.score >= diff.passBar) {
          l.holdStart ??= now
          if (now - l.holdStart >= diff.holdMs) return advance(true, now)
        } else {
          l.holdStart = null
        }
      } else {
        l.holdStart = null
      }
      if (now - l.attemptStart > ATTEMPT_MS) return advance(false, now)

      // Coach: face missing → ask for it; lopsided smile → name the weak side; otherwise encourage a bigger movement.
      if (now - l.lastSpoke > COOLDOWN_MS && now - l.attemptStart > 2500) {
        if (!f.blend && now - l.lastSeen > NO_FACE_MS) say(t('coach.showFace'))
        else if (result && result.score < diff.passBar) {
          if (ex.sided && result.symmetry !== undefined && result.symmetry < 0.7 && result.weakSide) {
            say(t('coach.liftSide', { side: t(`side.${result.weakSide}`) }))
          } else if (result.score < diff.passBar - 15) {
            say(t('coach.faceMore'))
          }
        }
      }
    }

    if (now - l.lastUi > 66) {
      l.lastUi = now
      setView({
        landmarks: f.image,
        result,
        holdPct: l.holdStart === null ? 0 : Math.min(1, (now - l.holdStart) / diff.holdMs),
        timeLeft: Math.max(0, ATTEMPT_MS - (now - l.attemptStart)),
        coach: l.coachText,
      })
    }
  }

  const { videoRef, status, message } = useHandTracker(onFrame, 'face')

  function start() {
    const now = performance.now()
    Object.assign(live.current, { stage: 'running', index: 0, attemptStart: now, lastSeen: now, holdStart: null, tallies: {}, bestSymmetry: null })
    setIndex(0)
    setStage('running')
    say(t('coach.next', { p: faceName(t, queue[0].id) }))
  }

  useVoiceCommands(cmd => {
    const l = live.current
    if (l.stage === 'ready' && (cmd.all.has('start') || cmd.all.has('face'))) {
      if (status === 'ready') start()
      return true
    }
    if (l.stage !== 'running') return false
    if (cmd.all.has('stop')) { finish(); return true }
    if (cmd.all.has('next')) { advance(false, performance.now()); return true }
    if (cmd.all.has('repeat')) { const id = queue[l.index].id; say(`${faceName(t, id)}. ${faceCue(t, id)}`); return true }
    if (cmd.all.has('status')) {
      say(view.result ? t('session.status', { score: view.result.score, pass: diff.passBar }) : t('coach.showFace'))
      return true
    }
    return false
  })

  const ex = queue[Math.min(index, queue.length - 1)]
  const r = view.result
  const score = r?.score ?? 0
  // The weaker side of the lips is drawn amber while it lags behind.
  const weakLeft = r?.symmetry !== undefined && r.symmetry < 0.7 && r.weakSide === 'left'
  const weakRight = r?.symmetry !== undefined && r.symmetry < 0.7 && r.weakSide === 'right'
  const jointColor = (id: number) => ((LEFT_LIP_POINTS.has(id) ? weakLeft : weakRight) ? '#f59e0b' : '#5eead4')

  if (stage === 'done' && summary) {
    return (
      <div className="page narrow">
        <div className="panel">
          <p className="eyebrow">{t('done.eyebrow')}</p>
          <h1>{t('done.title', { name: profile?.name ?? t('setup.defaultName') })}</h1>
          <div className="stats">
            <div><span>{summary.avgScore}%</span><small>{t('done.avg')}</small></div>
            <div><span>{summary.smileSymmetry ?? '–'}{summary.smileSymmetry !== null ? '%' : ''}</span><small>{t('table.symmetry')}</small></div>
          </div>
          <table className="table">
            <thead><tr><th>{t('table.pose')}</th><th>{t('table.best')}</th><th>{t('table.passed')}</th></tr></thead>
            <tbody>
              {summary.results.map(x => (
                <tr key={x.id}>
                  <td>{FACE_EXERCISES.find(e => e.id === x.id)!.emoji} {faceName(t, x.id as FaceExercise['id'])}</td>
                  <td>{x.best}%</td>
                  <td>{x.success ? '✓' : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row">
            <Link to="/progress" className="btn primary">{t('done.progress')}</Link>
            <button className="btn ghost" onClick={() => window.location.reload()}>{t('done.again')}</button>
          </div>
        </div>
      </div>
    )
  }

  const overlay = stage === 'running' && (
    <>
      <div className="score-badge" data-pass={score >= diff.passBar}>{score}%</div>
      {view.holdPct > 0 && <div className="hold-ring"><div style={{ width: `${view.holdPct * 100}%` }} /><span>{t('session.hold')}</span></div>}
      {view.coach && <div className="coach-bubble">🗣️ {view.coach}</div>}
    </>
  )
  const camMessage = status === 'ready' ? (view.landmarks ? '' : t('cam.showFace')) : message ? t(message) : ''

  return (
    <div className="page session-layout">
      <div>
        <CameraView videoRef={videoRef} landmarks={view.landmarks} edges={LIP_EDGES} jointColor={jointColor} overlay={overlay} message={camMessage} />
        {stage === 'running' && (
          <div className="progress-strip">
            {queue.map((e, i) => <span key={i} className={i < index ? 'done' : i === index ? 'now' : ''}>{e.emoji}</span>)}
          </div>
        )}
      </div>
      <aside className="panel">
        {stage === 'ready' ? (
          <>
            <p className="eyebrow">{t('face.eyebrow', { level: t(`difficulty.${difficulty}`) })}</p>
            <h1>{t('face.title')}</h1>
            <p>{t('face.lead')}</p>
            <div className="pose-list">
              {FACE_EXERCISES.map(e => (
                <div className="pose-chip" key={e.id}>
                  <span className="pose-emoji">{e.emoji}</span>
                  <div><strong>{faceName(t, e.id)}</strong><small>{faceCue(t, e.id)}</small></div>
                </div>
              ))}
            </div>
            <p className="muted">{t('face.description', { count: queue.length, n: FACE_EXERCISES.length, reps: diff.reps, pass: diff.passBar, hold: diff.holdMs / 1000 })}</p>
            <button className="btn primary wide" disabled={status !== 'ready'} onClick={start}>
              {status === 'ready' ? t('session.start') : t('session.waiting')}
            </button>
          </>
        ) : (
          <>
            <p className="eyebrow">{t('session.attempt', { i: index + 1, n: queue.length, s: Math.ceil(view.timeLeft / 1000) })}</p>
            <h1>{ex.emoji} {faceName(t, ex.id)}</h1>
            <p>{faceCue(t, ex.id)}</p>
            <div className="meter">
              <div className="meter-fill" style={{ width: `${score}%` }} data-pass={score >= diff.passBar} />
              <div className="meter-bar" style={{ left: `${diff.passBar}%` }} />
            </div>
            <p className="muted">{t('session.passAt', { p: diff.passBar })}</p>
            {ex.sided && r && (
              <div className="finger-bars">
                {(['left', 'right'] as const).map(side => {
                  const v = side === 'left' ? r.left ?? 0 : r.right ?? 0
                  const weak = side === 'left' ? weakLeft : weakRight
                  return (
                    <div className="finger-row" key={side}>
                      <span className="finger-label">{t(`face.${side}`)}</span>
                      <div className="finger-track"><div className={`finger-fill ${weak ? 'off' : 'on'}`} style={{ width: `${v * 100}%` }} /></div>
                      <span className="finger-value">{Math.round(v * 100)}%</span>
                    </div>
                  )
                })}
                {r.symmetry !== undefined && <div className="finger-legend">{t('face.symmetry', { n: Math.round(r.symmetry * 100) })}</div>}
              </div>
            )}
            <div className="row">
              <button className="btn ghost" onClick={() => advance(false, performance.now())}>{t('session.skip')}</button>
              <button className="btn ghost" onClick={finish}>{t('session.end')}</button>
            </div>
          </>
        )}
        {voice.supported && <p className="voice-hint-line">🎤 {t('hint.session')}</p>}
      </aside>
    </div>
  )
}
