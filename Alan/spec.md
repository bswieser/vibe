# ALAN (Audio Listening & Affective Network) — Technical Specification

## Overview & Goals
ALAN is a zero-dependency, offline HTML5 + Web Audio affective audio analyzer, expressive SVG avatar, procedural synthesizer, and multi-mode spectrum laboratory. It listens to built-in synthesized demo tracks, live microphone input, or its own procedural Dream Mode, extracting real-time acoustic features to drive an animated affective face, emotion classifier, musical staff score, and an Instrument & Shadow Memory bank.

**Architectural Boundary:**
- `alan-engine.js` — Pure headless ES module (zero DOM or Web Audio dependencies) containing all DSP math, note conversion, heuristic affective/instrument classification, face physics & SVG geometry generation, immutable memory state management, and procedural dream sequence generation. Safe for direct import in both browsers and Node.js unit tests.
- `index.html` — Single-file browser UI shell hosting the Web Audio graph (`AudioContext`, `DynamicsCompressorNode`, `AnalyserNode`, `GainNode`), procedural voice synthesizers, 5 canvas visualizers, 60 fps `requestAnimationFrame` loop, synthetic FFT fallback for audio-less/headless environments, and the `window.__alanApp` verification hook.

---

## Core Mechanics / Architecture

### 1. DSP & Real-Time Metrics (`alan-engine.js`)
- **Constants:**
  - `EMOTIONS` / `EMOTION_LIST` (7 states): `Neutral` (`#22d3ee`), `Happy` (`#4ade80`), `Excited` (`#facc15`), `Sad` (`#60a5fa`), `Confused` (`#c084fc`), `Surprised` (`#f472b6`), `Disgusted` (`#f87171`).
  - `NOTE_STRINGS`: 12 chromatic pitch classes (`C` through `B`).
- **Spectrum Analysis:**
  - `calculateEnergy(frequencyData)`: mean bin magnitude across `[0..255]`; normalized in `computeRealtimeMetrics` as `clamp((rawEnergy / 180) * 100, 0, 100)`.
  - `calculateSpectralFlux(current, previous)`: mean absolute bin delta across frames; `stability = clamp(100 - flux * 4.5, 0, 100)`.
  - `calculateSpectralEntropy(frequencyData)`: tonal clarity `clamp(1 - H / log2(N), 0, 1)` using normalized Shannon entropy `H = -Σ p log2(p)`; `harmony = clamp(entropy * 100, 0, 100)`.
  - `predictability`: `clamp(stability * 0.7 + harmony * 0.3, 0, 100)`.
  - **Frequency Bands** (scaled by `len / 2048` from a 4096-FFT baseline):
    - Vocal energy (`~300 Hz – 3 kHz`, bins `27..270` scaled): `clamp((vocalAvg / 110) * 100, 0, 100)`.
    - `bass` (`0..24`), `mids` (`24..180`), `highs` (`180..512`), each normalized by `(avg / 255) * 100`.
  - `getDominantFrequency(dataArray, sampleRate = 44100)`: peak bin starting at index `5` (ignores DC/sub-rumble), requiring magnitude `>= 50`; returns `maxIndex * (sampleRate / (len * 2))`, else `0`.
  - `getNoteFromFrequency(frequency)`: `noteNum = 12 * log2(freq / 440)`, `midi = round(noteNum) + 69`, `octave = floor(midi / 12) - 1`, `cents = floor((noteNum - round(noteNum)) * 100)`.

### 2. Offline Affective & Instrument Classifier (`analyzeAcousticFrame`)
Runs every `450 ms` against live metrics, FFT frame, and a rolling 36-frame `metricHistory` (inspecting the latest `12` frames for `avgHistoryEnergy`, `energyVariance`, and `energyJump = energy - avgHistoryEnergy`):
- `brightness = (bands.highs + 1) / (bands.bass + bands.mids + bands.highs + 3)`
- `beatStability = round(clamp(stability - min(20, sqrt(energyVariance) * 0.4), 0, 100))`
- `predictionScore = round(clamp((predictability ?? (beatStability * 0.65 + harmonyScore * 0.35)) - max(0, energyJump * 0.7), 0, 100))`
- **Emotion Decision Priority:**
  1. `energy < 6` → `Neutral`
  2. `energyJump >= 24 && energy >= 45` → `Surprised`
  3. `harmonyScore < 26 && energy >= 22` → `Disgusted`
  4. `beatStability < 44 && energy >= 18` → `Confused`
  5. `energy >= 60 && harmonyScore >= 36 && beatStability >= 44` → `Excited`
  6. `energy < 36 && brightness < 0.30 && harmonyScore >= 30 && beatStability >= 48` → `Sad`
  7. `harmonyScore >= 46 && beatStability >= 50` → `Happy`
  8. `energy >= 45 && harmonyScore < 36` → `Confused`
  9. Fallback → `Neutral`
- **Instrument & Feature Tagging:** Extracts up to 4 `musicalFeatures` tags (`Ambient Silence`, `High Energy`, `Soft Dynamics`, `Steady Groove`, `Irregular Rhythm`, `Rich Harmony`, `Dissonant Noise`, `Heavy Bass`, `Bright Overtones`, `Vocal Presence`, `Sudden Drop`, `Balanced Spectrum`) and deduplicated `instruments` heuristics (`Kick Drum`, `Synth Bass`, `Bass Guitar`, `Ambient Pad`, `Synthesizer`, `Rhodes Piano`, `Hi-Hat`, `Bell Chime`, `Vocals`, `Glitch FX`, `Flute`, `Piano`), plus deterministic thought template selection.
- **Semantic Synthesis Routing (`isSynthesizable`):** Matches lowercased instrument names against 54 `SYNTH_KEYWORDS` (percussion, strings, keys, wind/brass, textures). Non-matching voices (e.g., `Vocals`, `Glitch FX`) are routed as Sampled Shadow Memory entries.

### 3. Animated Face Physics (`computeFaceState`, `getFaceSvgPaths`)
- Smooth exponential easing (`speed = 0.2`, head tilt `speed * 0.3`) across `browY`, `eyeOpen`, `mouthWidth`, `mouthCurve`, `mouthOpen`, `headTilt`, `pupilSize` (`3 + energy * 8`), plus sinusoidal `headBobX = sin(t * 2.5) * energy * 2` and `headBobY = cos(t * 5) * energy * 2.5` (with `faceTime += 0.05` per frame).
- Applies emotion-specific targets, Music Puppeteer vocal/energy mouth drive (`mouthDrive = vocals > 0.1 ? vocals : (energy > 0.6 ? energy * 0.3 : 0)`), high-energy tilt oscillation, chaos (`1 - stable > 0.3`) brow jitter, and `stable > 0.8` eye widening.
- Outputs quadratic Bézier SVG paths (`mouthPath`, `leftEyePath`, `rightEyePath`, `leftBrowPath`, `rightBrowPath`, `pupilRadius`) inside a `100 × 100` SVG `viewBox`.

### 4. Web Audio Graph, Procedural DSP & Dream Synthesizer (`index.html` + `alan-engine.js`)
- **Audio Signal Chain:** Voices → `DynamicsCompressorNode` (`threshold: -12 dB`, `ratio: 8`, `attack: 0.005 s`) → `AnalyserNode` (`fftSize: 2048`, `smoothingTimeConstant: 0.65`) → `GainNode` (`0.48` unmuted / `0` muted) → `audioCtx.destination`. Live microphone (`MediaStreamAudioSourceNode`) connects directly to `AnalyserNode` only (bypassing speakers to prevent acoustic feedback).
- **Procedural Voice Engines (`index.html`):**
  - Percussion: `playKick` (145→42 Hz pitch sweep), `playSnare` (220 Hz triangle + 1100 Hz highpass noise from shared 1.5 s white-noise buffer), `playHiHat` (7200 Hz highpass noise, closed `0.05 s` / open `0.22 s`).
  - `playFMSynth` (2-operator FM; bell ratio `1.41` / mod gain `520`, Rhodes/synth ratio `2.0` / mod gain `180`).
  - `playSubtractive` (detuned `1.008×` sawtooth + square/triangle through resonant lowpass filter for `bass` or `pad`).
  - `playKarplusStrong` (stabilized plucked-string delay line clamped to `70–1800 Hz`, `0.2` impulse gain, `2400 Hz` lowpass damping, **`80 Hz` `dcBlocker` highpass** in feedback loop with `0.92 → 0.01` feedback ramp).
  - `playBrass`, `playFlute`, and `playGlitchBurst` (square-wave FM sawtooth stutter).
- **4 Built-In Demo Tracks (`DEMO_TRACKS`):**
  1. `synth-pop` — *Upbeat Synth Pop* (124 BPM, expected `Excited`)
  2. `ambient-dream` — *Ambient Dream Pad* (72 BPM, expected `Sad`)
  3. `jazz-rhodes` — *Jazz Bass & Rhodes* (104 BPM, expected `Happy`)
  4. `chaotic-glitch` — *Chaotic Glitch* (158 BPM, expected `Confused`)
- **Dream Sequence Generator (`generateDreamSequence`):** Uses `DREAM_SCALES` (`major`, `minor`, `pentatonic`, `chromatic`) mapped by emotion (`Sad`: minor/A3/600 ms/0.45; `Excited`: major/C5/150 ms/0.85; `Confused`: chromatic/C4/200 ms/0.85; `Disgusted`: chromatic/F#3/480 ms/0.35; `Surprised`: pentatonic/E4/260 ms/0.55; default: major/C4/250 ms/0.65), partitioning remembered instruments into drums vs melodic voices (defaulting to `Synthesizer`) and emitting timed `rhythm` and `melody` events.
- **Headless Synthetic FFT Fallback:** If `AnalyserNode` yields zeroed buffers for `>= 2` frames during Demo or Dream playback (e.g., suspended audio context in headless browsers), `synthesizeFallbackBuffers()` generates matching `1024`-bin FFT and time-domain buffers from `state.synthPulse`.

---

## Data Model & Persistence
- **Runtime State (`index.html`):** In-memory `state` object holding `mode` (`'idle' | 'demo' | 'mic' | 'dream'`), `activeTrackId`, `activeViz`, `isolation` (`{ rhythm, harmony, melody }`), `muted`, `face`, `faceTime`, `metrics`, `analysis`, `memory`, `metricHistory` (capped at 36 frames), `riverHistory`, `scoreNotes`, `dreamEvents`, `dreamStep`, and `synthPulse`.
- **Instrument & Shadow Memory (`createMemoryState`, `rememberInstruments`, `clearMemory`):**
  ```js
  {
    instruments: string[],
    shadows: {
      [name]: {
        name: string,
        synthesizable: boolean,
        basePitch: number,      // 0 for DSP-synthesizable; detected Hz or 261.63 for sampled voices
        firstHeardAt: number,
        lastHeardAt: number,
        count: number
      }
    }
  }
  ```
- **Persistence & Export:** Session-only in memory (no `localStorage`, database, or file export). Clicking **Clear Memory** resets `state.memory` via `clearMemory()`.

---

## UI & Controls
- **Top Control Bar:**
  - 4 Demo Track pills (`Upbeat Synth Pop`, `Ambient Dream Pad`, `Jazz Bass & Rhodes`, `Chaotic Glitch`) — click to select and start synthesis immediately.
  - **Play Demo / Stop Demo** (`#play-demo-btn`), **Live Mic** (`#mic-btn`), **Dream Mode / Stop Dream** (`#dream-btn`), **Audio On / Muted** (`#mute-btn`), and live status pill (`STANDBY`, `DEMO SYNTH`, `LIVE MIC`, `DREAMING`).
  - Inline error/notice banner (`#notice-banner`) for missing/denied microphone permissions.
- **Left Column:**
  - **Expressive Face Stage:** Live SVG avatar (`#face-svg`), emotion badge, dominant note/Hz HUD, and thought stream pill.
  - **Real-Time Affective Metrics:** 5 animated progress meters (`Excitement (Energy)`, `Beat Stability`, `Harmony (Clarity)`, `Predictability`, `Vocal Presence`).
  - **Musical Features & Detected Instruments (Now):** Dynamic badge grids.
- **Right Column:**
  - **Waveform & Spectral Lab (`#viz-canvas`, `840 × 340`):** 5 selectable real-time canvas visualizers:
    1. `spectral` — **Spectral Decomposer** (first 320 FFT magnitude bars).
    2. `isolator` — **Component Isolator** (animated green Rhythm `0..24`, purple Harmony `24..160`, cyan Melody `20..280` ribbons with toggle buttons `#iso-rhythm`, `#iso-harmony`, `#iso-melody`).
    3. `wave` — **Wave Analyzer** (lime time-domain oscilloscope).
    4. `river` — **River Rafter** (mirrored scrolling cyan amplitude history with white leading cursor).
    5. `score` — **Score Visualizer** (5-line treble staff centered on `G4` MIDI 67 with scrolling note heads and live note/Hz readout).
  - **Instrument & Shadow Memory Bank:** Clickable instrument badges color-coded Cyan (DSP Synthesis) or Amber (Sampled Shadow Memory) to audition voices, plus **Clear Memory** (`#clear-memory-btn`).
  - **System Log:** Auto-scrolling terminal log (max 40 lines).
- **Automation Hook (`window.__alanApp`):** Exposes `getState()`, `getVisualizers()`, `getDemoTracks()`, `playDemo(trackId)`, `stop()`, `setVisualizer(id)`, `toggleDream()`, `toggleIsolation(key)`, `auditionInstrument(name)`, and `clearMemory()`.

---

## Offline & Test Verification
- **Zero External Dependencies:** Verified 0 external `http(s)` `<script>` or `<link>` tags; runs 100% offline via `python server.py` at `http://127.0.0.1:8080/Alan/index.html`.
- **Unit Tests (`Alan/tests/alan-engine.test.mjs`):** Run via `node --test Alan/tests/alan-engine.test.mjs`. Covers:
  - Canonical 7 emotions & 4 demo tracks, energy, spectral flux, spectral entropy, dominant frequency threshold (`< 50` → `0`), note/MIDI/cents conversion (`A4 = 440 Hz`, `C4 = 261.63 Hz`), and `isSynthesizable` classification.
  - All 7 affective states (`Neutral`, `Excited`, `Sad`, `Happy`, `Disgusted`, `Confused`, `Surprised` via history jump) and `computeRealtimeMetrics`.
  - Smooth face physics convergence, valid SVG path generation, immutable memory updates/deduplication, deterministic `generateDreamSequence`, and `clearMemory`.
- **Browser Smoke Test (`Alan/tests/browser-smoke.mjs`):** Run against the local server via `tests/cdp-harness.mjs`. Verifies 0 external CDN assets, `window.__alanApp` mounting, demo track playback (`energy > 5`, memory population, valid mouth SVG path), switching across all 4 tracks and all 5 visualizers, Component Isolator toggle (`#iso-rhythm`), and Dream Mode activation (`mode === 'dream'`, `energy > 0`).
