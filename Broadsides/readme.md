# Broadsides — Naval Combat

A 2D Age-of-Sail naval combat game where you command a blue frigate against an enemy red frigate, maneuvering with the shifting wind to line up devastating broadside volleys.

## How to Launch

From the root `vibe` repository directory, start the local HTTP server:

```bash
python server.py
```

Then open in your browser:

- **Direct URL**: `http://127.0.0.1:8080/Broadsides/` (or `http://127.0.0.1:8080/Broadsides/index.html`)

## Controls

| Key | Action |
| :--- | :--- |
| `A` / `Left Arrow` | Turn rudder left (port) |
| `D` / `Right Arrow` | Turn rudder right (starboard) |
| `W` / `Up Arrow` | Increase sail setting (`0/5` to `5/5`) |
| `S` / `Down Arrow` | Decrease sail setting (`5/5` to `0/5`) |
| `0` – `5` | Jump directly to sail setting `0/5` through `5/5` |
| `Space` | Fire port & starboard broadsides (3-second reload) |
| `R` | Restart battle |

## Gameplay Tips

- **Watch the Wind Rose** (bottom-left): Sailing with the wind gives maximum speed; sailing across the wind (reaching) gives moderate speed; sailing directly into the wind puts your ship *in irons* at crawl speed.
- **Line Up Broadsides**: Your cannons fire perpendicular to your hull (3 cannonballs from each side). Crossing the enemy's bow or sailing parallel gives clean hits.
- **Protect Your Sails**: Higher sail settings make you faster but slightly increase the chance enemy cannonballs tear your sails, reducing top speed.
- **Avoid Ramming**: Colliding hull-to-hull damages both ships and slows you down.
- **Win Condition**: Reduce the enemy frigate's hull to `0%` before yours sinks!
