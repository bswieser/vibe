# Project Velocity — User Manual (`readme.md`)

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/ProjectVelocity/** (or select **Project Velocity** from `vibe.htm`).

## Workflow
1. **Data Dropzone**: Paste market notes, movers, or fundamentals.
2. **Prompt Pad**: Choose **Morning Scan**, **Deep Dive**, or **Risk Analysis**. Your Dropzone text is merged automatically — click **Copy Prompt** to copy it to your clipboard.
3. **AI Analysis Output**: Paste and annotate your AI response (auto-saved locally).
4. **Watchlist & Action Log**: Add tickers with entry/target prices, click **BUY / SELL** to toggle between `WATCHING` and `ACTIVE`, or click `✕` to remove an entry. All state persists in browser `localStorage`.
