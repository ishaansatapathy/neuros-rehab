import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import CameraView from '../components/CameraView'
import FingerBars from '../components/FingerBars'
import { averageCurls, fingerCurls, type Curls, type Point } from '../lib/handMath'
import { POSES } from '../lib/poses'
import { getProfile, getReferences, getSessions, nextPlan, saveReference } from '../lib/store'
import { useHandTracker, type HandFrame } from '../lib/useHandTracker'

const SAMPLES = 30
const COUNTDOWN_S = 3

type Phase = { kind: 'idle' } | { kind: 'countdown'; left: number } | { kind: 'recording'; got: number }

/**
 * Records the patient's healthy hand, pose by pose. 30 frames are averaged into that pose's personal target.
 */
export default function Calibrate() {
  const profile = getProfile()!
  const plan = nextPlan(profile, getSessions())
  const poseIds = [...new Set(plan.poses)]
  const healthy = profile.affectedHand === 'right' ? 'left' : 'right'

  const [selected, setSelected] = useState(poseIds[0])
  const [refs, setRefs] = useState(getReferences)
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [landmarks, setLandmarks] = useState<Point[] | null>(null)
  const [curls, setCurls] = useState<Curls | null>(null)

  const phaseRef = useRef<Phase>(phase)
  const samples = useRef<Curls[]>([])
  const lastUi = useRef(0)

  function setPhaseBoth(p: Phase) {
    phaseRef.current = p
    setPhase(p)
  }

  const { videoRef, status, message } = useHandTracker((f: HandFrame) => {
    const c = f.world ? fingerCurls(f.world) : null
    const ph = phaseRef.current
    if (ph.kind === 'recording' && c) {
      samples.current.push(c)
      if (samples.current.length >= SAMPLES) {
        const avg = averageCurls(samples.current)
        saveReference(selected, avg)
        setRefs(getReferences())
        setPhaseBoth({ kind: 'idle' })
      } else if (samples.current.length % 5 === 0) {
        setPhaseBoth({ kind: 'recording', got: samples.current.length })
      }
    }
    if (f.time - lastUi.current > 66) {
      lastUi.current = f.time
      setLandmarks(f.image)
      setCurls(c)
    }
  })

  function record() {
    samples.current = []
    let left = COUNTDOWN_S
    setPhaseBoth({ kind: 'countdown', left })
    const timer = window.setInterval(() => {
      left -= 1
      if (left <= 0) {
        window.clearInterval(timer)
        setPhaseBoth({ kind: 'recording', got: 0 })
      } else {
        setPhaseBoth({ kind: 'countdown', left })
      }
    }, 1000)
  }

  const pose = POSES[selected]
  const busy = phase.kind !== 'idle'
  const recordedCount = poseIds.filter(id => refs[id] || POSES[id].pinch).length

  const overlay =
    phase.kind === 'countdown' ? <div className="big-count">{phase.left}</div> :
    phase.kind === 'recording' ? <div className="recording-pill">● Recording {phase.got}/{SAMPLES}</div> : null

  return (
    <div className="page session-layout">
      <div>
        <CameraView videoRef={videoRef} landmarks={landmarks} overlay={overlay} message={status === 'ready' ? (landmarks ? '' : 'Show your hand to the camera') : message} />
      </div>
      <aside className="panel">
        <p className="eyebrow">Step 2 · use your {healthy} (healthy) hand</p>
        <h1>{pose.emoji} {pose.name}</h1>
        <p>{pose.cue}</p>
        {pose.pinch ? (
          <p className="muted">Pinch is judged on the gap between thumb and index tips, so it needs no recording.</p>
        ) : (
          <>
            <FingerBars curls={curls} />
            <button className="btn primary wide" disabled={busy || status !== 'ready' || !landmarks} onClick={record}>
              {refs[selected] ? 'Record again' : 'Record this pose'}
            </button>
          </>
        )}
        <div className="pose-picker">
          {poseIds.map(id => (
            <button key={id} className={`pose-pick ${id === selected ? 'active' : ''}`} disabled={busy} onClick={() => setSelected(id)}>
              <span>{POSES[id].emoji}</span>
              {POSES[id].name}
              <em>{refs[id] ? '✓ recorded' : POSES[id].pinch ? 'auto' : 'not yet'}</em>
            </button>
          ))}
        </div>
        <p className="muted">{recordedCount} of {poseIds.length} poses ready. Poses without a recording use a standard target.</p>
        <Link to="/session" className="btn ghost wide">Continue to session →</Link>
      </aside>
    </div>
  )
}
