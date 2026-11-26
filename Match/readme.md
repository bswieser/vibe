# Badminton Match Scheduler — User Manual (`readme.md`)

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/Match/** (or select **Match** from `vibe.htm`).

## How to Use
1. **Setup Teams**: Add 2 to 10 teams. Hover any team row to rename or remove it before starting.
2. **Generate Match Schedule**: Click **Generate Match Schedule** to create a full round-robin schedule where every team plays every other team once.
3. **Record Results**: Click a team button inside any match card to mark them as the winner. Click the highlighted winner again to clear/toggle the result.
4. **Live Standings & Champion**: Standings update immediately (`P` Played, `W` Wins, `L` Losses). Once all matches are completed, the champion banner appears automatically.
5. **Reset Tournament**: Use the **Reset Tournament** button to clear match progress and return to the setup phase (your teams list is preserved). Progress persists automatically in your browser's `localStorage`.
