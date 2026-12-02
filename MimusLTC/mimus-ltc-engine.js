/**
 * @file MimusLTC/mimus-ltc-engine.js
 * @description Pure headless Liquid Time-Constant (LTC) Neural Network with
 * online FORCE (Recursive Least Squares) readout learning, unified 7-channel
 * acoustic-motor encoding (Whistle, Music & 3-Formant Speech), live acoustic
 * feature extraction, and Long-Term Memory Songbook persistence.
 * Zero DOM dependencies — safe for Node.js unit tests and browser ES modules.
 */

export const CONTROL_RATE_HZ = 50; // 20 ms per control frame
export const CHANNELS = Object.freeze(['pitch', 'amp', 'f1', 'f2', 'f3', 'voicing', 'timbre']);
export const NUM_OUTPUTS = CHANNELS.length; // 7
export const NUM_PHASE_INPUTS = 10; // 5 sin/cos harmonics (HVC clock: 1x,2x,3x,5x,8x)

export const PITCH_MIN_HZ = 80;
export const PITCH_OCTAVES = 5; // 80 Hz -> 2560 Hz
export const F1_RANGE = Object.freeze([250, 950]);
export const F2_RANGE = Object.freeze([700, 2500]);
export const F3_RANGE = Object.freeze([1800, 3500]);

export const VOCAL_HEADS = Object.freeze([
    { id: 'whistle', label: 'Whistle / Syrinx', desc: '2-operator FM + breathy bird syrinx' },
    { id: 'music',   label: 'Music Synth',      desc: 'Warm detuned lead + FM harmonic sparkle' },
    { id: 'speech',  label: 'Formant Speech',   desc: '3-formant parallel Klatt talking-bird tract' }
]);

export function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

export function lerp(a, b, t) {
    return a + (b - a) * t;
}

/** Deterministic Mulberry32 PRNG */
export function createSeededRng(seed = 1337) {
    let a = seed >>> 0;
    return function rng() {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// --- Physical <-> Normalized Conversions ---

export function hzToNormPitch(hz) {
    const safe = clamp(hz || PITCH_MIN_HZ, PITCH_MIN_HZ, PITCH_MIN_HZ * (2 ** PITCH_OCTAVES));
    return clamp(Math.log2(safe / PITCH_MIN_HZ) / PITCH_OCTAVES, 0, 1);
}

export function normPitchToHz(norm) {
    return PITCH_MIN_HZ * (2 ** (clamp(norm, 0, 1) * PITCH_OCTAVES));
}

export function hzToNormRange(hz, range) {
    return clamp((hz - range[0]) / (range[1] - range[0]), 0, 1);
}

export function normRangeToHz(norm, range) {
    return range[0] + clamp(norm, 0, 1) * (range[1] - range[0]);
}

export function decodeMotorFrame(vec) {
    return {
        pitchHz: normPitchToHz(vec[0] ?? 0.5),
        amp: clamp(vec[1] ?? 0, 0, 1),
        f1Hz: normRangeToHz(vec[2] ?? 0.4, F1_RANGE),
        f2Hz: normRangeToHz(vec[3] ?? 0.45, F2_RANGE),
        f3Hz: normRangeToHz(vec[4] ?? 0.45, F3_RANGE),
        voicing: clamp(vec[5] ?? 1, 0, 1),
        timbre: clamp(vec[6] ?? 0.35, 0, 1)
    };
}

export function encodeMotorFrame({ pitchHz = 440, amp = 0, f1Hz = 500, f2Hz = 1500, f3Hz = 2550, voicing = 1, timbre = 0.35 }) {
    return new Float32Array([
        hzToNormPitch(pitchHz),
        clamp(amp, 0, 1),
        hzToNormRange(f1Hz, F1_RANGE),
        hzToNormRange(f2Hz, F2_RANGE),
        hzToNormRange(f3Hz, F3_RANGE),
        clamp(voicing, 0, 1),
        clamp(timbre, 0, 1)
    ]);
}

// --- Built-In Tutor Presets (9 Presets across Whistle, Music & Formant Speech) ---

function sampleKeyframes(durationSec, keyframes) {
    const steps = Math.max(20, Math.round(durationSec * CONTROL_RATE_HZ));
    const frames = [];
    for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        let k0 = keyframes[0];
        let k1 = keyframes[keyframes.length - 1];
        for (let k = 0; k < keyframes.length - 1; k++) {
            if (t >= keyframes[k].t && t <= keyframes[k + 1].t) {
                k0 = keyframes[k];
                k1 = keyframes[k + 1];
                break;
            }
        }
        const span = Math.max(1e-5, k1.t - k0.t);
        const u = clamp((t - k0.t) / span, 0, 1);
        // Smoothstep interpolation for natural continuous vocal/musical trajectories
        const s = u * u * (3 - 2 * u);
        const pitchHz = lerp(k0.pitchHz, k1.pitchHz, s) + (k0.vibHz ? Math.sin(i * 0.65) * k0.vibHz : 0);
        frames.push(encodeMotorFrame({
            pitchHz,
            amp: lerp(k0.amp, k1.amp, s),
            f1Hz: lerp(k0.f1Hz ?? 520, k1.f1Hz ?? 520, s),
            f2Hz: lerp(k0.f2Hz ?? 1500, k1.f2Hz ?? 1500, s),
            f3Hz: lerp(k0.f3Hz ?? 2600, k1.f3Hz ?? 2600, s),
            voicing: lerp(k0.voicing ?? 1, k1.voicing ?? 1, s),
            timbre: lerp(k0.timbre ?? 0.35, k1.timbre ?? 0.35, s)
        }));
    }
    return frames;
}

export const TUTOR_PRESETS = Object.freeze([
    // --- WHISTLE HEAD ---
    {
        id: 'cat-call',
        head: 'whistle',
        name: 'Cat-Call Whistle',
        desc: 'Two-syllable rising-then-swooping classic whistle with crisp gap.',
        durationSec: 1.5,
        buildFrames: () => sampleKeyframes(1.5, [
            { t: 0.00, pitchHz: 860,  amp: 0.00, voicing: 0.9, timbre: 0.25 },
            { t: 0.08, pitchHz: 940,  amp: 0.88, voicing: 0.95, timbre: 0.30 },
            { t: 0.30, pitchHz: 1580, amp: 0.92, voicing: 0.95, timbre: 0.40 },
            { t: 0.38, pitchHz: 1620, amp: 0.00, voicing: 0.85, timbre: 0.20 },
            { t: 0.48, pitchHz: 1020, amp: 0.00, voicing: 0.9, timbre: 0.25 },
            { t: 0.56, pitchHz: 1220, amp: 0.90, voicing: 0.95, timbre: 0.38 },
            { t: 0.78, pitchHz: 1860, amp: 0.95, voicing: 0.95, timbre: 0.45 },
            { t: 0.93, pitchHz: 920,  amp: 0.72, voicing: 0.92, timbre: 0.28 },
            { t: 1.00, pitchHz: 860,  amp: 0.00, voicing: 0.85, timbre: 0.20 }
        ])
    },
    {
        id: 'robin-song',
        head: 'whistle',
        name: 'Two-Tone Robin Call',
        desc: 'Clear rhythmic woodland bird cadence with alternating pitch chirps.',
        durationSec: 1.6,
        buildFrames: () => sampleKeyframes(1.6, [
            { t: 0.00, pitchHz: 1180, amp: 0.00, timbre: 0.30 },
            { t: 0.06, pitchHz: 1320, amp: 0.88, timbre: 0.38 },
            { t: 0.22, pitchHz: 1680, amp: 0.85, timbre: 0.42 },
            { t: 0.28, pitchHz: 1640, amp: 0.00, timbre: 0.20 },
            { t: 0.36, pitchHz: 1120, amp: 0.86, timbre: 0.35 },
            { t: 0.52, pitchHz: 1460, amp: 0.84, timbre: 0.40 },
            { t: 0.58, pitchHz: 1440, amp: 0.00, timbre: 0.20 },
            { t: 0.68, pitchHz: 1760, amp: 0.92, timbre: 0.48 },
            { t: 0.88, pitchHz: 1260, amp: 0.75, timbre: 0.32 },
            { t: 1.00, pitchHz: 1200, amp: 0.00, timbre: 0.20 }
        ])
    },
    {
        id: 'mockingbird-trill',
        head: 'whistle',
        name: 'Mockingbird Trill',
        desc: 'Rapid avian vibrato followed by an ascending crystal chirp.',
        durationSec: 1.6,
        buildFrames: () => sampleKeyframes(1.6, [
            { t: 0.00, pitchHz: 1350, amp: 0.00, vibHz: 75, timbre: 0.40 },
            { t: 0.10, pitchHz: 1480, amp: 0.86, vibHz: 95, timbre: 0.50 },
            { t: 0.42, pitchHz: 1640, amp: 0.90, vibHz: 110, timbre: 0.55 },
            { t: 0.50, pitchHz: 1520, amp: 0.05, vibHz: 0, timbre: 0.25 },
            { t: 0.58, pitchHz: 1080, amp: 0.88, vibHz: 35, timbre: 0.42 },
            { t: 0.86, pitchHz: 2120, amp: 0.95, vibHz: 60, timbre: 0.62 },
            { t: 1.00, pitchHz: 1900, amp: 0.00, vibHz: 0, timbre: 0.25 }
        ])
    },

    // --- MUSIC HEAD ---
    {
        id: 'synth-arp',
        head: 'music',
        name: 'Neon Synth Arpeggio',
        desc: 'Stepped major-7th arpeggio groove with filter brightness swells.',
        durationSec: 1.8,
        buildFrames: () => {
            const notes = [261.6, 329.6, 392.0, 493.9, 523.3, 493.9, 392.0, 329.6];
            const steps = Math.round(1.8 * CONTROL_RATE_HZ);
            const frames = [];
            for (let i = 0; i < steps; i++) {
                const pos = (i / steps) * notes.length;
                const idx = Math.min(notes.length - 1, Math.floor(pos));
                const frac = pos - idx;
                const amp = frac < 0.08 ? frac / 0.08 : (frac > 0.82 ? Math.max(0.08, (1 - frac) / 0.18) : 0.88);
                frames.push(encodeMotorFrame({
                    pitchHz: notes[idx],
                    amp,
                    voicing: 1.0,
                    timbre: 0.35 + 0.50 * (idx / (notes.length - 1))
                }));
            }
            return frames;
        }
    },
    {
        id: 'blues-riff',
        head: 'music',
        name: 'Pentatonic Blues Riff',
        desc: 'Expressive pitch bends and syncopated call-and-response phrasing.',
        durationSec: 1.8,
        buildFrames: () => sampleKeyframes(1.8, [
            { t: 0.00, pitchHz: 220.0, amp: 0.00, timbre: 0.45 },
            { t: 0.06, pitchHz: 220.0, amp: 0.90, timbre: 0.65 },
            { t: 0.18, pitchHz: 261.6, amp: 0.86, timbre: 0.72 },
            { t: 0.30, pitchHz: 293.7, amp: 0.88, timbre: 0.78 },
            { t: 0.42, pitchHz: 311.1, amp: 0.92, timbre: 0.85 }, // blue note bend!
            { t: 0.50, pitchHz: 293.7, amp: 0.12, timbre: 0.40 },
            { t: 0.58, pitchHz: 329.6, amp: 0.92, timbre: 0.82 },
            { t: 0.74, pitchHz: 392.0, amp: 0.88, timbre: 0.76 },
            { t: 0.88, pitchHz: 440.0, amp: 0.82, vibHz: 8, timbre: 0.68 },
            { t: 1.00, pitchHz: 440.0, amp: 0.00, timbre: 0.30 }
        ])
    },
    {
        id: 'ambient-drift',
        head: 'music',
        name: 'Ambient Chord Drift',
        desc: 'Slow liquid swells sweeping smoothly across fifths and bright filters.',
        durationSec: 2.0,
        buildFrames: () => sampleKeyframes(2.0, [
            { t: 0.00, pitchHz: 196.0, amp: 0.00, timbre: 0.20 },
            { t: 0.20, pitchHz: 220.0, amp: 0.72, timbre: 0.45 },
            { t: 0.45, pitchHz: 293.7, amp: 0.88, timbre: 0.82 },
            { t: 0.72, pitchHz: 329.6, amp: 0.82, timbre: 0.68 },
            { t: 0.90, pitchHz: 246.9, amp: 0.52, timbre: 0.35 },
            { t: 1.00, pitchHz: 220.0, amp: 0.00, timbre: 0.18 }
        ])
    },

    // --- FORMANT SPEECH ("TALKING MYNA") HEAD ---
    {
        id: 'speech-hello',
        head: 'speech',
        name: '"Hello!" (Formant)',
        desc: 'h-breath -> /ɛ/ -> /l/ transition -> /oʊ/ rising-falling greeting.',
        durationSec: 1.35,
        buildFrames: () => sampleKeyframes(1.35, [
            { t: 0.00, pitchHz: 210, amp: 0.00, f1Hz: 550, f2Hz: 1750, f3Hz: 2600, voicing: 0.05, timbre: 0.55 },
            // "h" unvoiced aspiration
            { t: 0.08, pitchHz: 215, amp: 0.58, f1Hz: 560, f2Hz: 1800, f3Hz: 2620, voicing: 0.10, timbre: 0.65 },
            // "eh" (/ɛ/: F1~550, F2~1850, F3~2550)
            { t: 0.22, pitchHz: 230, amp: 0.86, f1Hz: 560, f2Hz: 1860, f3Hz: 2560, voicing: 0.96, timbre: 0.52 },
            // "l" liquid dip (F1~350, F2~1100, F3~2850)
            { t: 0.42, pitchHz: 245, amp: 0.62, f1Hz: 360, f2Hz: 1080, f3Hz: 2850, voicing: 0.92, timbre: 0.38 },
            // "oh" (/oʊ/: F1~450->360, F2~950->780, F3~2400)
            { t: 0.62, pitchHz: 285, amp: 0.94, f1Hz: 460, f2Hz: 960,  f3Hz: 2450, voicing: 0.98, timbre: 0.46 },
            { t: 0.88, pitchHz: 205, amp: 0.78, f1Hz: 340, f2Hz: 760,  f3Hz: 2350, voicing: 0.94, timbre: 0.32 },
            { t: 1.00, pitchHz: 190, amp: 0.00, f1Hz: 340, f2Hz: 760,  f3Hz: 2350, voicing: 0.50, timbre: 0.20 }
        ])
    },
    {
        id: 'speech-pretty-bird',
        head: 'speech',
        name: '"Pretty Bird" (Myna)',
        desc: 'Classic talking-myna 2-word cadence with /ɪ-i/ and rhotic /ɝ/ dip.',
        durationSec: 1.75,
        buildFrames: () => sampleKeyframes(1.75, [
            { t: 0.00, pitchHz: 270, amp: 0.00, f1Hz: 400, f2Hz: 1400, f3Hz: 2100, voicing: 0.05, timbre: 0.65 },
            // "pr-" burst + rhotic F3 dip
            { t: 0.06, pitchHz: 295, amp: 0.68, f1Hz: 420, f2Hz: 1550, f3Hz: 1900, voicing: 0.35, timbre: 0.70 },
            // "-ih-" (/ɪ/)
            { t: 0.18, pitchHz: 340, amp: 0.88, f1Hz: 420, f2Hz: 1980, f3Hz: 2600, voicing: 0.96, timbre: 0.55 },
            // "-t-" brief unvoiced closure
            { t: 0.27, pitchHz: 330, amp: 0.20, f1Hz: 340, f2Hz: 1850, f3Hz: 2800, voicing: 0.08, timbre: 0.78 },
            // "-ee" (/i/: F1~290, F2~2280, F3~3050)
            { t: 0.40, pitchHz: 385, amp: 0.92, f1Hz: 295, f2Hz: 2280, f3Hz: 3050, voicing: 0.98, timbre: 0.60 },
            // gap between words
            { t: 0.52, pitchHz: 300, amp: 0.00, f1Hz: 420, f2Hz: 1500, f3Hz: 2400, voicing: 0.20, timbre: 0.30 },
            // "b-err-d" (/ɝ/: strong F3 rhotic dip ~1850 Hz!)
            { t: 0.62, pitchHz: 255, amp: 0.86, f1Hz: 490, f2Hz: 1320, f3Hz: 1860, voicing: 0.96, timbre: 0.50 },
            { t: 0.84, pitchHz: 225, amp: 0.82, f1Hz: 470, f2Hz: 1280, f3Hz: 1840, voicing: 0.95, timbre: 0.42 },
            { t: 0.93, pitchHz: 215, amp: 0.35, f1Hz: 350, f2Hz: 1650, f3Hz: 2450, voicing: 0.25, timbre: 0.62 },
            { t: 1.00, pitchHz: 205, amp: 0.00, f1Hz: 350, f2Hz: 1650, f3Hz: 2450, voicing: 0.10, timbre: 0.20 }
        ])
    },
    {
        id: 'speech-yes-no',
        head: 'speech',
        name: '"Yes ... No" Glide',
        desc: 'Front-to-back formant trajectory with crisp /s/ fricative hiss.',
        durationSec: 1.65,
        buildFrames: () => sampleKeyframes(1.65, [
            { t: 0.00, pitchHz: 225, amp: 0.00, f1Hz: 300, f2Hz: 2250, f3Hz: 2950, voicing: 0.90, timbre: 0.50 },
            // "y-eh"
            { t: 0.09, pitchHz: 250, amp: 0.86, f1Hz: 310, f2Hz: 2260, f3Hz: 2950, voicing: 0.96, timbre: 0.55 },
            { t: 0.23, pitchHz: 270, amp: 0.92, f1Hz: 560, f2Hz: 1820, f3Hz: 2560, voicing: 0.96, timbre: 0.52 },
            // "-sss" unvoiced fricative
            { t: 0.36, pitchHz: 250, amp: 0.56, f1Hz: 400, f2Hz: 1900, f3Hz: 3350, voicing: 0.02, timbre: 0.92 },
            // pause
            { t: 0.48, pitchHz: 230, amp: 0.00, f1Hz: 400, f2Hz: 1400, f3Hz: 2500, voicing: 0.20, timbre: 0.25 },
            // "n-oh"
            { t: 0.58, pitchHz: 235, amp: 0.68, f1Hz: 320, f2Hz: 1480, f3Hz: 2520, voicing: 0.94, timbre: 0.36 },
            { t: 0.72, pitchHz: 255, amp: 0.94, f1Hz: 460, f2Hz: 940,  f3Hz: 2420, voicing: 0.98, timbre: 0.45 },
            { t: 0.92, pitchHz: 185, amp: 0.75, f1Hz: 330, f2Hz: 760,  f3Hz: 2350, voicing: 0.95, timbre: 0.30 },
            { t: 1.00, pitchHz: 180, amp: 0.00, f1Hz: 330, f2Hz: 760,  f3Hz: 2350, voicing: 0.50, timbre: 0.20 }
        ])
    }
]);

export function getPresetById(id) {
    return TUTOR_PRESETS.find(p => p.id === id) || TUTOR_PRESETS[0];
}

// --- Auditory Ear: Pure Headless Acoustic Feature Extraction ---

/**
 * Extracts a 7-channel acoustic-motor vector from live FFT + time-domain buffers.
 * @param {Float32Array} timeDomain - [-1..1] audio samples
 * @param {Uint8Array} freqData - [0..255] FFT magnitude bins
 * @param {number} sampleRate
 * @param {number} [noiseGate=0.025]
 */
export function extractAcousticFrame(timeDomain, freqData, sampleRate = 44100, noiseGate = 0.025) {
    const N = timeDomain.length;
    let sumSq = 0;
    let zeroCrossings = 0;
    for (let i = 0; i < N; i++) {
        const s = timeDomain[i];
        sumSq += s * s;
        if (i > 0 && ((s >= 0) !== (timeDomain[i - 1] >= 0))) zeroCrossings++;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, N));
    const amp = rms < noiseGate ? 0 : clamp((rms - noiseGate) / (0.28 - noiseGate), 0, 1);

    // McLeod NSDF autocorrelation pitch estimation (bounded lag for 80..2560 Hz)
    // Picking the FIRST strong peak above 85% of global max eliminates octave/subharmonic errors.
    const minLag = Math.max(4, Math.floor(sampleRate / 2560));
    const maxLag = Math.min(Math.floor(N / 2) - 1, Math.ceil(sampleRate / PITCH_MIN_HZ));
    let bestLag = -1;
    let bestCorr = 0;
    const win = Math.min(1024, Math.floor(N / 2));

    if (amp > 0.02 && maxLag > minLag + 2) {
        const nsdf = new Float32Array(maxLag + 1);
        nsdf[0] = 1;
        let eA = 0;
        for (let i = 0; i < win; i++) eA += timeDomain[i] * timeDomain[i];

        // Compute NSDF(lag) = 2 * sum(x[i]*x[i+lag]) / (sum(x[i]^2) + sum(x[i+lag]^2))
        for (let lag = 1; lag <= maxLag; lag++) {
            let dot = 0;
            let eB = 0;
            for (let i = 0; i < win; i++) {
                const a = timeDomain[i];
                const b = timeDomain[i + lag];
                dot += a * b;
                eB += b * b;
            }
            const denom = eA + eB;
            nsdf[lag] = denom > 1e-8 ? (2 * dot) / denom : 0;
        }

        // Advance past the initial zero-lag lobe (first zero-crossing or deep valley)
        let searchStart = minLag;
        let seenDip = false;
        for (let lag = 1; lag <= maxLag; lag++) {
            if (nsdf[lag] <= 0.1) {
                searchStart = Math.max(minLag, lag);
                seenDip = true;
                break;
            }
        }
        if (!seenDip) searchStart = minLag;

        let globalMax = 0;
        for (let lag = searchStart; lag <= maxLag; lag++) {
            if (nsdf[lag] > globalMax) globalMax = nsdf[lag];
        }

        if (globalMax > 0.25) {
            const threshold = globalMax * 0.85;
            // Find the earliest clear local maximum reaching the threshold
            for (let lag = Math.max(minLag, searchStart); lag < maxLag; lag++) {
                const v = nsdf[lag];
                if (v >= threshold && v >= nsdf[lag - 1] && v >= nsdf[lag + 1]) {
                    // Parabolic interpolation for sub-sample pitch accuracy
                    const prev = nsdf[lag - 1];
                    const next = nsdf[lag + 1];
                    const denom = 2 * (2 * v - prev - next);
                    const delta = Math.abs(denom) > 1e-6 ? clamp((next - prev) / denom, -0.5, 0.5) : 0;
                    bestLag = lag + delta;
                    bestCorr = v;
                    break;
                }
            }
        }
    }

    let pitchHz = 440;
    if (bestLag >= minLag && bestLag <= maxLag && bestCorr > 0.25) {
        pitchHz = sampleRate / bestLag;
    }

    // Voicing from periodicity vs zero-crossing rate
    const zcr = zeroCrossings / Math.max(1, N);
    const voicing = amp <= 0.01 ? 0.5 : clamp(bestCorr * 1.15 - zcr * 1.4 + 0.18, 0, 1);

    // 3-Band Formant Peak Tracking + Spectral Centroid from freqData
    const binHz = sampleRate / Math.max(2, freqData.length * 2);
    const peakInBand = (loHz, hiHz, fallbackHz) => {
        const b0 = clamp(Math.floor(loHz / binHz), 1, freqData.length - 1);
        const b1 = clamp(Math.ceil(hiHz / binHz), b0, freqData.length - 1);
        let bestBin = b0;
        let maxVal = -1;
        for (let b = b0; b <= b1; b++) {
            if (freqData[b] > maxVal) {
                maxVal = freqData[b];
                bestBin = b;
            }
        }
        return maxVal > 6 ? bestBin * binHz : fallbackHz;
    };

    const f1Hz = peakInBand(F1_RANGE[0], F1_RANGE[1], 500);
    const f2Lo = Math.min(F2_RANGE[1] - 100, Math.max(F2_RANGE[0], f1Hz + 200));
    const f2Hz = peakInBand(f2Lo, F2_RANGE[1], 1500);
    const f3Lo = Math.min(F3_RANGE[1] - 100, Math.max(F3_RANGE[0], f2Hz + 250));
    const f3Hz = peakInBand(f3Lo, F3_RANGE[1], 2550);

    let numC = 0;
    let denC = 0;
    for (let b = 1; b < freqData.length; b++) {
        const mag = freqData[b];
        numC += mag * (b * binHz);
        denC += mag;
    }
    const centroidHz = denC > 1 ? numC / denC : 1200;
    const timbre = clamp((centroidHz - 300) / 3800, 0, 1);

    return {
        rms,
        pitchHz,
        voicing,
        f1Hz,
        f2Hz,
        f3Hz,
        timbre,
        vector: encodeMotorFrame({ pitchHz, amp, f1Hz, f2Hz, f3Hz, voicing, timbre })
    };
}

// --- Core Liquid Time-Constant (LTC) Reservoir + FORCE RLS Learner ---

export class MimusLtcBrain {
    /**
     * @param {object} [options]
     */
    constructor(options = {}) {
        this.numNeurons = Math.max(16, Math.floor(options.numNeurons ?? 64));
        this.numOutputs = NUM_OUTPUTS;
        this.tauBase = options.tauBase ?? 0.35; // seconds baseline leak time constant
        this.dt = options.dt ?? (1 / CONTROL_RATE_HZ); // 0.02s
        this.rlsAlpha = options.rlsAlpha ?? 1.0;
        this.seed = options.seed ?? 2026;
        this.rng = createSeededRng(this.seed);

        this._allocateNetwork();
        this._initWeights();
        this.resetState();
    }

    _allocateNetwork() {
        const N = this.numNeurons;
        this.v = new Float32Array(N);            // Membrane potentials
        this.r = new Float32Array(N);            // Firing rates tanh(v)
        this.tauBaseVec = new Float32Array(N);   // Heterogeneous per-neuron baseline tau (fast phasic -> slow tonic)
        this.tauEff = new Float32Array(N);       // Effective liquid time constant per neuron
        for (let i = 0; i < N; i++) {
            const frac = i / Math.max(1, N - 1);
            this.tauBaseVec[i] = 0.08 * Math.pow(0.45 / 0.08, frac);
        }
        this.lastOutput = new Float32Array(this.numOutputs);

        // Sparse recurrent reservoir (W >= 0 magnitudes, E in {-1, +1} reversal potentials)
        this.W = new Float32Array(N * N);
        this.E = new Int8Array(N * N);
        this.synapses = []; // Compact list of non-zero edges for fast ODE & rendering

        // HVC clock phase weights & closed-loop output feedback weights
        this.WIn = new Float32Array(N * NUM_PHASE_INPUTS);
        this.WFb = new Float32Array(N * this.numOutputs);

        // Trainable readout weights WOut (numOutputs x N)
        this.WOut = new Float32Array(this.numOutputs * N);

        // FORCE RLS inverse correlation matrix P (N x N)
        this.P = new Float32Array(N * N);
        this._kBuf = new Float32Array(N);
        this._prBuf = new Float32Array(N);

        // Training & maturation stats
        this.stage = 'SCOUT'; // 'SCOUT' | 'LEARNING' | 'ELDER'
        this.fidelity = 0;    // 0..100
        this.lastRmse = 1;
        this.trainedSteps = 0;
        this.trainedEpochs = 0;
    }

    _initWeights() {
        const N = this.numNeurons;
        const rng = this.rng;
        this.W.fill(0);
        this.E.fill(0);
        this.synapses = [];

        const density = 0.22;
        const scale = 1.65 / Math.sqrt(N * density);
        for (let i = 0; i < N; i++) {
            for (let j = 0; j < N; j++) {
                if (i === j) continue;
                if (rng() < density) {
                    const w = (0.35 + rng() * 0.95) * scale;
                    const e = rng() < 0.72 ? 1 : -1; // ~72% excitatory, 28% inhibitory
                    this.W[i * N + j] = w;
                    this.E[i * N + j] = e;
                    this.synapses.push({ from: j, to: i, w, e });
                }
            }
        }

        // Phase oscillator drive weights (ensures rich temporal basis across neurons)
        for (let i = 0; i < this.WIn.length; i++) {
            this.WIn[i] = (rng() * 2 - 1) * 1.35;
        }
        // Closed-loop feedback weights (moderate strength so autonomous trajectory stays stable)
        for (let i = 0; i < this.WFb.length; i++) {
            this.WFb[i] = (rng() * 2 - 1) * 0.55;
        }

        this.resetReadout();
    }

    reseed(newSeed) {
        this.seed = newSeed >>> 0;
        this.rng = createSeededRng(this.seed);
        this._initWeights();
        this.resetState();
    }

    resetReadout() {
        const N = this.numNeurons;
        this.WOut.fill(0);
        this.P.fill(0);
        const invA = 1 / this.rlsAlpha;
        for (let i = 0; i < N; i++) {
            this.P[i * N + i] = invA;
        }
        this.stage = 'SCOUT';
        this.fidelity = 0;
        this.lastRmse = 1;
        this.trainedSteps = 0;
        this.trainedEpochs = 0;
    }

    resetState() {
        this.v.fill(0);
        this.r.fill(0);
        this.tauEff.set(this.tauBaseVec);
        this.lastOutput.fill(0);
        // Seed deterministic small non-zero resting potentials so phase 0 breaks symmetry cleanly
        for (let i = 0; i < this.numNeurons; i++) {
            this.v[i] = Math.sin(i * 1.6180339) * 0.08;
            this.r[i] = Math.tanh(this.v[i]);
        }
    }

    /** Multi-harmonic HVC clock basis vector for phase in [0, 1] */
    _phaseFeatures(phase) {
        const a1 = phase * Math.PI * 2;
        const a2 = phase * Math.PI * 4;
        const a3 = phase * Math.PI * 6;
        const a5 = phase * Math.PI * 10;
        const a8 = phase * Math.PI * 16;
        return [
            Math.sin(a1), Math.cos(a1),
            Math.sin(a2), Math.cos(a2),
            Math.sin(a3), Math.cos(a3),
            Math.sin(a5), Math.cos(a5),
            Math.sin(a8), Math.cos(a8)
        ];
    }

    /**
     * Advances the continuous-time LTC ODE by one control frame.
     * @param {number} phase - normalized cycle phase in [0, 1]
     * @param {Float32Array|null} [feedbackVec] - optional external/teacher feedback vector
     * @param {object} [opts]
     * @param {number} [opts.tempoScale=1.0] - scales liquid integration speed (tau warp!)
     * @param {number} [opts.driftNoise=0] - improvisation membrane noise amplitude
     * @returns {Float32Array} 7-channel predicted motor output
     */
    step(phase, feedbackVec = null, { tempoScale = 1.0, driftNoise = 0 } = {}) {
        const N = this.numNeurons;
        const pFeat = this._phaseFeatures(phase);
        const fb = feedbackVec || this.lastOutput;
        const subSteps = 2;
        const h = (this.dt * clamp(tempoScale, 0.25, 3.0)) / subSteps;

        for (let s = 0; s < subSteps; s++) {
            // Compute synaptic liquid currents and dynamic effective time-constant tau_eff
            const dv = new Float32Array(N);
            const gSyn = new Float32Array(N);

            for (let k = 0; k < this.synapses.length; k++) {
                const syn = this.synapses[k];
                const act = 0.5 * (this.r[syn.from] + 1); // smooth positive conductance [0..1]
                const g = syn.w * act;
                gSyn[syn.to] += g;
                dv[syn.to] += g * (syn.e - this.v[syn.to]);
            }

            for (let i = 0; i < N; i++) {
                let ext = 0;
                const inOff = i * NUM_PHASE_INPUTS;
                for (let c = 0; c < NUM_PHASE_INPUTS; c++) {
                    ext += this.WIn[inOff + c] * pFeat[c];
                }
                const fbOff = i * this.numOutputs;
                for (let m = 0; m < this.numOutputs; m++) {
                    ext += this.WFb[fbOff + m] * (fb[m] - 0.5);
                }
                if (driftNoise > 0) {
                    ext += (this.rng() * 2 - 1) * driftNoise * 1.4;
                }

                const invTau = 1 / this.tauBaseVec[i];
                const leak = -invTau * this.v[i];
                const totalDv = leak + dv[i] + ext;
                this.v[i] = clamp(this.v[i] + totalDv * h, -4, 4);
                this.r[i] = Math.tanh(this.v[i]);
                this.tauEff[i] = 1 / (invTau + gSyn[i]);
            }
        }

        // Linear readout z = WOut * r (clamped cleanly to [0, 1])
        const out = new Float32Array(this.numOutputs);
        for (let m = 0; m < this.numOutputs; m++) {
            let sum = 0;
            const row = m * N;
            for (let j = 0; j < N; j++) {
                sum += this.WOut[row + j] * this.r[j];
            }
            out[m] = clamp(sum, 0, 1);
        }
        this.lastOutput = out;
        return out;
    }

    /** Single online FORCE (Recursive Least Squares) weight update */
    _forceRlsUpdate(targetVec, predictedVec) {
        const N = this.numNeurons;
        const r = this.r;
        const P = this.P;
        const pr = this._prBuf;

        // pr = P * r, denom = 1 + r^T * P * r
        let rPr = 0;
        for (let i = 0; i < N; i++) {
            let sum = 0;
            const row = i * N;
            for (let j = 0; j < N; j++) {
                sum += P[row + j] * r[j];
            }
            pr[i] = sum;
            rPr += r[i] * sum;
        }
        const invDenom = 1 / (1 + rPr);
        const k = this._kBuf;
        for (let i = 0; i < N; i++) {
            k[i] = pr[i] * invDenom;
        }

        // P <- P - k * pr^T (symmetric rank-1 update)
        for (let i = 0; i < N; i++) {
            const ki = k[i];
            const row = i * N;
            for (let j = 0; j < N; j++) {
                P[row + j] -= ki * pr[j];
            }
        }

        // WOut <- WOut + error * k^T
        for (let m = 0; m < this.numOutputs; m++) {
            const err = targetVec[m] - predictedVec[m];
            const row = m * N;
            for (let j = 0; j < N; j++) {
                this.WOut[row + j] += err * k[j];
            }
        }
    }

    /**
     * Trains the LTC reservoir online via FORCE RLS to reproduce a 7-channel trajectory.
     * @param {Float32Array[]} targetFrames
     * @param {object} [opts]
     * @param {number} [opts.epochs=4]
     * @param {boolean} [opts.resetBeforeTrain=true]
     * @returns {{ rmse: number, pitchRmse: number, fidelity: number, stage: string, epochLosses: number[], rollout: Float32Array[] }}
     */
    trainSequence(targetFrames, { epochs = 4, resetBeforeTrain = true } = {}) {
        if (!targetFrames || targetFrames.length < 4) {
            return { rmse: 1, pitchRmse: 1, fidelity: 0, stage: 'SCOUT', epochLosses: [], rollout: [] };
        }
        if (resetBeforeTrain) this.resetReadout();
        this.stage = 'LEARNING';

        const T = targetFrames.length;
        const epochLosses = [];

        for (let ep = 0; ep < epochs; ep++) {
            this.resetState();
            // Decay teacher forcing across epochs so the closed-loop autonomous attractor locks in!
            const teacherBlend = epochs === 1 ? 0.5 : Math.max(0.15, 0.85 - (ep / (epochs - 1)) * 0.70);
            let sqSum = 0;

            for (let t = 0; t < T; t++) {
                const phase = t / Math.max(1, T - 1);
                const prevTarget = t > 0 ? targetFrames[t - 1] : targetFrames[0];
                const fb = new Float32Array(this.numOutputs);
                for (let m = 0; m < this.numOutputs; m++) {
                    fb[m] = lerp(this.lastOutput[m], prevTarget[m], teacherBlend);
                }

                const pred = this.step(phase, fb, { tempoScale: 1.0, driftNoise: 0 });
                this._forceRlsUpdate(targetFrames[t], pred);
                this.trainedSteps++;

                for (let m = 0; m < this.numOutputs; m++) {
                    const d = targetFrames[t][m] - pred[m];
                    sqSum += d * d;
                }
            }
            this.trainedEpochs++;
            epochLosses.push(Math.sqrt(sqSum / (T * this.numOutputs)));
        }

        // Pure closed-loop autonomous evaluation (zero teacher forcing!)
        const evalRes = this.evaluateAutonomous(targetFrames);
        this.lastRmse = evalRes.rmse;
        this.fidelity = evalRes.fidelity;
        this.stage = this.fidelity >= 78 ? 'ELDER' : 'LEARNING';
        return { ...evalRes, stage: this.stage, epochLosses };
    }

    /**
     * Runs a pure closed-loop autonomous rollout (zero teacher forcing).
     * Supports live tempoScale (tau warp) and driftNoise (improvisation).
     */
    generateAutonomous(numSteps, { tempoScale = 1.0, driftNoise = 0 } = {}) {
        const scaledSteps = Math.max(8, Math.round(numSteps / clamp(tempoScale, 0.35, 2.5)));
        this.resetState();
        const frames = [];
        for (let t = 0; t < scaledSteps; t++) {
            const phase = t / Math.max(1, scaledSteps - 1);
            const out = this.step(phase, null, { tempoScale, driftNoise });
            frames.push(out);
        }
        return frames;
    }

    evaluateAutonomous(targetFrames) {
        const T = targetFrames.length;
        const rollout = this.generateAutonomous(T, { tempoScale: 1.0, driftNoise: 0 });
        let sqAll = 0;
        let sqPitch = 0;
        let activePitchCount = 0;

        for (let t = 0; t < T; t++) {
            const tgt = targetFrames[t];
            const out = rollout[t];
            for (let m = 0; m < this.numOutputs; m++) {
                const d = tgt[m] - out[m];
                sqAll += d * d;
            }
            if (tgt[1] > 0.15) {
                const dp = tgt[0] - out[0];
                sqPitch += dp * dp;
                activePitchCount++;
            }
        }
        const rmse = Math.sqrt(sqAll / Math.max(1, T * this.numOutputs));
        const pitchRmse = activePitchCount > 0 ? Math.sqrt(sqPitch / activePitchCount) : rmse;
        const fidelity = Math.round(clamp((1 - rmse * 3.2) * 100, 0, 100));
        return { rmse, pitchRmse, fidelity, rollout };
    }

    /** Export crystallized engram for Long-Term Songbook persistence */
    exportEngram(meta = {}) {
        return {
            id: meta.id || `eng_${Date.now()}_${Math.floor(this.rng() * 9999)}`,
            name: meta.name || 'Learned Engram',
            head: meta.head || 'whistle',
            seed: this.seed,
            numNeurons: this.numNeurons,
            fidelity: this.fidelity,
            rmse: Number(this.lastRmse.toFixed(4)),
            stage: this.stage,
            durationSteps: meta.durationSteps || 75,
            wOut: Array.from(this.WOut, v => Number(v.toFixed(5))),
            targetPreview: (meta.targetFrames || []).map(f => Array.from(f, v => Number(v.toFixed(4)))),
            createdAt: meta.createdAt || Date.now()
        };
    }

    /** Load a crystallized engram back into the LTC brain */
    loadEngram(engram) {
        if (!engram || !Array.isArray(engram.wOut)) return false;
        if (engram.numNeurons && engram.numNeurons !== this.numNeurons) {
            this.numNeurons = engram.numNeurons;
            this._allocateNetwork();
        }
        this.reseed(engram.seed ?? 2026);
        const len = Math.min(this.WOut.length, engram.wOut.length);
        for (let i = 0; i < len; i++) {
            this.WOut[i] = Number(engram.wOut[i]) || 0;
        }
        this.fidelity = engram.fidelity ?? 85;
        this.lastRmse = engram.rmse ?? 0.05;
        this.stage = engram.stage || 'ELDER';
        this.resetState();
        return true;
    }

    getAverageTauEff() {
        let s = 0;
        for (let i = 0; i < this.numNeurons; i++) s += this.tauEff[i];
        return s / this.numNeurons;
    }
}
