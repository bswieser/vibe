# Mimus: Lifecycle v11 (Refit) — Technical Specification

## Overview & Goals
Mimus Lifecycle is an offline, zero-dependency auditory self-organizing neural network inspired by avian vocal learning (*Mimus* mockingbird). Sixteen radial **Lifecycle Neurons** listen to either live microphone audio or four built-in Web Audio synthetic stimuli, self-organizing via cosine-similarity Winner-Take-All (WTA) competition, stigmergic Hebbian reinforcement with synaptic evaporation, novelty-driven recruitment, and critical-period aging (`SCOUT → LEARNING → ELDER`). Any matured neuron can be clicked directly on the Brain Viewport to resynthesize its learned spectral fingerprint via top-24 partial additive sine synthesis.

**Architectural Boundary:**
- `mimus-engine.js` — Pure headless ES module (zero DOM or Web Audio dependencies) containing `DEFAULT_CONFIG`, `NEURON_STATES`, `SYNTHETIC_STIMULI`, `createSeededRng` (Mulberry32), `generateStimulusSpectrum`, `LifecycleNeuron`, and `MimusNetwork`.
- `index.html` — Dark console dashboard hosting `MimusAudioEngine` (real Web Audio input conditioning, built-in stimulus generators, additive playback synthesizer, and headless fallback buffers), the radial Brain Viewport, the 4-scope instrumentation dock, sidebar parameter controls, and `window.__mimusApp`.

---

## Core Mechanics / Architecture

### 1. Default Configuration (`DEFAULT_CONFIG` in `mimus-engine.js`)
| Parameter | Default | Safe Clamped Range (`setConfig`) |
| :--- | :--- | :--- |
| `neuronCount` | `16` | Fixed at spawn |
| `fftSize` | `2048` | `2048` (`1024` FFT bins) |
| `binsUsed` | `128` | Lowest `128` bins (`~0–2756 Hz` at `44.1 kHz`) |
| `agingRate` | `0.003` (`0.3%`/step) | `[0.0005, 0.1]` |
| `noveltyThreshold` | `0.70` | `[0.30, 0.99]` |
| `learningRate` | `0.25` | `[0.01, 1.0]` |
| `noiseGate` | `0.05` | `[0, 0.3]` |
| `sampleRate` | `44100` | Overridden by live `AudioContext.sampleRate` |
| `maxHistory` | `200` | Rolling RMS buffer length |
| `attentionHoldFrames` | `10` | Hysteresis frames after gate closes |
| `maxSynthesisPartials` | `24` | Top spectral peaks for additive playback |
| `partialThreshold` | `0.1` | Minimum synaptic weight included in playback |
| `reinforceThreshold` | `0.2` | Input bin threshold separating reinforcement vs decay |

### 2. Lifecycle Neuron & Learning Rules (`LifecycleNeuron`)
- **Initialization (`reset(rng)`):** `weights = Float32Array(128)` initialized uniformly in `[0, 0.1]`, `age = 0`, `plasticity = 1.0`, `state = 'SCOUT'`, `potential = 0`, `isFiring = false`.
- **Cosine Similarity (`process(input)`):**
  $$\text{potential} = \frac{\mathbf{x} \cdot \mathbf{w}}{\|\mathbf{x}\|\,\|\mathbf{w}\|}$$
  Returns `0` if either norm is `0`.
- **Stigmergic Hebbian Learning & Pruning (`learn(input, cfg)`):** For each bin `i`:
  - If `input[i] > 0.2`: reinforce `w[i] += learningRate * plasticity * input[i]`.
  - Else: evaporate `w[i] *= (1.0 - learningRate * 0.5 * plasticity)`.
  - Clamp `w[i] ∈ [0, 1]`.
- **Critical-Period Aging:** `age++`, `plasticity = Math.max(0, 1.0 - age * agingRate)`.
  - `plasticity >= 0.9` → `SCOUT` (White `#ffffff`)
  - `0.2 <= plasticity < 0.9` → `LEARNING` (Blue `#0088ff`)
  - `plasticity < 0.2` → `ELDER` (Gold `#ffaa00`)
- **Top-24 Partial Extraction (`extractPartials(cfg)`):** Collects bins with `weights[i] > 0.1` as `{ freqIdx: i, freq: i * (sampleRate / fftSize), amp: weights[i] }`, sorts descending by `amp`, and truncates to `24` partials.

### 3. Noise Gate Hysteresis, WTA & Novelty Recruitment (`MimusNetwork.step`)
- Appends `rms` to `rmsHistory` (capped at `200`).
- `isGateOpen = rms > config.noiseGate`. When open, resets `attentionHold = 10`. `isAttending = attentionHold > 0`, decrementing `attentionHold` each frame for smooth hysteresis.
- When `isAttending`:
  - Evaluates cosine similarity across all 16 neurons to find highest-potential `winner`.
  - **Case A (Elder Match):** If `winner.state === 'ELDER' && maxPot > noveltyThreshold`, fires `winner` with a `10%` (`rng() < 0.1`) gentle drift update (`event.type = 'elder-match'`).
  - **Case B (Novelty / Recruiting Learner):** Otherwise selects the highest-potential non-`ELDER` neuron (`bestLearner`), fires it, and calls `learn()` (`event.type = 'state-transition'` or `'learning'`). If all 16 neurons are `ELDER`, falls back to firing `winner` (`'elder-fallback'`).
- **Silence Pruning (`killSilence`):** For every non-`SCOUT` neuron, zeroes weights `< synapseFloor` (`0.15`); if remaining active weights `< minActivePartials` (`2`) or peak `< minPeakWeight` (`0.22`), resets the neuron back to `SCOUT`. If `ambientRms > 0` (Live Mic mode), calibrates `noiseGate = min(0.3, max(noiseGate, round3(ambientRms + 0.015)))`.
- **Non-Destructive Resize (`layoutNeurons`):** Repositions the 16 neurons on a ring of radius `clamp(min(w, h) * 0.22, 55, 115)` (`spectrumRingRadius = r + 24`) without wiping weights.

### 4. Web Audio Signal Chain, Built-In Stimuli & Additive Playback (`index.html`)
- **Input Chain:** Source (Mic with `echoCancellation: false, noiseSuppression: false, autoGainControl: false` or Stimulus bus at `0.38` gain) → `100 Hz` High-Pass `BiquadFilter` → Input `DynamicsCompressor` (`threshold: -50`, `knee: 40`, `ratio: 12`, `attack: 0`, `release: 0.25`) → `AnalyserNode` (`fftSize: 2048`, `smoothingTimeConstant: 0.2`).
- **Output Chain:** Stimulus monitor (`monitorGain` = `0.18` unmuted / `0` muted) and playback envelope → Output `DynamicsCompressor` → `audioCtx.destination`.
- **4 Built-In Synthetic Stimuli (`SYNTHETIC_STIMULI`):**
  1. `harmonic-chord` — *Harmonic Chord* (7-partial C-major triad `261.63–1046.50 Hz`)
  2. `rising-whistle` — *Rising Whistle* (exponential sweep `440–1760 Hz` + `1.5×` triangle overtone, `2.8 s` cycle)
  3. `percussive-pulse` — *Percussive Pulse* (120 BPM `190→110 Hz` kick + `880/1320/2090 Hz` woodblock overtones)
  4. `dual-formant` — *Dual Formant* (`175 Hz` sawtooth through dual bandpass filters alternating `{580, 1420 Hz}` and `{420, 2050 Hz}` every `1800 ms`)
- **Inverse Additive Playback (`playNeuronPartials`):** Click any `LEARNING` or `ELDER` neuron (hit radius `22 px`) to synthesize its top-24 partials as parallel sine oscillators normalized by `1 / sqrt(partials.length)` over a `0.62 s` envelope (`0.04 s` linear attack to `0.42`, exponential decay to `0.001`).
- **Headless Stimulus Fallback:** If `sourceMode === 'stimulus'` and `AnalyserNode` RMS `< 0.002` for `>= 3` consecutive frames, `fillHeadlessStimulusFallback()` populates `dataArraySpec` and `dataArrayWave` from `generateStimulusSpectrum()`.

---

## Data Model & Persistence
- **Network State (`MimusNetwork`):** `config`, `neurons[16]` (each holding `id`, `x`, `y`, `weights: Float32Array(128)`, `age`, `plasticity`, `state`, `potential`, `isFiring`, `radius`), `attentionHold`, `rmsHistory` (max 200), `lastRms`, `isGateOpen`, `isAttending`, `lastWinnerId`, `frameCount`, `totalLearningSteps`.
- **Snapshot (`network.getStats()`):** `{ counts: { SCOUT, LEARNING, ELDER }, totalLearningSteps, frameCount, lastRms, isGateOpen, isAttending, lastWinnerId, rmsHistoryLength, config }`.
- **Persistence & Export:** Ephemeral in-memory session only (no `localStorage` or file export).

---

## UI & Controls
- **Layout:** `320 px` left control sidebar (`#ui-sidebar`), main **Brain Viewport** (`#brain-canvas`), and `200 px`-tall bottom **4-Scope Instrumentation Panel** (`#instrument-panel`, 4 columns: `1fr 1fr 1fr 84px`; responsive vertical stack under `860 px`).
- **Sidebar Controls:**
  - Status badge (`STANDBY` / `ONLINE`), live `Scout / Learn / Elder` counters, and sample-rate readout.
  - **1. Power On / Live Mic** (`#btn-start`), **Reset** (`#btn-reset`), **Kill Silence** (`#btn-kill`).
  - 4 Built-In Test Stimulus toggle buttons (`.stim-btn[data-stimulus]`), **Stop Stimulus** (`#btn-stop-stim`), **Speaker: ON / MUTED** (`#btn-mute`).
  - Sliders: **NOISE GATE** (`#inp-gate`, `0.0–0.3`, step `0.005`, default `0.05`) with `OPEN`/`CLOSED` badge; **Aging Rate** (`#inp-aging`, `0.1%–3.0%`, step `0.1%`, default `0.3%`, divided by `100` into `agingRate`); **Novelty Threshold** (`#inp-nov`, `0.50–0.95`, step `0.05`, default `0.70`).
  - Auto-scrolling console log (`#log`, capped at 80 lines).
- **Brain Viewport (`#brain-canvas`):** 128-bin outer cyan Spectrum Ring, 16 indexed neuron somas with color-coded synaptic ant trails, maturity progress arc (`1.0 - plasticity`), click-to-playback ripple flash (`350 ms`), and source/playback HUD pills.
- **4-Scope Instrumentation Panel:**
  1. `scope-canvas` — **Wave Analyzer (Time Domain)** (`#00ff44` trace)
  2. `spec-canvas` — **Spectral Decomposer (Frequency Domain)** (128 HSL magnitude bars)
  3. `river-canvas` — **Amplitude History** (mirrored scrolling RMS river, cyan when attending, gray when closed)
  4. Vertical **RMS Meter** (`#rms-bar`) with white **Noise Gate** threshold line (`#gate-line`) and numeric readout (`#rms-readout`).
- **Automation Hook (`window.__mimusApp`):** Exposes `network`, `stimuli`, `getState()`, `startStimulus(id)`, `stopStimulus()`, `playNeuron(id)`, `killSilence(opts)`, `reset()`, and `setConfig(partial)`.

---

## Offline & Test Verification
- **Zero External Dependencies:** Verified 0 external `http(s)` `<script>` or `<link>` tags; runs 100% offline via `python server.py` at `http://127.0.0.1:8080/MimusLifecycle/index.html`.
- **Unit Tests (`MimusLifecycle/tests/mimus-engine.test.mjs`):** Run via `node --test MimusLifecycle/tests/mimus-engine.test.mjs` (8 tests):
  - 16 radial `SCOUT` initialization with weights `<= 0.1`.
  - Cosine similarity on identical (`1.0`), orthogonal (`0`), and zero (`0`) vectors.
  - Noise gate blocking below threshold and `attentionHoldFrames` hysteresis.
  - Full `SCOUT → LEARNING → ELDER` maturation, Elder match (`elder-match`), and orthogonal high-frequency novelty recruitment.
  - Top-24 partial extraction cap, descending sort, and bin-to-Hz conversion.
  - `killSilence` weak synapse pruning, silent neuron reset, strong Elder survival, and ambient RMS gate calibration.
  - Non-destructive `layoutNeurons` resize vs full `reset()`.
  - Valid normalized spectra across all 4 `SYNTHETIC_STIMULI` and `computeRmsFromTimeDomain` math.
- **Browser Smoke Test (`MimusLifecycle/tests/browser-smoke.mjs`):** Run via `tests/cdp-harness.mjs`. Verifies 0 external CDN assets, 4 non-zero canvases + RMS meter, 16 initial Scouts, `harmonic-chord` stimulus opening the Noise Gate (`OPEN`) and maturing an `ELDER`, direct mouse click on the `ELDER` neuron triggering additive playback (`1..24` partials), switching to `rising-whistle`, clicking `#btn-kill`, and non-blank rendered pixels across all 4 canvases.
