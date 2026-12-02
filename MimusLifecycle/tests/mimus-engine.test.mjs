import test from 'node:test';
import assert from 'node:assert/strict';
import {
    DEFAULT_CONFIG,
    NEURON_STATES,
    SYNTHETIC_STIMULI,
    LifecycleNeuron,
    MimusNetwork,
    createSeededRng,
    generateStimulusSpectrum
} from '../mimus-engine.js';

test('MimusNetwork initializes 16 SCOUT neurons on a circle', () => {
    const net = new MimusNetwork({}, { rng: createSeededRng(42), width: 800, height: 600 });
    assert.equal(net.neurons.length, 16);
    assert.equal(net.config.binsUsed, DEFAULT_CONFIG.binsUsed);
    const stats = net.getStats();
    assert.equal(stats.counts.SCOUT, 16);
    assert.equal(stats.counts.LEARNING, 0);
    assert.equal(stats.counts.ELDER, 0);

    // Every neuron should have initial weights in [0, 0.1] and distinct radial coordinates
    const positions = new Set(net.neurons.map(n => `${Math.round(n.x)},${Math.round(n.y)}`));
    assert.equal(positions.size, 16);
    for (const n of net.neurons) {
        assert.equal(n.state, NEURON_STATES.SCOUT);
        assert.equal(n.plasticity, 1.0);
        assert.ok(n.getPeakWeight() <= 0.1);
    }
});

test('LifecycleNeuron cosine similarity handles match, orthogonal, and zero inputs', () => {
    const n = new LifecycleNeuron(0, 0, 0, 8, () => 0);
    n.weights.set([1, 0, 0, 0, 0, 0, 0, 0]);
    assert.ok(Math.abs(n.process([1, 0, 0, 0, 0, 0, 0, 0]) - 1.0) < 1e-6);
    assert.equal(n.process([0, 1, 0, 0, 0, 0, 0, 0]), 0);
    assert.equal(n.process([0, 0, 0, 0, 0, 0, 0, 0]), 0);
});

test('Noise Gate blocks learning below threshold and holds attention with hysteresis', () => {
    const net = new MimusNetwork({ noiseGate: 0.05, attentionHoldFrames: 4 }, { rng: createSeededRng(7) });
    const spec = generateStimulusSpectrum('harmonic-chord');

    // Below noise gate -> no learning
    for (let i = 0; i < 10; i++) {
        const res = net.step(spec, 0.01);
        assert.equal(res.isGateOpen, false);
        assert.equal(res.isAttending, false);
        assert.equal(res.learned, false);
    }
    assert.equal(net.totalLearningSteps, 0);

    // Open gate for 1 frame -> attention stays open for hysteresis hold frames
    const openRes = net.step(spec, 0.2);
    assert.equal(openRes.isGateOpen, true);
    assert.equal(openRes.isAttending, true);
    assert.equal(openRes.learned, true);

    const holdRes = net.step(spec, 0.01);
    assert.equal(holdRes.isGateOpen, false);
    assert.equal(holdRes.isAttending, true);
});

test('Lifecycle maturation SCOUT -> LEARNING -> ELDER and novelty recruitment', () => {
    const net = new MimusNetwork(
        { agingRate: 0.02, noveltyThreshold: 0.75, noiseGate: 0.05 },
        { rng: createSeededRng(99) }
    );

    const chordSpec = generateStimulusSpectrum('harmonic-chord');

    // Drive enough frames for a neuron to transition SCOUT -> LEARNING -> ELDER
    let sawLearning = false;
    let firstElderId = null;
    for (let i = 0; i < 60; i++) {
        const res = net.step(chordSpec, 0.22);
        if (res.winnerState === NEURON_STATES.LEARNING) sawLearning = true;
        if (res.winnerState === NEURON_STATES.ELDER && firstElderId === null) {
            firstElderId = res.winnerId;
        }
    }
    assert.equal(sawLearning, true, 'Expected neuron to pass through LEARNING state');
    assert.notEqual(firstElderId, null, 'Expected a neuron to crystallize into ELDER');

    const elder = net.neurons[firstElderId];
    assert.equal(elder.state, NEURON_STATES.ELDER);
    assert.ok(elder.plasticity < 0.2);

    // Elder should recognize the same chord without recruiting a brand-new neuron
    const matchRes = net.step(chordSpec, 0.22);
    assert.equal(matchRes.winnerId, firstElderId);
    assert.equal(matchRes.event.type, 'elder-match');

    // Present an orthogonal high-frequency spectrum -> novelty must recruit a different non-Elder neuron
    const highSpec = new Float32Array(net.config.binsUsed);
    highSpec[95] = 0.95;
    highSpec[96] = 0.9;
    highSpec[105] = 0.85;
    const novRes = net.step(highSpec, 0.22);
    assert.notEqual(novRes.winnerId, firstElderId, 'Novel stimulus should recruit a non-Elder neuron');
    assert.equal(novRes.learned, true);
});

test('Top-24 partial extraction caps at 24 and sorts descending with valid frequencies', () => {
    const n = new LifecycleNeuron(3, 0, 0, 128, () => 0);
    for (let i = 10; i < 60; i++) {
        n.weights[i] = 0.15 + ((i - 10) / 50) * 0.85;
    }
    const partials = n.extractPartials({
        sampleRate: 44100,
        fftSize: 2048,
        partialThreshold: 0.1,
        maxSynthesisPartials: 24
    });
    assert.equal(partials.length, 24);
    for (let i = 1; i < partials.length; i++) {
        assert.ok(partials[i - 1].amp >= partials[i].amp, 'Partials must be sorted descending');
    }
    assert.equal(partials[0].freqIdx, 59);
    assert.ok(Math.abs(partials[0].freq - 59 * (44100 / 2048)) < 1e-6);
});

test('killSilence prunes weak synapses, resets silent neurons, preserves strong Elders, and calibrates gate', () => {
    const net = new MimusNetwork({ noiseGate: 0.04 }, { rng: createSeededRng(123) });

    // Neuron 0: strong learned Elder with weak tail weights
    const n0 = net.neurons[0];
    n0.state = NEURON_STATES.ELDER;
    n0.plasticity = 0.1;
    n0.age = 300;
    n0.weights.fill(0.05);
    n0.weights[20] = 0.9;
    n0.weights[30] = 0.8;
    n0.weights[40] = 0.7;

    // Neuron 1: weak/silent accidental learner
    const n1 = net.neurons[1];
    n1.state = NEURON_STATES.LEARNING;
    n1.plasticity = 0.6;
    n1.age = 120;
    n1.weights.fill(0.08);

    const report = net.killSilence({ ambientRms: 0.06 });
    assert.ok(report.prunedSynapses > 100);
    assert.equal(report.resetNeurons, 1);
    assert.equal(n0.state, NEURON_STATES.ELDER, 'Strong Elder must survive killSilence');
    assert.ok(Math.abs(n0.weights[20] - 0.9) < 1e-6);
    assert.equal(n0.weights[5], 0, 'Weak synapses on surviving Elder should be zeroed');
    assert.equal(n1.state, NEURON_STATES.SCOUT, 'Weak silent neuron should reset to SCOUT');
    assert.ok(report.newNoiseGate >= 0.075, 'Noise gate should rise above ambientRms');
});

test('layoutNeurons preserves learned weights on resize while reset clears them', () => {
    const net = new MimusNetwork({ agingRate: 0.05 }, { rng: createSeededRng(5), width: 600, height: 400 });
    const spec = generateStimulusSpectrum('dual-formant');
    for (let i = 0; i < 15; i++) net.step(spec, 0.25);

    const beforeSteps = net.totalLearningSteps;
    assert.ok(beforeSteps > 0);
    const learnedNeuron = net.neurons.find(n => n.state !== NEURON_STATES.SCOUT);
    assert.ok(learnedNeuron);
    const savedPeak = learnedNeuron.getPeakWeight();

    net.layoutNeurons(1000, 700);
    assert.equal(learnedNeuron.getPeakWeight(), savedPeak, 'Resize layout must preserve learned weights');
    assert.equal(net.totalLearningSteps, beforeSteps);

    net.reset(1000, 700);
    assert.equal(net.getStats().counts.SCOUT, 16);
    assert.equal(net.totalLearningSteps, 0);
});

test('All 4 built-in synthetic stimuli produce valid normalized spectra', () => {
    assert.equal(SYNTHETIC_STIMULI.length, 4);
    for (const stim of SYNTHETIC_STIMULI) {
        const spec = generateStimulusSpectrum(stim.id, { timeSec: 0.05 });
        assert.equal(spec.length, DEFAULT_CONFIG.binsUsed);
        let peak = 0;
        for (let i = 0; i < spec.length; i++) {
            assert.ok(spec[i] >= 0 && spec[i] <= 1, `${stim.id} bin ${i} out of [0,1]`);
            if (spec[i] > peak) peak = spec[i];
        }
        assert.ok(peak > 0.4, `${stim.id} should have strong spectral peak > 0.4`);
    }
});

test('computeRmsFromTimeDomain returns 0 for silence (128) and >0 for waveform', () => {
    const silent = new Uint8Array(256).fill(128);
    assert.equal(MimusNetwork.computeRmsFromTimeDomain(silent), 0);

    const wave = new Uint8Array(256);
    for (let i = 0; i < wave.length; i++) {
        wave[i] = Math.round(128 + 64 * Math.sin((i / 256) * Math.PI * 8));
    }
    const rms = MimusNetwork.computeRmsFromTimeDomain(wave);
    assert.ok(rms > 0.3 && rms < 0.4, `Expected sine RMS ~0.35, got ${rms}`);
});
