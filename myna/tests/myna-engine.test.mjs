import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    SONGBOOK_STORAGE_KEY,
    DEFAULT_CONFIG,
    PRESET_CALLS,
    autoCorrelate,
    synthesizeFMBuffer,
    createRecorderState,
    processPitchSample,
    finalizeRecording,
    evaluateCandidate,
    trainSyllable,
    createMynaState,
    loadPresetIntoState,
    saveLearnedSong,
    normalizeSongbook,
    loadSongbookFromStorage,
    saveSongbookToStorage,
    renameSongInState,
    deleteSongFromState,
    exportSongToJson
} from '../myna-engine.js';

function makeSeededRng(seed = 42) {
    let s = seed >>> 0;
    return () => {
        s = (1664525 * s + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function makeSineWave(freqHz, sampleRate = 44100, length = 2048, amplitude = 0.5) {
    const buf = new Float32Array(length);
    for (let i = 0; i < length; i++) {
        buf[i] = Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * amplitude;
    }
    return buf;
}

describe('Myna / Mimus AI v2 Engine', () => {
    it('autoCorrelate accurately detects pure sine pitches and rejects silence/invalid inputs', () => {
        const sr = 44100;
        for (const targetHz of [440, 880, 1320, 1760]) {
            const wave = makeSineWave(targetHz, sr, 2048);
            const detected = autoCorrelate(wave, sr);
            assert.ok(
                Math.abs(detected - targetHz) < 6,
                `Expected ~${targetHz} Hz, got ${detected} Hz`
            );
        }

        // Silent, empty, and tiny buffers must cleanly return -1 (never NaN or Infinity)
        assert.equal(autoCorrelate(new Float32Array(2048), sr), -1);
        assert.equal(autoCorrelate(new Float32Array(0), sr), -1);
        assert.equal(autoCorrelate(new Float32Array(10).fill(0.5), sr), -1);
        assert.equal(autoCorrelate(null, sr), -1);
    });

    it('synthesizeFMBuffer produces audible glissando measurable by autoCorrelate', () => {
        const sr = 44100;
        const buf = synthesizeFMBuffer(
            { carrierStart: 600, carrierEnd: 1200, mod: 50, index: 0 },
            sr,
            240
        );
        assert.ok(buf.length >= 4096);

        const win = 2048;
        const startHz = autoCorrelate(buf.subarray(Math.floor(buf.length * 0.12), Math.floor(buf.length * 0.12) + win), sr);
        const endHz = autoCorrelate(buf.subarray(Math.floor(buf.length * 0.85) - win, Math.floor(buf.length * 0.85)), sr);

        assert.ok(startHz > 550 && startHz < 900, `Unexpected start pitch: ${startHz}`);
        assert.ok(endHz > 950 && endHz < 1300, `Unexpected end pitch: ${endHz}`);
        assert.ok(endHz > startHz + 200, `Expected rising glissando, got ${startHz} -> ${endHz}`);
    });

    it('segments multi-syllable cadence with gaps and flushes final syllable on stop', () => {
        const rec = createRecorderState(0);
        // Syllable 1: 100ms..220ms rising 500 -> 700 Hz
        processPitchSample(rec, 500, 100);
        processPitchSample(rec, 600, 140);
        processPitchSample(rec, 650, 180);
        processPitchSample(rec, 700, 220);

        // Silence > 100ms commits syllable 1
        const committed = processPitchSample(rec, -1, 350);
        assert.ok(committed, 'Should commit syllable after silence debounce');
        assert.equal(rec.syllables.length, 1);
        assert.equal(committed.gapBefore, 0);
        assert.ok(committed.endPitch > committed.startPitch);

        // Syllable 2 starts at 500ms (after gap) and is still active when recording stops at 680ms
        processPitchSample(rec, 1200, 500);
        processPitchSample(rec, 1100, 560);
        processPitchSample(rec, 950, 620);
        const all = finalizeRecording(rec, 680);

        assert.equal(all.length, 2, 'finalizeRecording must flush active final syllable');
        assert.ok(all[1].gapBefore > 0, 'Second syllable should record non-zero gapBefore');
        assert.ok(all[1].startPitch > all[1].endPitch, 'Second syllable should capture descending slide');
    });

    it('evaluateCandidate scores closer pitch trajectory significantly higher than far pitch', () => {
        const target = { startPitch: 800, endPitch: 1200, duration: 220, gapBefore: 0 };
        const close = evaluateCandidate({ carrierStart: 805, carrierEnd: 1195, mod: 40, index: 0.1 }, target);
        const far = evaluateCandidate({ carrierStart: 1800, carrierEnd: 400, mod: 40, index: 0.1 }, target);

        assert.ok(close.fitness > far.fitness * 3, `Expected close (${close.fitness}) >> far (${far.fitness})`);
        assert.ok(close.matchPct > 85, `Expected high matchPct, got ${close.matchPct}`);
    });

    it('trainSyllable improves fitness via auditory self-feedback and decays plasticity', () => {
        const target = PRESET_CALLS.catcall.syllables[0];
        const rng = makeSeededRng(1337);
        const result = trainSyllable(target, { populationSize: 12, generations: 8 }, rng);

        assert.equal(result.history.length, 8);
        assert.ok(result.history[7].plasticity < result.history[0].plasticity, 'Plasticity must decay over generations');
        assert.ok(
            result.history[7].fitness >= result.history[0].fitness,
            'Elitist evolution must never lose best fitness'
        );
        assert.ok(result.motorSyllable.matchPct >= 75, `Expected converged match >= 75%, got ${result.motorSyllable.matchPct}`);
    });

    it('loads presets and saves crystallized songs into Long-Term Memory songbook', () => {
        const state = createMynaState();
        assert.equal(loadPresetIntoState(state, 'nonexistent'), false);
        assert.equal(loadPresetIntoState(state, 'robin'), true);
        assert.equal(state.targetSequence.length, 3);

        const rng = makeSeededRng(99);
        state.learnedMotorSequence = state.targetSequence.map((s) =>
            trainSyllable(s, { populationSize: 8, generations: 4 }, rng).motorSyllable
        );

        const saved = saveLearnedSong(state, 'Two-Tone Robin');
        assert.ok(saved);
        assert.equal(saved.name, 'Two-Tone Robin');
        assert.equal(state.songbook.length, 1);
        assert.equal(saved.syllables.length, 3);
        assert.ok(saved.avgMatchPct > 0);
    });

    it('normalizes, persists, renames, exports, and deletes Songbook items safely', () => {
        const mem = new Map();
        const storage = {
            getItem: (k) => (mem.has(k) ? mem.get(k) : null),
            setItem: (k, v) => mem.set(k, String(v))
        };

        // Corrupted JSON and throwing storage degrade cleanly
        mem.set(SONGBOOK_STORAGE_KEY, '{broken json');
        assert.deepEqual(loadSongbookFromStorage(storage), { songbook: [], nextSongId: 1 });
        const brokenStorage = {
            getItem() { throw new Error('blocked'); },
            setItem() { throw new Error('quota'); }
        };
        assert.deepEqual(loadSongbookFromStorage(brokenStorage), { songbook: [], nextSongId: 1 });
        assert.equal(saveSongbookToStorage(createMynaState(), brokenStorage), false);

        // Normalization drops invalid entries, deduplicates IDs, and computes nextSongId
        const normalized = normalizeSongbook({
            songbook: [
                null,
                { id: 1, name: 'Empty', syllables: [] },
                {
                    id: 5,
                    name: '  Dawn Whistle  ',
                    syllables: [{ carrierStart: 700, carrierEnd: 1400, mod: 40, index: 0.5, duration: 200, gapBefore: 0, matchPct: 92 }],
                    target: [{ startPitch: 700, endPitch: 1400, duration: 200, gapBefore: 0 }]
                },
                {
                    id: 5, // duplicate ID must be reassigned
                    name: '',
                    syllables: [{ carrierStart: 900, carrierEnd: 600, duration: 180, matchPct: 84 }]
                }
            ]
        });
        assert.equal(normalized.songbook.length, 2);
        assert.equal(normalized.songbook[0].id, 5);
        assert.equal(normalized.songbook[0].name, 'Dawn Whistle');
        assert.equal(normalized.songbook[1].id, 6);
        assert.equal(normalized.songbook[1].name, 'Learned Call #6');
        assert.equal(normalized.nextSongId, 7);

        // Save -> load round-trip + rename + export + delete
        const state = createMynaState();
        state.songbook = normalized.songbook;
        state.nextSongId = normalized.nextSongId;

        assert.equal(renameSongInState(state, 5, '   '), null);
        assert.equal(renameSongInState(state, 999, 'Nope'), null);
        const renamed = renameSongInState(state, 5, 'Morning Call');
        assert.equal(renamed?.name, 'Morning Call');

        const exported = JSON.parse(exportSongToJson(renamed));
        assert.equal(exported.song.name, 'Morning Call');
        assert.equal(exported.song.syllables.length, 1);

        assert.equal(saveSongbookToStorage(state, storage), true);
        const reloaded = loadSongbookFromStorage(storage);
        assert.equal(reloaded.songbook.length, 2);
        assert.equal(reloaded.songbook[0].name, 'Morning Call');

        assert.equal(deleteSongFromState(state, 999), false);
        assert.equal(deleteSongFromState(state, 5), true);
        assert.equal(state.songbook.length, 1);
        assert.equal(state.songbook[0].id, 6);
    });
});
