# Liquid Neural Network (LNN) Interactive Demo — User Manual (`readme.md`)

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/LiquidNN/** (or select **Liquid Neural Net** from `vibe.htm`).

## Overview
A real-time interactive demonstration of a biologically-inspired **Liquid Time-Constant (LTC)** Neural Network modeled after *C. elegans* chemotaxis:

$$\frac{dv_i}{dt} = -G_L v_i + \sum_j w_{ji}\,\sigma(v_j)\,(E_{ji} - v_i)$$

- **Split-Channel Sensory-Motor Routing**: 4 sensory inputs (`Sens. R/L/D/U`), 4 liquid interneurons (`Int R/L/D/U`) with mutual lateral inhibition between opposing axes, and 4 motor readouts (`Mot. R/L/D/U`).
- **Dynamic Synapses**: Edge thickness, glow, and pulse flow on the right-hand network visualizer reflect the real-time effective conductance $w_{ji}\,\sigma(v_j)$ (pink for excitatory, cyan for inhibitory).

## Controls & Interactions
- **Drag Green Target**: Grab and move the pulsing green food target anywhere in the environment panel; watch the LNN agent adapt its trajectory smoothly in real time.
- **Click Arena**: Click anywhere off-target to inject an inverse-distance radial push impulse (with expanding ripple effect) and observe recovery dynamics.
- **Environmental Currents (Noise)**: Toggle swirling Perlin-like vortex currents that perturb the agent.
- **Show Vector Field**: Toggle the arrow-field visualization of the active environmental currents.
- **Pause / Resume**: Freeze or resume continuous-time ODE integration while inspecting neuron potentials.
- **Reset Network**: Reinitialize membrane potentials, random liquid background synapses, and agent/target positions.

## Running Tests
```bash
node --test LiquidNN/tests/lnn-engine.test.mjs
node LiquidNN/tests/browser-smoke.mjs
```
