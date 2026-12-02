# Liquid Neural Network (LNN) Interactive Demo — Technical Specification

## Overview & Goals
LiquidNN is an offline, real-time interactive simulation of a biologically inspired **Liquid Time-Constant (LTC)** neural network controlling a *C. elegans*-style chemotaxis agent in a 2D fluid arena. Users drag a food target, inject radial push impulses, and toggle swirling environmental currents while watching live neuron potentials and state-dependent dynamic synapses evolve on a side-by-side network visualizer.

**Architectural Boundary:**
- `lnn-engine.js` — Pure headless ES module (zero DOM dependencies) containing the continuous-time `LiquidTimeConstantNetwork` ODE solver, the `LnnSimulation` 2D physics & chemotaxis environment, `LAYOUT_NODES` normalized topology coordinates, and math helpers (`activation`, `dist`, `clamp`, `lerp`).
- `index.html` — Responsive two-panel browser shell rendering the physics arena (`#envCanvas`) and live synaptic graph (`#nnCanvas`), handling pointer/touch drag & impulse interactions, environmental/pause/reset UI controls, and exposing `window.__lnnApp`.

---

## Core Mechanics / Architecture

### 1. Liquid Time-Constant (LTC) Neural Network (`LiquidTimeConstantNetwork`)
- **Topology (4–4–4 Split-Channel, `totalNodes = 12`):**
  - Layer 0 Sensory Inputs (`0..3`): `Sens. R`, `Sens. L`, `Sens. D`, `Sens. U` (clamped directly to stimuli each step).
  - Layer 1 Liquid Interneurons (`4..7`): `Int R`, `Int L`, `Int D`, `Int U`.
  - Layer 2 Motor Outputs (`8..11`): `Mot. R`, `Mot. L`, `Mot. D`, `Mot. U`.
- **Activation Function:** Capped ReLU `activation(x) = Math.max(0, Math.min(1, x))` to avoid resting-state synaptic flooding.
- **Synaptic Initialization (`initWeights(rng)`):**
  - Sparse liquid background connectivity: for each pair `i !== j`, with probability `0.25`, base weight `W[i,j] = rng() * 0.3` and reversal potential `E[i,j] ∈ {+1, -1}` (50/50); otherwise `0`.
  - Leak conductance: `GL[i] = 0.2` for all nodes.
  - Core split-channel wiring (for default 4-4-4 layout):
    - Excitatory sensory → interneuron (`0→4`, `1→5`, `2→6`, `3→7`): `W = 4.0`, `E = +1`.
    - Excitatory interneuron → motor (`4→8`, `5→9`, `6→10`, `7→11`): `W = 4.0`, `E = +1`.
    - Mutual lateral inhibition across opposing interneurons (`4↔5` and `6↔7`): `W = 3.0`, `E = -1`.
- **ODE Integration (`step(inputs, dt = 0.05)`):**
  $$\frac{dv_i}{dt} = -G_{L,i}\,v_i + \sum_{j=0}^{N-1} w_{ji}\,\sigma(v_j)\,(E_{ji} - v_i)$$
  - Integrated via explicit Euler (`v[i] = clamp(v[i] + dv[i] * dt, -5, 5)`) for non-input nodes `i >= numInputs`.
  - Motor readout returns non-negative potentials `outputs[k] = Math.max(0, v[totalNodes - numOutputs + k])`.
- **Dynamic Weight Query (`getDynamicWeight(from, to)`):** Returns `W[from,to] * activation(v[from]) * E[from,to]` (positive = excitatory, negative = inhibitory).

### 2. Chemotaxis Environment & Physics (`LnnSimulation.step(dtMs = 16)`)
1. **Split Sensory Encoding:** Computes `dx = target.x - agent.x`, `dy = target.y - agent.y`, scaled by `sensorScale = 250.0` into four non-negative firing rates `[max(0, dx/250), max(0, -dx/250), max(0, dy/250), max(0, -dy/250)]`.
2. **Multi-Substep ODE Integration:** Runs `subSteps = 3` Euler substeps with `dt = 0.05 / 3` per frame; net motor vector is `netOutX = outputs[0] - outputs[1]`, `netOutY = outputs[2] - outputs[3]`.
3. **Agent Kinematics:**
   - Applies thrust (`thrust = 0.6`) and optional environmental wind force, then viscous damping (`friction = 0.92`) before position integration.
   - Arena boundary bounce clamps `x ∈ [0, width]`, `y ∈ [0, height]` and reflects velocity by `-0.5`.
   - Records agent trail `agent.history` capped at `40` points.
4. **Environmental Currents (`getWindForce(x, y, t)`):**
   - When `windEnabled` is true: `angle = sin(x * 0.005 + t * 0.002) * cos(y * 0.005 + t * 0.002) * 2π`, constant `magnitude = 0.15`, returning `{ x: cos(angle) * 0.15, y: sin(angle) * 0.15 }`.
   - `sampleVectorField(step = 40)` samples the grid with arrow length `mag * 150`.
5. **Radial Push Impulse (`applyPush(mx, my)`):** Computes `d = max(dist(agent, click), 1)` and `force = 1000 / d`, adds `(dx/d) * force` and `(dy/d) * force` to `(agent.vx, agent.vy)`, and spawns an expanding ripple (`radius += 2`, `alpha -= 0.04` per frame until `alpha <= 0`, `maxRadius = 50`).

---

## Data Model & Persistence
- **Network Buffers (`LiquidTimeConstantNetwork`):**
  - `v`: `Float32Array(12)` membrane potentials clamped to `[-5, 5]`.
  - `W`: `Float32Array(144)` row-major (`from * totalNodes + to`) synaptic base weights.
  - `E`: `Float32Array(144)` reversal potentials (`+1` excitatory, `-1` inhibitory, `0` disconnected).
  - `GL`: `Float32Array(12)` leak conductances (`0.2`).
- **Simulation State (`LnnSimulation`):**
  - `agent`: `{ x, y, vx, vy, history: Array<{x, y}> }` (default spawn at `(0.2*width, 0.5*height)`).
  - `target`: `{ x, y, isDragging }` (default at `(0.8*width, 0.5*height)`, clamped to `[20, dim - 20]`).
  - `windEnabled`, `vectorsEnabled`, `time` (ms), `bursts`, `lastInputs`, `lastOutputs`.
- **Persistence & Export:** Ephemeral in-memory session only (no `localStorage` or file export). Clicking **Reset Network** reinitializes random background weights, zeroes membrane potentials, clears trail/bursts, and restores default agent/target positions.

---

## UI & Controls
- **Split-Screen Layout:** Flex container (`#env-panel` fluid arena on left + `450 px` `#nn-panel` on right; stacks vertically below `960 px` viewport width).
- **Arena Overlay Controls:**
  - **Environmental Currents (Noise)** (`#btnWind`): Toggles `sim.windEnabled`.
  - **Show Vector Field** (`#btnVectors`): Toggles `sim.vectorsEnabled` (drawn when both `vectorsEnabled` and `windEnabled` are active).
  - **Pause / Resume** (`#btnPause`): Freezes/resumes `sim.step(16)` while keeping canvas rendering active.
  - **Reset Network** (`#btnReset`): Calls `sim.reset({ reinitWeights: true })`.
- **Canvas Interactions (`#envCanvas`):**
  - Mouse/touch drag within `30 px` (mouse) or `36 px` (touch) of the pulsing green food target repositions `target`.
  - Clicking/tapping anywhere off-target triggers `sim.applyPush(x, y)`.
- **Network Visualizer (`#nnCanvas`):**
  - Renders 12 neurons at `LAYOUT_NODES` coordinates (green sensory, purple hidden, yellow motor) with activation-scaled radius `10 + act * 6`, live `v.toFixed(2)` readout, cubic Bézier inter-layer synapses, curved quadratic same-layer lateral inhibition arcs, pink (`#f472b6`) excitatory / cyan (`#38bdf8`) inhibitory coloring, and white signal pulse dots traveling proportional to `|wDynamic|`.
  - Includes a glass overlay card displaying the core LTC differential equation.
- **Automation Hook (`window.__lnnApp`):** Exposes `sim`, `lnn` (getter), `paused` (getter), `setPaused(val)`, `resetNetwork()`, and `render()`.

---

## Offline & Test Verification
- **Zero External Dependencies:** Verified 0 external `http(s)` `<script>`/`<link>` tags and 0 external URLs in `<style>` blocks; runs 100% offline via `python server.py` at `http://127.0.0.1:8080/LiquidNN/index.html`.
- **Unit Tests (`LiquidNN/tests/lnn-engine.test.mjs`):** Run via `node --test LiquidNN/tests/lnn-engine.test.mjs`. Verifies:
  - 500-step bounded finite ODE stability (`v ∈ [-5, 5]`, outputs `∈ [0, 5]`).
  - Capped ReLU bounds `[0, 1]` and signed `getDynamicWeight` (`+4.0` active excitatory, `0` inactive).
  - Lateral inhibition (`Int R > 0.5`, `Int L < -0.2`, `getDynamicWeight(4, 5) < 0`, `Mot. R > Mot. L`).
  - Chemotaxis convergence (`< 40 px` within 240 frames), 40-point trail cap, and re-tracking after `setTarget(140, 120)`.
  - Smooth `0.15`-magnitude swirling wind field and `sampleVectorField()` output.
  - Radial `applyPush` velocity impulse, burst creation, and clean `reset()`.
- **Browser Smoke Test (`LiquidNN/tests/browser-smoke.mjs`):** Run via `tests/cdp-harness.mjs`. Verifies 0 external refs, `window.__lnnApp` mount and advancing time, both canvases rendered (`> 200 px`, `nnCanvas` non-empty pixels `> 500`), `#btnWind` & `#btnVectors` toggles, arena click burst spawn, `#btnPause` time freeze/resume, and `#btnReset` cleanup.
