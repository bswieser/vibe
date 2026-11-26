# Myna / Mimus AI v2 — Technical Specification (`spec.md`)

## 1. Overview
Myna / Mimus AI v2 is a biologically inspired self-supervised vocal mimicry simulator. It extracts pitch trajectories (glissandos) and inter-syllable cadence gaps from either a live microphone or built-in tutor calls, evolves a 2-operator FM synthesizer via auditory self-feedback (listening to its own synthesized audio through autocorrelation), ages its synaptic plasticity across generations, and crystallizes learned calls into a replayable Long-Term Memory Songbook.

## 2. Project Layout
```
myna/
├── index.html                 # Self-contained UI, Canvas pitch-timeline visualizer & Web Audio live synth/mic
├── myna-engine.js             # Pure headless DSP, FM synthesis, syllable extraction & evolutionary engine
├── tests/
│   ├── myna-engine.test.mjs   # Node.js unit test suite (node:test)
│   └── browser-smoke.mjs      # Headless Chromium CDP end-to-end smoke test
├── spec.md                    # Technical specification
├── vers.md                    # Version archaeology (including note on archived patty.htm)
├── readme.md                  # User manual
└── turf/                      # Archived myna1.htm, myna2.htm, wink.htm, bink.htm, patty.htm (gitignored)
```

## 3. Core Modules & Algorithms (`myna-engine.js`)
- **Module A — The Ear (`autoCorrelate`, `processPitchSample`, `finalizeRecording`)**:
  - Bounded-lag autocorrelation over a ≤2048-sample window with RMS gating (`volumeThreshold = 0.03`), normalized correlation threshold (`>= 0.25`), and parabolic peak interpolation.
  - Groups contiguous pitched frames (`180–3000 Hz`) into syllables `{ startPitch, endPitch, duration, gapBefore }` using 100 ms silence debouncing and edge averaging (first 3 / last 3 samples).
- **Module C — The Voice (`synthesizeFMBuffer` & browser `FMSynth`)**:
  - 2-operator sine FM synthesis with continuous-phase linear carrier glissando (`carrierStart → carrierEnd`), modulator frequency `mod`, modulation index `index`, and ASR amplitude envelope (`0 → 0.5 → 0.3 → 0`).
- **Module D — Evolutionary Self-Listening (`evaluateCandidate`, `evolveGeneration`, `trainSyllable`)**:
  - Population size `12`, `8` generations per syllable.
  - Each candidate renders its own FM buffer, extracts sustained start/end slices, measures perceived pitch with `autoCorrelate`, and computes `fitness = 10000 / (diffStart + diffEnd + 1)` (with a `10×` penalty for unpitchable noise).
  - Elitist selection + plasticity-scaled mutation; plasticity decays each generation (`η ← η × 0.6`), hardening exploration into fixed mimicry.
- **Long-Term Memory (`saveLearnedSong`, `PRESET_CALLS`)**:
  - Includes 3 built-in tutor calls (*Cat-Call Whistle*, *Two-Tone Robin*, *Descending Chirp*) and stores hardened calls in `state.songbook`.

## 4. Verification
```bash
node --test myna/tests/myna-engine.test.mjs
node myna/tests/browser-smoke.mjs
```
