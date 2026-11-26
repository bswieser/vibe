# Colossal Cave Adventure (Homage)

A retro JavaScript text-adventure homage to the classic *Colossal Cave Adventure*. Explore the forest and well house, gather your gear, unlock the steel grate, and venture into the pitch-black caverns below.

## Running Locally
Start the local Vibe server from the repository root:
```bash
python server.py
```
Then open:
- `http://127.0.0.1:8080/ColossalCave/`

## Controls & Commands
- **Move**: `GO NORTH`, `GO EAST`, `GO DOWN` — or shorthand `N`, `S`, `E`, `W`, `U`, `D`
- **Inspect**: `LOOK` (or `L`), `EXAMINE <object>` (or `X <object>`), `READ <object>`
- **Items**: `TAKE <item>` (or `GET`), `DROP <item>`, `INVENTORY` (or `I`), `USE <item>`
- **Lamp**: `LIGHT LAMP` / `TURN ON LAMP`, `EXTINGUISH LAMP` / `TURN OFF LAMP`
- **Grate**: `UNLOCK GRATE WITH KEYS`, `LOCK GRATE`, `OPEN GRATE`, `CLOSE GRATE`
- **Utility**: `HELP`, `RESTART`
- **Keyboard shortcuts**: Press `Enter` to submit, and `ArrowUp` / `ArrowDown` to recall previous commands.

## Gameplay Tips
- Start by reading the weathered flyer on the building door and heading east into the Well House.
- Take both the keys and the brass lamp before climbing down through the grate — the caverns are pitch black without light!
- Keep an eye on the wall notes deep underground for a classic magic word.
