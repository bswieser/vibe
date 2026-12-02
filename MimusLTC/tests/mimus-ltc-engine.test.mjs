import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    CONTROL_RATE_HZ,
    TUTOR_PRESETS,
    getPresetById,
    hzToNormPitch,
    normPitchToHz,
    encodeMotorFrame,
    decodeMotorFrame,
    extractAcousticFrame,
    MimusLtcBrain
} from '../mimus-ltc-engine.js';

describe('Mimus-LTC Engine — Encoding & Presets', () => {
    it('round-trips pitch & 7-channel motor frames accurately', () => {
        for (const hz of [110, 220, 440, 880, 1760]) {
            const back = normPitchToHz(hzToNormPitch(hz));
            assert.ok(Math.abs(back - hz) < 0.05, `Expected ${hz}, got ${back}`);
        }
        const vec = encodeMotorFrame({ pitchHz: 520, amp: 0.85, f1Hz: 560, f2Hz: 1860, f3Hz: 2560, voicing: 0.95, timbre: 0.5 });
        const dec = decodeMotorFrame(vec);
        assert.ok(Math.abs(dec.pitchHz - 520) < 0.5);
        assert.ok(Math.abs(dec.f1Hz - 560) < 1.0);
        assert.ok(Math.abs(dec.f2Hz - 1860) < 2.0);
        assert.ok(Math.abs(dec.f3Hz - 2560) < 2.0);
    });

    it('provides 9 tutor presets spanning whistle, music, and formant speech heads', () => {
        assert.equal(TUTOR_PRESETS.length, 9);
        assert.equal(TUTOR_PRESETS.filter(p => p.head === 'whistle').length, 3);
        assert.equal(TUTOR_PRESETS.filter(p => p.head === 'music').length, 3);
        assert.equal(TUTOR_PRESETS.filter(p => p.head === 'speech').length, 3);
        for (const p of TUTOR_PRESETS) {
            const frames = p.buildFrames();
            assert.ok(frames.length >= 40, `${p.id} should produce >= 40 frames`);
            assert.equal(frames[0].length, 7);
        }
    });
});

describe('Mimus-LTC Engine — LTC ODE Dynamics & FORCE RLS Learning', () => {
    it('maintains bounded liquid potentials and adapts effective tau_eff under synaptic drive', () => {
        const brain = new MimusLtcBrain({ numNeurons: 48, seed: 42 });
        const restTau = brain.getAverageTauEff();
        for (let i = 0; i < 60; i++) {
            const out = brain.step(i / 59, null, { tempoScale: 1.0 });
            assert.equal(out.length, 7);
            for (let m = 0; m < 7; m++) assert.ok(Number.isFinite(out[m]) && out[m] >= 0 && out[m] <= 1);
        }
        const activeTau = brain.getAverageTauEff();
        assert.ok(activeTau < restTau, `Active synaptic influx should shrink tau_eff (${activeTau.toFixed(3)} < ${restTau.toFixed(3)})`);
    });

    it('FORCE RLS training achieves high closed-loop autonomous fidelity across Whistle, Music & Formant Speech', () => {
        const testIds = ['cat-call', 'blues-riff', 'speech-hello'];
        for (const id of testIds) {
            const brain = new MimusLtcBrain({ numNeurons: 64, seed: 2026 });
            const preset = getPresetById(id);
            const target = preset.buildFrames();

            const before = brain.evaluateAutonomous(target);
            const trained = brain.trainSequence(target, { epochs: 5, resetBeforeTrain: true });

            assert.ok(trained.rmse < before.rmse * 0.25, `${id}: FORCE must slash RMSE dramatically (before=${before.rmse.toFixed(4)}, after=${trained.rmse.toFixed(4)})`);
            assert.ok(trained.fidelity >= 75, `${id}: expected >= 75% closed-loop fidelity, got ${trained.fidelity}%`);
            assert.equal(trained.rollout.length, target.length);
        }
    });

    it('tau-Tempo Warp scales playback duration smoothly while preserving pitch range', () => {
        const brain = new MimusLtcBrain({ numNeurons: 64, seed: 77 });
        const target = getPresetById('cat-call').buildFrames();
        brain.trainSequence(target, { epochs: 4 });

        const normal = brain.generateAutonomous(target.length, { tempoScale: 1.0 });
        const slow = brain.generateAutonomous(target.length, { tempoScale: 0.5 });
        const fast = brain.generateAutonomous(target.length, { tempoScale: 2.0 });

        assert.ok(slow.length > normal.length * 1.8, '0.5x tempo should nearly double frame count');
        assert.ok(fast.length < normal.length * 0.6, '2.0x tempo should roughly halve frame count');

        const avgPitch = (frames) => {
            const active = frames.filter(f => f[1] > 0.25);
            return active.reduce((s, f) => s + f[0], 0) / Math.max(1, active.length);
        };
        assert.ok(Math.abs(avgPitch(slow) - avgPitch(normal)) < 0.12, 'Tempo warp must preserve average pitch contour');
    });

    it('exports and reloads crystallized Elder engrams cleanly for Songbook persistence', () => {
        const brainA = new MimusLtcBrain({ numNeurons: 48, seed: 999 });
        const target = getPresetById('speech-pretty-bird').buildFrames();
        const trained = brainA.trainSequence(target, { epochs: 4 });
        const engram = brainA.exportEngram({ name: 'Pretty Bird', head: 'speech', durationSteps: target.length, targetFrames: target });

        const brainB = new MimusLtcBrain({ numNeurons: 48, seed: 1 });
        assert.equal(brainB.loadEngram(JSON.parse(JSON.stringify(engram))), true);
        const evalB = brainB.evaluateAutonomous(target);
        assert.ok(Math.abs(evalB.rmse - trained.rmse) < 0.015, `Reloaded engram must reproduce identical autonomous rollout (orig=${trained.rmse.toFixed(4)}, reloaded=${evalB.rmse.toFixed(4)})`);
    });
});

describe('Mimus-LTC Engine — Auditory Ear Feature Extractor', () => {
    it('recovers fundamental pitch and formant peaks from synthetic audio buffers', () => {
        const sampleRate = 44100;
        const N = 1024;
        const timeDomain = new Float32Array(N);
        const testHz = 440;
        for (let i = 0; i < N; i++) {
            timeDomain[i] = 0.22 * Math.sin(2 * Math.PI * testHz * i / sampleRate);
        }
        const freqData = new Uint8Array(512);
        const binHz = sampleRate / 1024;
        freqData[Math.round(550 / binHz)] = 220;  // F1 ~550 Hz
        freqData[Math.round(1850 / binHz)] = 200; // F2 ~1850 Hz
        freqData[Math.round(2600 / binHz)] = 160; // F3 ~2600 Hz

        const feat = extractAcousticFrame(timeDomain, freqData, sampleRate, 0.02);
        assert.ok(Math.abs(feat.pitchHz - testHz) < 18, `Expected pitch ~440 Hz, got ${feat.pitchHz.toFixed(1)}`);
        assert.ok(Math.abs(feat.f1Hz - 550) < 55, `Expected F1 ~550 Hz, got ${feat.f1Hz.toFixed(1)}`);
        assert.ok(Math.abs(feat.f2Hz - 1850) < 55, `Expected F2 ~1850 Hz, got ${feat.f2Hz.toFixed(1)}`);
        assert.ok(Math.abs(feat.f3Hz - 2600) < 55, `Expected F3 ~2600 Hz, got ${feat.f3Hz.toFixed(1)}`);
        assert.ok(feat.voicing > 0.7, 'Pure sine wave should classify as strongly voiced');
        assert.equal(feat.vector.length, 7);
    });
});
