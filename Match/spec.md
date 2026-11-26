# Badminton Match Scheduler — Technical Specification (`spec.md`)

## 1. Overview
Round-robin tournament scheduler for 2–10 teams with inline team editing, Circle Method schedule generation (including automatic `BYE` handling for odd team counts), interactive winner selection, live standings, champion banner, and `localStorage` persistence.

## 2. Project Layout
```
Match/
├── index.html                # Tailwind UI, custom confirmation modal, localStorage wiring
├── match-engine.js           # Pure headless TournamentState, Circle Method scheduler & standings
├── tests/
│   ├── match-engine.test.mjs # Headless Node.js unit test suite
│   └── browser-smoke.mjs     # Automated Chromium CDP end-to-end smoke test
├── spec.md                   # Technical specification
├── vers.md                   # Version archaeology
├── readme.md                 # User manual
└── turf/                     # Archived original match.htm (gitignored)
```

## 3. Algorithms & Rules
- **Team Limits**: 2 to 10 teams; case-insensitive duplicate names rejected.
- **Schedule Generation**: Unbiased Fisher-Yates shuffle followed by the standard **Circle Method** (`N - 1` rounds for even `N`, `N` rounds with a dummy `BYE` for odd `N`), producing exactly `N × (N - 1) / 2` unique matches.
- **Standings Sort**: Wins descending → Losses ascending → Team name alphabetically.
- **Persistence**: Saved automatically under `localStorage['badminton_scheduler_v1']`.

## 4. Verification
```bash
node --test Match/tests/match-engine.test.mjs
node Match/tests/browser-smoke.mjs
```
