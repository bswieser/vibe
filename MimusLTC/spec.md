# Mimus-LTC — Liquid Vocal & Musical Brain (`spec.md`)

## 1. Overview & Goals
**Mimus-LTC** (`MimusLTC/index.html` + `MimusLTC/mimus-ltc-engine.js`) unifies the strongest ideas from four sibling Vibe projects into a single 100% offline, zero-CDN browser laboratory:
- **[LiquidNN](../LiquidNN/spec.md)**: Continuous-time **Liquid Time-Constant (LTC)** ordinary differential equation (ODE) neural dynamics with input-dependent effective time constants ($\tau_{\text{eff}}$).
- **[myna](../myna/readme.md)**: Auditory self-feedback, pitch/cadence contour tracking, and a crystallized **Long-Term Memory Songbook**.
- **[MimusLifecycle](../MimusLifecycle/spec.md)**: Noise-gated audio capture, Scout → Learning → Elder maturation feedback, and live multi-scope audio instrumentation.
- **[Alan](../Alan/spec.md)**: Expressive Web Audio synthesis voices (FM, Subtractive, DynamicsCompressor limiter) and acoustic feature extraction.

Unlike hand-wired LNN demos or slow genetic algorithms, **Mimus-LTC** trains a **64-neuron recurrent LTC reservoir online via FORCE (Recursive Least Squares)** in milliseconds in pure JavaScript, driving **three switchable vocal/musical output heads**:
1. **Whistle / Syrinx Head** — continuous pitch glides, vibrato, and cadence.
2. **Music Synth Head** — melodies, arpeggios, riffs, and rhythmic grooves through FM & warm subtractive voices.
3. **Talking-Bird Formant Speech Head** — Klatt-style 3-formant parallel vocal tract ($F_1, F_2, F_3$ + glottal/fricative voicing) capable of mimicking vowels and short spoken phrases (*"Hello!"*, *"Pretty Bird"*, *"Yes / No"*), or live microphone speech.

---

## 2. Mathematical & Neural Architecture (`mimus-ltc-engine.js`)

### 2.1 Unified 7-Channel Acoustic-Motor Vector
Every acoustic target and motor command is represented at $f_{\text{ctrl}} = 50\text{ Hz}$ ($\Delta t = 20\text{ ms}$ per step) as a normalized vector $\mathbf{y}(t) \in [0, 1]^7$:

| Ch | Name | Physical Range / Meaning |
| :-: | :--- | :--- |
| `0` | **Pitch (`pitch`)** | Log-frequency $\frac{\log_2(f_0 / 80)}{5}$ covering `80 Hz` – `2560 Hz` |
| `1` | **Amplitude (`amp`)** | Energy envelope `0.0 – 1.0` |
| `2` | **Formant 1 (`f1`)** | `250 Hz – 950 Hz` (jaw openness / vowel height) |
| `3` | **Formant 2 (`f2`)** | `700 Hz – 2500 Hz` (tongue front/back) |
| `4` | **Formant 3 (`f3`)** | `1800 Hz – 3500 Hz` (lip rounding / rhotic coloration) |
| `5` | **Voicing (`voicing`)** | `0.0` (unvoiced breath / fricative noise) to `1.0` (voiced glottal/tonal oscillation) |
| `6` | **Timbre (`timbre`)** | Brightness / FM modulation depth / filter cutoff (`0.0 – 1.0`) |

### 2.2 Continuous-Time Liquid Time-Constant (LTC) Reservoir
A deterministic Mulberry32-seeded sparse recurrent network of $N = 64$ neurons (connection density `22%`, excitatory $E_{ij} = +1$ and inhibitory $E_{ij} = -1$, spectral radius scaled for rich fading-memory liquid dynamics) with **heterogeneous baseline time constants** $\tau_{i,\text{base}} \in [0.08\text{ s}, 0.45\text{ s}]$ spanning fast phasic neurons (crisp arpeggio steps & consonant bursts) to slow tonic neurons (sustained vowels & swoops):
$$\frac{dv_i}{dt} = -\frac{v_i}{\tau_{i,\text{base}}} + \sum_{j=1}^{N} W_{ij}\,\sigma(v_j)(E_{ij} - v_i) + \sum_{c=1}^{10} W^{\text{in}}_{ic}\,p_c(\phi) + \sum_{m=0}^{6} W^{\text{fb}}_{im}\,z_m(t) + \eta_{\text{drift}}\,\xi_i$$
- **Effective Liquid Time Constant** per neuron:
  $$\tau_{\text{eff},i} = \frac{1}{\tau_{i,\text{base}}^{-1} + \sum_j |W_{ij}\,\sigma(v_j)|}$$
  High synaptic influx shrinks $\tau_{\text{eff},i}$ for crisp attacks and consonant transitions; low influx expands $\tau_{\text{eff},i}$ for smooth glides and sustained vowels.
- **HVC Phase Clock Input** $\mathbf{p}(\phi) \in \mathbb{R}^{10}$: 5-harmonic $\sin/\cos$ phase drive ($1\times, 2\times, 3\times, 5\times, 8\times$, with $\phi \in [0, 1]$ advancing at `tempoScale / durationSteps`). Scaling **$\tau$-Tempo** (`0.5× – 2.0×`) stretches or compresses playback duration fluidly in real time **without pitch-shifting**!
- **Euler Sub-stepping**: 2 integration sub-steps per 20 ms control frame with soft membrane clamping $[-4, 4]$.

### 2.3 Online FORCE Learning (Recursive Least Squares)
Instead of slow evolutionary search or unstable browser BPTT, readout weights $W^{\text{out}} \in \mathbb{R}^{7 \times N}$ are trained online using **FORCE (First-Order Reduced and Controlled Error)** RLS:
- Initialize inverse correlation matrix $P = \alpha^{-1} I_N$ ($\alpha = 1.0$).
- For each training epoch (`epochs = 5` default, slider `1–10`) over target frames $\mathbf{y}(0 \dots T-1)$:
  1. Step the LTC reservoir with teacher-forced feedback blend (`teacherForce = 0.85` decaying across epochs so the closed-loop autonomous attractor stabilizes!).
  2. Compute firing rate vector $\mathbf{r} = \tanh(\mathbf{v})$ and prediction $\hat{\mathbf{y}} = W^{\text{out}}\mathbf{r}$.
  3. Compute error $\mathbf{e} = \mathbf{y}(t) - \hat{\mathbf{y}}$, Kalman gain $\mathbf{k} = \frac{P\mathbf{r}}{1 + \mathbf{r}^T P \mathbf{r}}$, update $P \leftarrow P - \mathbf{k}(\mathbf{r}^T P)$, and $W^{\text{out}} \leftarrow W^{\text{out}} + \mathbf{e}\,\mathbf{k}^T$.
- **Evaluation**: Run a pure **closed-loop autonomous rollout** (zero teacher forcing; output feeds back through $W^{\text{fb}}$) and compute overall + pitch RMSE and a `0–100%` **Mimic Fidelity** score.
- **Maturation State**: `SCOUT` (untrained) → `LEARNING` (training / partial fit) → `ELDER` (fidelity $\ge 80\%$, crystallized into Songbook).

### 2.4 Auditory Ear (Live Microphone Feature Extractor)
Pure headless `extractAcousticFrame(timeDomain, freqData, sampleRate, noiseGate)` computes:
- **McLeod NSDF Autocorrelation $f_0$** with first-peak octave-error rejection (`>= 85%` of global max) & parabolic sub-sample interpolation (`80–2560 Hz`).
- **RMS Amplitude** + configurable **Noise Gate**.
- **Voicing ratio** (autocorrelation periodicity vs. zero-crossing / high-frequency fricative energy).
- **Ordered 3-Band Formant Peak Estimation**: strictly ordered ($F_1 < F_2 < F_3$) peak-magnitude frequency tracking in `250–950 Hz` ($F_1$), `700–2500 Hz` ($F_2$), and `1800–3500 Hz` ($F_3$).
- **Spectral Centroid** mapped to `timbre` (`0..1`).

---

## 3. Built-In Tutor Presets (9 Total — Zero Mic Required)
- **Whistle Head**:
  1. `cat-call`: *Cat-Call Whistle* (classic rising-falling two-syllable wolf whistle).
  2. `robin-song`: *Two-Tone Robin Call* (bouncy melodic bird call with clean cadence gaps).
  3. `mockingbird-trill`: *Mockingbird Trill* (rapid vibrato & ascending chirp cascade).
- **Music Head**:
  4. `synth-arp`: *Neon Synth Arpeggio* (16-note rhythmic major-7th arpeggio groove).
  5. `blues-riff`: *Pentatonic Blues Riff* (expressive pitch bends & syncopated phrasing).
  6. `ambient-drift`: *Ambient Chord Drift* (slow evolving harmonic swells & filter sweeps).
- **Talking-Bird Formant Speech Head**:
  7. `speech-hello`: *"Hello!"* (`h` breath → `ɛ` → `l` transition → `oʊ` vowel glide).
  8. `speech-pretty-bird`: *"Pretty Bird"* (2-word avian cadence with consonant bursts & `ɪ → i`, `ɝ` rhotic dip).
  9. `speech-yes-no`: *"Yes ... No"* (contrastive front-to-back formant trajectory `j-ɛ-s` → pause → `n-oʊ`).

---

## 4. Real-Time Web Audio Vocal Heads & UI (`index.html`)
- **3 Switchable Output Heads** (all routed through a master `DynamicsCompressorNode` + `AnalyserNode` for live instrumentation):
  - **Whistle**: 2-operator FM syrinx + breathy bandpass noise.
  - **Music**: Dual-oscillator detuned warm lead + FM bell overtone + dynamic lowpass filter sweep driven by `timbre`.
  - **Formant Speech**: Glottal sawtooth oscillator (`voicing`) + white-noise fricative source (`1 - voicing`) split into **3 parallel resonant bandpass `BiquadFilterNode`s** tuned live to $(F_1, F_2, F_3)$ with realistic vocal-tract Q-factors (`Q = 5.5, 7.0, 8.5`).
- **Live Controls**:
  - Vocal Head selector (`Whistle`, `Music`, `Formant Speech`), 9 Tutor Preset buttons, **Play Target**, **Train LNN (FORCE)**, **Mimic (Closed-Loop)**, **Stop**, **Live Mic Record**, **Save to Songbook**, **Re-Seed Brain**, **Audio Mute (`M`)**.
  - Live Sliders: **$\tau$-Tempo Warp (`0.5×–2.0×`)**, **Improvisation Drift (`0–100%`)**, **Training Epochs (`1–8`)**, **Noise Gate**.
- **Visualizations**:
  - **64-Neuron LTC Liquid Brain Canvas**: live membrane glow, dynamic $\tau_{\text{eff}}$ ring thickness, active excitatory/inhibitory synapses, and maturation halo (`Scout` / `Learning` / `Elder`).
  - **Target vs. LNN Trajectory Canvas**: overlaid Pitch $f_0$, Envelope, and Formant $F_1/F_2/F_3$ curves with playhead sweep and RMSE fidelity badge.
  - **3-Scope Instrumentation Strip**: Time-Domain Waveform, Frequency Spectrum with highlighted $F_1/F_2/F_3$ formant markers, and RMS + Noise Gate bar.
- **Persistence**: Long-Term Songbook saved cleanly to `localStorage` (`mimus_ltc_songbook_v1`), storing learned readout weights, preset metadata, vocal head, and fidelity score.
- **Test Hook**: Exposes `window.__mimusLtcApp`.

---

## 5. Offline & Verification Requirements
- **100% Offline**: Zero external CDN scripts, stylesheets, or font URLs.
- **Unit Tests** (`MimusLTC/tests/mimus-ltc-engine.test.mjs`): verifies deterministic LTC reservoir stability, $\tau_{\text{eff}}$ adaptation under input, FORCE RLS convergence (slashing RMSE dramatically on Whistle, Music, AND Formant Speech presets in pure closed-loop rollout), $\tau$-Tempo warp preserving pitch while scaling duration, acoustic feature extraction (pitch & formant peak recovery on synthetic sine/formant buffers), and Songbook JSON round-trip.
- **Browser Smoke** (`MimusLTC/tests/browser-smoke.mjs`): uses `tests/cdp-harness.mjs` at `/MimusLTC/index.html`, verifies 0 external CDNs, switches across Whistle / Music / Formant Speech heads, runs FORCE training, triggers closed-loop Mimic playback, saves to Songbook, verifies all canvases render with `0` console/page errors, and saves screenshots to gitignored `MimusLTC/tests/screenshots/`.
