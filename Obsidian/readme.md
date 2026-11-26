# The Obsidian Labyrinth — User Manual (`readme.md`)

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/Obsidian/** in your browser (or launch **The Obsidian Labyrinth** from `vibe.htm`).

## How to Play
1. **Create Your Party (1–4 Adventurers)**:
   - Choose a party size and click **Set Party Size**.
   - Pick each adventurer's **Name**, **Race** (Human, Elf, Dwarf, Halfling), and **Class** (Warrior, Rogue, Mage, Cleric). For Humans, choose two distinct bonus stats (+1 each).
   - Click **Roll Ability Scores** (3d6) to preview the full character sheet, then click **Confirm Adventurer**.
   - Once every member is confirmed, click **Finalize Party & Start Adventure**.
2. **Oakhaven Village**:
   - **Enter the Obsidian Labyrinth**: Begin or resume exploring the dungeon.
   - **Visit The Stout Barrel Tavern**: Hear rumors and hints about the labyrinth.
   - **Rest & Heal**: Restore all party HP and MP for free.
   - **New Party**: Clear saved progress and roll a fresh party.
3. **Dungeon Exploration**:
   - Navigate with **W / A / S / D**, **Arrow keys**, or the on-screen movement buttons (**Move Forward**, **Turn Left**, **Turn Right**, **Move Backward**).
   - Watch the first-person viewport and fog-of-war mini-map (`@` You, `T` Chest, `F` Healing Spring, `G` Foe, `B` Obsidian Warden).
4. **Combat**:
   - On each adventurer's turn, choose **Attack**, their class **Spell / Ability**, **Use Potion**, **Defend** (+3 AC), or **Flee** (non-boss fights).
   - Defeat **The Obsidian Warden** in the northern sanctum to save Oakhaven!
