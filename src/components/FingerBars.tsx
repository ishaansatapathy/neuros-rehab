import { FINGERS, type Curls } from '../lib/handMath'
import type { FingerResult } from '../lib/poses'

type Props = { curls: Curls | null; results?: FingerResult[] }

const LABELS = { thumb: 'Thumb', index: 'Index', middle: 'Middle', ring: 'Ring', pinky: 'Little' }

/** Live bend of each finger, with the target marked when the pose judges that finger. */
export default function FingerBars({ curls, results = [] }: Props) {
  return (
    <div className="finger-bars">
      {FINGERS.map((f, i) => {
        const r = results.find(x => x.finger === f)
        const value = curls ? curls[i] : 0
        const off = r ? r.score < 0.7 : false
        return (
          <div className="finger-row" key={f}>
            <span className="finger-label">{LABELS[f]}</span>
            <div className="finger-track">
              <div className={`finger-fill ${off ? 'off' : r ? 'on' : ''}`} style={{ width: `${value * 100}%` }} />
              {r && <div className="finger-target" style={{ left: `${r.target * 100}%` }} title="target" />}
            </div>
            <span className="finger-value">{Math.round(value * 100)}%</span>
          </div>
        )
      })}
      <div className="finger-legend">0% = straight · 100% = fully bent · ▏= target</div>
    </div>
  )
}
