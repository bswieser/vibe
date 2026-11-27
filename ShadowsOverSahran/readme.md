# Shadows over Sahran — Tactical Demo

**Act 1: The Traitor's Return** — an isometric turn-based tactical RPG skirmish with an interactive Deduction Board, set in a gold-and-obsidian fantasy coastal village under assault by Blake the Traitor and the Black Dragon Boys.

## Features
- **Isometric 12×12 Tactical Grid**: Click champions to view BFS movement range, hover tiles for terrain/cover/unit stats, and fight in depth-sorted isometric view.
- **Two Playable Champions**:
  - **Kaelen (Warrior)** — *Power Cleave* (heavy melee) and *Bulwark* (fortified shield & 50% damage reduction).
  - **Mira (Mage)** — *Fireball* (long-range arcane blast) and *Arcane Shift* (tactical blink teleport bypassing cover).
- **Acid Splash & Destructible Cover**: Cultist *Acid Daggers* corrode adjacent barricades into sizzling acidic cover that ruptures into hazardous Acid Pools when destroyed.
- **Passive Reveal & Deduction Board**: Explore the battlefield to uncover 3 clues about Blake's betrayal, then link clue pairs on the Deduction Board to unlock narrative realizations and combat bonuses (*Acid Ward*, *Traitor's Tell*, *Tactical Surge*).
- **Offline-Ready & Deterministic**: Zero external CDN dependencies, pure zero-DOM game engine (`sahran-engine.js`) with optional `?seed=<number>` reproducibility.

## Controls
- **Left Click**: Select champion, move to gold-highlighted tile, or cast armed ability on highlighted target.
- **Tab**: Cycle between living champions.
- **1 / 2**: Activate or arm champion abilities (click an armed attack ability a second time to auto-target the nearest foe in range).
- **E**: End Turn.
- **D**: Toggle Deduction Board.
- **Esc**: Cancel armed ability or close Deduction Board.

## Running Locally
Serve the repository root with Python (`python server.py`) and open:
```
http://127.0.0.1:8000/ShadowsOverSahran/index.html
```

## Running Tests
```bash
# Pure zero-DOM engine unit tests (Node node:test)
node ShadowsOverSahran/tests/sahran-engine.test.mjs

# Headless Chromium CDP browser smoke test
node ShadowsOverSahran/tests/browser-smoke.mjs
```

## Files
- `index.html` — Offline-ready isometric Canvas UI, HUD, Deduction Board, and Game Over modal.
- `sahran-engine.js` — Pure zero-DOM tactical RPG engine with seeded RNG and AI.
- `spec.md` — Gameplay rules and engine specification.
- `vers.md` — Version archaeology from `myna/turf/patty.htm`.
- `turf/patty-original.htm` — Verbatim archive of the original prototype.
- `tests/sahran-engine.test.mjs` — Headless engine unit test suite.
- `tests/browser-smoke.mjs` — Headless Chromium CDP smoke test.
