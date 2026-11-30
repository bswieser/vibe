# ALAN (Audio Listening & Affective Network) — User Manual (`readme.md`)

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/Alan/index.html** in your browser. ALAN runs 100% offline with zero external CDN dependencies and requires no cloud API keys.

## Audio Sources
1. **Built-in Demo Music Synth Tracks** (top bar):
   - **Upbeat Synth Pop** (124 BPM) — driving kick/snare groove, synth bass, and bright arpeggios.
   - **Ambient Dream Pad** (72 BPM) — lush evolving minor pads and delicate chimes.
   - **Jazz Bass & Rhodes** (104 BPM) — walking bassline, warm FM Rhodes chords, brushed hats, and flute accents.
   - **Chaotic Glitch** (158 BPM) — irregular micro-stutters, dissonant FM bursts, and percussive drops.
   - Click any track pill or **Play Demo** to synthesize real Web Audio directly through the live `AnalyserNode`.
2. **Live Microphone**: Click **Live Mic** to analyze real-time microphone audio (gracefully prompts for permission and displays a friendly notice if unavailable).
3. **Dream Synthesizer (`Dream Mode`)**: Click **Dream Mode** to let ALAN compose an evolving procedural dream using the scale, tempo, and density of its current emotion together with instruments stored in the **Instrument & Shadow Memory Bank**.
4. **Audio On / Muted**: Toggle speaker output without stopping live visual analysis.

## Visualizers & Controls
Switch between all **5 Real-Time Visualizers** using the tabs in the **Waveform & Spectral Lab**:
- **Spectral Decomposer**: Real-time FFT frequency magnitude bars.
- **Component Isolator**: Separated **Rhythm (Bass)**, **Harmony (Mids)**, and **Melody (Highs)** wave ribbons with live toggle buttons underneath.
- **Wave Analyzer**: Real-time time-domain oscilloscope waveform.
- **River Rafter**: Scrolling mirrored amplitude history river with live leading cursor.
- **Score Visualizer**: 5-line musical staff plotting scrolling detected melodic notes alongside the live note & frequency readout (e.g. `A4 · 440 Hz`).

## Instrument & Shadow Memory Bank
As ALAN listens to demo tracks or live audio, detected instruments are stored in the Memory Bank (color-coded **Cyan** for DSP-synthesizable instruments and **Amber** for Sampled Shadow Memory voices). Click any remembered instrument badge to audition it, click **Clear Memory** to purge the bank, or launch **Dream Mode** to hear ALAN re-synthesize its memories.
