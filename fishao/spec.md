# FishAO (Fishing Game AO) — Technical Specification (`spec.md`)

## 1. Overview
FishAO is an HTML5 Canvas timing-and-tension fishing game. Players cast a fishing line into the water, wait for a fish to bite, and battle hooked fish for 10 seconds by counter-pulling left or right to keep a moving red tension indicator inside the fish's green sweet spot.

## 2. Project Layout
```
fishao/
├── index.html                  # Self-contained UI, Canvas 2D renderer, keyboard/pointer controls
├── fishao-engine.js            # Pure headless state machine & physics engine (zero DOM dependencies)
├── tests/
│   ├── fishao-engine.test.mjs  # Node.js unit tests (node:test)
│   └── browser-smoke.mjs       # Headless Chromium CDP end-to-end smoke test
├── spec.md                     # Technical specification
├── vers.md                     # Version archaeology & bug-fix log
├── readme.md                   # User manual
└── turf/                       # Archived original fiahao.htm, game.js, style.css & IDE files (gitignored)
```

## 3. State Machine & Mechanics
- **States**: `IDLE → CASTING → WAITING_FOR_BITE → FIGHTING_FISH → CAUGHT | LOST → IDLE` (with `WAITING_FOR_BITE → IDLE` on a `NO_BITE` roll).
- **Fish Roster**:
  | Fish | Size | Strength | Points | Sweet Spot Width |
  | :--- | :--- | :---: | :---: | :---: |
  | Minnow | Small | 2 | 10 | 100 px |
  | Bass | Medium | 5 | 50 | 70 px |
  | Tuna | Large | 8 | 100 | 40 px |
- **Bite Probability**: 70% chance (`biteChance = 0.7`) after waiting 1.8–4.2 seconds.
- **Fight Tension Physics**:
  - Fish pulls with `strength * pullDirection` and reverses direction every 0.5–2.0 seconds.
  - Player counter-pulls with `playerPullDirection * strength * 1.35`, giving a net `+0.35 * strength` control advantage when actively opposing the fish.
  - Indicator position advances by `netForce * dt * 20`, clamped to `[0, 200]`.
  - When the 10-second `fightTimer` reaches `0`, if the indicator lies inside `[sweetSpotPos, sweetSpotPos + sweetSpotWidth]`, the fish is `CAUGHT` (+points, +streak); otherwise `LOST` (streak reset).

## 4. Verification
```bash
node --test fishao/tests/fishao-engine.test.mjs
node fishao/tests/browser-smoke.mjs
```
