# Hockey: The Card Game — Technical Specification (`spec.md`)

## Overview

**Hockey: The Card Game** is a standalone browser implementation of the Newfoundland / Atlantic Canadian trick-matching card game for 2 or 4 players (two teams in 4-player play). It runs completely client-side with zero backend or build step, served as static files via the workspace `server.py`.

## File Structure

| Path | Role |
| --- | --- |
| `Hockey/index.html` | Canonical single-page application (UI, splash screen, Canvas card rendering, animations, integrated rules modal, in-game HUD). |
| `Hockey/hockey-engine.js` | Pure, zero-DOM ES module implementing all game state, deck/shuffle, face-off & round dealing, move resolution, scoring, overtime, Best-of-7 series, sprite coordinates, and AI. |
| `Hockey/cards.png` | 1041×691 card sprite sheet (13 ranks × 4 suits + row 4 col 0 card back; 80×110 px per card; suit row order `c, d, h, s`). |
| `Hockey/hockey.png` | 1024×1024 splash screen artwork. |
| `Hockey/tests/hockey-engine.test.mjs` | Node `node:test` unit test suite for `hockey-engine.js`. |
| `Hockey/tests/browser-smoke.mjs` | Headless Chromium/Edge CDP browser smoke test using `../../tests/cdp-harness.mjs`. |
| `Hockey/turf/` | Gitignored archive of all 18+ legacy `.htm` versions, `cards.htm`, `rules.htm`, and the obsolete `server/` prototype. |

## Game Rules (Newfoundland Hockey)

1. **Deck & Periods**:
   - Standard 52-card deck, fully collected and reshuffled before every period.
   - Regulation game lasts **3 periods**. Each period plays through all 52 cards (initial 4-card face-off pot + 48 cards dealt in 4-card hands: 6 rounds of 4 cards in 2-player, 3 rounds of 4 cards in 4-player).
2. **Teams & Seating**:
   - **2-Player (`1h1a`, `2h`, `2a`)**: Seat 0 (bottom, Team A) vs Seat 2 (top, Team B).
   - **4-Player (`1h1a_vs_2a`, `2h2a`, `4a`)**: Clockwise seats `0, 1, 2, 3`. Opposite players are teammates: Team A = seats `0 & 2`, Team B = seats `1 & 3`.
3. **Face-Off Deal**:
   - Dealer deals 4 rounds clockwise starting from `(dealerIndex + 1) % numPlayers`, dealing 1 card face down to each player and 1 card face up to the initial pot.
   - **Initial Pot Constraints**: No Jacks (`J`) and no duplicate ranks. Invalid draws are randomly reinserted into the deck and redrawn.
   - Player to the dealer's left leads first.
4. **Card Play & Outcomes (`evaluatePlayOutcome`)**:
   - Turn **always** advances clockwise after every play (a player never plays twice in a row).
   - **Jack (`J`)**: Always triggers a **Breakaway** (clears pot to discard pile, 0 points), even if played onto an empty pot or a 1-card pot. A Jack can never score.
   - **Score (Goal)**: Playing a non-Jack card matching the rank of the **only card** in the pot (`pot.length === 1`). Awards **+1 point** to the player's team and clears both cards to the discard pile.
   - **Breakaway (Rank Match)**: Playing a card matching the rank of the top card when `pot.length >= 2`. Clears the entire pot to the discard pile with **0 points**.
   - **Add**: Any non-matching non-Jack card is placed on top of the pot.
5. **Re-Deals & End of Period**:
   - When all players' hands are empty and cards remain in the deck, 4 new cards are dealt clockwise from `(dealerIndex + 1) % numPlayers`.
   - When all hands and the deck are empty, any cards left in the pot are cleared to the discard pile and the period ends.
   - Dealer rotates clockwise (`(dealerIndex + 1) % numPlayers`) between periods.
6. **Overtime ("Sudden Death") & Best-of-7 Series**:
   - After Period 3, the higher-scoring team wins the game.
   - If tied after Period 3, play enters **Sudden Death Overtime** (`OT1`, `OT2`, ...). The first team to score a single point immediately wins the game. If an OT period ends scoreless, another OT period begins with the next clockwise dealer.
   - At game end, the **losing team** deals the next game in the series, preferring the player on the losing team with the lowest `dealCount`.
   - First team to **4 game wins** wins the 7-game series.

## AI Difficulty Levels (`chooseAIMove`)

All AI card counting uses only publicly seen cards from the current period (`state.seenCards`) plus that AI's own hand (no peeking, no double-counting):
- **Easy**: Plays a scoring match, then a rank breakaway, then any Jack, otherwise a random card.
- **Medium**: Plays a scoring match, rank breakaway, or Jack on `pot.length >= 2`; otherwise leads the non-Jack card with fewest remaining unseen copies using 75% memory (`memoryFactor = 0.75`).
- **Expert**: Plays a scoring match, rank breakaway, or Jack on `pot.length >= 1` (forcing the next opponent to lead into an empty pot); otherwise leads the safest non-Jack card with full 100% card-counting memory (`memoryFactor = 1.0`).

## UI Layout & Keyboard Shortcuts

- **Left Side Panels**: Period-by-period tally scorecard (`Prd 1, 2, 3, OT*` + Total) and Best-of-7 Series tracker (per-game `✔` win marks + active `►` indicator).
- **Center Board**: Responsive CSS Grid seating 2 or 4 players around the central `#pot` with live pot status prompt. All 4 seats remain visible across desktop and narrow viewports.
- **Top-Right HUD**: Speed toggle (`Normal` / `Fast`), Peek/Debug toggle, Rules modal, Main Menu return, and live turn message box.
- **Bottom-Right**: Layered visual deck indicator with remaining card count badge.
- **Keyboard**: `` ` `` toggles Debug Peek mode (reveals all hands + card tooltips), `!` triggers the 52-card fireworks celebration, `Escape` closes the Rules modal, `Enter`/`Space` plays a focused card.

## Verification & Test Commands

Run from workspace root (`D:\Arlene\vibe`):

```bash
# Pure engine unit tests (node:test)
node --test Hockey/tests/*.test.mjs

# Headless Chromium/Edge CDP browser smoke test
node Hockey/tests/browser-smoke.mjs
```
