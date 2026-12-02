/**
 * @file mimus-engine.js
 * @description Headless ES module implementing the Mimus v11 (Refit) 16-neuron
 * Lifecycle Neural Network (SCOUT -> LEARNING -> ELDER), stigmergic Hebbian
 * learning with synaptic evaporation, cosine-similarity competition & novelty
 * recruitment, top-24 partial extraction for additive synthesis, and built-in
 * synthetic audio stimulus profiles. Zero DOM / Web Audio dependencies.
 */

export const DEFAULT_CONFIG = Object.freeze({
    neuronCount: 16,
    fftSize: 2048,
    binsUsed: 128,
    agingRate: 0.003,
    noveltyThreshold: 0.70,
    learningRate: 0.25,
    noiseGate: 0.05,
    sampleRate: 44100,
    maxHistory: 200,
    attentionHoldFrames: 10,
    maxSynthesisPartials: 24,
    partialThreshold: 0.1,
    reinforceThreshold: 0.2
});

export const NEURON_STATES = Object.freeze({
    SCOUT: 'SCOUT',
    LEARNING: 'LEARNING',
    ELDER: 'ELDER'
});

/**
 * Built-in synthetic audio stimuli that drive a real Web Audio AnalyserNode
 * (and can also generate deterministic headless spectral profiles for tests).
 * All frequencies sit comfortably inside bins 5..120 (~108 Hz - 2584 Hz at 44.1 kHz / 2048 FFT).
 */
export const SYNTHETIC_STIMULI = Object.freeze([
    Object.freeze({
        id: 'harmonic-chord',
        name: 'Harmonic Chord',
        shortLabel: 'Chord',
        description: 'Sustained C-major harmonic triad with upper overtones (262–1047 Hz) for steady Elder crystallization.',
        type: 'chord',
        color: '#00ffcc',
        partials: Object.freeze([
            { freq: 261.63, amp: 0.95 },
            { freq: 329.63, amp: 0.80 },
            { freq: 392.00, amp: 0.85 },
            { freq: 523.25, amp: 0.65 },
            { freq: 659.25, amp: 0.45 },
            { freq: 783.99, amp: 0.40 },
            { freq: 1046.50, amp: 0.28 }
        ]),
        expectedRms: 0.22
    }),
    Object.freeze({
        id: 'rising-whistle',
        name: 'Rising Whistle',
        shortLabel: 'Whistle',
        description: 'Continuous pitch glide sweeping 440–1760 Hz to trigger novelty recruitment across multiple Scouts.',
        type: 'whistle',
        color: '#38bdf8',
        baseFreq: 440,
        peakFreq: 1760,
        cycleSeconds: 2.8,
        partials: Object.freeze([
            { freq: 660.0, amp: 1.0 },
            { freq: 1320.0, amp: 0.35 }
        ]),
        expectedRms: 0.20
    }),
    Object.freeze({
        id: 'percussive-pulse',
        name: 'Percussive Pulse',
        shortLabel: 'Pulse',
        description: 'Rhythmic 120 BPM transient hits with silences to test Noise Gate hysteresis and Amplitude History.',
        type: 'pulse',
        color: '#ffaa00',
        bpm: 120,
        partials: Object.freeze([
            { freq: 150.0, amp: 0.95 },
            { freq: 300.0, amp: 0.55 },
            { freq: 880.0, amp: 0.72 },
            { freq: 1320.0, amp: 0.58 },
            { freq: 2090.0, amp: 0.42 }
        ]),
        expectedRms: 0.24
    }),
    Object.freeze({
        id: 'dual-formant',
        name: 'Dual Formant',
        shortLabel: 'Formant',
        description: 'Vowel-like dual-formant voice timbre (580 Hz + 1680 Hz peaks) alternating A/E resonances.',
        type: 'formant',
        color: '#c084fc',
        fundamental: 175,
        formants: Object.freeze([
            { f1: 580, f2: 1420, bw1: 90, bw2: 140 },
            { f1: 420, f2: 2050, bw1: 80, bw2: 160 }
        ]),
        partials: Object.freeze([
            { freq: 175.0, amp: 0.50 },
            { freq: 350.0, amp: 0.45 },
            { freq: 525.0, amp: 0.92 },
            { freq: 700.0, amp: 0.60 },
            { freq: 1400.0, amp: 0.78 },
            { freq: 1575.0, amp: 0.85 },
            { freq: 1750.0, amp: 0.52 }
        ]),
        expectedRms: 0.21
    })
]);

/**
 * Deterministic PRNG (Mulberry32) for reproducible headless tests.
 * @param {number} seed
 * @returns {() => number}
 */
export function createSeededRng(seed = 1337) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Generates a normalized [0..1] spectral vector for one of the built-in stimuli.
 * Useful for headless simulation, unit tests, and spectral previews.
 */
export function generateStimulusSpectrum(
    stimulusId,
    {
        binsUsed = DEFAULT_CONFIG.binsUsed,
        sampleRate = DEFAULT_CONFIG.sampleRate,
        fftSize = DEFAULT_CONFIG.fftSize,
        timeSec = 0
    } = {}
) {
    const spec = new Float32Array(binsUsed);
    const stim = SYNTHETIC_STIMULI.find(s => s.id === stimulusId);
    if (!stim) {
        throw new Error(`Unknown stimulus id: ${stimulusId}`);
    }

    const binHz = sampleRate / fftSize;

    const addPeak = (freq, amp, spreadBins = 1.4) => {
        const centerBin = freq / binHz;
        const radius = Math.ceil(spreadBins * 3);
        const start = Math.max(0, Math.floor(centerBin - radius));
        const end = Math.min(binsUsed - 1, Math.ceil(centerBin + radius));
        for (let b = start; b <= end; b++) {
            const d = (b - centerBin) / spreadBins;
            const contrib = amp * Math.exp(-0.5 * d * d);
            if (contrib > spec[b]) spec[b] = Math.min(1, contrib);
        }
    };

    if (stim.type === 'whistle') {
        const phase = (timeSec % stim.cycleSeconds) / stim.cycleSeconds;
        const tri = phase < 0.5 ? phase * 2 : (1 - phase) * 2;
        const freq = stim.baseFreq + (stim.peakFreq - stim.baseFreq) * tri;
        addPeak(freq, 0.96, 1.3);
        addPeak(freq * 1.5, 0.32, 1.3);
    } else if (stim.type === 'pulse') {
        const beatSec = 60 / stim.bpm;
        const beatPos = (timeSec % beatSec) / beatSec;
        const env = beatPos < 0.35 ? Math.exp(-beatPos * 6) : 0;
        if (env > 0.05) {
            for (const p of stim.partials) {
                addPeak(p.freq, p.amp * env, 1.8);
            }
        }
    } else if (stim.type === 'formant') {
        const vowelIdx = Math.floor(timeSec / 1.8) % stim.formants.length;
        const fm = stim.formants[vowelIdx];
        for (let h = 1; h <= 14; h++) {
            const f = stim.fundamental * h;
            if (f > (binsUsed - 1) * binHz) break;
            const g1 = Math.exp(-0.5 * Math.pow((f - fm.f1) / fm.bw1, 2));
            const g2 = Math.exp(-0.5 * Math.pow((f - fm.f2) / fm.bw2, 2));
            const amp = Math.min(1, 0.15 + 0.85 * Math.max(g1, g2 * 0.9));
            addPeak(f, amp, 1.2);
        }
    } else {
        for (const p of stim.partials) {
            addPeak(p.freq, p.amp, 1.3);
        }
    }

    return spec;
}

/**
 * Single Mimus Lifecycle Neuron implementing SCOUT -> LEARNING -> ELDER
 * maturation, cosine-similarity matching, stigmergic Hebbian reinforcement
 * with synaptic evaporation, and top-24 partial extraction.
 */
export class LifecycleNeuron {
    constructor(id, x, y, inputLen, rng = Math.random) {
        this.id = id;
        this.x = x;
        this.y = y;
        this.inputLen = inputLen;
        this.weights = new Float32Array(inputLen);
        this.age = 0;
        this.plasticity = 1.0;
        this.state = NEURON_STATES.SCOUT;
        this.potential = 0;
        this.isFiring = false;
        this.radius = 12;
        this.reset(rng);
    }

    reset(rng = Math.random) {
        for (let i = 0; i < this.inputLen; i++) {
            this.weights[i] = rng() * 0.1;
        }
        this.age = 0;
        this.plasticity = 1.0;
        this.state = NEURON_STATES.SCOUT;
        this.potential = 0;
        this.isFiring = false;
    }

    /**
     * Computes cosine similarity between normalized spectral input and neuron weights.
     * @param {ArrayLike<number>} input
     * @returns {number}
     */
    process(input) {
        let dot = 0;
        let wSum = 0;
        let inSum = 0;
        const len = Math.min(this.inputLen, input.length);
        for (let i = 0; i < len; i++) {
            const x = input[i];
            const w = this.weights[i];
            dot += x * w;
            wSum += w * w;
            inSum += x * x;
        }
        const inputMag = Math.sqrt(inSum);
        const weightMag = Math.sqrt(wSum);
        if (inputMag > 0 && weightMag > 0) {
            this.potential = dot / (inputMag * weightMag);
        } else {
            this.potential = 0;
        }
        return this.potential;
    }

    /**
     * Hebbian reinforcement + inactive synaptic pruning + critical-period aging.
     * @param {ArrayLike<number>} input
     * @param {object} cfg
     */
    learn(input, cfg = DEFAULT_CONFIG) {
        const lr = cfg.learningRate ?? DEFAULT_CONFIG.learningRate;
        const agingRate = cfg.agingRate ?? DEFAULT_CONFIG.agingRate;
        const reinforceThreshold = cfg.reinforceThreshold ?? DEFAULT_CONFIG.reinforceThreshold;
        const len = Math.min(this.inputLen, input.length);

        for (let i = 0; i < len; i++) {
            if (input[i] > reinforceThreshold) {
                this.weights[i] += lr * this.plasticity * input[i];
            } else {
                this.weights[i] *= (1.0 - (lr * 0.5 * this.plasticity));
            }
            if (this.weights[i] < 0) this.weights[i] = 0;
            else if (this.weights[i] > 1) this.weights[i] = 1;
        }

        this.age++;
        this.plasticity = Math.max(0, 1.0 - (this.age * agingRate));

        if (this.plasticity < 0.2) {
            this.state = NEURON_STATES.ELDER;
        } else if (this.plasticity < 0.9) {
            this.state = NEURON_STATES.LEARNING;
        } else {
            this.state = NEURON_STATES.SCOUT;
        }
    }

    /**
     * Extracts the top-N strongest frequency partials for additive inverse synthesis.
     * Matches neuro 7.htm: threshold > 0.1, sorted by amplitude, top 24 partials.
     */
    extractPartials(cfg = DEFAULT_CONFIG) {
        const threshold = cfg.partialThreshold ?? DEFAULT_CONFIG.partialThreshold;
        const maxPartials = cfg.maxSynthesisPartials ?? DEFAULT_CONFIG.maxSynthesisPartials;
        const sampleRate = cfg.sampleRate ?? DEFAULT_CONFIG.sampleRate;
        const fftSize = cfg.fftSize ?? DEFAULT_CONFIG.fftSize;
        const binHz = sampleRate / fftSize;

        const partials = [];
        for (let i = 0; i < this.weights.length; i++) {
            const amp = this.weights[i];
            if (amp > threshold) {
                partials.push({
                    freqIdx: i,
                    freq: i * binHz,
                    amp
                });
            }
        }
        partials.sort((a, b) => b.amp - a.amp);
        if (partials.length > maxPartials) {
            partials.length = maxPartials;
        }
        return partials;
    }

    /**
     * Peak synaptic weight (useful for silence/noise pruning diagnostics).
     */
    getPeakWeight() {
        let peak = 0;
        for (let i = 0; i < this.weights.length; i++) {
            if (this.weights[i] > peak) peak = this.weights[i];
        }
        return peak;
    }
}

/**
 * Complete 16-neuron Mimus Lifecycle Network controller.
 */
export class MimusNetwork {
    constructor(config = {}, { rng = Math.random, width = 640, height = 480 } = {}) {
        this.config = { ...DEFAULT_CONFIG, ...config };
        this.rng = rng;
        this.neurons = [];
        this.attentionHold = 0;
        this.rmsHistory = [];
        this.lastRms = 0;
        this.isGateOpen = false;
        this.isAttending = false;
        this.lastWinnerId = null;
        this.frameCount = 0;
        this.totalLearningSteps = 0;
        this.viewportWidth = width;
        this.viewportHeight = height;

        this.reset(width, height);
    }

    /**
     * Spawns fresh SCOUT neurons arranged radially around the viewport center.
     */
    reset(width = this.viewportWidth, height = this.viewportHeight) {
        this.viewportWidth = width;
        this.viewportHeight = height;
        this.neurons = [];
        this.attentionHold = 0;
        this.rmsHistory = [];
        this.lastRms = 0;
        this.isGateOpen = false;
        this.isAttending = false;
        this.lastWinnerId = null;
        this.totalLearningSteps = 0;

        for (let i = 0; i < this.config.neuronCount; i++) {
            this.neurons.push(new LifecycleNeuron(i, 0, 0, this.config.binsUsed, this.rng));
        }
        this.layoutNeurons(width, height);
    }

    /**
     * Repositions existing neurons when the viewport resizes WITHOUT losing learned weights.
     */
    layoutNeurons(width, height, ringRadius = null) {
        this.viewportWidth = width;
        this.viewportHeight = height;
        const cx = width / 2;
        const cy = height / 2;
        const r = ringRadius ?? Math.max(55, Math.min(115, Math.min(width, height) * 0.22));

        for (let i = 0; i < this.neurons.length; i++) {
            const angle = (i / this.neurons.length) * Math.PI * 2;
            this.neurons[i].x = cx + Math.cos(angle) * r;
            this.neurons[i].y = cy + Math.sin(angle) * r;
        }
        return { cx, cy, neuronRadius: r, spectrumRingRadius: r + 24 };
    }

    /**
     * Updates tunable parameters safely.
     */
    setConfig(partial) {
        if (partial.noiseGate !== undefined) {
            this.config.noiseGate = Math.max(0, Math.min(0.3, Number(partial.noiseGate)));
        }
        if (partial.agingRate !== undefined) {
            this.config.agingRate = Math.max(0.0005, Math.min(0.1, Number(partial.agingRate)));
        }
        if (partial.noveltyThreshold !== undefined) {
            this.config.noveltyThreshold = Math.max(0.3, Math.min(0.99, Number(partial.noveltyThreshold)));
        }
        if (partial.learningRate !== undefined) {
            this.config.learningRate = Math.max(0.01, Math.min(1.0, Number(partial.learningRate)));
        }
        if (partial.sampleRate !== undefined && Number(partial.sampleRate) > 0) {
            this.config.sampleRate = Number(partial.sampleRate);
        }
    }

    /**
     * Computes RMS from unsigned 8-bit Web Audio time-domain bytes (0..255, centered at 128).
     */
    static computeRmsFromTimeDomain(byteWave) {
        if (!byteWave || byteWave.length === 0) return 0;
        let sum = 0;
        for (let i = 0; i < byteWave.length; i++) {
            const val = (byteWave[i] - 128) / 128;
            sum += val * val;
        }
        return Math.sqrt(sum / byteWave.length);
    }

    /**
     * Normalizes unsigned 8-bit frequency bins (0..255) to Float32Array [0..1] of length binsUsed.
     */
    normalizeSpectrum(byteSpec) {
        const bins = this.config.binsUsed;
        const out = new Float32Array(bins);
        if (!byteSpec) return out;
        const len = Math.min(bins, byteSpec.length);
        for (let i = 0; i < len; i++) {
            out[i] = byteSpec[i] / 255;
        }
        return out;
    }

    /**
     * Advances the Mimus network by one analysis frame.
     * @param {ArrayLike<number>} inputSpectrum Normalized [0..1] spectral vector
     * @param {number} rms Current frame RMS amplitude
     */
    step(inputSpectrum, rms) {
        this.frameCount++;
        this.lastRms = rms;
        this.rmsHistory.push(rms);
        if (this.rmsHistory.length > this.config.maxHistory) {
            this.rmsHistory.shift();
        }

        this.isGateOpen = rms > this.config.noiseGate;
        if (this.isGateOpen) {
            this.attentionHold = this.config.attentionHoldFrames;
        }
        this.isAttending = this.attentionHold > 0;
        if (this.attentionHold > 0) {
            this.attentionHold--;
        }

        let winner = null;
        let maxPot = 0;
        let learned = false;
        let event = null;

        if (this.isAttending) {
            for (const n of this.neurons) {
                n.isFiring = false;
                const pot = n.process(inputSpectrum);
                if (pot > maxPot) {
                    maxPot = pot;
                    winner = n;
                }
            }

            if (winner) {
                // Case A: Specialized Elder recognizes this pattern with high confidence
                if (winner.state === NEURON_STATES.ELDER && maxPot > this.config.noveltyThreshold) {
                    winner.isFiring = true;
                    if (this.rng() < 0.1) {
                        winner.learn(inputSpectrum, this.config);
                        learned = true;
                        this.totalLearningSteps++;
                    }
                    event = { type: 'elder-match', neuronId: winner.id, potential: maxPot };
                } else {
                    // Case B: Novelty detected or non-Elder match -> recruit best non-Elder learner
                    let bestLearner = null;
                    let bestLearnerPot = -1;
                    for (const n of this.neurons) {
                        if (n.state !== NEURON_STATES.ELDER && n.potential > bestLearnerPot) {
                            bestLearner = n;
                            bestLearnerPot = n.potential;
                        }
                    }

                    if (bestLearner) {
                        const prevState = bestLearner.state;
                        winner = bestLearner;
                        winner.isFiring = true;
                        winner.learn(inputSpectrum, this.config);
                        learned = true;
                        this.totalLearningSteps++;
                        event = {
                            type: prevState !== winner.state ? 'state-transition' : 'learning',
                            neuronId: winner.id,
                            prevState,
                            state: winner.state,
                            potential: maxPot
                        };
                    } else {
                        // All neurons have crystallized to ELDER; fire closest recognizer
                        winner.isFiring = true;
                        event = { type: 'elder-fallback', neuronId: winner.id, potential: maxPot };
                    }
                }
            }
        } else {
            for (const n of this.neurons) {
                n.isFiring = false;
            }
        }

        this.lastWinnerId = winner ? winner.id : null;

        return {
            rms,
            isGateOpen: this.isGateOpen,
            isAttending: this.isAttending,
            winnerId: this.lastWinnerId,
            winnerState: winner ? winner.state : null,
            maxPot,
            learned,
            event
        };
    }

    /**
     * Prunes low-energy/silent synapses across matured neurons, resets neurons
     * that captured only weak silence/noise back to SCOUT, and optionally raises
     * the Noise Gate above measured ambient room RMS.
     */
    killSilence({
        ambientRms = 0,
        synapseFloor = 0.15,
        minActivePartials = 2,
        minPeakWeight = 0.22
    } = {}) {
        let prunedSynapses = 0;
        let resetNeurons = 0;

        for (const n of this.neurons) {
            if (n.state === NEURON_STATES.SCOUT) continue;

            let activeCount = 0;
            let peak = 0;
            for (let i = 0; i < n.weights.length; i++) {
                if (n.weights[i] > 0 && n.weights[i] < synapseFloor) {
                    n.weights[i] = 0;
                    prunedSynapses++;
                } else if (n.weights[i] >= synapseFloor) {
                    activeCount++;
                    if (n.weights[i] > peak) peak = n.weights[i];
                }
            }

            if (activeCount < minActivePartials || peak < minPeakWeight) {
                n.reset(this.rng);
                resetNeurons++;
            }
        }

        if (ambientRms > 0) {
            const calibrated = Number((ambientRms + 0.015).toFixed(3));
            this.config.noiseGate = Math.min(0.3, Math.max(this.config.noiseGate, calibrated));
        }

        return {
            prunedSynapses,
            resetNeurons,
            newNoiseGate: this.config.noiseGate
        };
    }

    /**
     * Finds the closest neuron within hitRadius pixels of (x, y).
     */
    findNeuronAt(x, y, hitRadius = 20) {
        const r2 = hitRadius * hitRadius;
        let closest = null;
        let closestDist = r2;
        for (const n of this.neurons) {
            const dx = x - n.x;
            const dy = y - n.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < closestDist) {
                closestDist = d2;
                closest = n;
            }
        }
        return closest;
    }

    /**
     * Extracts top-24 additive synthesis partials for the specified neuron.
     */
    getNeuronPartials(neuronId) {
        const n = this.neurons.find(item => item.id === neuronId);
        if (!n) return [];
        return n.extractPartials(this.config);
    }

    /**
     * Returns a serializable summary snapshot for HUD rendering and testing.
     */
    getStats() {
        const counts = { SCOUT: 0, LEARNING: 0, ELDER: 0 };
        for (const n of this.neurons) {
            counts[n.state] = (counts[n.state] || 0) + 1;
        }
        return {
            counts,
            totalLearningSteps: this.totalLearningSteps,
            frameCount: this.frameCount,
            lastRms: this.lastRms,
            isGateOpen: this.isGateOpen,
            isAttending: this.isAttending,
            lastWinnerId: this.lastWinnerId,
            rmsHistoryLength: this.rmsHistory.length,
            config: { ...this.config }
        };
    }
}
