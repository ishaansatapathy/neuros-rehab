# Neuros

**Your healthy side teaches your recovering side.**

**Live demo: https://ishaansatapathy.github.io/neuros-rehab/** (Chrome or Edge, allow camera and microphone)

Neuros is a **voice-first** rehabilitation coach for people recovering from a stroke, for the **hand** and for the
**face and mouth**. The patient talks to it: sets up their profile by answering spoken questions, and runs the whole
exercise session with voice commands while the webcam watches.

- **Hand:** it records the shape of the patient's healthy hand, then guides the affected hand towards that shape,
  finger by finger.
- **Face and mouth:** smile, kiss, open-wide and lips-to-the-side exercises; both sides of the mouth are measured and
  the healthy side sets the target, so a lopsided smile is spotted and coached.

Live scores and spoken coaching in six languages (English, Hindi, Bengali, Tamil, Telugu, Marathi). Every session
adapts the next one. No account, no API keys. Tracking runs in the browser and camera video never leaves the device.

## Why voice-first

A stroke patient practising hand exercises has one weak hand and the other hand busy or in front of the camera. Many are
older, some cannot read small text or use a mouse comfortably. Speaking is the one input that is always free:

| Instead of… | the patient says |
|---|---|
| Filling in a form | answers four spoken questions: name, affected hand, stroke type, severity |
| Clicking Start / Skip / End | “start”, “next”, “stop” |
| Reading the instruction again | “repeat” |
| Reading the score | “how am I doing?” → *“Your match is 62 percent. You pass at 65 percent.”* |
| Finding a menu | “healthy hand”, “progress”, “session” |
| Changing a setting | “Hindi”, “Tamil”… or “voice off” |

All of it works in all six languages, and common English words ("start", "next") are understood in every language,
because that is how many people in India speak.

### How voice input works

```mermaid
flowchart LR
    MIC[🎤 Microphone] --> SR[Web Speech API<br/>speech recognition<br/>in the chosen language]
    SR -->|live transcript| DOCK[Voice dock<br/>shows what was heard]
    SR -->|final text| Q{Waiting for an<br/>answer?}
    Q -- yes --> OB[Voice setup<br/>parseAnswer: hand / stroke /<br/>severity / yes-no / name]
    Q -- no --> PC[parseCommand<br/>keyword intents, 6 languages]
    PC --> PAGE[Current page<br/>start · next · repeat · stop ·<br/>status · record]
    PC -->|not handled| GLOBAL[Global<br/>navigate · language · help · mute]
    OB & PAGE & GLOBAL --> TTS[Spoken reply<br/>speech synthesis]
    TTS -. mic paused while speaking .-> MIC
```

- **Recognition:** the browser's Web Speech API (`webkitSpeechRecognition`), continuous, with live interim results,
  in the language selected in the app (`hi-IN`, `ta-IN`, …). It restarts automatically after silence.
- **Understanding:** `src/voice/intents.ts`, a transparent keyword matcher. Every command and answer has a word list per
  language; the longest matching phrase wins; short words like “no” must match a whole word so “know” does not count.
  Covered by unit tests (`npm test`).
- **No self-hearing:** the microphone pauses while the app speaks and resumes after.
- **Graceful fallback:** every action still has a button. If the browser has no speech recognition (Firefox), the app
  says so and works by touch.

> Voice input needs **Google Chrome or Microsoft Edge** and an internet connection (these browsers use their own
> speech service). Hand tracking and everything else run locally.

## Quick start

```bash
docker compose up --build
```

Open **http://localhost:3000** in Chrome or Edge, allow camera and microphone access, and press **🎤 Start by voice**.
No `.env` file and no keys are needed.

Without Docker (Node 22+):

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # voice parsing, hand geometry and face scoring tests
```

## Deployment

The app is static, so it can be hosted anywhere that serves files over **HTTPS** (browsers only allow the camera and
microphone on HTTPS or localhost).

**GitHub Pages** (how the live demo is hosted):

```bash
npm run build:pages          # builds for the /neuros-rehab/ path, adds 404.html so deep links work
# publish the dist/ folder to the gh-pages branch, then in GitHub:
# Settings → Pages → Source: Deploy from a branch → gh-pages / (root)
```

**Vercel:** import the GitHub repo at vercel.com → Add New → Project. `vercel.json` sets the Vite build, the
single-page-app rewrite and the camera/microphone permissions, so no settings need changing. Every push to `main`
redeploys.

**Any server with Docker:** `docker compose up -d --build` serves the app on port 3000; put it behind HTTPS
(for example Caddy or a cloud load balancer).

## The problem

- Stroke survivors typically get **2 to 3 physiotherapy sessions a week**, but recovery of hand function needs
  **daily, repetitive practice**.
- At home there is **no feedback**: exercises from a printed sheet are done incorrectly or abandoned.
- Progress is judged by eye during occasional clinic visits.
- Outside large cities, physiotherapists are scarce and expensive.

## The science: neuroplasticity

After a stroke, the brain can form new connections and let healthy regions take over lost functions. This rewiring is
driven by practice, and Neuros is designed around its core principles:

| Principle | In Neuros |
|---|---|
| **Repetition** drives change | Guided daily sessions at home, every repetition counted |
| **Specificity**: the skill trained is the skill regained | Functional movements: grasp, pinch, pointing, finger isolation |
| **Feedback** accelerates learning | Live per-finger scores, colour-coded skeleton, spoken cues |
| **Right level of challenge** | Difficulty and poses adapt after every session |
| **Personal reference** (as in mirror therapy) | The healthy hand records each pose; that shape is the target |

## How it works

```mermaid
flowchart LR
    A[Profile<br/>affected hand, stroke type,<br/>severity, language] --> B[Plan<br/>poses + difficulty<br/>with reasons]
    B --> C[Record healthy hand<br/>30 frames per pose,<br/>averaged]
    C --> D[Live session<br/>webcam + MediaPipe<br/>score + coach + voice]
    D --> E[Progress<br/>trend, per-pose history]
    E -->|adapts| B
```

1. **Profile.** Affected hand, stroke type (ischemic / hemorrhagic / unknown) and severity.
2. **Plan.** Rules turn the profile into a list of poses and a starting difficulty, and show why.
3. **Healthy hand.** The patient holds each pose with the unaffected hand; 30 frames are averaged into a personal target.
4. **Session.** The affected hand performs the poses. Each pose must be held above the pass bar for a set time.
5. **Progress.** Scores are saved and the next session's plan is adapted.

## Methodology

### Hand tracking

[MediaPipe Hand Landmarker](https://developers.google.com/mediapipe/solutions/vision/hand_landmarker) runs in the browser
(WebAssembly, GPU when available) and returns 21 landmarks per frame, both in image coordinates (for drawing) and in
metric 3D world coordinates (for angles).

### From landmarks to finger curl

Each finger is reduced to one number, its **curl**: 0 = fully straight, 1 = fully bent.

For three consecutive joints A, B, C the angle at B is

```
angle = arccos( (BA · BC) / (|BA| |BC|) )        180° = straight joint
```

A finger's bend is the sum of `180° − angle` over its joints (MCP, PIP, DIP; thumb: MCP, IP), divided by the bend of a
fully curled finger (220° for fingers, 70° for the thumb), clamped to 0–1. Because it uses angles in 3D world space, the
curl does not depend on hand position, distance from the camera, or which hand is used, so a recording of the left
hand is a valid target for the right.

**Pinch** is measured separately as the thumb-tip to index-tip distance divided by the palm length (wrist to middle
knuckle), which makes it scale-free.

### Scoring a pose

Every pose defines a target curl for the fingers it judges (for example *Point*: index straight, middle/ring/pinky
bent, thumb not judged).

```
finger score = max(0, 1 − |actual curl − target| / 0.5)
pose score   = mean of judged finger scores × 100
```

If the patient recorded the pose with their healthy hand, **that recording replaces the textbook target** for every
judged finger. The goal becomes what this patient's own hand can do.

### Exercise plans

| Profile | Plan | Poses |
|---|---|---|
| Severe weakness (any type) | Gentle range of motion | open hand, half fist, fist |
| Hemorrhagic | Control and grasp | open hand, half fist, fist, thumbs up |
| Ischemic | Fine motor and extension | open hand, point, pinch, two fingers |
| Unknown | Balanced | open hand, fist, point, pinch |

| Difficulty | Pass bar | Hold | Rounds |
|---|---|---|---|
| Easy (severe) | 55% | 1.0 s | 2 |
| Medium (moderate) | 65% | 1.5 s | 3 |
| Hard (mild) | 75% | 2.0 s | 3 |

The pose list is repeated for each round, so a pose comes back after the others, giving the hand a rest between tries.

### The coach

A small rule engine (`src/lib/coach.ts`) decides what to say, at most once every few seconds:

| What the camera sees | Coach |
|---|---|
| No hand for 2 seconds | "Bring your hand into view of the camera." |
| Hand still and far below the pass bar | "Start with a small movement. Any movement helps." |
| One finger clearly off target | "Bend / straighten your *index finger* a little more." |
| Matching or improving | Stays quiet |
| Two missed attempts on the same pose | Eases it: pass bar −10 points, partial movement counts |
| A success while eased | Back to the full pass bar |

Messages are spoken with the browser's built-in speech synthesis in the chosen language, so voice needs no key. The
fingers that are off target are drawn amber on the live skeleton, and per-finger bars show actual vs. target.

### Adapting between sessions

When a session ends its results are stored and the next plan is computed (`nextPlan` in `src/lib/store.ts`):

- average match **≥ 85% in each of the last two sessions** → difficulty steps up;
- average match **< 50% in the last session** → difficulty steps down, so practice stays achievable;
- a pose **passed with a best match ≥ 90% in two sessions in a row** is replaced by the next pose on its ladder:
  half fist → fist → thumbs up, and point → two fingers → three fingers.

Every change is shown to the patient with its reason.

### Face and mouth

A stroke often weakens one side of the face: the mouth droops and smiling, speaking, eating and closing the lips get
harder. The face page (`src/pages/FaceSession.tsx`, `src/lib/face.ts`) uses MediaPipe's **Face Landmarker**, which
returns 52 expression *blendshapes* (0–1), several of them separately for the left and right side of the face.

| Exercise | Measured with | Full movement at |
|---|---|---|
| 😁 Big smile | `mouthSmileLeft`, `mouthSmileRight` | 0.6 each |
| 😗 Kiss | `mouthPucker` | 0.6 |
| 😮 Open wide ("aah") | `jawOpen` | 0.5 |
| 😏 Lips to the side | `mouthLeft`, `mouthRight` | 0.45 |

For the two-sided exercises, the **healthy side is the target for the weak side**, just as the healthy hand is for the
hand:

```
left, right = movement per side ÷ full movement        (0–1)
symmetry    = weaker side ÷ stronger side               (1 = both sides equal)
score       = 100 × average(left, right) × (0.6 + 0.4 × symmetry)
```

A lopsided smile therefore cannot reach full marks. The weaker side of the lips is drawn amber on the camera view, the
two sides are shown as bars, and the coach names it: *"Lift the right side of your mouth a little more."* The best smile
symmetry of each session is saved, so its improvement shows on the progress page. Voice commands work here too.

## Architecture

```mermaid
flowchart TB
    subgraph Browser
        CAM[Webcam] --> MP[MediaPipe Hand Landmarker<br/>WASM / GPU]
        CAM --> FL[MediaPipe Face Landmarker<br/>blendshapes]
        FL --> FS[face<br/>per-side movement + symmetry]
        FS --> UI
        MIC[Microphone] --> VR[Speech recognition<br/>→ intents]
        VR --> UI
        MP --> HM[handMath<br/>joint angles → finger curls, pinch gap]
        HM --> SC[poses<br/>score vs. healthy-hand or standard target]
        SC --> CO[coach<br/>rules → message + speech]
        SC --> UI[React UI<br/>skeleton overlay, meters, finger bars]
        CO --> UI
        UI --> ST[(localStorage<br/>profile · references · sessions)]
        ST --> NP[nextPlan<br/>difficulty + ladders]
        NP --> UI
    end
    NG[nginx in Docker] -- static files --> Browser
```

The app is a static single-page application. nginx serves it; all computation happens on the client. The MediaPipe
WebAssembly runtime and hand model are loaded from public CDNs on first use.

## Project structure

```
src/
├── main.tsx, App.tsx          App shell and routes
├── i18n/
│   ├── index.tsx              Language context, switcher, translate(), voice detection
│   └── en, hi, bn, ta, te, mr Dictionaries (every key required in every language)
├── voice/
│   ├── VoiceProvider.tsx      Microphone, live transcript, routing of answers and commands, mic pause while speaking
│   ├── VoiceDock.tsx          The always-visible microphone and transcript
│   ├── intents.ts             Commands and answers in six languages, name extraction
│   └── recognition.ts         Typed wrapper around the Web Speech API
├── lib/
│   ├── handMath.ts            Joint angles, finger curls, pinch gap, fingertip speed
│   ├── poses.ts               Pose library, scoring, plan rules, progression ladders
│   ├── face.ts                Face and mouth exercises, per-side scoring, symmetry
│   ├── coach.ts               Coaching rules and speech
│   ├── store.ts               localStorage persistence and next-session adaptation
│   └── useHandTracker.ts      Webcam + MediaPipe loop (hand or face)
├── components/
│   ├── CameraView.tsx         Mirrored video with the hand skeleton or lip outline drawn on top
│   └── FingerBars.tsx         Live bend per finger with target markers
└── pages/
    ├── Landing.tsx            Problem, neuroplasticity, how it works
    ├── Setup.tsx              Profile (by voice or form) and generated plan
    ├── Calibrate.tsx          Healthy-hand recording, pose by pose
    ├── Session.tsx            Live guided hand session and summary
    ├── FaceSession.tsx        Live guided face and mouth session
    └── Progress.tsx           Trend chart, per-pose history, face symmetry, next plan
tests/                         node:test unit tests (voice parsing, hand geometry, face scoring)
```

## Languages

Stroke survivors deserve instructions in the language they think in. The whole app (interface, pose instructions,
plan explanations and the spoken coach) is available in:

| English | हिन्दी Hindi | বাংলা Bengali | தமிழ் Tamil | తెలుగు Telugu | मराठी Marathi |
|---|---|---|---|---|---|

- Switch at any time from the 🌐 menu in the header; the choice is remembered on the device.
- On first visit the browser's language is used when it is one of these.
- Plan reasons are stored as data, not text, so the same history reads correctly in any language.
- Each dictionary is type-checked against English: a missing translation fails the build.
- Voice uses the browser's installed voices. If none is installed for the chosen language, the coach shows its messages
  as text and says so.

## Tech stack

React 19 · TypeScript · Vite · React Router · MediaPipe Tasks Vision · Web Speech API (recognition + synthesis) · custom i18n · SVG charts · nginx · Docker

## Privacy

- Video is processed in the browser and never uploaded.
- Profile, recordings and session history live in the browser's local storage on this device only.
- **Profile & plan → Reset all data** deletes everything.

## Roadmap

- Therapist view: share progress with a physiotherapist remotely.
- Arm and shoulder exercises with MediaPipe Pose.
- More languages (Gujarati, Kannada, Malayalam, Punjabi, Odia).
- Optional ESP32 glove with flex sensors and haptic feedback.
- Clinical pilot with a physiotherapy partner.

Neuros is an assistive practice tool. It supports, and does not replace, a physiotherapist's assessment.
