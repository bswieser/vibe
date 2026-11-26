# Hockey: The Card Game

Play the classic Newfoundland / Atlantic Canadian trick-matching card game right in your browser — solo against AI, teamed up with an AI partner, pass-and-play with friends, or watching AI-vs-AI matchups across a full Best-of-7 series.

## Quick Start

1. From the workspace root, start the local static server:
   ```bash
   python server.py
   ```
2. Open your browser to:
   ```
   http://127.0.0.1:8080/Hockey/
   ```
3. Click (or press any key) to skip the splash screen, choose your **Game Mode** and **AI Difficulties**, and click **Start New Series**.

## Game Modes

- **1 Human vs 1 AI** — Classic 2-player head-to-head.
- **2 Humans (Pass & Play)** — Local 2-player mode; hands automatically hide between turns.
- **1 Human & 1 AI vs 2 AI** — 4-player team game (you and your opposite partner are Team A vs Team B).
- **2 Humans vs 2 AI** — Local 2-human team against 2 AI opponents.
- **2 AI / 4 AI Players (Watch)** — Spectator mode with all hands visible face up.

## How to Play

- **Face-Off**: Each period uses a freshly shuffled 52-card deck. Everyone gets 4 cards, and 4 unique non-Jack cards start face-up in the center pot.
- **Taking Turns**: Click a glowing card in your hand (or focus it with `Tab` and press `Enter`/`Space`) to play it onto the pot. Play always rotates clockwise — nobody ever goes twice in a row.
- **Scoring a Goal (+1 pt)**: Match the rank of the **only card** in the pot (`1 card` in pot → match its rank). Both cards clear and your team scores!
- **Breakaway (Clear Pot, 0 pts)**:
  - Match the top card when the pot has **2 or more cards**, **OR**
  - Play a **Jack (`J`)** at any time (even on an empty pot). Jacks always clear the pot and can never score.
- **Periods, Overtime & Series**:
  - When everyone's hand empties, 4 fresh cards are dealt until the deck runs out — that's 1 period.
  - Most points after **3 periods** wins the game.
  - Tied after 3 periods? **Sudden Death Overtime** — first point wins!
  - First team to win **4 games** wins the **7-game series**.

## Controls & Shortcuts

| Control / Key | Action |
| --- | --- |
| Click card / `Enter` or `Space` | Play selected card on your turn |
| **Speed: Normal / Fast** button | Toggle brisk animation & AI turn speed |
| **Peek: Off / On** button or `` ` `` | Reveal all players' hands & hover card tooltips |
| **Rules** button | Open the Official Rules & Strategy modal (`Esc` to close) |
| **Menu** button | Return to the Game Setup menu at any time |
| `!` key | Trigger the 52-card victory fireworks animation |

## Running Tests

```bash
node --test Hockey/tests/*.test.mjs
node Hockey/tests/browser-smoke.mjs
```
