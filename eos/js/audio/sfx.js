// E.O.S.: Earth Orbit Stations — 8-Bit Retro Web Audio Synthesizer (SID / Apple II feel)
window.EOS = window.EOS || {};

window.EOS.SFX = (function () {
  let ctx = null;
  let enabled = true;

  function getCtx() {
    if (!ctx && typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type, vol, delay, slideTo) {
    if (!enabled) return;
    const c = getCtx();
    if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol || 0.06, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.01);
  }

  return {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },

    click() {
      tone(660, 0.035, 'square', 0.04, 0);
    },
    rotate() {
      tone(440, 0.03, 'square', 0.04, 0);
      tone(587, 0.04, 'square', 0.04, 0.03);
    },
    dock() {
      tone(220, 0.06, 'triangle', 0.09, 0, 140);
      tone(520, 0.07, 'square', 0.05, 0.06);
      tone(780, 0.09, 'square', 0.04, 0.12);
    },
    error() {
      tone(170, 0.09, 'sawtooth', 0.06, 0, 110);
      tone(130, 0.12, 'sawtooth', 0.06, 0.09, 95);
    },
    cash() {
      tone(880, 0.05, 'square', 0.04, 0);
      tone(1175, 0.09, 'square', 0.05, 0.05);
    },
    launch() {
      tone(120, 0.25, 'sawtooth', 0.06, 0, 620);
      tone(240, 0.20, 'square', 0.04, 0.12, 880);
    },
    quarter() {
      const notes = [330, 440, 554, 659];
      notes.forEach((n, i) => tone(n, 0.07, 'square', 0.045, i * 0.065));
    },
    victory() {
      const notes = [523, 659, 784, 1046, 784, 1046];
      notes.forEach((n, i) => tone(n, i === 5 ? 0.3 : 0.09, 'square', 0.06, i * 0.09));
    }
  };
})();
