import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import CameraView from '../components/CameraView'
import FingerBars from '../components/FingerBars'
import { useI18n } from '../i18n'
import { averageCurls, fingerCurls, type Curls, type Point } from '../lib/handMath'
import { POSES, poseCue, poseName } from '../lib/poses'
import { getProfile, getReferences, getSessions, nextPlan, saveReference } from '../lib/store'
import { useHandTracker, type HandFrame } from '../lib/useHandTracker'
import { useVoice, useVoiceCommands } from '../voice/VoiceProvider'

const SAMPLES = 30
const COUNTDOWN_S = 3

type Phase = { kind: 'idle' } | { kind: 'countdown'; left: number } | { kind: 'recording'; got: number }

/**
 * Records the patient's healthy hand, pose by pose. 30 frames are averaged into that pose's personal target.
 */
export default function Calibrate() {
  const { t } = useI18n()
  const voice = useVoice()
  const [profile] = useState(() => getProfile()!)
  const [poseIds] = useState(() => [...new Set(nextPlan(profile, getSessions()).poses)])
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
        saveReference(selected, averageCurls(samples.current))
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

  // Voice: "record" records the current pose, "next" moves to the next pose, "repeat" reads the instruction.
  useVoiceCommands(cmd => {
    const idle = phaseRef.current.kind === 'idle'
    if (cmd.all.has('record') && idle && status === 'ready') {
      record()
      return true
    }
    if (cmd.all.has('next') && idle) {
      const nextId = poseIds[(poseIds.indexOf(selected) + 1) % poseIds.length]
      setSelected(nextId)
      void voice.say(`${poseName(t, nextId)}. ${poseCue(t, nextId)}`)
      return true
    }
    if (cmd.all.has('repeat')) {
      void voice.say(`${poseName(t, selected)}. ${poseCue(t, selected)}`)
      return true
    }
    return false
  })

  const pose = POSES[selected]
  const busy = phase.kind !== 'idle'
  const readyCount = poseIds.filter(id => refs[id] || POSES[id].pinch).length

  const overlay =
    phase.kind === 'countdown' ? <div className="big-count">{phase.left}</div> :
    phase.kind === 'recording' ? <div className="recording-pill">{t('cal.recording', { got: phase.got, total: SAMPLES })}</div> : null

  const camMessage = status === 'ready' ? (landmarks ? '' : t('cam.showHand')) : message ? t(message) : ''

  return (
    <div className="page session-layout">
      <div>
        <CameraView videoRef={videoRef} landmarks={landmarks} overlay={overlay} message={camMessage} />
      </div>
      <aside className="panel">
        <p className="eyebrow">{t('cal.eyebrow', { hand: t(`hand.${healthy}`) })}</p>
        <h1>{pose.emoji} {poseName(t, selected)}</h1>
        <p>{poseCue(t, selected)}</p>
        {pose.pinch ? (
          <p className="muted">{t('cal.pinchNote')}</p>
        ) : (
          <>
            <FingerBars curls={curls} />
            <button className="btn primary wide" disabled={busy || status !== 'ready' || !landmarks} onClick={record}>
              {refs[selected] ? t('cal.recordAgain') : t('cal.record')}
            </button>
          </>
        )}
        <div className="pose-picker">
          {poseIds.map(id => (
            <button key={id} className={`pose-pick ${id === selected ? 'active' : ''}`} disabled={busy} onClick={() => setSelected(id)}>
              <span>{POSES[id].emoji}</span>
              {poseName(t, id)}
              <em>{refs[id] ? t('cal.recorded') : POSES[id].pinch ? t('cal.auto') : t('cal.notYet')}</em>
            </button>
          ))}
        </div>
        <p className="muted">{t('cal.ready', { n: readyCount, total: poseIds.length })}</p>
        {voice.supported && <p className="voice-hint-line">🎤 {t('hint.calibrate')}</p>}
        <Link to="/session" className="btn ghost wide">{t('cal.continue')}</Link>
      </aside>
    </div>
  )
}
