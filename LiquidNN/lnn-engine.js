/**
 * @file LiquidNN/lnn-engine.js
 * @description Headless Liquid Time-Constant (LTC) Neural Network & C. elegans
 * continuous-time chemotaxis simulation engine. Zero DOM dependencies.
 */

// --- Math & Utilities ---

/** Capped ReLU activation: prevents 50% resting-state synaptic floods. */
export const activation = (x) => Math.max(0, Math.min(1, x));

export const dist = (x1, y1, x2, y2) => Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);

export const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

export const lerp = (a, b, t) => a + (b - a) * t;

/** Normalized 3-layer node layout for visualizing the 4-4-4 split-channel LNN. */
export const LAYOUT_NODES = Object.freeze([
    // Inputs (Layer 0 - Sensory)
    { x: 0.15, y: 0.2, label: 'Sens. R', layer: 'input' },
    { x: 0.15, y: 0.4, label: 'Sens. L', layer: 'input' },
    { x: 0.15, y: 0.6, label: 'Sens. D', layer: 'input' },
    { x: 0.15, y: 0.8, label: 'Sens. U', layer: 'input' },
    // Hidden (Layer 1 - Liquid Interneurons)
    { x: 0.5, y: 0.2, label: 'Int R', layer: 'hidden' },
    { x: 0.5, y: 0.4, label: 'Int L', layer: 'hidden' },
    { x: 0.5, y: 0.6, label: 'Int D', layer: 'hidden' },
    { x: 0.5, y: 0.8, label: 'Int U', layer: 'hidden' },
    // Outputs (Layer 2 - Motor)
    { x: 0.85, y: 0.2, label: 'Mot. R', layer: 'output' },
    { x: 0.85, y: 0.4, label: 'Mot. L', layer: 'output' },
    { x: 0.85, y: 0.6, label: 'Mot. D', layer: 'output' },
    { x: 0.85, y: 0.8, label: 'Mot. U', layer: 'output' }
]);

/**
 * Liquid Time-Constant (LTC) Neural Network.
 * Node ODE: dv_i/dt = -G_L * v_i + sum_j [ w_ji * sigma(v_j) * (E_ji - v_i) ]
 */
export class LiquidTimeConstantNetwork {
    constructor(numInputs = 4, numHidden = 4, numOutputs = 4, rng = Math.random) {
        this.numInputs = numInputs;
        this.numHidden = numHidden;
        this.numOutputs = numOutputs;
        this.totalNodes = numInputs + numHidden + numOutputs;
        this.rng = rng;

        // Membrane potentials
        this.v = new Float32Array(this.totalNodes);

        // Synaptic parameters
        this.W = new Float32Array(this.totalNodes * this.totalNodes); // Base weights
        this.E = new Float32Array(this.totalNodes * this.totalNodes); // Reversal potentials (+1 Exc, -1 Inh)
        this.GL = new Float32Array(this.totalNodes).fill(0.2);        // Leak conductance

        this.initWeights();
    }

    initWeights(rng = this.rng) {
        this.v.fill(0);

        // Weak sparse random connections for "liquid" fluid-like dynamics
        for (let i = 0; i < this.totalNodes; i++) {
            for (let j = 0; j < this.totalNodes; j++) {
                const idx = i * this.totalNodes + j;
                if (rng() < 0.25 && i !== j) {
                    this.W[idx] = rng() * 0.3; // Low background noise so it doesn't overpower motor intent
                    this.E[idx] = rng() > 0.5 ? 1 : -1;
                } else {
                    this.W[idx] = 0;
                    this.E[idx] = 0;
                }
            }
        }

        // Biologically-plausible split-channel routing (Right/Left, Down/Up)
        if (this.numInputs === 4 && this.numHidden === 4 && this.numOutputs === 4) {
            const inX_R = 0, inX_L = 1, inY_D = 2, inY_U = 3;
            const hX_R = 4, hX_L = 5, hY_D = 6, hY_U = 7;
            const outX_R = 8, outX_L = 9, outY_D = 10, outY_U = 11;

            const connect = (from, to, weight, type) => {
                this.W[from * this.totalNodes + to] = weight;
                this.E[from * this.totalNodes + to] = type;
            };

            // Main sensory pathways
            connect(inX_R, hX_R, 4.0, 1);
            connect(inX_L, hX_L, 4.0, 1);
            connect(inY_D, hY_D, 4.0, 1);
            connect(inY_U, hY_U, 4.0, 1);

            // Hidden to Output pathways
            connect(hX_R, outX_R, 4.0, 1);
            connect(hX_L, outX_L, 4.0, 1);
            connect(hY_D, outY_D, 4.0, 1);
            connect(hY_U, outY_U, 4.0, 1);

            // Lateral Inhibition (internal decision-making mechanism)
            // Opposing directions dynamically suppress each other
            connect(hX_R, hX_L, 3.0, -1);
            connect(hX_L, hX_R, 3.0, -1);
            connect(hY_D, hY_U, 3.0, -1);
            connect(hY_U, hY_D, 3.0, -1);
        }
    }

    resetState() {
        this.v.fill(0);
    }

    /** Euler ODE integration step */
    step(inputs, dt = 0.05) {
        // Clamp sensory input nodes to current stimuli
        for (let i = 0; i < this.numInputs; i++) {
            this.v[i] = inputs[i] ?? 0;
        }

        // Compute derivatives for hidden and output nodes
        const dv = new Float32Array(this.totalNodes);

        for (let i = this.numInputs; i < this.totalNodes; i++) {
            const leak = -this.GL[i] * this.v[i];
            let synapticCurrent = 0;

            for (let j = 0; j < this.totalNodes; j++) {
                const w = this.W[j * this.totalNodes + i];
                if (w > 0) {
                    const e = this.E[j * this.totalNodes + i];
                    // Core LTC synaptic equation: w * sigma(v_pre) * (E - v_post)
                    const dynamicWeight = w * activation(this.v[j]);
                    synapticCurrent += dynamicWeight * (e - this.v[i]);
                }
            }
            dv[i] = leak + synapticCurrent;
        }

        // Apply Euler step with soft potential clamping
        for (let i = this.numInputs; i < this.totalNodes; i++) {
            this.v[i] = clamp(this.v[i] + dv[i] * dt, -5, 5);
        }

        // Readout motor voltages (clamped non-negative)
        const outputs = [];
        for (let i = this.totalNodes - this.numOutputs; i < this.totalNodes; i++) {
            outputs.push(Math.max(0, this.v[i]));
        }
        return outputs;
    }

    /** Effective instantaneous synaptic weight for visualization & diagnostics */
    getDynamicWeight(from, to) {
        const w = this.W[from * this.totalNodes + to];
        if (w === 0) return 0;
        const type = this.E[from * this.totalNodes + to];
        return w * activation(this.v[from]) * type; // Positive = exc, negative = inh
    }
}

/**
 * Headless physics and environment controller for the C. elegans LNN agent.
 */
export class LnnSimulation {
    constructor({ width = 800, height = 600, rng = Math.random } = {}) {
        this.width = width;
        this.height = height;
        this.rng = rng;

        this.lnn = new LiquidTimeConstantNetwork(4, 4, 4, rng);
        this.agent = {
            x: width * 0.2,
            y: height * 0.5,
            vx: 0,
            vy: 0,
            history: []
        };
        this.target = {
            x: width * 0.8,
            y: height * 0.5,
            isDragging: false
        };
        this.windEnabled = false;
        this.vectorsEnabled = false;
        this.time = 0;
        this.bursts = [];
        this.lastInputs = [0, 0, 0, 0];
        this.lastOutputs = [0, 0, 0, 0];
        this._placed = width > 0 && height > 0;
    }

    resize(width, height) {
        if (width <= 0 || height <= 0) return;
        this.width = width;
        this.height = height;

        if (!this._placed || (this.agent.x === 0 && this.agent.y === 0)) {
            this.agent.x = width * 0.2;
            this.agent.y = height * 0.5;
            this.target.x = width * 0.8;
            this.target.y = height * 0.5;
            this._placed = true;
        } else {
            this.agent.x = clamp(this.agent.x, 0, width);
            this.agent.y = clamp(this.agent.y, 0, height);
            this.target.x = clamp(this.target.x, 20, Math.max(20, width - 20));
            this.target.y = clamp(this.target.y, 20, Math.max(20, height - 20));
        }
    }

    reset({ reinitWeights = true } = {}) {
        if (reinitWeights) {
            this.lnn.initWeights(this.rng);
        } else {
            this.lnn.resetState();
        }
        this.agent.x = this.width * 0.2;
        this.agent.y = this.height * 0.5;
        this.agent.vx = 0;
        this.agent.vy = 0;
        this.agent.history = [];
        this.target.x = this.width * 0.8;
        this.target.y = this.height * 0.5;
        this.target.isDragging = false;
        this.bursts = [];
        this.time = 0;
        this.lastInputs = [0, 0, 0, 0];
        this.lastOutputs = [0, 0, 0, 0];
    }

    isPointOnTarget(mx, my, hitRadius = 30) {
        return dist(mx, my, this.target.x, this.target.y) < hitRadius;
    }

    setTarget(x, y) {
        this.target.x = clamp(x, 20, Math.max(20, this.width - 20));
        this.target.y = clamp(y, 20, Math.max(20, this.height - 20));
    }

    /** Apply an inverse-distance radial push impulse away from (mx, my). */
    applyPush(mx, my) {
        const dx = this.agent.x - mx;
        const dy = this.agent.y - my;
        const d = Math.max(dist(0, 0, dx, dy), 1);
        const force = 1000 / d;
        this.agent.vx += (dx / d) * force;
        this.agent.vy += (dy / d) * force;
        this.bursts.push({ x: mx, y: my, radius: 0, maxRadius: 50, alpha: 1 });
        return { vx: this.agent.vx, vy: this.agent.vy, force };
    }

    /** Perlin-like swirling environmental current vector at (x, y, t). */
    getWindForce(x, y, t = this.time) {
        if (!this.windEnabled) return { x: 0, y: 0 };
        const scale = 0.005;
        const speed = 0.002;
        const angle = Math.sin(x * scale + t * speed) * Math.cos(y * scale + t * speed) * Math.PI * 2;
        const magnitude = 0.15;
        return {
            x: Math.cos(angle) * magnitude,
            y: Math.sin(angle) * magnitude
        };
    }

    /** Sample the environmental vector field on a regular grid for rendering or analysis. */
    sampleVectorField(step = 40) {
        const vectors = [];
        if (!this.windEnabled) return vectors;
        for (let x = 0; x < this.width; x += step) {
            for (let y = 0; y < this.height; y += step) {
                const wind = this.getWindForce(x, y, this.time);
                const mag = Math.sqrt(wind.x ** 2 + wind.y ** 2);
                vectors.push({
                    x,
                    y,
                    vx: wind.x,
                    vy: wind.y,
                    len: mag * 150,
                    angle: Math.atan2(wind.y, wind.x)
                });
            }
        }
        return vectors;
    }

    /** Advance simulation by one frame (~16 ms). */
    step(dtMs = 16) {
        this.time += dtMs;

        // 1. Split sensory encoding (positive firing rates along +X, -X, +Y, -Y)
        const dx = this.target.x - this.agent.x;
        const dy = this.target.y - this.agent.y;

        const sensorScale = 250.0;
        const valX = dx / sensorScale;
        const valY = dy / sensorScale;

        const inX_R = Math.max(0, valX);
        const inX_L = Math.max(0, -valX);
        const inY_D = Math.max(0, valY);
        const inY_U = Math.max(0, -valY);
        this.lastInputs = [inX_R, inX_L, inY_D, inY_U];

        // 2. Multi-substep ODE integration for stability
        const subSteps = 3;
        const dt = 0.05 / subSteps;
        let outputs = [0, 0, 0, 0];
        for (let i = 0; i < subSteps; i++) {
            outputs = this.lnn.step(this.lastInputs, dt);
        }
        this.lastOutputs = outputs;

        const netOutX = outputs[0] - outputs[1];
        const netOutY = outputs[2] - outputs[3];

        // 3. Apply motor thrust, environmental currents, and viscous damping
        const thrust = 0.6;
        const friction = 0.92;

        this.agent.vx += netOutX * thrust;
        this.agent.vy += netOutY * thrust;

        const wind = this.getWindForce(this.agent.x, this.agent.y, this.time);
        this.agent.vx += wind.x;
        this.agent.vy += wind.y;

        this.agent.vx *= friction;
        this.agent.vy *= friction;
        this.agent.x += this.agent.vx;
        this.agent.y += this.agent.vy;

        // 4. Arena boundary bounce
        if (this.agent.x < 0) { this.agent.x = 0; this.agent.vx *= -0.5; }
        if (this.agent.x > this.width) { this.agent.x = this.width; this.agent.vx *= -0.5; }
        if (this.agent.y < 0) { this.agent.y = 0; this.agent.vy *= -0.5; }
        if (this.agent.y > this.height) { this.agent.y = this.height; this.agent.vy *= -0.5; }

        // 5. Trail history (max 40 samples)
        this.agent.history.push({ x: this.agent.x, y: this.agent.y });
        if (this.agent.history.length > 40) {
            this.agent.history.shift();
        }

        // 6. Advance push burst ripples
        for (let i = this.bursts.length - 1; i >= 0; i--) {
            const b = this.bursts[i];
            b.radius += 2;
            b.alpha -= 0.04;
            if (b.alpha <= 0) {
                this.bursts.splice(i, 1);
            }
        }

        return {
            distanceToTarget: dist(this.agent.x, this.agent.y, this.target.x, this.target.y),
            outputs: this.lastOutputs,
            wind
        };
    }
}
