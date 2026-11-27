# Myna / Mimus AI — TODO & Done-ness Review

- **Status**: `Playable — Needs Persistence & Audio Lab Controls`
- **Type**: Tool (Self-Supervised Bio-Audio Vocal Mimicry Simulator)
- **Requirements / Design Spec Needed?**: **YES — Audio Lab v2 Scope Spec Needed**
  > Define v2 feature priorities:
  > 1. **Persistent Songbook & Export**: Save crystallized songs to `localStorage`, add rename/delete, and support JSON / `.wav` export.
  > 2. **Interactive A/B Lab Controls**: Play Tutor target audio alongside learned Mimicry, expose mic noise-gate threshold & GA generation/plasticity sliders, and allow cancelling active training/playback.
  > 3. **Custom Editing**: Optional interactive pitch-contour drawing or multi-pass refinement training.

## Bugs & Missing Lab Features
- [ ] **"Long-Term Memory" Songbook is volatile (`myna-engine.js`)**: `state.songbook` exists only in RAM—refreshing the page erases every learned song, and there are no rename, delete, or export actions.
- [ ] **Cannot play Tutor Presets / Target sequence**: Users can hear the learned FM mimicry (`4. Mimic`), but have no **Play Tutor** button to audibly A/B compare the target call against the bird's learned mimicry.
- [ ] **Locked DSP/GA parameters & no Stop/Cancel**: `volumeThreshold` (`0.03`), `populationSize` (`12`), `generations` (`8`), and `plasticityDecay` (`0.6`) are hardcoded in `DEFAULT_CONFIG`, and there is no Cancel button while `isBusy === true` during Babbling or Mimic playback.
- [ ] **UI & playback bugs (`index.html`)**:
  - `renderSongbook()` interpolates `${song.name}` unescaped into `innerHTML`.
  - After playing a Songbook item, `playLearnedSequence()` restores `state.targetSequence = prevTarget` *before* the final `drawSequence(...)`, painting the wrong blue target ghost behind the played song.
  - `FMSynth.playLive` caps its promise timeout at `1500ms`, risking audio overlap on longer sequences.

## What Already Works
- Zero-CDN offline 4-module pipeline (`myna-engine.js` + `index.html`): bounded-lag autocorrelation pitch detector with parabolic interpolation, syllable cadence/glissando segmentation, pure mathematical 2-op FM synthesizer, self-listening genetic algorithm with plasticity decay, 3 mic-free **Tutor Presets**, live Canvas pitch-contour visualization, and live Web Audio FM playback.
