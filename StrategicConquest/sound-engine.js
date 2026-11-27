/**
 * @file sound-engine.js
 * @description Procedural Web Audio API sound subsystem for Strategic Conquest.
 * Synthesizes tank treads, aircraft jet/prop whooshes, naval wakes, submarine sonar pings,
 * combat impacts, scaled Strategic Bomber white-noise blasts, and retro chimes with zero external assets.
 */

const MUTE_STORAGE_KEY = 'strategic_conquest_sound_muted_v1';

export class SoundEngine {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.whiteNoiseBuffer = null;
        this.brownNoiseBuffer = null;
        this.muted = this._loadMutePref();
        this.volume = 0.35;
        this._lastPlayTime = new Map();
    }

    _loadMutePref() {
        try {
            return localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
        } catch {
            return false;
        }
    }

    _saveMutePref() {
        try {
            localStorage.setItem(MUTE_STORAGE_KEY, String(this.muted));
        } catch {}
    }

    /**
     * Must be called during or after a user gesture to unlock Web Audio in browsers.
     */
    unlock() {
        if (this.muted) return false;
        if (typeof window === 'undefined') return false;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;

        if (!this.ctx) {
            try {
                this.ctx = new AudioCtx();
                const compressor = this.ctx.createDynamicsCompressor();
                compressor.threshold.value = -14;
                compressor.knee.value = 18;
                compressor.ratio.value = 6;
                compressor.attack.value = 0.005;
                compressor.release.value = 0.15;

                this.masterGain = this.ctx.createGain();
                this.masterGain.gain.value = this.muted ? 0 : this.volume;
                this.masterGain.connect(compressor);
                compressor.connect(this.ctx.destination);

                this._createNoiseBuffers();
            } catch {
                return false;
            }
        }

        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        return this.ctx.state === 'running' || this.ctx.state === 'suspended';
    }

    _createNoiseBuffers() {
        const sr = this.ctx.sampleRate;
        const length = sr * 2; // 2 seconds reusable noise

        // White noise buffer
        this.whiteNoiseBuffer = this.ctx.createBuffer(1, length, sr);
        const wData = this.whiteNoiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
            wData[i] = Math.random() * 2 - 1;
        }

        // Brown/red low-frequency noise buffer (great for tank rumble & deep blasts)
        this.brownNoiseBuffer = this.ctx.createBuffer(1, length, sr);
        const bData = this.brownNoiseBuffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
            const white = Math.random() * 2 - 1;
            bData[i] = (lastOut + 0.04 * white) / 1.04;
            lastOut = bData[i];
            bData[i] *= 3.2;
        }
    }

    setMuted(muted) {
        this.muted = Boolean(muted);
        this._saveMutePref();
        if (this.masterGain && this.ctx) {
            this.masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);
        }
        return this.muted;
    }

    toggleMute() {
        const next = this.setMuted(!this.muted);
        if (!next) this.unlock();
        return next;
    }

    _canPlay(key, minGapMs = 60) {
        if (this.muted || !this.ctx || !this.masterGain) return false;
        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        const now = performance.now();
        const prev = this._lastPlayTime.get(key) || 0;
        if (now - prev < minGapMs) return false;
        this._lastPlayTime.set(key, now);
        return true;
    }

    /**
     * Plays a domain-specific movement sound, optionally scheduled at a slight delay
     * so multi-tile animations play rhythmic steps in sync with the canvas.
     * @param {string} unitType - 'ARMY', 'FIGHTER', 'BOMBER', 'SUBMARINE', 'TRANSPORT', etc.
     * @param {number} [delaySec=0] - Delay from now in seconds.
     * @param {boolean} [isAutoPlay=false] - Quieter/sparser during Auto Play.
     */
    playMove(unitType, delaySec = 0, isAutoPlay = false) {
        if (!this.unlock()) return;
        const gap = isAutoPlay ? 130 : 45;
        if (delaySec === 0 && !this._canPlay(`move:${unitType}`, gap)) return;

        const t0 = this.ctx.currentTime + Math.max(0, Math.min(delaySec, 0.9));
        const gainScale = isAutoPlay ? 0.45 : 1.0;

        if (unitType === 'ARMY') {
            this._playTankRoll(t0, gainScale);
        } else if (unitType === 'FIGHTER' || unitType === 'BOMBER') {
            this._playAircraftWhoosh(t0, unitType === 'BOMBER', gainScale);
        } else if (unitType === 'SUBMARINE') {
            this._playSubmarineMove(t0, gainScale);
        } else {
            this._playShipWake(t0, gainScale);
        }
    }

    _playTankRoll(t0, gainScale) {
        const dur = 0.095;
        // Filtered tread rumble
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.brownNoiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(160, t0);
        filter.Q.value = 1.4;

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.45 * gainScale, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

        noise.connect(filter);
        filter.connect(g);
        g.connect(this.masterGain);
        noise.start(t0, Math.random() * 1.2, dur);

        // Low engine/track clatter pulse
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(68, t0);
        osc.frequency.linearRampToValueAtTime(52, t0 + dur);
        const og = this.ctx.createGain();
        og.gain.setValueAtTime(0.001, t0);
        og.gain.linearRampToValueAtTime(0.12 * gainScale, t0 + 0.015);
        og.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(og);
        og.connect(this.masterGain);
        osc.start(t0);
        osc.stop(t0 + dur);
    }

    _playAircraftWhoosh(t0, isHeavy, gainScale) {
        const dur = isHeavy ? 0.14 : 0.10;
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.whiteNoiseBuffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(isHeavy ? 420 : 1150, t0);
        filter.frequency.exponentialRampToValueAtTime(isHeavy ? 210 : 520, t0 + dur);
        filter.Q.value = isHeavy ? 2.0 : 1.6;

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.24 * gainScale, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

        noise.connect(filter);
        filter.connect(g);
        g.connect(this.masterGain);
        noise.start(t0, Math.random() * 1.2, dur);
    }

    _playShipWake(t0, gainScale) {
        const dur = 0.13;
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.whiteNoiseBuffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(520, t0);
        filter.frequency.exponentialRampToValueAtTime(280, t0 + dur);
        filter.Q.value = 0.9;

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.22 * gainScale, t0 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

        noise.connect(filter);
        filter.connect(g);
        g.connect(this.masterGain);
        noise.start(t0, Math.random() * 1.2, dur);
    }

    _playSubmarineMove(t0, gainScale) {
        // Soft underwater current + iconic faint sonar ping
        const dur = 0.12;
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.brownNoiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(210, t0);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.22 * gainScale, t0 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        noise.connect(filter);
        filter.connect(g);
        g.connect(this.masterGain);
        noise.start(t0, Math.random() * 1.2, dur);

        // Sonar ping (rate-limited so consecutive steps don't over-ping)
        if (this._canPlay('sonar_ping', 420)) {
            const osc = this.ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(1320, t0);
            const pg = this.ctx.createGain();
            pg.gain.setValueAtTime(0.001, t0);
            pg.gain.linearRampToValueAtTime(0.11 * gainScale, t0 + 0.008);
            pg.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.32);
            osc.connect(pg);
            pg.connect(this.masterGain);
            osc.start(t0);
            osc.stop(t0 + 0.34);
        }
    }

    /**
     * Combat impact sound (cannon burst + outcome feedback).
     */
    playCombat(outcome = 'attacker_win') {
        if (!this.unlock() || !this._canPlay('combat', 90)) return;
        const t0 = this.ctx.currentTime;

        // Cannon / artillery punch (filtered white noise + bass thump)
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.whiteNoiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, t0);
        filter.frequency.exponentialRampToValueAtTime(140, t0 + 0.22);

        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.55, t0);
        ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
        noise.connect(filter);
        filter.connect(ng);
        ng.connect(this.masterGain);
        noise.start(t0, Math.random() * 1.0, 0.25);

        const thump = this.ctx.createOscillator();
        thump.type = 'triangle';
        thump.frequency.setValueAtTime(150, t0);
        thump.frequency.exponentialRampToValueAtTime(38, t0 + 0.18);
        const tg = this.ctx.createGain();
        tg.gain.setValueAtTime(0.45, t0);
        tg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
        thump.connect(tg);
        tg.connect(this.masterGain);
        thump.start(t0);
        thump.stop(t0 + 0.21);

        if (outcome === 'draw' || outcome === 'defender_win') {
            // Metallic deflection / repel ping
            const clank = this.ctx.createOscillator();
            clank.type = 'square';
            clank.frequency.setValueAtTime(outcome === 'draw' ? 740 : 320, t0 + 0.06);
            clank.frequency.exponentialRampToValueAtTime(180, t0 + 0.22);
            const cg = this.ctx.createGain();
            cg.gain.setValueAtTime(0.12, t0 + 0.06);
            cg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.23);
            clank.connect(cg);
            cg.connect(this.masterGain);
            clank.start(t0 + 0.06);
            clank.stop(t0 + 0.24);
        }
    }

    /**
     * Massive Strategic Bomber white-noise shockwave & rumble, scaled to blastSize (3x3, 4x4, 5x5...).
     */
    playBomb(blastSize = 3) {
        if (!this.unlock() || !this._canPlay('bomb', 120)) return;
        const t0 = this.ctx.currentTime;
        const dur = Math.min(1.5, 0.75 + (blastSize - 3) * 0.22);

        // 1. Sharp full-spectrum white-noise blast crack
        const crack = this.ctx.createBufferSource();
        crack.buffer = this.whiteNoiseBuffer;
        const cg = this.ctx.createGain();
        cg.gain.setValueAtTime(0.75, t0);
        cg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
        crack.connect(cg);
        cg.connect(this.masterGain);
        crack.start(t0, 0, 0.14);

        // 2. Sweeping roaring white-noise explosion body
        const roar = this.ctx.createBufferSource();
        roar.buffer = this.whiteNoiseBuffer;
        const rFilter = this.ctx.createBiquadFilter();
        rFilter.type = 'lowpass';
        rFilter.frequency.setValueAtTime(2200, t0);
        rFilter.frequency.exponentialRampToValueAtTime(85, t0 + dur);
        rFilter.Q.value = 1.2;

        const rg = this.ctx.createGain();
        rg.gain.setValueAtTime(0.65, t0 + 0.02);
        rg.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        roar.connect(rFilter);
        rFilter.connect(rg);
        rg.connect(this.masterGain);
        roar.start(t0, Math.random() * 0.4, dur);

        // 3. Deep sub-bass detonation drop
        const sub = this.ctx.createOscillator();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(105, t0);
        sub.frequency.exponentialRampToValueAtTime(24, t0 + dur * 0.85);
        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.6, t0);
        sg.gain.exponentialRampToValueAtTime(0.001, t0 + dur * 0.9);
        sub.connect(sg);
        sg.connect(this.masterGain);
        sub.start(t0);
        sub.stop(t0 + dur);
    }

    playCityCapture(playerSuccess) {
        if (!this.unlock() || !this._canPlay('capture', 120)) return;
        const t0 = this.ctx.currentTime;
        const notes = playerSuccess ? [523.25, 659.25, 783.99] : [392.0, 311.13];
        notes.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t0 + idx * 0.09);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.001, t0 + idx * 0.09);
            g.gain.linearRampToValueAtTime(0.24, t0 + idx * 0.09 + 0.015);
            g.gain.exponentialRampToValueAtTime(0.001, t0 + idx * 0.09 + 0.2);
            osc.connect(g);
            g.connect(this.masterGain);
            osc.start(t0 + idx * 0.09);
            osc.stop(t0 + idx * 0.09 + 0.22);
        });
    }

    playUnitProduced() {
        if (!this.unlock() || !this._canPlay('produce', 180)) return;
        const t0 = this.ctx.currentTime;
        [440, 587.33].forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t0 + idx * 0.07);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.14, t0 + idx * 0.07);
            g.gain.exponentialRampToValueAtTime(0.001, t0 + idx * 0.07 + 0.14);
            osc.connect(g);
            g.connect(this.masterGain);
            osc.start(t0 + idx * 0.07);
            osc.stop(t0 + idx * 0.07 + 0.15);
        });
    }

    playGameOver(result) {
        if (!this.unlock()) return;
        const t0 = this.ctx.currentTime;
        const notes = result === 'draw'
            ? [440.0, 392.0, 440.0]
            : result
                ? [523.25, 659.25, 783.99, 1046.5]
                : [392.0, 349.23, 311.13, 261.63];
        notes.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t0 + idx * 0.14);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.26, t0 + idx * 0.14);
            g.gain.exponentialRampToValueAtTime(0.001, t0 + idx * 0.14 + 0.35);
            osc.connect(g);
            g.connect(this.masterGain);
            osc.start(t0 + idx * 0.14);
            osc.stop(t0 + idx * 0.14 + 0.36);
        });
    }
}
