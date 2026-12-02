# Mimus-LTC — Liquid Vocal & Musical Brain (`readme.md`)

A 100% offline **Liquid Time-Constant (LTC) Neural Network** trained online with **FORCE (Recursive Least Squares)** that learns and autonomously performs **Whistling**, **Music**, and **Talking-Bird Formant Speech** directly in the browser — unifying the best concepts from `LiquidNN`, `myna`, `MimusLifecycle`, and `Alan`.

## Launching
From the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/MimusLTC/** (or launch **Mimus-LTC** from `vibe.htm`).

## Quick Start (No Microphone Needed!)
1. Pick a **Vocal Output Head** in the top bar:
   - **🐦 Whistle / Syrinx** (2-operator FM + breathy bird syrinx)
   - **🎹 Music Synth** (warm detuned lead + FM sparkle + dynamic filter)
   - **🗣️ Formant Speech** (Klatt-style 3-formant parallel talking-bird vocal tract: *"Hello!"*, *"Pretty Bird"*, *"Yes ... No"*)
2. Click any **Tutor Preset**, then click **▶ Play Target** to hear the reference trajectory.
3. Click **⚡ Train LNN** — watches the 64-neuron LTC reservoir lock onto the 7-channel acoustic-motor trajectory via online **FORCE (RLS)** in milliseconds (`Scout → Learning → Elder`).
4. Click **🎵 Mimic (LNN)** to hear the neural network run **closed-loop autonomously** (feeding its own predicted outputs back into the reservoir!).
5. Experiment live with:
   - **τ-Tempo Warp (`0.50× – 2.00×`)**: stretches or compresses the learned whistle/melody/word fluidly without altering pitch!
   - **Improvisation Drift (`0% – 100%`)**: perturbs the liquid reservoir so the LNN invents organic variations around its learned attractor.
   - **💾 Save Engram**: crystallizes the learned readout matrix into the persistent **Long-Term Songbook** (`localStorage`).
6. Or click **🎙️ Record Mic** to whistle, hum, or speak a short word live and teach the LTC brain your own voice!
