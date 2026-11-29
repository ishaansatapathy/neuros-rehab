import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import CameraView from '../components/CameraView'
import FingerBars from '../components/FingerBars'
import { useI18n } from '../i18n'
import { coachTick, setVoice, speak, type CoachState } from '../lib/coach'
import { fingerCurls, fingerOfJoint, FINGERS, pinchGap, tipSpeed, type Curls, type Point } from '../lib/handMath'
import { DIFFICULTY, POSES, planTitle, poseCue, poseName, scorePose, weakestFinger, type PoseScore } from '../lib/poses'
import { getProfile, getReferences, getSessions, nextPlan, reasonText, saveSession, type PoseResult, type SessionRecord } from '../lib/store'
import { useHandTracker, type HandFrame } from '../lib/useHandTracker'
import { useVoice, useVoiceCommands } from '../voice/VoiceProvider'

/** Time allowed per attempt before it counts as a miss. */
const ATTEMPT_MS = 15000
/** Misses on one pose before the coach eases its pass bar. */
const MISSES_TO_ASSIST = 2
const ASSIST_DROP = 10

type Stage = 'ready' | 'running' | 'done'

type Tally = { best: number; successes: number; attempts: number; misses: number; assisted: boolean }

type View = {
  landmarks: Point[] | null
  curls: Curls | null
  result: PoseScore | null
  holdPct: number
  timeLeft: number
  coach: string
}

export default function Session() {
  const { t, lang, voiceAvailable } = useI18n()
  const voiceInput = useVoice()
  const [profile] = useState(() => getProfile()!)
  const [plan] = useState(() => nextPlan(profile, getSessions()))
  const refs = useMemo(getReferences, [])
  const diff = DIFFICULTY[plan.difficulty]

  // Rounds: the whole pose list is repeated `reps` times, so the same pose comes back after a rest.
  const queue = useMemo(() => Array.from({ length: diff.reps }, () => plan.poses).flat(), [plan, diff.reps])

  const [stage, setStage] = useState<Stage>('ready')
  const [index, setIndex] = useState(0)
  const [voice, setVoiceState] = useState(true)
  const [summary, setSummary] = useState<SessionRecord | null>(null)
  const [view, setView] = useState<View>({ landmarks: null, curls: null, result: null, holdPct: 0, timeLeft: ATTEMPT_MS, coach: '' })

  const live = useRef({
    stage: 'ready' as Stage,
    index: 0,
    attemptStart: 0,
    holdStart: null as number | null,
    lastSeen: 0,
    sawHand: false,
    prevWorld: null as Point[] | null,
    prevTime: 0,
    lastUi: 0,
    startedAt: 0,
    coach: { lastSpokeAt: 0, lastKey: '' } as CoachState,
    coachText: '',
    tallies: {} as Record<string, Tally>,
  })

  function tally(id: string): Tally {
    const all = live.current.tallies
    if (!all[id]) all[id] = { best: 0, successes: 0, attempts: 0, misses: 0, assisted: false }
    return all[id]
  }

  function say(text: string) {
    live.current.coachText = text
    speak(text, lang)
  }

  function finish() {
    const l = live.current
    if (l.stage === 'done') return
    l.stage = 'done'
    const results: PoseResult[] = [...new Set(plan.poses)].map(id => {
      const tl = tally(id)
      return { poseId: id, best: tl.best, success: tl.successes > 0, attempts: tl.attempts }
    })
    const attempted = results.filter(r => r.attempts > 0)
    const avg = attempted.length ? Math.round(attempted.reduce((s, r) => s + r.best, 0) / attempted.length) : 0
    const totalAttempts = Object.values(l.tallies).reduce((s, x) => s + x.attempts, 0)
    const totalSuccess = Object.values(l.tallies).reduce((s, x) => s + x.successes, 0)
    const record: SessionRecord = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      date: new Date().toISOString(),
      difficulty: plan.difficulty,
      avgScore: avg,
      successRate: totalAttempts ? Math.round((totalSuccess / totalAttempts) * 100) : 0,
      durationSec: Math.round((performance.now() - l.startedAt) / 1000),
      results,
    }
    if (totalAttempts > 0) saveSession(record)
    setSummary(record)
    setStage('done')
    say(t('coach.done'))
  }

  function advance(success: boolean, now: number) {
    const l = live.current
    const tl = tally(queue[l.index])
    if (l.sawHand) {
      tl.attempts += 1
      if (success) {
        tl.successes += 1
        tl.misses = 0
        tl.assisted = false
      } else {
        tl.misses += 1
        if (tl.misses >= MISSES_TO_ASSIST) tl.assisted = true
      }
    }
    l.index += 1
    l.attemptStart = now
    l.holdStart = null
    l.sawHand = false
    if (l.index >= queue.length) {
      finish()
      return
    }
    setIndex(l.index)
    const nextId = queue[l.index]
    const next = t('coach.next', { p: poseName(t, nextId) })
    say(success ? `${t('coach.success')} ${next}` : tally(nextId).assisted ? `${next} ${t('coach.assist')}` : next)
  }

  // Runs for every camera frame. The tracker reads it through a ref, so it always sees this render's language.
  function onFrame(f: HandFrame) {
    const l = live.current
    const now = f.time
    let curls: Curls | null = null
    let result: PoseScore | null = null
    let speed = 0

    if (l.stage === 'running') {
      const id = queue[l.index]
      const tl = tally(id)
      const passBar = diff.passBar - (tl.assisted ? ASSIST_DROP : 0)

      if (f.world) {
        curls = fingerCurls(f.world)
        result = scorePose(POSES[id], curls, pinchGap(f.world), refs[id])
        speed = l.prevWorld ? tipSpeed(l.prevWorld, f.world, now - l.prevTime) : 0
        l.prevWorld = f.world
        l.prevTime = now
        l.lastSeen = now
        l.sawHand = true
        tl.best = Math.max(tl.best, result.score)

        if (result.score >= passBar) {
          if (l.holdStart === null) l.holdStart = now
          if (now - l.holdStart >= diff.holdMs) {
            advance(true, now)
            return
          }
        } else {
          l.holdStart = null
        }
      } else {
        l.holdStart = null
        l.prevWorld = null
      }

      if (now - l.attemptStart > ATTEMPT_MS) {
        advance(false, now)
        return
      }

      const msg = coachTick(
        { now, handVisible: !!f.world, lastSeenAt: l.lastSeen, speed, score: result?.score ?? 0, passBar, weakest: result ? weakestFinger(result) : null },
        l.coach,
        t,
      )
      if (msg) say(msg)
    } else if (f.world) {
      curls = fingerCurls(f.world)
    }

    if (now - l.lastUi > 66) {
      l.lastUi = now
      setView({
        landmarks: f.image,
        curls,
        result,
        holdPct: l.holdStart === null ? 0 : Math.min(1, (now - l.holdStart) / diff.holdMs),
        timeLeft: Math.max(0, ATTEMPT_MS - (now - l.attemptStart)),
        coach: l.coachText,
      })
    }
  }

  const { videoRef, status, message } = useHandTracker(onFrame)

  function start() {
    const l = live.current
    const now = performance.now()
    Object.assign(l, { stage: 'running', index: 0, attemptStart: now, startedAt: now, lastSeen: now, holdStart: null, tallies: {} })
    setIndex(0)
    setStage('running')
    say(t('coach.next', { p: poseName(t, queue[0]) }))
  }

  // Voice commands: the session can be run hands-free, which matters when one hand is weak and the other is busy.
  useVoiceCommands(cmd => {
    const has = (i: Parameters<typeof cmd.all.has>[0]) => cmd.all.has(i)
    const l = live.current
    if (l.stage === 'ready' && (has('start') || has('session'))) {
      if (status === 'ready') start()
      return true
    }
    if (l.stage !== 'running') return false
    if (has('stop')) {
      finish()
      return true
    }
    if (has('next')) {
      advance(false, performance.now())
      return true
    }
    if (has('repeat')) {
      const id = queue[l.index]
      say(`${poseName(t, id)}. ${poseCue(t, id)}`)
      return true
    }
    if (has('status')) {
      const tl = tally(queue[l.index])
      say(view.result
        ? t('session.status', { score: view.result.score, pass: diff.passBar - (tl.assisted ? ASSIST_DROP : 0) })
        : t('session.statusNoHand'))
      return true
    }
    return false
  })

  function toggleVoice() {
    setVoice(!voice)
    setVoiceState(!voice)
  }

  // Fingers that are off target are drawn amber on the camera view.
  const offFingers = new Set(view.result?.fingers.filter(f => f.score < 0.7).map(f => FINGERS.indexOf(f.finger)) ?? [])
  const jointColor = (id: number) => (offFingers.has(fingerOfJoint(id)) ? '#f59e0b' : '#5eead4')

  const poseId = queue[Math.min(index, queue.length - 1)]
  const pose = POSES[poseId]
  const current = live.current.tallies[poseId]
  const passBar = diff.passBar - (current?.assisted ? ASSIST_DROP : 0)
  const score = view.result?.score ?? 0
  const level = t(`difficulty.${plan.difficulty}`)

  if (stage === 'done' && summary) {
    const mins = Math.floor(summary.durationSec / 60)
    const secs = summary.durationSec % 60
    return (
      <div className="page narrow">
        <div className="panel">
          <p className="eyebrow">{t('done.eyebrow')}</p>
          <h1>{t('done.title', { name: profile.name })}</h1>
          <div className="stats">
            <div><span>{summary.avgScore}%</span><small>{t('done.avg')}</small></div>
            <div><span>{summary.successRate}%</span><small>{t('done.passed')}</small></div>
            <div><span>{mins}:{String(secs).padStart(2, '0')}</span><small>{t('done.duration')}</small></div>
          </div>
          <table className="table">
            <thead><tr><th>{t('table.pose')}</th><th>{t('table.best')}</th><th>{t('table.attempts')}</th><th>{t('table.passed')}</th></tr></thead>
            <tbody>
              {summary.results.map(r => (
                <tr key={r.poseId}>
                  <td>{POSES[r.poseId].emoji} {poseName(t, r.poseId)}</td>
                  <td>{r.best}%</td>
                  <td>{r.attempts}</td>
                  <td>{r.success ? '✓' : '–'}</td>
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
      <div className="score-badge" data-pass={score >= passBar}>{score}%</div>
      {view.holdPct > 0 && <div className="hold-ring"><div style={{ width: `${view.holdPct * 100}%` }} /><span>{t('session.hold')}</span></div>}
      {view.coach && <div className="coach-bubble">🗣️ {view.coach}</div>}
    </>
  )

  const camMessage = status === 'ready' ? (view.landmarks ? '' : t('cam.showAffected')) : message ? t(message) : ''

  return (
    <div className="page session-layout">
      <div>
        <CameraView videoRef={videoRef} landmarks={view.landmarks} jointColor={jointColor} overlay={overlay} message={camMessage} />
        {stage === 'running' && (
          <div className="progress-strip">
            {queue.map((id, i) => (
              <span key={i} className={i < index ? 'done' : i === index ? 'now' : ''} title={poseName(t, id)}>{POSES[id].emoji}</span>
            ))}
          </div>
        )}
      </div>

      <aside className="panel">
        {stage === 'ready' ? (
          <>
            <p className="eyebrow">{t('session.eyebrowReady', { level })}</p>
            <h1>{planTitle(t, plan.id)}</h1>
            <ul className="reasons">{plan.reasons.map((r, i) => <li key={i}>{reasonText(t, plan, r)}</li>)}</ul>
            <p>
              {t('session.description', {
                count: queue.length, poses: plan.poses.length, reps: diff.reps,
                pass: diff.passBar, hold: diff.holdMs / 1000, hand: t(`hand.${profile.affectedHand}`),
              })}
            </p>
            <button className="btn primary wide" disabled={status !== 'ready'} onClick={start}>
              {status === 'ready' ? t('session.start') : t('session.waiting')}
            </button>
          </>
        ) : (
          <>
            <p className="eyebrow">{t('session.attempt', { i: index + 1, n: queue.length, s: Math.ceil(view.timeLeft / 1000) })}</p>
            <h1>{pose.emoji} {poseName(t, poseId)}</h1>
            <p>{poseCue(t, poseId)}</p>
            <div className="meter">
              <div className="meter-fill" style={{ width: `${score}%` }} data-pass={score >= passBar} />
              <div className="meter-bar" style={{ left: `${passBar}%` }} />
            </div>
            <p className="muted">
              {t('session.passAt', { p: passBar })}
              {current?.assisted ? t('session.eased') : ''}
              {refs[poseId] ? t('session.targetHealthy') : t('session.targetStandard')}
            </p>
            {pose.pinch ? <p className="muted">{t('session.pinchHint')}</p> : <FingerBars curls={view.curls} results={view.result?.fingers} />}
            <div className="row">
              <button className="btn ghost" onClick={() => advance(false, performance.now())}>{t('session.skip')}</button>
              <button className="btn ghost" onClick={finish}>{t('session.end')}</button>
            </div>
          </>
        )}
        {voiceInput.supported && <p className="voice-hint-line">🎤 {t('hint.session')}</p>}
        <button className="btn link" onClick={toggleVoice}>{voice ? t('voice.on') : t('voice.off')}</button>
        {voice && !voiceAvailable && <p className="muted">{t('lang.noVoice')}</p>}
      </aside>
    </div>
  )
}
