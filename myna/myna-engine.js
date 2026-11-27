/**
 * @file myna-engine.js
 * @description Pure headless auditory signal processing, FM synthesis, syllable cadence
 * extraction, and evolutionary self-feedback vocal mimicry engine for Myna / Mimus AI v2.
 * Zero DOM or Web Audio API dependencies — runs identically in Node.js and the browser.
 */

export const SONGBOOK_STORAGE_KEY = 'myna_songbook_v1';

export const DEFAULT_CONFIG = Object.freeze({
    volumeThreshold: 0.03,
    minPitchHz: 180,
    maxPitchHz: 3000,
    silenceFinalizeMs: 100,
    minSyllableSamples: 3,
    populationSize: 12,
    generations: 8,
    initialPlasticity: 1.0,
    plasticityDecay: 0.6,
    carrierMin: 180,
    carrierMax: 2400,
    modMin: 10,
    modMax: 400,
    indexMin: 0,
    indexMax: 4,
    sampleRate: 44100
});

/**
 * Built-in tutor sequences (cat-call glissando, robin cadence, descending chirp)
 * enabling full training & mimicry without requiring a physical microphone.
 */
export const PRESET_CALLS = Object.freeze({
    catcall: Object.freeze({
        id: 'catcall',
        label: 'Cat-Call Whistle',
        syllables: Object.freeze([
            Object.freeze({ startPitch: 720, endPitch: 1380, duration: 240, gapBefore: 0 }),
            Object.freeze({ startPitch: 860, endPitch: 1680, duration: 360, gapBefore: 110 })
        ])
    }),
    robin: Object.freeze({
        id: 'robin',
        label: 'Two-Tone Robin',
        syllables: Object.freeze([
            Object.freeze({ startPitch: 1150, endPitch: 1420, duration: 180, gapBefore: 0 }),
            Object.freeze({ startPitch: 1480, endPitch: 1050, duration: 200, gapBefore: 90 }),
            Object.freeze({ startPitch: 1250, endPitch: 1650, duration: 240, gapBefore: 120 })
        ])
    }),
    chirp: Object.freeze({
        id: 'chirp',
        label: 'Descending Chirp',
        syllables: Object.freeze([
            Object.freeze({ startPitch: 1850, endPitch: 960, duration: 210, gapBefore: 0 }),
            Object.freeze({ startPitch: 1620, endPitch: 820, duration: 250, gapBefore: 85 })
        ])
    })
});

/**
 * Safe, bounded-lag autocorrelation pitch detector with parabolic peak refinement.
 * Returns fundamental frequency in Hz, or -1 if silent / unpitchable.
 */
export function autoCorrelate(buf, sampleRate, options = {}) {
    if (!buf || buf.length < 32 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
        return -1;
    }

    const volumeThreshold = options.volumeThreshold ?? DEFAULT_CONFIG.volumeThreshold;
    const minPitchHz = options.minPitchHz ?? DEFAULT_CONFIG.minPitchHz;
    const maxPitchHz = options.maxPitchHz ?? DEFAULT_CONFIG.maxPitchHz;
    const maxWindow = options.maxWindow ?? 2048;

    // Limit buffer slice to bounded window for O(N * maxLag) real-time speed
    let start = 0;
    let end = Math.min(buf.length, maxWindow);
    let size = end - start;

    let rms = 0;
    for (let i = start; i < end; i++) {
        const v = buf[i];
        rms += v * v;
    }
    rms = Math.sqrt(rms / size);
    if (!Number.isFinite(rms) || rms < volumeThreshold) return -1;

    // Optional edge trim only if enough signal remains
    const trimThres = 0.15;
    let r1 = start;
    let r2 = end - 1;
    for (let i = start; i < start + Math.floor(size / 2); i++) {
        if (Math.abs(buf[i]) < trimThres) { r1 = i; break; }
    }
    for (let i = 1; i < Math.floor(size / 2); i++) {
        if (Math.abs(buf[end - i]) < trimThres) { r2 = end - i; break; }
    }
    if (r2 - r1 >= 128) {
        start = r1;
        end = r2;
        size = end - start;
    }

    const minLag = Math.max(2, Math.floor(sampleRate / maxPitchHz));
    const maxLag = Math.min(size - 2, Math.ceil(sampleRate / minPitchHz));
    if (maxLag <= minLag) return -1;

    const c = new Float64Array(maxLag + 1);
    for (let lag = 0; lag <= maxLag; lag++) {
        let sum = 0;
        const limit = size - lag;
        for (let j = 0; j < limit; j++) {
            sum += buf[start + j] * buf[start + j + lag];
        }
        c[lag] = sum;
    }

    // Advance past the initial lag-0 peak descent
    let d = 0;
    while (d < maxLag - 1 && c[d] > c[d + 1]) {
        d++;
    }
    const searchStart = Math.max(d, minLag);

    let maxVal = -Infinity;
    let maxPos = -1;
    for (let lag = searchStart; lag <= maxLag; lag++) {
        if (c[lag] > maxVal) {
            maxVal = c[lag];
            maxPos = lag;
        }
    }

    if (maxPos <= 0 || maxVal <= 0 || c[0] <= 0) return -1;
    // Reject weak/noisy peaks whose normalized correlation is too low
    if (maxVal / c[0] < 0.25) return -1;

    // Parabolic interpolation around peak for sub-sample precision
    let refinedLag = maxPos;
    if (maxPos > 1 && maxPos < maxLag) {
        const x1 = c[maxPos - 1];
        const x2 = c[maxPos];
        const x3 = c[maxPos + 1];
        const denom = 2 * (2 * x2 - x1 - x3);
        if (Math.abs(denom) > 1e-12) {
            const delta = (x3 - x1) / denom;
            if (Number.isFinite(delta) && Math.abs(delta) <= 1) {
                refinedLag = maxPos + delta;
            }
        }
    }

    const freq = sampleRate / refinedLag;
    if (!Number.isFinite(freq) || freq < minPitchHz || freq > maxPitchHz) return -1;
    return freq;
}

/**
 * Pure mathematical 2-operator FM synthesizer with linear carrier glissando and ASR envelope.
 * Used for deterministic offline auditory self-feedback without requiring hardware audio output.
 */
export function synthesizeFMBuffer(
    { carrierStart, carrierEnd, mod = 0, index = 0 },
    sampleRate = DEFAULT_CONFIG.sampleRate,
    durationMs = 200
) {
    const durSec = Math.max(0.1, Math.min(1.5, durationMs / 1000));
    const numSamples = Math.max(4096, Math.round(sampleRate * durSec));
    const buffer = new Float32Array(numSamples);

    const twoPi = Math.PI * 2;
    let carrierPhase = 0;
    let modPhase = 0;

    for (let i = 0; i < numSamples; i++) {
        const progress = i / (numSamples - 1);
        // ASR amplitude envelope matching FMSynth
        let env;
        if (progress < 0.1) {
            env = 0.5 * (progress / 0.1);
        } else if (progress < 0.8) {
            env = 0.5 - 0.2 * ((progress - 0.1) / 0.7);
        } else {
            env = 0.3 * (1 - (progress - 0.8) / 0.2);
        }

        const baseFreq = carrierStart + (carrierEnd - carrierStart) * progress;
        const modSignal = Math.sin(modPhase) * (mod * index);
        const instFreq = Math.max(20, baseFreq + modSignal);

        carrierPhase += (twoPi * instFreq) / sampleRate;
        modPhase += (twoPi * mod) / sampleRate;
        buffer[i] = Math.sin(carrierPhase) * env;
    }

    return buffer;
}

/**
 * Creates a fresh syllable recorder state for Module A (The Ear).
 */
export function createRecorderState(startTimeMs = 0) {
    return {
        isSounding: false,
        silenceStartTime: startTimeMs,
        syllableStartTime: startTimeMs,
        gapDuration: 0,
        currentSamples: [],
        syllables: []
    };
}

/**
 * Feeds one pitch frame into the syllable cadence & glissando extractor.
 */
export function processPitchSample(rec, pitch, nowMs, config = DEFAULT_CONFIG) {
    const minHz = config.minPitchHz ?? DEFAULT_CONFIG.minPitchHz;
    const maxHz = config.maxPitchHz ?? DEFAULT_CONFIG.maxPitchHz;
    const silenceMs = config.silenceFinalizeMs ?? DEFAULT_CONFIG.silenceFinalizeMs;
    const minSamples = config.minSyllableSamples ?? DEFAULT_CONFIG.minSyllableSamples;

    if (pitch > minHz && pitch < maxHz) {
        if (!rec.isSounding) {
            rec.isSounding = true;
            rec.gapDuration = rec.syllables.length === 0 ? 0 : Math.max(0, nowMs - rec.silenceStartTime);
            rec.currentSamples = [];
            rec.syllableStartTime = nowMs;
        }
        rec.currentSamples.push(pitch);
        rec.silenceStartTime = nowMs;
        return null;
    }

    if (rec.isSounding && nowMs - rec.silenceStartTime > silenceMs) {
        return commitActiveSyllable(rec, nowMs - silenceMs, minSamples);
    }

    return null;
}

/**
 * Flushes any in-progress syllable when recording stops so the final note is never dropped.
 */
export function finalizeRecording(rec, nowMs, config = DEFAULT_CONFIG) {
    const minSamples = config.minSyllableSamples ?? DEFAULT_CONFIG.minSyllableSamples;
    if (!rec.isSounding) return rec.syllables;
    commitActiveSyllable(rec, nowMs, minSamples);
    return rec.syllables;
}

function commitActiveSyllable(rec, endTimeMs, minSamples) {
    rec.isSounding = false;
    let committed = null;
    if (rec.currentSamples.length >= minSamples) {
        const edgeCount = Math.max(1, Math.min(3, Math.floor(rec.currentSamples.length / 2)));
        const startSlice = rec.currentSamples.slice(0, edgeCount);
        const endSlice = rec.currentSamples.slice(-edgeCount);
        const startPitch = startSlice.reduce((a, b) => a + b, 0) / startSlice.length;
        const endPitch = endSlice.reduce((a, b) => a + b, 0) / endSlice.length;
        const duration = Math.max(60, endTimeMs - rec.syllableStartTime);
        committed = {
            startPitch,
            endPitch,
            duration,
            gapBefore: rec.gapDuration
        };
        rec.syllables.push(committed);
    }
    rec.currentSamples = [];
    return committed;
}

/**
 * Generates an initial random motor parameter population for Module D (Evolutionary Babbler).
 */
export function createInitialPopulation(popSize = DEFAULT_CONFIG.populationSize, config = DEFAULT_CONFIG, rng = Math.random) {
    const cMin = config.carrierMin ?? DEFAULT_CONFIG.carrierMin;
    const cMax = config.carrierMax ?? DEFAULT_CONFIG.carrierMax;
    const mMin = config.modMin ?? DEFAULT_CONFIG.modMin;
    const mMax = config.modMax ?? DEFAULT_CONFIG.modMax;
    const iMax = config.indexMax ?? DEFAULT_CONFIG.indexMax;

    return Array.from({ length: popSize }, () => ({
        carrierStart: cMin + rng() * (cMax - cMin),
        carrierEnd: cMin + rng() * (cMax - cMin),
        mod: mMin + rng() * (mMax - mMin),
        index: rng() * (iMax * 0.5),
        fitness: 0,
        detectedStart: -1,
        detectedEnd: -1
    }));
}

/**
 * Evaluates a candidate motor genome using genuine auditory self-feedback:
 * synthesizes its FM output, runs autocorrelation on start and end slices,
 * and scores how closely its perceived voice matches the target syllable.
 */
export function evaluateCandidate(candidate, target, sampleRate = DEFAULT_CONFIG.sampleRate, config = DEFAULT_CONFIG) {
    const evalDurMs = Math.max(120, Math.min(350, target.duration || 200));
    const audioData = synthesizeFMBuffer(candidate, sampleRate, evalDurMs);

    // Sample sustained start & end windows (skipping the 0-amplitude attack/release edges)
    const winLen = Math.min(2048, Math.floor(audioData.length * 0.4));
    const startOffset = Math.floor(audioData.length * 0.12);
    const endOffset = Math.max(startOffset + 1, Math.floor(audioData.length * 0.85) - winLen);

    const pStart = autoCorrelate(audioData.subarray(startOffset, startOffset + winLen), sampleRate, config);
    const pEnd = autoCorrelate(audioData.subarray(endOffset, endOffset + winLen), sampleRate, config);

    const safeStart = pStart === -1 ? 0 : pStart;
    const safeEnd = pEnd === -1 ? 0 : pEnd;
    const diffStart = Math.abs(safeStart - target.startPitch);
    const diffEnd = Math.abs(safeEnd - target.endPitch);

    let fitness = 10000 / (diffStart + diffEnd + 1);
    if (pStart === -1 || pEnd === -1) {
        fitness /= 10; // Severe penalty for unpitchable noise
    }

    const avgTarget = Math.max(1, (target.startPitch + target.endPitch) / 2);
    const matchPct = Math.max(0, Math.min(100, 100 - ((diffStart + diffEnd) / (2 * avgTarget)) * 100));

    return {
        ...candidate,
        fitness,
        detectedStart: pStart,
        detectedEnd: pEnd,
        matchPct
    };
}

/**
 * Performs elitist selection, plasticity-scaled mutation, and lifecycle aging decay.
 */
export function evolveGeneration(evaluatedPop, plasticity, config = DEFAULT_CONFIG, rng = Math.random) {
    const sorted = [...evaluatedPop].sort((a, b) => b.fitness - a.fitness);
    const best = sorted[0];
    const popSize = sorted.length;

    const cMin = config.carrierMin ?? DEFAULT_CONFIG.carrierMin;
    const cMax = config.carrierMax ?? DEFAULT_CONFIG.carrierMax;
    const mMin = config.modMin ?? DEFAULT_CONFIG.modMin;
    const mMax = config.modMax ?? DEFAULT_CONFIG.modMax;
    const iMin = config.indexMin ?? DEFAULT_CONFIG.indexMin;
    const iMax = config.indexMax ?? DEFAULT_CONFIG.indexMax;
    const decay = config.plasticityDecay ?? DEFAULT_CONFIG.plasticityDecay;

    const nextPopulation = [{ ...best }];
    for (let p = 1; p < popSize; p++) {
        const pitchRange = 500 * plasticity;
        nextPopulation.push({
            carrierStart: clamp(best.carrierStart + (rng() * 2 - 1) * pitchRange, cMin, cMax),
            carrierEnd: clamp(best.carrierEnd + (rng() * 2 - 1) * pitchRange, cMin, cMax),
            mod: clamp(best.mod + (rng() * 2 - 1) * (100 * plasticity), mMin, mMax),
            index: clamp(best.index + (rng() * 2 - 1) * (1.5 * plasticity), iMin, iMax),
            fitness: 0,
            detectedStart: -1,
            detectedEnd: -1
        });
    }

    return {
        best,
        nextPopulation,
        nextPlasticity: plasticity * decay
    };
}

/**
 * Runs complete multi-generation self-supervised training for one syllable.
 */
export function trainSyllable(target, options = {}, rng = Math.random) {
    const config = { ...DEFAULT_CONFIG, ...options };
    const popSize = config.populationSize;
    const generations = config.generations;
    const sampleRate = config.sampleRate;

    let population = createInitialPopulation(popSize, config, rng);
    let plasticity = config.initialPlasticity;
    const history = [];
    let best = null;

    for (let gen = 0; gen < generations; gen++) {
        const evaluated = population.map(ind => evaluateCandidate(ind, target, sampleRate, config));
        const step = evolveGeneration(evaluated, plasticity, config, rng);
        best = step.best;
        history.push({
            generation: gen + 1,
            plasticity,
            fitness: best.fitness,
            matchPct: best.matchPct,
            carrierStart: best.carrierStart,
            carrierEnd: best.carrierEnd
        });
        population = step.nextPopulation;
        plasticity = step.nextPlasticity;
    }

    const motorSyllable = {
        carrierStart: best.carrierStart,
        carrierEnd: best.carrierEnd,
        mod: best.mod,
        index: best.index,
        duration: target.duration,
        gapBefore: target.gapBefore ?? 0,
        matchPct: best.matchPct
    };

    return { best, motorSyllable, history };
}

/**
 * Creates top-level Myna / Mimus application state (STM + Learned Motor + LTM Songbook).
 */
export function createMynaState() {
    return {
        targetSequence: [],
        learnedMotorSequence: [],
        songbook: [],
        nextSongId: 1
    };
}

/**
 * Loads a preset call sequence into Short-Term Memory (targetSequence).
 */
export function loadPresetIntoState(state, presetId) {
    const preset = PRESET_CALLS[presetId];
    if (!preset) return false;
    state.targetSequence = preset.syllables.map(s => ({ ...s }));
    state.learnedMotorSequence = [];
    return true;
}

/**
 * Crystallizes the current learned sequence into Long-Term Memory (Songbook).
 */
export function saveLearnedSong(state, label = null) {
    if (!state.learnedMotorSequence.length) return null;
    const avgMatch =
        state.learnedMotorSequence.reduce((acc, s) => acc + (s.matchPct ?? 0), 0) /
        state.learnedMotorSequence.length;
    const id = state.nextSongId++;
    const cleanLabel = typeof label === 'string' && label.trim() ? label.trim() : `Learned Call #${id}`;
    const entry = {
        id,
        name: cleanLabel,
        syllables: state.learnedMotorSequence.map(s => ({ ...s })),
        target: state.targetSequence.map(s => ({ ...s })),
        avgMatchPct: avgMatch,
        createdAt: new Date().toISOString()
    };
    state.songbook.unshift(entry);
    return entry;
}

/**
 * Normalizes a single target syllable record defensively.
 */
function normalizeTargetSyllable(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const startPitch = Number(raw.startPitch);
    const endPitch = Number(raw.endPitch);
    if (!Number.isFinite(startPitch) || !Number.isFinite(endPitch)) return null;
    const duration = Number.isFinite(Number(raw.duration)) ? clamp(Number(raw.duration), 50, 10000) : 200;
    const gapBefore = Number.isFinite(Number(raw.gapBefore)) ? clamp(Number(raw.gapBefore), 0, 10000) : 0;
    return {
        startPitch: clamp(startPitch, 20, 8000),
        endPitch: clamp(endPitch, 20, 8000),
        duration,
        gapBefore
    };
}

/**
 * Normalizes a single learned FM motor syllable record defensively.
 */
function normalizeMotorSyllable(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const carrierStart = Number(raw.carrierStart);
    const carrierEnd = Number(raw.carrierEnd);
    if (!Number.isFinite(carrierStart) || !Number.isFinite(carrierEnd)) return null;
    const mod = Number.isFinite(Number(raw.mod)) ? clamp(Number(raw.mod), 0, 2000) : 40;
    const index = Number.isFinite(Number(raw.index)) ? clamp(Number(raw.index), 0, 10) : 0;
    const duration = Number.isFinite(Number(raw.duration)) ? clamp(Number(raw.duration), 50, 10000) : 200;
    const gapBefore = Number.isFinite(Number(raw.gapBefore)) ? clamp(Number(raw.gapBefore), 0, 10000) : 0;
    const matchPct = Number.isFinite(Number(raw.matchPct)) ? clamp(Number(raw.matchPct), 0, 100) : 0;
    return {
        carrierStart: clamp(carrierStart, 20, 8000),
        carrierEnd: clamp(carrierEnd, 20, 8000),
        mod,
        index,
        duration,
        gapBefore,
        matchPct
    };
}

/**
 * Defensively normalizes a persisted songbook payload (array or { songbook, nextSongId }).
 * Drops malformed entries, ensures unique integer IDs, and computes a safe nextSongId.
 */
export function normalizeSongbook(raw) {
    const rawList = Array.isArray(raw)
        ? raw
        : (raw && typeof raw === 'object' && Array.isArray(raw.songbook) ? raw.songbook : []);

    const usedIds = new Set();
    let maxId = 0;
    const songbook = [];

    for (let i = 0; i < rawList.length; i++) {
        const item = rawList[i];
        if (!item || typeof item !== 'object') continue;
        const syllables = Array.isArray(item.syllables)
            ? item.syllables.map(normalizeMotorSyllable).filter(Boolean)
            : [];
        if (syllables.length === 0) continue;

        let id = Number.isInteger(item.id) && item.id > 0 ? item.id : (maxId + 1);
        while (usedIds.has(id)) id++;
        usedIds.add(id);
        if (id > maxId) maxId = id;

        const target = Array.isArray(item.target)
            ? item.target.map(normalizeTargetSyllable).filter(Boolean)
            : [];

        const computedAvg = syllables.reduce((acc, s) => acc + s.matchPct, 0) / syllables.length;
        const avgMatchPct = Number.isFinite(Number(item.avgMatchPct))
            ? clamp(Number(item.avgMatchPct), 0, 100)
            : computedAvg;

        const name = typeof item.name === 'string' && item.name.trim()
            ? item.name.trim().slice(0, 120)
            : `Learned Call #${id}`;

        const createdAt = typeof item.createdAt === 'string' ? item.createdAt : null;

        songbook.push({
            id,
            name,
            syllables,
            target,
            avgMatchPct,
            ...(createdAt ? { createdAt } : {})
        });
    }

    const rawNext = raw && typeof raw === 'object' && Number.isInteger(raw.nextSongId) ? raw.nextSongId : 1;
    const nextSongId = Math.max(maxId + 1, rawNext, 1);

    return { songbook, nextSongId };
}

/**
 * Loads and normalizes the Long-Term Memory songbook from storage (guarded in try/catch).
 */
export function loadSongbookFromStorage(storage, key = SONGBOOK_STORAGE_KEY) {
    if (!storage || typeof storage.getItem !== 'function') {
        return { songbook: [], nextSongId: 1 };
    }
    try {
        const rawText = storage.getItem(key);
        if (!rawText) return { songbook: [], nextSongId: 1 };
        return normalizeSongbook(JSON.parse(rawText));
    } catch {
        return { songbook: [], nextSongId: 1 };
    }
}

/**
 * Saves state.songbook and state.nextSongId to storage (guarded in try/catch).
 */
export function saveSongbookToStorage(state, storage, key = SONGBOOK_STORAGE_KEY) {
    if (!storage || typeof storage.setItem !== 'function') return false;
    try {
        storage.setItem(key, JSON.stringify({
            version: 1,
            nextSongId: state.nextSongId,
            songbook: state.songbook
        }));
        return true;
    } catch {
        return false;
    }
}

/**
 * Renames a songbook entry by ID in state. Returns the updated entry or null.
 */
export function renameSongInState(state, songId, newName) {
    const trimmed = typeof newName === 'string' ? newName.trim().slice(0, 120) : '';
    if (!trimmed) return null;
    const entry = state.songbook.find(s => s.id === songId);
    if (!entry) return null;
    entry.name = trimmed;
    return entry;
}

/**
 * Deletes a songbook entry by ID from state. Returns true if an entry was removed.
 */
export function deleteSongFromState(state, songId) {
    const idx = state.songbook.findIndex(s => s.id === songId);
    if (idx === -1) return false;
    state.songbook.splice(idx, 1);
    return true;
}

/**
 * Exports a single songbook item as a formatted JSON string.
 */
export function exportSongToJson(song) {
    if (!song || typeof song !== 'object') return '{}';
    return JSON.stringify({
        version: 1,
        exportedAt: new Date().toISOString(),
        song: {
            id: song.id,
            name: song.name,
            avgMatchPct: song.avgMatchPct,
            syllables: song.syllables,
            target: song.target
        }
    }, null, 2);
}

function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}
