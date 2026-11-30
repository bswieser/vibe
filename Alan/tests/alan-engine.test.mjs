import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    EMOTIONS,
    EMOTION_LIST,
    DEMO_TRACKS,
    calculateEnergy,
    calculateSpectralFlux,
    calculateSpectralEntropy,
    getDominantFrequency,
    getNoteFromFrequency,
    isSynthesizable,
    computeRealtimeMetrics,
    analyzeAcousticFrame,
    createInitialFaceState,
    computeFaceState,
    getFaceSvgPaths,
    createMemoryState,
    rememberInstruments,
    clearMemory,
    generateDreamSequence
} from '../alan-engine.js';

describe('ALAN Engine - DSP & Note Math', () => {
    it('exports all 7 canonical emotions and 4 demo tracks', () => {
        assert.deepEqual(EMOTION_LIST, [
            'Neutral', 'Happy', 'Excited', 'Sad', 'Confused', 'Surprised', 'Disgusted'
        ]);
        assert.equal(DEMO_TRACKS.length, 4);
    });

    it('calculates energy, spectral flux, and spectral entropy accurately', () => {
        const silent = new Uint8Array(64);
        assert.equal(calculateEnergy(silent), 0);
        assert.equal(calculateSpectralEntropy(silent), 0);

        const flat = new Uint8Array(64).fill(100);
        assert.equal(calculateEnergy(flat), 100);
        // Uniform spectrum has maximum entropy -> tonal clarity near 0
        assert.ok(calculateSpectralEntropy(flat) < 0.01);

        // Single tonal peak has near-zero entropy -> tonal clarity near 1
        const pureTone = new Uint8Array(64);
        pureTone[20] = 250;
        assert.ok(calculateSpectralEntropy(pureTone) > 0.99);

        // Spectral flux between two frames
        const prev = new Uint8Array([10, 20, 30, 40]);
        const curr = new Uint8Array([20, 10, 50, 40]);
        assert.equal(calculateSpectralFlux(curr, prev), (10 + 10 + 20 + 0) / 4);
    });

    it('detects dominant frequency and converts frequencies to musical notes', () => {
        const sampleRate = 44100;
        const fftBins = 1024;
        const binWidth = sampleRate / (fftBins * 2); // ~21.533 Hz
        const targetBin = Math.round(440 / binWidth); // ~20

        const spectrum = new Uint8Array(fftBins);
        spectrum[targetBin] = 220;
        const freq = getDominantFrequency(spectrum, sampleRate);
        assert.ok(Math.abs(freq - 440) < binWidth, `Expected ~440Hz, got ${freq}`);

        // Below magnitude threshold returns 0
        const quiet = new Uint8Array(fftBins);
        quiet[targetBin] = 30;
        assert.equal(getDominantFrequency(quiet, sampleRate), 0);

        // Exact A4 = 440Hz -> MIDI 69, A4, 0 cents
        const a4 = getNoteFromFrequency(440);
        assert.deepEqual(a4, { noteName: 'A', octave: 4, midi: 69, cents: 0 });

        // Middle C (~261.63Hz) -> MIDI 60, C4
        const c4 = getNoteFromFrequency(261.625565);
        assert.equal(c4.noteName, 'C');
        assert.equal(c4.octave, 4);
        assert.equal(c4.midi, 60);

        assert.equal(getNoteFromFrequency(0), null);
        assert.equal(getNoteFromFrequency(-50), null);
    });

    it('classifies synthesizable vs sampled shadow instruments', () => {
        assert.equal(isSynthesizable('Kick Drum'), true);
        assert.equal(isSynthesizable('Rhodes Piano'), true);
        assert.equal(isSynthesizable('Bass Guitar'), true);
        assert.equal(isSynthesizable('Ambient Pad'), true);
        assert.equal(isSynthesizable('Flute'), true);
        assert.equal(isSynthesizable('Vocals'), false);
        assert.equal(isSynthesizable('Glitch FX'), false);
        assert.equal(isSynthesizable('Crowd Cheering'), false);
    });
});

describe('ALAN Engine - Offline Heuristic Classifier', () => {
    it('classifies silence, excited, sad, surprised, confused, disgusted, and happy frames', () => {
        const silent = analyzeAcousticFrame({ energy: 2, stability: 98, harmony: 50 });
        assert.equal(silent.emotion, EMOTIONS.Neutral);
        assert.equal(silent.instruments.length, 0);

        const excited = analyzeAcousticFrame({
            energy: 78,
            stability: 76,
            harmony: 68,
            vocalEnergy: 30,
            flux: 8,
            bands: { bass: 75, mids: 68, highs: 62 }
        });
        assert.equal(excited.emotion, EMOTIONS.Excited);
        assert.ok(excited.instruments.includes('Kick Drum'));
        assert.ok(excited.thought.length > 5);

        const sad = analyzeAcousticFrame({
            energy: 22,
            stability: 84,
            harmony: 66,
            flux: 2,
            bands: { bass: 30, mids: 45, highs: 10 }
        });
        assert.equal(sad.emotion, EMOTIONS.Sad);

        const happy = analyzeAcousticFrame({
            energy: 48,
            stability: 78,
            harmony: 72,
            flux: 4,
            bands: { bass: 45, mids: 55, highs: 40 }
        });
        assert.equal(happy.emotion, EMOTIONS.Happy);

        const disgusted = analyzeAcousticFrame({
            energy: 52,
            stability: 55,
            harmony: 16,
            flux: 10,
            bands: { bass: 40, mids: 55, highs: 50 }
        });
        assert.equal(disgusted.emotion, EMOTIONS.Disgusted);
        assert.ok(disgusted.instruments.includes('Glitch FX'));

        const confused = analyzeAcousticFrame({
            energy: 50,
            stability: 28,
            harmony: 45,
            flux: 18,
            bands: { bass: 45, mids: 48, highs: 52 }
        });
        assert.equal(confused.emotion, EMOTIONS.Confused);

        const history = [{ energy: 15 }, { energy: 18 }, { energy: 16 }, { energy: 17 }];
        const surprised = analyzeAcousticFrame({
            energy: 68,
            stability: 60,
            harmony: 55,
            flux: 12,
            bands: { bass: 60, mids: 55, highs: 50 }
        }, null, history);
        assert.equal(surprised.emotion, EMOTIONS.Surprised);
        assert.ok(surprised.musicalFeatures.includes('Sudden Drop'));
    });

    it('computes full realtime metrics snapshot from FFT buffers', () => {
        const fft = new Uint8Array(1024);
        for (let i = 0; i < 20; i++) fft[i] = 160;
        fft[20] = 240;
        const m = computeRealtimeMetrics(fft, null, 44100);
        assert.ok(m.energy > 0);
        assert.ok(m.harmony > 0);
        assert.ok(m.bands.bass > 20);
        assert.ok(m.dominantFreq > 350 && m.dominantFreq < 500);
        assert.ok(m.note !== null);
    });
});

describe('ALAN Engine - Face Physics & Shadow Memory / Dream', () => {
    it('steps face physics smoothly and produces valid SVG paths', () => {
        let face = createInitialFaceState();
        for (let i = 0; i < 15; i++) {
            face = computeFaceState(face, EMOTIONS.Excited, 80, 75, 65, i * 0.1);
        }
        assert.ok(face.browY < -3, 'Excited emotion should raise eyebrows (negative browY)');
        assert.ok(face.mouthCurve > 0.4, 'Excited emotion should produce a smile curve');
        assert.ok(face.mouthOpen > 0.4, 'Vocal energy should open the mouth');
        assert.ok(face.pupilSize > 5, 'High energy should dilate pupils');

        const paths = getFaceSvgPaths(face);
        assert.ok(paths.mouthPath.startsWith('M '));
        assert.ok(paths.leftEyePath.startsWith('M '));
        assert.ok(paths.rightEyePath.startsWith('M '));
        assert.ok(paths.leftBrowPath.startsWith('M '));
        assert.ok(paths.rightBrowPath.startsWith('M '));
        assert.ok(paths.pupilRadius >= 1);

        let surprised = createInitialFaceState();
        for (let i = 0; i < 15; i++) {
            surprised = computeFaceState(surprised, EMOTIONS.Surprised, 50, 80, 0, i * 0.1);
        }
        assert.ok(surprised.eyeOpen > 1.3, 'Surprised emotion should widen eyes');
        assert.ok(surprised.browY < -8, 'Surprised emotion should raise brows strongly');
    });

    it('manages instrument/shadow memory immutably and generates dream sequences', () => {
        const m0 = createMemoryState();
        const m1 = rememberInstruments(m0, ['Rhodes Piano', 'Kick Drum', 'Vocals'], { basePitch: 293.66, now: 1000 });
        assert.equal(m0.instruments.length, 0, 'Original memory state should remain immutable');
        assert.deepEqual(m1.instruments, ['Rhodes Piano', 'Kick Drum', 'Vocals']);
        assert.equal(m1.shadows['Rhodes Piano'].synthesizable, true);
        assert.equal(m1.shadows['Vocals'].synthesizable, false);
        assert.equal(m1.shadows['Vocals'].basePitch, 293.66);

        // Deduplicates and increments count
        const m2 = rememberInstruments(m1, ['Vocals'], { now: 2000 });
        assert.equal(m2.instruments.length, 3);
        assert.equal(m2.shadows['Vocals'].count, 2);

        // Dream sequence respects emotion scale and remembered instruments
        let seed = 0.25;
        const detRng = () => {
            seed = (seed * 9301 + 49297) % 233280;
            return seed / 233280;
        };
        const dream = generateDreamSequence(EMOTIONS.Sad, m2, 12, detRng);
        assert.equal(dream.emotion, EMOTIONS.Sad);
        assert.equal(dream.scaleName, 'minor');
        assert.ok(dream.events.length > 0);
        assert.ok(dream.events.some(e => e.type === 'melody'));

        const cleared = clearMemory();
        assert.deepEqual(cleared, { instruments: [], shadows: {} });
    });
});
