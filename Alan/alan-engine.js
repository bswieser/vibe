/**
 * @file Alan/alan-engine.js
 * @description Pure headless DSP, Affective Classifier, Face Physics Solver,
 * Shadow Memory, and Dream Sequence Engine for ALAN (Audio Listening & Affective Network).
 * Zero DOM or Web Audio runtime dependencies — safe to import in Node.js tests and browsers.
 */

export const EMOTIONS = Object.freeze({
    Neutral: 'Neutral',
    Happy: 'Happy',
    Excited: 'Excited',
    Sad: 'Sad',
    Confused: 'Confused',
    Surprised: 'Surprised',
    Disgusted: 'Disgusted'
});

export const EMOTION_LIST = Object.freeze(Object.values(EMOTIONS));

export const EMOTION_COLORS = Object.freeze({
    [EMOTIONS.Neutral]: '#22d3ee',   // cyan-400
    [EMOTIONS.Happy]: '#4ade80',     // green-400
    [EMOTIONS.Excited]: '#facc15',   // yellow-400
    [EMOTIONS.Sad]: '#60a5fa',       // blue-400
    [EMOTIONS.Surprised]: '#f472b6', // pink-400
    [EMOTIONS.Confused]: '#c084fc',  // purple-400
    [EMOTIONS.Disgusted]: '#f87171'  // red-400
});

export const NOTE_STRINGS = Object.freeze([
    'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'
]);

export const DREAM_SCALES = Object.freeze({
    major: Object.freeze([0, 2, 4, 5, 7, 9, 11, 12]),
    minor: Object.freeze([0, 2, 3, 5, 7, 8, 10, 12]),
    pentatonic: Object.freeze([0, 3, 5, 7, 10, 12]),
    chromatic: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
});

export const DEMO_TRACKS = Object.freeze([
    Object.freeze({
        id: 'synth-pop',
        name: 'Upbeat Synth Pop',
        bpm: 124,
        description: 'Bright major arpeggios, driving kick/snare groove, and punchy synth bass.',
        expectedMood: EMOTIONS.Excited,
        instruments: ['Kick Drum', 'Snare', 'Hi-Hat', 'Synth Bass', 'Synthesizer']
    }),
    Object.freeze({
        id: 'ambient-dream',
        name: 'Ambient Dream Pad',
        bpm: 72,
        description: 'Lush evolving minor pads, warm low drone, and gentle glass chimes.',
        expectedMood: EMOTIONS.Sad,
        instruments: ['Ambient Pad', 'Bell Chime', 'Cello']
    }),
    Object.freeze({
        id: 'jazz-rhodes',
        name: 'Jazz Bass & Rhodes',
        bpm: 104,
        description: 'Warm FM Rhodes chords, walking acoustic bass, and soft brushed hats.',
        expectedMood: EMOTIONS.Happy,
        instruments: ['Rhodes Piano', 'Bass Guitar', 'Hi-Hat', 'Flute']
    }),
    Object.freeze({
        id: 'chaotic-glitch',
        name: 'Chaotic Glitch',
        bpm: 158,
        description: 'Irregular micro-stutters, dissonant FM clusters, and sudden percussive drops.',
        expectedMood: EMOTIONS.Confused,
        instruments: ['Glitch FX', 'Percussion', 'Distorted Synth', 'Vocals']
    })
]);

const SYNTH_KEYWORDS = Object.freeze([
    // Percussion
    'drum', 'kick', 'snare', 'hat', 'cymbal', 'clap', 'beat', 'perc', 'shaker', 'thump', 'tom',
    // Strings (Plucked/Bowed)
    'guitar', 'sitar', 'ukulele', 'banjo', 'bass', 'cello', 'violin', 'fiddle', 'string', 'harp',
    // Keys
    'piano', 'rhodes', 'organ', 'synth', 'keyboard', 'clav', 'bell', 'chime', 'glock', 'xylophone',
    // Wind/Brass
    'flute', 'trumpet', 'sax', 'horn', 'brass', 'tuba', 'whistle', 'recorder', 'wind', 'clarinet', 'oboe',
    // Textures
    'pad', 'atmosphere', 'drone', 'ambient', 'noise', 'sine', 'saw', 'square'
]);

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

// ============================================================================
//  1. DSP & CLASSIFICATION UTILS (Ported from services/audioUtils.ts)
// ============================================================================

/**
 * Determines whether an instrument should be generated via DSP synthesis
 * or treated as a sampled Shadow Memory voice.
 * @param {string} instrument
 * @returns {boolean}
 */
export function isSynthesizable(instrument) {
    if (typeof instrument !== 'string' || !instrument.trim()) return false;
    const name = instrument.toLowerCase();
    return SYNTH_KEYWORDS.some(k => name.includes(k));
}

/**
 * Computes mean bin magnitude across a frequency spectrum array (0..255).
 * @param {Uint8Array|number[]} frequencyData
 * @returns {number}
 */
export function calculateEnergy(frequencyData) {
    if (!frequencyData || frequencyData.length === 0) return 0;
    let sum = 0;
    for (let i = 0; i < frequencyData.length; i++) {
        sum += frequencyData[i];
    }
    return sum / frequencyData.length;
}

/**
 * Computes mean absolute spectral flux between two frequency frames.
 * @param {Uint8Array|number[]} current
 * @param {Uint8Array|number[]} previous
 * @returns {number}
 */
export function calculateSpectralFlux(current, previous) {
    if (!current || !previous || current.length === 0 || previous.length === 0) return 0;
    const len = Math.min(current.length, previous.length);
    let flux = 0;
    for (let i = 0; i < len; i++) {
        flux += Math.abs(current[i] - previous[i]);
    }
    return flux / len;
}

/**
 * Computes tonal clarity (1 - normalized Shannon spectral entropy) in [0, 1].
 * Higher values indicate concentrated tonal peaks (harmonic); lower values indicate flat noise.
 * @param {Uint8Array|number[]} frequencyData
 * @returns {number}
 */
export function calculateSpectralEntropy(frequencyData) {
    if (!frequencyData || frequencyData.length <= 1) return 0;
    let sum = 0;
    for (let i = 0; i < frequencyData.length; i++) {
        sum += frequencyData[i];
    }
    if (sum === 0) return 0;

    let entropy = 0;
    for (let i = 0; i < frequencyData.length; i++) {
        const p = frequencyData[i] / sum;
        if (p > 0) {
            entropy -= p * Math.log2(p);
        }
    }
    const maxEntropy = Math.log2(frequencyData.length);
    if (maxEntropy === 0) return 0;
    return clamp(1 - (entropy / maxEntropy), 0, 1);
}

/**
 * Finds the dominant frequency (Hz) from an FFT magnitude buffer.
 * Ignores DC/sub-rumble bins (< 5) and returns 0 when below magnitude threshold (50).
 * @param {Uint8Array|number[]} dataArray
 * @param {number} [sampleRate=44100]
 * @returns {number}
 */
export function getDominantFrequency(dataArray, sampleRate = 44100) {
    if (!dataArray || dataArray.length <= 5 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
        return 0;
    }
    let maxValue = 0;
    let maxIndex = -1;
    for (let i = 5; i < dataArray.length; i++) {
        if (dataArray[i] > maxValue) {
            maxValue = dataArray[i];
            maxIndex = i;
        }
    }
    if (maxIndex === -1 || maxValue < 50) return 0;
    const binWidth = sampleRate / (dataArray.length * 2);
    return maxIndex * binWidth;
}

/**
 * Converts a frequency in Hz to musical note name, octave, MIDI number, and cent offset.
 * @param {number} frequency
 * @returns {{ noteName: string, octave: number, midi: number, cents: number } | null}
 */
export function getNoteFromFrequency(frequency) {
    if (!Number.isFinite(frequency) || frequency <= 0) return null;
    const noteNum = 12 * (Math.log(frequency / 440) / Math.log(2));
    const midi = Math.round(noteNum) + 69;
    const noteIndex = ((midi % 12) + 12) % 12;
    const noteName = NOTE_STRINGS[noteIndex];
    const octave = Math.floor(midi / 12) - 1;
    const cents = Math.floor((noteNum - Math.round(noteNum)) * 100);
    return { noteName, octave, midi, cents };
}

/**
 * Computes frequency band energies and real-time DSP metrics from an FFT frame.
 * @param {Uint8Array|number[]} freqData
 * @param {Uint8Array|number[]|null} [prevFreqData=null]
 * @param {number} [sampleRate=44100]
 */
export function computeRealtimeMetrics(freqData, prevFreqData = null, sampleRate = 44100) {
    if (!freqData || freqData.length === 0) {
        return {
            energy: 0,
            stability: 100,
            harmony: 0,
            predictability: 100,
            vocalEnergy: 0,
            flux: 0,
            bands: { bass: 0, mids: 0, highs: 0 },
            dominantFreq: 0,
            note: null
        };
    }

    const len = freqData.length;
    const rawEnergy = calculateEnergy(freqData);
    const energy = clamp((rawEnergy / 180) * 100, 0, 100);

    // Vocal range (~300Hz - 3kHz -> bins ~27..270 at 4096 FFT, scaled to actual length)
    const scale = len / 2048;
    const vocalStart = Math.min(len - 1, Math.max(1, Math.round(27 * scale)));
    const vocalEnd = Math.min(len, Math.max(vocalStart + 1, Math.round(270 * scale)));
    let vocalSum = 0;
    for (let i = vocalStart; i < vocalEnd; i++) vocalSum += freqData[i];
    const vocalAvg = vocalSum / (vocalEnd - vocalStart);
    const vocalEnergy = clamp((vocalAvg / 110) * 100, 0, 100);

    // Three bands: Bass (0..24), Mids (24..180), Highs (180..512) scaled
    const bassEnd = Math.min(len, Math.max(2, Math.round(24 * scale)));
    const midsEnd = Math.min(len, Math.max(bassEnd + 1, Math.round(180 * scale)));
    const highsEnd = Math.min(len, Math.max(midsEnd + 1, Math.round(512 * scale)));

    const avgRange = (start, end) => {
        if (end <= start) return 0;
        let s = 0;
        for (let i = start; i < end; i++) s += freqData[i];
        return clamp((s / (end - start) / 255) * 100, 0, 100);
    };

    const bass = avgRange(0, bassEnd);
    const mids = avgRange(bassEnd, midsEnd);
    const highs = avgRange(midsEnd, highsEnd);

    const flux = prevFreqData ? calculateSpectralFlux(freqData, prevFreqData) : 0;
    const stability = clamp(100 - (flux * 4.5), 0, 100);
    const entropy = calculateSpectralEntropy(freqData);
    const harmony = clamp(entropy * 100, 0, 100);
    const predictability = clamp(stability * 0.7 + harmony * 0.3, 0, 100);

    const dominantFreq = getDominantFrequency(freqData, sampleRate);
    const note = dominantFreq > 0 ? getNoteFromFrequency(dominantFreq) : null;

    return {
        energy,
        stability,
        harmony,
        predictability,
        vocalEnergy,
        flux,
        bands: { bass, mids, highs },
        dominantFreq,
        note
    };
}

// ============================================================================
//  2. OFFLINE HEURISTIC MUSIC-EMOTION & INSTRUMENT CLASSIFIER
// ============================================================================

const THOUGHT_TEMPLATES = Object.freeze({
    [EMOTIONS.Neutral]: [
        'System calibrated. Monitoring ambient noise floor.',
        'Signal is calm and steady. Awaiting melodic phrasing.',
        'Quiet acoustic canvas—listening closely for the next motif.'
    ],
    [EMOTIONS.Excited]: [
        'High-energy groove locked in—this rhythm is electric!',
        'Strong transients and crisp harmonics! I can predict every drop.',
        'Pulsing bass and bright synths are pushing excitement to the peak.'
    ],
    [EMOTIONS.Happy]: [
        'Warm harmonic balance with a comforting, catchy pulse.',
        'Tonal clarity is soaring—this progression feels effortlessly uplifting.',
        'Smooth consonance across the midband. Delightful musical flow!'
    ],
    [EMOTIONS.Sad]: [
        'Gentle low-mid resonance and soft dynamics evoke a wistful mood.',
        'Slow, spacious harmonic wash—melancholic yet deeply soothing.',
        'Subtle minor-like stillness drifting through the spectrum.'
    ],
    [EMOTIONS.Surprised]: [
        'Whoa! Sudden dynamic surge—I did not anticipate that accent!',
        'Sharp acoustic spike broke my prediction envelope!',
        'Unexpected drop in the spectrum—recalibrating beat tracker!'
    ],
    [EMOTIONS.Confused]: [
        'Irregular rhythm and shifting transients—hard to lock onto a pulse.',
        'Syncopated chaos detected; prediction confidence is wavering.',
        'Unpredictable spectral jumps are scrambling my pattern model.'
    ],
    [EMOTIONS.Disgusted]: [
        'Heavy dissonance and broadband noise—my tonal filters are cringing!',
        'Clashing overtones with very low harmonic clarity detected.',
        'Harsh spectral roughness—far too much noisy disharmony.'
    ]
});

function computeBandSummary(freqData, metrics) {
    if (metrics?.bands) {
        return metrics.bands;
    }
    if (!freqData || freqData.length === 0) {
        const e = metrics?.energy ?? 0;
        return { bass: e * 0.6, mids: e * 0.6, highs: e * 0.4 };
    }
    const len = freqData.length;
    const bassEnd = Math.max(2, Math.floor(len * 0.06));
    const midsEnd = Math.max(bassEnd + 1, Math.floor(len * 0.30));
    const highsEnd = Math.max(midsEnd + 1, Math.floor(len * 0.70));

    const avg = (s, e) => {
        let sum = 0;
        for (let i = s; i < e; i++) sum += freqData[i];
        return clamp((sum / Math.max(1, e - s) / 255) * 100, 0, 100);
    };
    return {
        bass: avg(0, bassEnd),
        mids: avg(bassEnd, midsEnd),
        highs: avg(midsEnd, highsEnd)
    };
}

/**
 * Offline heuristic classifier replacing cloud API calls.
 * Analyzes real-time acoustic metrics, frequency spectrum, and rolling metric history.
 * @param {{ energy: number, stability: number, harmony: number, predictability?: number, vocalEnergy?: number, flux?: number, bands?: { bass: number, mids: number, highs: number } }} metrics
 * @param {Uint8Array|number[]|null} [freqData=null]
 * @param {Array<{ energy: number, stability?: number, harmony?: number, flux?: number }>} [history=[]]
 * @returns {{ emotion: string, predictionScore: number, harmonyScore: number, beatStability: number, thought: string, musicalFeatures: string[], instruments: string[] }}
 */
export function analyzeAcousticFrame(metrics, freqData = null, history = []) {
    const energy = clamp(Number(metrics?.energy ?? 0), 0, 100);
    const stability = clamp(Number(metrics?.stability ?? 50), 0, 100);
    const harmony = clamp(Number(metrics?.harmony ?? 50), 0, 100);
    const vocalEnergy = clamp(Number(metrics?.vocalEnergy ?? 0), 0, 100);
    const flux = Number(metrics?.flux ?? Math.max(0, (100 - stability) / 4.5));
    const bands = computeBandSummary(freqData, metrics);

    // Rolling baseline from history for surprise / drop detection & stability averaging
    let avgHistoryEnergy = energy;
    let energyVariance = 0;
    if (Array.isArray(history) && history.length > 0) {
        const recent = history.slice(-12);
        avgHistoryEnergy = recent.reduce((acc, h) => acc + (Number(h?.energy) || 0), 0) / recent.length;
        energyVariance = recent.reduce((acc, h) => {
            const d = (Number(h?.energy) || 0) - avgHistoryEnergy;
            return acc + d * d;
        }, 0) / recent.length;
    }

    const energyJump = energy - avgHistoryEnergy;
    const brightness = (bands.highs + 1) / (bands.bass + bands.mids + bands.highs + 3);
    const beatStability = Math.round(clamp(stability - Math.min(20, Math.sqrt(energyVariance) * 0.4), 0, 100));
    const harmonyScore = Math.round(harmony);
    const predictionScore = Math.round(clamp(
        (metrics?.predictability ?? (beatStability * 0.65 + harmonyScore * 0.35)) - Math.max(0, energyJump * 0.7),
        0,
        100
    ));

    // Emotion classification heuristic
    let emotion = EMOTIONS.Neutral;
    if (energy < 6) {
        emotion = EMOTIONS.Neutral;
    } else if (energyJump >= 24 && energy >= 45) {
        emotion = EMOTIONS.Surprised;
    } else if (harmonyScore < 26 && energy >= 22) {
        emotion = EMOTIONS.Disgusted;
    } else if (beatStability < 44 && energy >= 18) {
        emotion = EMOTIONS.Confused;
    } else if (energy >= 60 && harmonyScore >= 36 && beatStability >= 44) {
        emotion = EMOTIONS.Excited;
    } else if (energy < 36 && brightness < 0.30 && harmonyScore >= 30 && beatStability >= 48) {
        emotion = EMOTIONS.Sad;
    } else if (harmonyScore >= 46 && beatStability >= 50) {
        emotion = EMOTIONS.Happy;
    } else if (energy >= 45 && harmonyScore < 36) {
        emotion = EMOTIONS.Confused;
    }

    // Musical features extraction
    const musicalFeatures = [];
    if (energy < 6) {
        musicalFeatures.push('Ambient Silence');
    } else {
        if (energy >= 65) musicalFeatures.push('High Energy');
        else if (energy < 32) musicalFeatures.push('Soft Dynamics');

        if (beatStability >= 72) musicalFeatures.push('Steady Groove');
        else if (beatStability < 45) musicalFeatures.push('Irregular Rhythm');

        if (harmonyScore >= 62) musicalFeatures.push('Rich Harmony');
        else if (harmonyScore < 28) musicalFeatures.push('Dissonant Noise');

        if (bands.bass >= 48) musicalFeatures.push('Heavy Bass');
        if (bands.highs >= 42) musicalFeatures.push('Bright Overtones');
        if (vocalEnergy >= 42) musicalFeatures.push('Vocal Presence');
        if (energyJump >= 24) musicalFeatures.push('Sudden Drop');
    }
    if (musicalFeatures.length === 0) {
        musicalFeatures.push('Balanced Spectrum');
    }

    // Instrument heuristic detection
    const instruments = [];
    if (energy >= 8) {
        if (bands.bass >= 42 && flux >= 6) {
            instruments.push('Kick Drum');
        }
        if (bands.bass >= 36 && beatStability >= 50) {
            instruments.push(bands.highs >= 35 ? 'Synth Bass' : 'Bass Guitar');
        }
        if (bands.mids >= 34 && harmonyScore >= 52) {
            if (beatStability >= 74 && flux < 7) {
                instruments.push('Ambient Pad');
            } else if (bands.highs >= 30) {
                instruments.push('Synthesizer');
            } else {
                instruments.push('Rhodes Piano');
            }
        }
        if (bands.highs >= 36 && flux >= 7) {
            instruments.push('Hi-Hat');
        } else if (bands.highs >= 38 && harmonyScore >= 55) {
            instruments.push('Bell Chime');
        }
        if (vocalEnergy >= 46 && bands.mids >= 30 && harmonyScore >= 32 && harmonyScore <= 78) {
            instruments.push('Vocals');
        }
        if (harmonyScore < 28 && energy >= 25) {
            instruments.push('Glitch FX');
        }
        if (instruments.length === 0) {
            if (bands.bass >= bands.mids && bands.bass >= bands.highs) {
                instruments.push('Bass Guitar');
            } else if (bands.highs >= bands.mids) {
                instruments.push('Flute');
            } else {
                instruments.push('Piano');
            }
        }
    }

    const pool = THOUGHT_TEMPLATES[emotion] || THOUGHT_TEMPLATES[EMOTIONS.Neutral];
    const thoughtIdx = Math.abs(Math.round(energy + harmonyScore + beatStability)) % pool.length;
    const thought = pool[thoughtIdx];

    return {
        emotion,
        predictionScore,
        harmonyScore,
        beatStability,
        thought,
        musicalFeatures: musicalFeatures.slice(0, 4),
        instruments: Array.from(new Set(instruments))
    };
}

// ============================================================================
//  3. ANIMATED FACE PHYSICS SOLVER (Ported faithfully from components/Face.tsx)
// ============================================================================

export function createInitialFaceState() {
    return {
        browY: 0,
        eyeOpen: 1,
        mouthWidth: 1,
        mouthCurve: 0,
        mouthOpen: 0,
        headTilt: 0,
        headBobX: 0,
        headBobY: 0,
        pupilSize: 3
    };
}

/**
 * Pure step of ALAN's face physics solver ported from Face.tsx.
 * Deterministic for any given time `t` (radians/seconds) unless `rng` is explicitly random.
 * @param {object} current
 * @param {string} emotion
 * @param {number} energyLevel 0..100
 * @param {number} stability 0..100
 * @param {number} [vocalEnergy=0] 0..100
 * @param {number} [t=0] monotonic animation time
 * @param {() => number} [rng] optional random generator for chaos brow twitch
 */
export function computeFaceState(current, emotion, energyLevel, stability, vocalEnergy = 0, t = 0, rng = null) {
    const prev = current || createInitialFaceState();
    const energy = clamp(Number(energyLevel) || 0, 0, 100) / 100;
    const stable = clamp(Number(stability) || 0, 0, 100) / 100;
    const chaos = 1.0 - stable;
    const vocals = clamp(Number(vocalEnergy) || 0, 0, 100) / 100;

    const target = {
        browY: 0,
        eyeOpen: 1.0 + Math.sin(t * 2) * 0.05,
        mouthWidth: 1,
        mouthCurve: 0,
        mouthOpen: 0,
        headTilt: Math.sin(t / 2) * 2,
        pupilSize: 3 + (energy * 8)
    };

    switch (emotion) {
        case EMOTIONS.Excited:
            target.eyeOpen += 0.3;
            target.browY = -8;
            target.mouthCurve = 0.8;
            target.mouthWidth = 1.2;
            break;
        case EMOTIONS.Sad:
            target.eyeOpen = 0.6;
            target.browY = -3;
            target.mouthCurve = -0.4;
            target.headTilt += 5;
            break;
        case EMOTIONS.Surprised:
            target.eyeOpen = 1.6;
            target.browY = -15;
            target.mouthOpen = 0.6;
            target.mouthWidth = 0.5;
            target.pupilSize += 2;
            break;
        case EMOTIONS.Happy:
            target.browY = -2;
            target.mouthCurve = 0.6;
            break;
        case EMOTIONS.Disgusted:
        case EMOTIONS.Confused:
            target.eyeOpen = 0.8;
            target.browY = 8;
            target.mouthCurve = -0.3;
            target.headTilt -= 5;
            break;
        default:
            break;
    }

    // Music Puppeteer micro-expressions
    const mouthDrive = vocals > 0.1 ? vocals : (energy > 0.6 ? energy * 0.3 : 0);
    if (mouthDrive > 0.05) {
        target.mouthOpen += mouthDrive * 1.5;
        target.mouthWidth += mouthDrive * 0.4;
        if (mouthDrive > 0.6) {
            target.headTilt += Math.sin(t * 6.25) * 2;
        }
    }

    if (emotion === EMOTIONS.Excited || energy > 0.5) {
        target.headTilt += Math.sin(t * 5) * (energy * 10);
    }

    if (chaos > 0.3) {
        const jitter = typeof rng === 'function' ? (rng() - 0.5) : (Math.sin(t * 17.3) * 0.5);
        target.browY += jitter * (chaos * 10);
    }

    if (stable > 0.8) {
        target.eyeOpen += 0.1;
    }

    const speed = 0.2;
    return {
        browY: prev.browY + (target.browY - prev.browY) * speed,
        eyeOpen: prev.eyeOpen + (target.eyeOpen - prev.eyeOpen) * speed,
        mouthWidth: prev.mouthWidth + (target.mouthWidth - prev.mouthWidth) * speed,
        mouthCurve: prev.mouthCurve + (target.mouthCurve - prev.mouthCurve) * speed,
        mouthOpen: prev.mouthOpen + (target.mouthOpen - prev.mouthOpen) * speed,
        headTilt: prev.headTilt + (target.headTilt - prev.headTilt) * (speed * 0.3),
        pupilSize: prev.pupilSize + (target.pupilSize - prev.pupilSize) * speed,
        headBobX: Math.sin(t * 2.5) * energy * 2,
        headBobY: Math.cos(t * 5) * energy * 2.5
    };
}

/**
 * Generates SVG path geometry matching Face.tsx for rendering ALAN's face.
 * @param {object} face
 */
export function getFaceSvgPaths(face) {
    const f = face || createInitialFaceState();

    // Mouth
    const w = 40 * f.mouthWidth;
    const h = 40 * f.mouthOpen;
    const curve = 15 * f.mouthCurve;
    const startX = 50 - w / 2;
    const endX = 50 + w / 2;
    const y = 65;
    const topCpY = y + curve;
    const bottomY = y + Math.max(0, h);
    const bottomCpY = bottomY + curve;

    const mouthPath = h < 2
        ? `M ${startX.toFixed(2)} ${y} Q 50 ${topCpY.toFixed(2)} ${endX.toFixed(2)} ${y}`
        : `M ${startX.toFixed(2)} ${y} Q 50 ${topCpY.toFixed(2)} ${endX.toFixed(2)} ${y} Q 50 ${bottomCpY.toFixed(2)} ${startX.toFixed(2)} ${y}`;

    const eyePath = (x) => {
        const ey = 45;
        const r = 10 * f.eyeOpen;
        return `M ${x - 12} ${ey} Q ${x} ${(ey - r).toFixed(2)} ${x + 12} ${ey} Q ${x} ${(ey + r / 3).toFixed(2)} ${x - 12} ${ey}`;
    };

    const browPath = (x, isLeft) => {
        const by = 35 + f.browY;
        const tilt = isLeft ? f.browY * 0.5 : -f.browY * 0.5;
        return `M ${x - 12} ${(by + tilt).toFixed(2)} Q ${x} ${(by - 5).toFixed(2)} ${x + 12} ${(by + tilt).toFixed(2)}`;
    };

    return {
        mouthPath,
        leftEyePath: eyePath(35),
        rightEyePath: eyePath(65),
        leftBrowPath: browPath(35, true),
        rightBrowPath: browPath(65, false),
        pupilRadius: Math.max(1, Number(f.pupilSize) || 3)
    };
}

// ============================================================================
//  4. SHADOW MEMORY & DREAM STATE ENGINE
// ============================================================================

export function createMemoryState() {
    return {
        instruments: [],
        shadows: {}
    };
}

/**
 * Immutably records newly heard instruments into ALAN's Instrument & Shadow Memory bank.
 * @param {{ instruments: string[], shadows: Record<string, object> }} memory
 * @param {string[]} detectedInstruments
 * @param {{ basePitch?: number, now?: number }} [options]
 */
export function rememberInstruments(memory, detectedInstruments, options = {}) {
    const base = memory && Array.isArray(memory.instruments)
        ? memory
        : createMemoryState();
    if (!Array.isArray(detectedInstruments) || detectedInstruments.length === 0) {
        return base;
    }

    const now = Number.isFinite(options.now) ? options.now : Date.now();
    const basePitch = Number.isFinite(options.basePitch) ? options.basePitch : 0;
    const nextList = [...base.instruments];
    const nextShadows = { ...base.shadows };
    let changed = false;

    for (const raw of detectedInstruments) {
        const name = typeof raw === 'string' ? raw.trim() : '';
        if (!name) continue;
        changed = true;
        if (!nextList.includes(name)) {
            nextList.push(name);
        }
        const existing = nextShadows[name];
        const synthesizable = isSynthesizable(name);
        nextShadows[name] = {
            name,
            synthesizable,
            basePitch: synthesizable ? 0 : (basePitch || existing?.basePitch || 261.63),
            firstHeardAt: existing?.firstHeardAt ?? now,
            lastHeardAt: now,
            count: (existing?.count ?? 0) + 1
        };
    }

    return changed ? { instruments: nextList, shadows: nextShadows } : base;
}

/**
 * Returns a fresh empty memory bank.
 */
export function clearMemory() {
    return createMemoryState();
}

/**
 * Generates an evolving procedural dream sequence based on ALAN's emotion and remembered instruments.
 * Ported from DreamSynthesizer's emotion scale/tempo/density rules in audioUtils.ts.
 * @param {string} emotion
 * @param {string[]|{ instruments: string[], shadows?: object }} rememberedInstruments
 * @param {number} [steps=16]
 * @param {() => number} [rng=Math.random]
 */
export function generateDreamSequence(emotion = EMOTIONS.Neutral, rememberedInstruments = [], steps = 16, rng = Math.random) {
    let scaleName = 'major';
    let scale = DREAM_SCALES.major;
    let root = 60; // C4
    let speedMs = 250;
    let density = 0.6;

    switch (emotion) {
        case EMOTIONS.Sad:
            scaleName = 'minor';
            scale = DREAM_SCALES.minor;
            speedMs = 600;
            root = 57; // A3
            density = 0.45;
            break;
        case EMOTIONS.Excited:
            scaleName = 'major';
            scale = DREAM_SCALES.major;
            speedMs = 150;
            root = 72; // C5
            density = 0.85;
            break;
        case EMOTIONS.Confused:
            scaleName = 'chromatic';
            scale = DREAM_SCALES.chromatic;
            speedMs = 200;
            root = 60;
            density = 0.85;
            break;
        case EMOTIONS.Disgusted:
            scaleName = 'chromatic';
            scale = DREAM_SCALES.chromatic;
            speedMs = 480;
            root = 54;
            density = 0.35;
            break;
        case EMOTIONS.Surprised:
            scaleName = 'pentatonic';
            scale = DREAM_SCALES.pentatonic;
            speedMs = 260;
            root = 64;
            density = 0.55;
            break;
        default:
            scaleName = 'major';
            scale = DREAM_SCALES.major;
            speedMs = 250;
            root = 60;
            density = 0.65;
            break;
    }

    const instList = Array.isArray(rememberedInstruments)
        ? rememberedInstruments
        : (Array.isArray(rememberedInstruments?.instruments) ? rememberedInstruments.instruments : []);

    const drumRegex = /drum|kick|beat|hat|perc|snare|clap|shaker/i;
    const drums = instList.filter(i => drumRegex.test(i));
    const melodic = instList.filter(i => !drumRegex.test(i));
    if (melodic.length === 0) melodic.push('Synthesizer');

    const totalSteps = Math.max(1, Math.trunc(steps));
    const stepSec = speedMs / 1000;
    const events = [];

    for (let step = 0; step < totalSteps; step++) {
        const timeOffsetSec = Number((step * stepSec).toFixed(4));

        // Rhythmic pulse
        if (rng() < density || (step % 4 === 0 && drums.length > 0)) {
            const r = rng();
            let drumInst = null;
            if (step % 4 === 0 || r > 0.7) {
                drumInst = drums.find(d => /kick|drum|beat/i.test(d)) || 'Kick Drum';
            } else if (r > 0.45) {
                drumInst = drums.find(d => /snare|clap/i.test(d)) || 'Snare';
            } else if (emotion === EMOTIONS.Excited || drums.length > 0) {
                drumInst = drums.find(d => /hat|shaker|perc/i.test(d)) || 'Hi-Hat';
            }
            if (drumInst) {
                events.push({
                    step,
                    timeOffsetSec,
                    type: 'rhythm',
                    instrument: drumInst,
                    noteOffset: 0,
                    midi: 36,
                    frequency: 65.41,
                    durationSec: drumInst.toLowerCase().includes('hat') ? 0.06 : 0.14,
                    isSampled: !isSynthesizable(drumInst)
                });
            }
        }

        // Melodic / harmonic note
        if (rng() < density || step === 0) {
            const degree = Math.floor(rng() * scale.length);
            const octaveBoost = rng() > 0.88 ? 12 : 0;
            const midi = root + scale[degree] + octaveBoost;
            const noteOffset = midi - 69;
            const frequency = Number((440 * Math.pow(2, noteOffset / 12)).toFixed(2));
            const inst = melodic[Math.floor(rng() * melodic.length)];
            const durationSec = Number((stepSec * (0.7 + rng() * 1.4)).toFixed(3));

            events.push({
                step,
                timeOffsetSec,
                type: 'melody',
                instrument: inst,
                noteOffset,
                midi,
                frequency,
                durationSec,
                isSampled: !isSynthesizable(inst)
            });
        }
    }

    return {
        emotion,
        scaleName,
        root,
        speedMs,
        density,
        steps: totalSteps,
        instrumentsUsed: Array.from(new Set([...drums, ...melodic])),
        events
    };
}
