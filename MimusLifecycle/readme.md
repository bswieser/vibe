# Mimus: Lifecycle v11 (Refit) — User Manual (`readme.md`)

## Launching
Start the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/MimusLifecycle/index.html** in your browser. Mimus Lifecycle runs 100% offline with zero external CDN dependencies.

## Audio Inputs
1. **Built-In Test Stimuli** (no microphone required):
   - **Harmonic Chord**: Sustained C-major triad with harmonics (`262–1047 Hz`) ideal for watching a Scout neuron rapidly specialize and crystallize into an Elder.
   - **Rising Whistle**: Sweeping pitch glide (`440–1760 Hz`) that triggers novelty recruitment across multiple neurons along the frequency ring.
   - **Percussive Pulse**: Rhythmic 120 BPM transient hits with silences that visibly open and close the **Noise Gate** in the **Amplitude History** scope.
   - **Dual Formant**: Vowel-like dual-formant vocal timbre alternating between resonant formant pairs.
   - Click any stimulus button to route live procedural Web Audio through the `100 Hz High-Pass -> DynamicsCompressor -> 2048-FFT AnalyserNode` chain. Use **Stop Stimulus** to pause or **Speaker: ON / MUTED** to silence speaker monitoring while keeping live analysis running.
2. **Power On / Live Mic**: Connects your browser's microphone into the exact same signal chain (with acoustic echo cancellation / AGC disabled for faithful spectral capture). If microphone access is unavailable or denied, Mimus reports a friendly console message and remains usable with built-in stimuli.

## Neuron Lifecycle & Controls
The **Brain Viewport** displays **16 Lifecycle Neurons** inside a 128-bin outer **Spectrum Ring**:
- **Scout (White)**: High plasticity (`1.0 → 0.9`), faint exploratory "ant-trail" synapses across the spectrum.
- **Learning (Blue `#0088ff`)**: Plasticity `0.9 → 0.2`, reinforcing active spectral peaks (`> 0.2`) while evaporating inactive weights via stigmergic decay; displays a growing outer **Maturity Ring**.
- **Elder (Gold `#ffaa00`)**: Plasticity `< 0.2`, hardened long-term memory with crisp, pruned connections that fires with minimal drift when cosine similarity exceeds **Novelty Threshold**.
- **Click-to-Playback**: Click any **Learning** or **Elder** neuron on the Brain Viewport to hear its learned spectral fingerprint reconstructed via **top-24 partial additive sine synthesis**!
- **Noise Gate (`OPEN` / `CLOSED`)**: Hysteresis-stabilized RMS gate; adjust until ambient silence sits below the white threshold bar on the RMS meter.
- **Aging Rate (`0.1% – 3.0%`)**: Controls how quickly winning neurons lose plasticity and crystallize into Elders.
- **Novelty Threshold (`0.50 – 0.95`)**: Cosine-similarity confidence bar required for an Elder to claim an input before recruiting a fresh Scout/Learner.
- **Kill Silence**: Prunes weak sub-threshold synapses (`< 0.15`), resets neurons that only captured low-energy silence back to fresh Scouts, and (in Live Mic mode) calibrates the Noise Gate above ambient room RMS.
- **Reset**: Re-spawns all 16 neurons as fresh Scouts.

## 4-Scope Instrumentation Panel
- **Wave Analyzer (Time Domain)**: Real-time green oscilloscope trace.
- **Spectral Decomposer (Frequency Domain)**: 128-bin FFT magnitude spectrum bars.
- **Amplitude History**: Scrolling mirrored River Rafter RMS envelope (cyan when gate is open, gray when closed).
- **RMS + Gate Line**: Vertical peak meter with live white Noise Gate threshold indicator.
