# Project Velocity — TODO & Done-ness Review

- **Status**: `Work-in-Progress / Incomplete`
- **Type**: Tool (Investment Research & Prompt Workbench)
- **Requirements / Design Spec Needed?**: **YES — Formal Product & Workflow Spec Required**
  > `spec.md` is currently a 24-line stub with a 1-sentence overview and directory tree—no data schema, workflow contract, or definition of done. A formal product spec must decide:
  > 1. **Manual Workbench vs. Connected App**: Stay a 100% local offline research/prompt scratchpad **vs.** integrate live market-data feeds and/or BYOK LLM API calls directly from the UI.
  > 2. **Watchlist & Trade Data Schema**: Required fields (ticker, entry, stop-loss, target, position size, R:R ratio, realized P&L) and validation rules.
  > 3. **Real Action Log & Research Archive**: Timestamped trade/decision audit log, multi-session research notes history, Markdown rendering for pasted AI responses, custom prompt template CRUD, and CSV/JSON backup export/import.

## Critical Gaps & Incomplete Features
- [ ] **Uninterpolated `[Ticker Symbol]` placeholders**: `deep-dive` and `risk-analysis` prompt templates (`velocity-engine.js`) contain literal `[Ticker Symbol]` strings with no active-ticker selector or substitution logic.
- [ ] **Hardcoded mock sample watchlist**: Initializes with fake `XYZ` (`$151.10` / `$165.00`) and `ABC` (`--` / `$95.50`) rows.
- [ ] **Missing "Action Log"**: Despite being labeled *"Velocity Watchlist & Action Log"*, clicking `BUY`/`SELL` only toggles row status between `WATCHING` and `ACTIVE`—there is **no timestamped action/trade history log**, no stop-loss, and no P&L or risk/reward calculation.
- [ ] **Rudimentary AI Output & Watchlist editing**: `#ai-output` is a raw `contenteditable` div seeded with literal `"Awaiting analysis..."` (no Markdown rendering, doesn't auto-clear placeholder); watchlist rows cannot be edited in place, allow duplicate tickers, and accept unvalidated strings for prices.
- [ ] **Offline breakage**: `index.html` loads Tailwind CSS (`cdn.tailwindcss.com`) and Google Fonts externally, collapsing styling completely offline.

## Polish & Tech Debt
- [ ] Replace Tailwind/Google Fonts CDN links with self-contained CSS for offline reliability.
- [ ] Add JSON/CSV export & import for watchlist, action log, and saved research sessions.
- [ ] Add custom prompt template creation/editing and Markdown preview for AI analysis output.

## What Already Works
- Clean 4-panel workbench layout (`Data Dropzone`, `Prompt Pad`, `AI Analysis Output`, `Watchlist`) backed by headless `VelocityState` (`velocity-engine.js`), automatic `localStorage['project_velocity_v1']` persistence, `{{DATA}}` template merging, and one-click `Copy Prompt`.
