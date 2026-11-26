# Wizard's Quest (3rd Edition)

A browser-playable adaptation of Avalon Hill's **Wizard's Quest (3rd Edition)** board game set across the 6 regions, 36 territories, and 8 castles of **Marnon**.

## Features
- **2–4 Players (Human or AI)**: Play solo against AI opponents, local hot-seat multiplayer, or any mix.
- **Classic Setup or Quick Start**: Step through Castle Claim → Orc Invasion → Territory Claim → Secret Treasure Hiding → Initial Reinforcements, or click **Quick Start (Auto-Setup to Turn 1)** to jump straight into the action.
- **Full World Phases**: Automated Orc growth & frenzy, roaming Dragon attacks, and Wizard reinforcement blessings each round.
- **3rd Edition Die-Range Combat**: Accounts for unit counts (up to 4), Heroes (`+1`), Sorcerers (`+2`), Forest/Mountain terrain (`+1`), Castles (`+2`), and Bridges/Great Tunnel (`+2`).
- **Petition Deck**: Authentic turn-start Petition cards adapted from the original `cards.xml`.
- **Interactive SVG Map over Board Art**: Hover or click any region to inspect territory names, terrain modifiers, and garrisons; fine-tune overlay alignment and opacity via the collapsible Calibration panel.

## Running Locally
Serve the repository root with Python (`python server.py`) and open:
```
http://127.0.0.1:8000/WizardsQuest/index.html
```

## Running Tests
```bash
# Headless pure-engine unit tests
node WizardsQuest/tests/wizardsquest-engine.test.mjs

# Headless Chromium CDP browser smoke test
node WizardsQuest/tests/browser-smoke.mjs
```

## Files
- `index.html` — Game UI, SVG renderer, and setup/game-over modals.
- `wizardsquest-engine.js` — Pure zero-DOM game rules engine and AI controller.
- `wizardsquest.png` — Marnon map backdrop image.
- `Wizard's_Quest_Rulebook_3rd_Edition.pdf` — Original 3rd Edition rulebook reference.
- `spec.md` — Gameplay and engine specification.
- `vers.md` — Version archaeology covering the 2015 Java prototype and `wq1`–`wq7`.
- `turf/` — Archived historical prototypes (`wq1`–`wq7`, Java/XML sources, IDE files).
