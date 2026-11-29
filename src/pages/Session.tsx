import { useCallback, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import CameraView from '../components/CameraView'
import FingerBars from '../components/FingerBars'
import { coachTick, phrase, setVoice, speak, type CoachState } from '../lib/coach'
import { fingerCurls, fingerOfJoint, FINGERS, pinchGap, tipSpeed, type Curls, type Point } from '../lib/handMath'
import { DIFFICULTY, POSES, scorePose, weakestFinger, type PoseScore } from '../lib/poses'
import { getProfile, getReferences, getSessions, nextPlan, saveSession, type PoseResult, type SessionRecord } from '../lib/store'
import { useHandTracker, type HandFrame } from '../lib/useHandTracker'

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
  const [profile] = useState(() => getProfile()!)
  const plan = useMemo(() => nextPlan(profile, getSessions()), [profile])
  const refs = useMemo(getReferences, [])
  const diff = DIFFICULTY[plan.difficulty]
  const lang = profile.language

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

  const tally = (id: string): Tally => {
    const t = live.current.tallies
    if (!t[id]) t[id] = { best: 0, successes: 0, attempts: 0, misses: 0, assisted: false }
    return t[id]
  }

  const say = useCallback((text: string) => {
    live.current.coachText = text
    speak(text, lang)
  }, [lang])

  const finish = useCallback(() => {
    const l = live.current
    l.stage = 'done'
    const results: PoseResult[] = [...new Set(plan.poses)].map(id => {
      const t = tally(id)
      return { poseId: id, best: t.best, success: t.successes > 0, attempts: t.attempts }
    })
    const attempted = results.filter(r => r.attempts > 0)
    const avg = attempted.length ? Math.round(attempted.reduce((s, r) => s + r.best, 0) / attempted.length) : 0
    const totalAttempts = Object.values(l.tallies).reduce((s, t) => s + t.attempts, 0)
    const totalSuccess = Object.values(l.tallies).reduce((s, t) => s + t.successes, 0)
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
    say(phrase(lang, 'done'))
  }, [plan, lang, say])

  const advance = useCallback((success: boolean, now: number) => {
    const l = live.current
    const id = queue[l.index]
    const t = tally(id)
    if (l.sawHand) {
      t.attempts += 1
      if (success) {
        t.successes += 1
        t.misses = 0
        t.assisted = false
      } else {
        t.misses += 1
        if (t.misses >= MISSES_TO_ASSIST && !t.assisted) t.assisted = true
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
    const next = phrase(lang, 'next', { p: POSES[nextId].name })
    say(success ? `${phrase(lang, 'success')} ${next}` : tally(nextId).assisted ? `${next} ${phrase(lang, 'assist')}` : next)
  }, [queue, finish, lang, say])

  const onFrame = (f: HandFrame) => {
    const l = live.current
    const now = f.time
    let curls: Curls | null = null
    let result: PoseScore | null = null
    let speed = 0

    if (l.stage === 'running') {
      const id = queue[l.index]
      const pose = POSES[id]
      const t = tally(id)
      const passBar = diff.passBar - (t.assisted ? ASSIST_DROP : 0)

      if (f.world) {
        curls = fingerCurls(f.world)
        result = scorePose(pose, curls, pinchGap(f.world), refs[id])
        speed = l.prevWorld ? tipSpeed(l.prevWorld, f.world, now - l.prevTime) : 0
        l.prevWorld = f.world
        l.prevTime = now
        l.lastSeen = now
        l.sawHand = true
        t.best = Math.max(t.best, result.score)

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
        lang,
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
    l.stage = 'running'
    l.index = 0
    l.attemptStart = now
    l.startedAt = now
    l.lastSeen = now
    l.holdStart = null
    l.tallies = {}
    setIndex(0)
    setStage('running')
    say(phrase(lang, 'next', { p: POSES[queue[0]].name }))
  }

  function toggleVoice() {
    setVoice(!voice)
    setVoiceState(!voice)
  }

  // Fingers that are off target are drawn amber on the camera view.
  const offFingers = new Set(view.result?.fingers.filter(f => f.score < 0.7).map(f => FINGERS.indexOf(f.finger)) ?? [])
  const jointColor = (id: number) => (offFingers.has(fingerOfJoint(id)) ? '#f59e0b' : '#5eead4')

  const pose = POSES[queue[Math.min(index, queue.length - 1)]]
  const t = live.current.tallies[pose.id]
  const passBar = diff.passBar - (t?.assisted ? ASSIST_DROP : 0)
  const score = view.result?.score ?? 0

  if (stage === 'done' && summary) {
    return (
      <div className="page narrow">
        <div className="panel">
          <p className="eyebrow">Session complete</p>
          <h1>Great work, {profile.name}!</h1>
          <div className="stats">
            <div><span>{summary.avgScore}%</span><small>average best match</small></div>
            <div><span>{summary.successRate}%</span><small>attempts passed</small></div>
            <div><span>{Math.floor(summary.durationSec / 60)}m {summary.durationSec % 60}s</span><small>duration</small></div>
          </div>
          <table className="table">
            <thead><tr><th>Pose</th><th>Best match</th><th>Attempts</th><th>Passed</th></tr></thead>
            <tbody>
              {summary.results.map(r => (
                <tr key={r.poseId}>
                  <td>{POSES[r.poseId].emoji} {POSES[r.poseId].name}</td>
                  <td>{r.best}%</td>
                  <td>{r.attempts}</td>
                  <td>{r.success ? '✓' : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row">
            <Link to="/progress" className="btn primary">See progress &amp; next plan</Link>
            <button className="btn ghost" onClick={() => window.location.reload()}>Practise again</button>
          </div>
        </div>
      </div>
    )
  }

  const overlay = stage === 'running' && (
    <>
      <div className="score-badge" data-pass={score >= passBar}>{score}%</div>
      {view.holdPct > 0 && <div className="hold-ring"><div style={{ width: `${view.holdPct * 100}%` }} /><span>Hold…</span></div>}
      {view.coach && <div className="coach-bubble">🗣️ {view.coach}</div>}
    </>
  )

  return (
    <div className="page session-layout">
      <div>
        <CameraView
          videoRef={videoRef}
          landmarks={view.landmarks}
          jointColor={jointColor}
          overlay={overlay}
          message={status === 'ready' ? (view.landmarks ? '' : 'Show your affected hand to the camera') : message}
        />
        {stage === 'running' && (
          <div className="progress-strip">
            {queue.map((id, i) => (
              <span key={i} className={i < index ? 'done' : i === index ? 'now' : ''} title={POSES[id].name}>{POSES[id].emoji}</span>
            ))}
          </div>
        )}
      </div>

      <aside className="panel">
        {stage === 'ready' ? (
          <>
            <p className="eyebrow">Step 3 · today's session · {plan.difficulty}</p>
            <h1>{plan.title}</h1>
            <ul className="reasons">{plan.reasons.map(r => <li key={r}>{r}</li>)}</ul>
            <p>
              {queue.length} attempts: {plan.poses.length} poses × {diff.reps} rounds. Hold each pose at {diff.passBar}% match
              for {diff.holdMs / 1000}s. Use your <strong>{profile.affectedHand}</strong> hand.
            </p>
            <button className="btn primary wide" disabled={status !== 'ready'} onClick={start}>
              {status === 'ready' ? 'Start session' : 'Waiting for camera…'}
            </button>
          </>
        ) : (
          <>
            <p className="eyebrow">Attempt {index + 1} of {queue.length} · {Math.ceil(view.timeLeft / 1000)}s left</p>
            <h1>{pose.emoji} {pose.name}</h1>
            <p>{pose.cue}</p>
            <div className="meter">
              <div className="meter-fill" style={{ width: `${score}%` }} data-pass={score >= passBar} />
              <div className="meter-bar" style={{ left: `${passBar}%` }} />
            </div>
            <p className="muted">
              Pass at {passBar}%{t?.assisted ? ' (eased: partial movement counts)' : ''}
              {refs[pose.id] ? ' · target: your healthy hand' : ' · target: standard pose'}
            </p>
            {pose.pinch ? <p className="muted">Bring the thumb and index tips together.</p> : <FingerBars curls={view.curls} results={view.result?.fingers} />}
            <div className="row">
              <button className="btn ghost" onClick={() => advance(false, performance.now())}>Skip pose</button>
              <button className="btn ghost" onClick={finish}>End session</button>
            </div>
          </>
        )}
        <button className="btn link" onClick={toggleVoice}>{voice ? '🔊 Voice on' : '🔇 Voice off'}</button>
      </aside>
    </div>
  )
}
