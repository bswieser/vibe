# Myna / Mimus AI v2 — Vocal Mimicry Simulator

A biologically inspired vocal mimicry lab where an AI bird listens to a whistle or bird call, babbles with a 2-operator FM synthesizer while listening to its own voice via pitch detection, and hardens its neural motor pathway to mimic the melody and rhythm.

## How to Run
1. From the repository root (`D:\Arlene\vibe`), start the local server:
   ```bash
   python server.py
   ```
2. Open your browser to:
   ```
   http://127.0.0.1:8080/myna/
   ```

## Usage

### Option A: Use a Built-In Tutor Preset (No Microphone Needed)
1. Click any preset under **Tutor Presets** (*Cat-Call Whistle*, *Two-Tone Robin*, or *Descending Chirp*).
2. Click **3. Babble** to run evolutionary auditory self-tuning and watch the amber motor trace lock onto the blue target trajectory as plasticity (`η`) decays.
3. Click **4. Mimic** (or any saved entry in **Long-Term Memory**) to hear the learned FM mimicry with preserved cadence and pitch slides.

### Option B: Whistle Live with Your Microphone
1. Click **1. Init Mic** and grant browser microphone permission.
2. Click **2. Record**, whistle a short multi-note sequence (including slides/glides!), and click **Stop Recording**.
3. Click **3. Babble** to train the bird on your whistle, then **4. Mimic** to hear it whistle back!
