# THEOGNY — Official Game Manual & Rules of Play (`manual.md`)

> *A Mythic Strategy Game of Ancient Greece — uniting the army-stacking, hidden-relic questing, and divine interventions of **Wizard's Quest** with the city-capturing economy, combined-arms forces, and naval logistics of **Strategic Conquest**.*

---

## 1. Premise & Overview

The Bronze Age kingdoms of Hellas stand fractured. Across **63 × 49 hexes** of sun-baked plains, pine forests, jagged mountains, and cobalt seas lie **23 storied City-States**, **25 historical Regions**, and the hidden relics of the Heroic Age—foremost among them **The Golden Fleece**.

Above it all watch the **18 Gods of the Pantheon**, who descend upon Greece unbidden to bless the pious, humble the proud, or answer desperate petitions offered at their temples.

You command a rising Greek polis. Raise **Hoplites**, **Cavalry (Horse)**, **Archers**, **Boats**, and **Wagons**; attach legendary **Heroes** and **Oracles** to your armies; plant your **Flag** over rival city-states to fuel your war chest; negotiate—or betray—visiting **Delegations**; and race to claim mythic glory before your rivals conquer Greece.

---

## 2. Victory Conditions

A game of **Theogny** ends immediately when any faction achieves **either** of two victory conditions:

1. **Mythic Quest Victory (Relic Victory)**
   - Discover and safely escort **3 Mythic Relics** (each recovered by visiting or capturing the City-State where it lies hidden) back to your **Home Capital** (or any City-State where you have built a **Grand Temple**).
   - *Heroic Variant*: If a faction recovers **The Golden Fleece**, it counts as **2 Relics** toward Mythic Victory once returned home (or grants a massive ongoing blessing while carried).
2. **Hegemony Victory (Conquest Victory)**
   - Control **12 of the 23 City-States** at the end of a turn, **or** eliminate every rival faction (zero cities and zero surviving armies).
3. **Optional Turn-Limit Victory (40 Turns)**
   - If enabled in match setup and Turn 40 concludes with no decisive winner, the highest **Glory Score** wins:
     - `+10` per Flagged City-State
     - `+15` per Complete Historical Region controlled
     - `+25` per Mythic Relic held (`+40` if secured in Home Capital)
     - `+1` per 10 unspent Points & `+5` per active Temple/Monument

---

## 3. The Map of Ancient Greece

Play unfolds on the authentic **`63 × 49` Even-Q flat-top hex map** (`theogny-map.js`, `3,087` hexes):

### 3.1 Terrain Table
| Terrain | Land Move Cost | Sea Move Cost | Combat Defense Bonus | Notes |
| :--- | :---: | :---: | :---: | :--- |
| **Plains** (`PLAIN`) | `1` | Impassable | `+0` | Open ground; **Horse** gains `+1` flanking bonus here. |
| **Forest** (`TREE`) | `2` | Impassable | `+1` | **Archers** gain `+1` ambush bonus; **Horse** loses flanking bonus. |
| **Mountains** (`MOUNTAIN`) | `3` *(Horse: `4`, Wagon: Impassable)* | Impassable | `+2` | Natural choke points (e.g., Thermopylae, Taygetus). |
| **Water** (`WATER`) | Impassable *(requires Boat)* | `1` | `+0` | Navigated by **Boats (Triremes)**; affected by **Poseidon**. |
| **City-State** (`CITY`) | `1` | `2` *(coastal port only)* | `+2` *(+4 with Walls)* | Displays owner's **Flag** (`flag1–10`); generates Points & trains units. |

### 3.2 The 23 City-States & 25 Historical Regions
- **City-States (Flags)**: Argos, Tegea, Sparta, Pylos, Mantinea, Olympia, Corinth, Rhium, Megara, Athens, Piraeus, Marathon, Thebes, Delphi, Thermopylae, Naupactus, Antirrhium, Anactorium, Chalcis, Eretria, Carystus, Elis, and Messene.
- **Historical Regions (`25` `gRGN` zones)**: Each countryside hex belongs to one of 25 named regions (*Attica*, *Laconia*, *Boeotia*, *Euboea*, *Arcadia*, *Argolis*, *Achaea*, *Elis*, *Messene*, *Aetolia*, *Acarnania*, *Locris*, *Phocis*, *Sciritis*, *Eutresia*, *Parrhasia*, *Triphylia*, plus island regions *Aegina*, *Salamis*, *Ithaca*, *Ceos*, *Melos*, *Leucas*, *Zacynthus*, *Cephallenia*).
- **Regional Control Bonus**: Controlling every City-State bordering a Region (or planting a garrison/flag on an uninhabited Island Region) grants that Region's **Tribute Bonus** (`+3` to `+6` Points/turn) and reveals Fog of War across the entire Region.

### 3.3 Fog of War (Optional Toggle, On by Default)
- Owned Cities, armies, and controlled Regions reveal surrounding hexes (`Vision = 3` from Cities/Mountains/Oracles, `2` from Armies/Boats).
- Unexplored cities appear as veiled neutral poleis—you must **visit** (enter or capture) them, or consult an **Oracle**, to learn whether a **Mythic Relic** lies hidden within.

---

## 4. Setup (2–6 Factions)

1. **Choose Factions & Flags (`Flag 1–10`)**: Each Human or AI player chooses a Flag color and a **Home Capital** from balanced starting poleis (e.g., *Athens*, *Sparta*, *Thebes*, *Corinth*, *Argos*, *Elis*, *Chalcis*, *Naupactus*).
2. **Starting Forces**: Each faction starts at its Home Capital with:
   - **1 Flagged Capital** (with a starter `Barracks`)
   - **20 Points (Drachma)** in the treasury
   - **1 Starting Stack**: `4 Hoplites`, `2 Archers`, `1 Horse`, and `1 Hero` (plus `1 Boat` if the capital borders Water)
3. **Neutral City Garrisons**: All unclaimed City-States begin guarded by a local Neutral Militia (`2–4 Hoplites` + `1–2 Archers`, stronger in major centers like *Delphi*, *Olympia*, or *Corinth*).
4. **Seeding the Mythic Relics**: At match start, the engine secretly hides **6 Mythic Relics** (always including **The Golden Fleece**) across 6 non-starting City-States, weighted so every faction has fair access across Peloponnese, Central Greece, and the Islands.

---

## 5. Turn Sequence

Each game round cycles cleanly through **6 phases**:

1. **Phase 1 — Theogony Phase (Divine Turn)**
   - **Rule of One Presiding God**: **Only ONE God may be on the board at any one time.** When a new God manifests spontaneously or descends in answer to a Petition, the previously active God immediately departs back to Olympus.
   - If no God is currently on the board (or the presiding God's `2–3` turn stay expires), roll for a **Divine Manifestation** (default `50%` chance per round, rising if players commit Hubris or build many Temples).
   - While on the board, the presiding God occupies a specific hex and projects **two tiers of influence**:
     - **Tile Influence (Direct)**: A potent effect on the exact hex/city (and any stack occupying it) where the God stands.
     - **Regional Influence (Ambient)**: A broader blessing or detriment across the **entire Historical Region (`gRGN`)** containing that hex (giving all 25 regions immediate strategic stakes!).
   - Each Theogony Phase, an active God may drift `1–2` hexes within their Region (or answer a player's **Divine Petition**, relocating or replacing the presiding God!).
2. **Phase 2 — Harvest & Tribute (Income Phase)**
   - Each player collects **Points** to allocate:
     - `+5` Points per Flagged City-State (`+8` if it has an **Agora**)
     - `+3` Points per controlled Region (or `+5` for major regions: *Attica*, *Laconia*, *Boeotia*, *Arcadia*, *Euboea*)
     - `+4` Points per secured Mythic Relic (or special Relic income)
   - *Upkeep* (lightweight, prevents infinite hoarding): First `15` troop units are free; beyond that, `-1` Point per `3` additional combat units.
3. **Phase 3 — Allocation, Building & Recruiting (Polis Phase)**
   - Spend Points at any owned, non-besieged City-State to **raise units** or **construct buildings** (1 building upgrade per city per turn; newly raised units appear in that city ready to act next turn—or immediately defend if attacked).
4. **Phase 4 — Petitions & Diplomacy**
   - **Petition a God**: Spend Points + optional **Devotion** at an owned **Temple** (or using an **Oracle** on the map) to request a specific God's favor (max 1 petition per player per turn).
   - **Send / Answer Delegations**: Dispatch a diplomatic envoy from one city to another (`message only`, `request alliance`, `offer surrender`), and resolve any arriving foreign delegation (`accept alliance`, `accept surrender`, `hold them hostage`, `kill them`, `release them`).
5. **Phase 5 — Movement, Stacking & Exploration**
   - Move armies, Boats, Wagons, Heroes, and Oracles across the hex grid using each stack's **Movement Points (MP)** (limited by the slowest unit in the stack, boosted by Wagons/Hermes/Relics).
   - **Split & Merge Stacks**: Clicking an army lets you transfer specific numbers of **Hoplites**, **Horse**, **Archers**, **Wagons**, and assign **Hero / Oracle** leadership (`Source → Destination`, honoring the original `Theogny.r` troop-transfer dialog!).
   - **Visiting Cities**: Entering a neutral or enemy city triggers siege/combat (or peaceful entry if allied/undefended). The first faction to claim an unsearched city **searches its vaults**, immediately revealing and picking up any hidden **Mythic Relic**!
6. **Phase 6 — Combat, Capture & Victory Check**
   - Resolve hex battles and city sieges. Winning an attack on a City-State plants your **Flag** over the city.
   - Check Mythic Quest Victory (`3 Relics` returned home) and Hegemony Victory (`12 Cities` or last faction standing).

---

## 6. Units, Stacking & Combined-Arms Combat

### 6.1 Unit Roster
| Unit | Cost (Pts) | Move (MP) | Attack | Defense | HP | Role & Special Rule |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Hoplite** | `3` | `3` | `3` | `4` | `2` | **Phalanx Anchor**: `+2` Defense vs. **Horse**; `+1` Defense in Cities/Mountains. Required to hold sieges efficiently. |
| **Horse (Cavalry)** | `5` | `6` | `4` | `2` | `2` | **Swift Flanker**: `+2` Attack vs. **Archers**; `+1` Attack on Plains; may retreat `1` hex after combat if outnumbered. |
| **Archer** | `4` | `4` | `3` | `2` | `1` | **Skirmish Volley**: Fires in the **Opening Volley** sub-phase before melee; `+1` Attack from Forest/Mountains/Walls; `+1` vs. **Hoplites**. |
| **Boat (Trireme)** | `8` | `7` *(Sea)* | `4` *(Sea)* | `3` | `3` | **Naval Transport & Warship**: Built at coastal Cities (or Shipyards). Carries up to **6 land units + 1 Leader + 1 Relic**. Embark/disembark costs `1 MP` at a coastal City or `2 MP` on an open beach. |
| **Wagon** | `6` | `4` *(No Mtns)* | `0` | `1` | `2` | **Logistics & Relic Cart**: Grants `+1 MP` to an accompanying land stack on Plains, heals `+1 HP` to 2 units per turn when resting, and carries **Relics** safely with `+2` capture resistance. |
| **Hero** *(Leader)* | `12` | `5` | `5` | `4` | `4` | **Champion (`MENU 1001`)**: Max `2` per faction. Attaches to a stack, granting **`+2` Attack** to all units in the stack, immunity to panic/morale rout, and `+1` roll when fighting monsters/wrathful events. |
| **Oracle** *(Leader)* | `10` | `4` | `1` | `2` | `2` | **Seer (`MENU 1001`)**: Max `2` per faction. Reveals Fog of War in a `4`-hex radius, reduces **Divine Petition** cost by `40%`, and can **Divine** within `6` hexes to learn which direction the nearest hidden **Mythic Relic** lies! |

### 6.2 Stacking Rules
- Any number of friendly units may occupy a **City-State**.
- On open field hexes (`Plains`, `Forest`, `Mountains`), a single stack may contain up to **12 combat units** (Hoplites + Horse + Archers) plus up to **2 Wagons** and **1 Hero + 1 Oracle**.
- Moving a stack onto another friendly stack merges them (up to the stack cap); clicking **Split / Transfer** lets you detach a sub-stack (`Troops + led by Hero/Oracle`) to march in another direction.

### 6.3 Combined-Arms Combat Resolution
Combat is resolved cleanly in **3 crisp sub-rounds** (deterministic strength + tactical `1d6` variance, echoing *Wizard's Quest*'s tension without tedious math):

1. **Sub-Round 1 — Archer Opening Volley**:
   - Both sides' **Archers** fire simultaneously before melee. Each Archer rolls against `Target Defense`; defenders in **Forest / Mountains / Walled Cities** get cover (`+1` to `+2` Defense). Casualties taken here do *not* strike in melee!
2. **Sub-Round 2 — Cavalry Charge & Flanking**:
   - Surviving **Horse** units strike. Against stacks with **Archers** and fewer **Hoplites** than Horse, Horse gains `+2` Flanking Attack. Against a Phalanx (`Hoplites >= Horse`), Hoplites brace (`+2` Defense) and blunt the charge.
3. **Sub-Round 3 — Main Melee & Siege**:
   - Remaining **Hoplites**, **Horse**, and **Heroes** clash simultaneously.
   - **Terrain & Leader Modifiers**: Defender adds Terrain Defense (`+1` Forest, `+2` Mountain, `+2` City, `+4` Walled City). A **Hero** adds `+2` total stack combat power (or `+3` if carrying a Weapon Relic).
   - **Outcome**: After 1 round of battle, the attacker may **Press the Assault** (up to 3 rounds) or **Withdraw** to the hex they attacked from. If all defenders fall, the attacker advances into the hex—and if it is a City-State, **plants their Flag**!
   - **Relic Capture**: If a stack carrying a **Mythic Relic** is wiped out, the victor immediately seizes the Relic on the battlefield.

---

## 7. City Development (Point Allocation)

Each City-State can hold up to **4 upgrades** (each built once per city by spending Points during Phase 3):

| Building | Cost (Pts) | Effect |
| :--- | :---: | :--- |
| **Agora (Marketplace)** | `12` | Increases this city's income from `+5` to **`+8` Points/turn**. |
| **City Walls (Acropolis)** | `15` | Raises city combat Defense from `+2` to **`+4`** and halves Archer volley damage against the garrison. |
| **Barracks (Gymnasium)** | `12` | Reduces Hoplite/Horse/Archer recruitment cost here by `1 Point` (min `2`) and lets the city recruit up to **4 units/turn** (instead of `2`). |
| **Temple** | `14` | Generates **`+1` Piety/turn**, unlocks **Divine Petitions** directly from this city, and reduces Petition costs by `20%` (stacking with an Oracle). |
| **Shipyard** *(Coastal only)* | `14` | Allows building **Boats (Triremes)** at `6` Points (instead of `8`) and automatically repairs docked Boats to full HP each turn. |

---

## 8. Mythic Relics (Magic Items)

Hidden across neutral City-States at the start of the game, **Mythic Relics** can be discovered by capturing or peacefully visiting the city—or pinpointed from afar by an **Oracle's Divination** (`6`-hex radius). A Relic must be **carried by a Hero, Wagon, Boat, or Army Stack** back to your Home Capital to count toward **Mythic Quest Victory**—and grants its magical power the entire time you hold it!

| Mythic Relic | Patron God | Power While Carried / Held |
| :--- | :--- | :--- |
| **The Golden Fleece** | Zeus / Hermes | **Crown Quest Relic**: Counts as **2 Relics** once secured at Home Capital (or `+1` Relic + `+8` Points/turn while held) and heals all units in the carrier's stack `+1 HP` every turn. |
| **Aegis of Athena** | Athena | Carrier's stack gains **`+2` Defense** and is completely immune to Wrathful God detriments and enemy Archer volleys. |
| **Bow of Apollo** | Apollo | **Archers** in the carrier's stack fire **twice** during the Opening Volley and reveal Fog of War out to `4` hexes. |
| **Winged Sandals of Hermes** | Hermes | Carrier's stack gains **`+3` Movement Points** and ignores Mountain/Forest movement penalties. |
| **Trident of Poseidon** | Poseidon | All friendly **Boats** gain `+3 MP` and `+2` Naval Attack; carrier's army may cross single-hex straits (e.g., *Rhium ↔ Antirrhium*, *Chalcis ↔ Boeotia*) without a Boat! |
| **Helm of Hades** | Hades | Carrier's stack is **invisible** to enemy Fog of War until adjacent, and gains `+2` ambush Attack when initiating battle. |
| **Spear of Ares** | Ares | Carrier's **Hoplites** and **Horse** gain **`+2` Attack** in melee and never fail a siege assault morale check. |
| **Staff of Aesculapius** | Aesculapius | After any battle, **50% of fallen friendly troops** in the carrier's stack are miraculously restored instead of lost! |

---

## 9. The Pantheon of 18 Gods (Single-God Rule, Tile & Regional Influence, Petitions)

All **18 Gods** from the original `Greece.java` / `Theogny.r` roster play an active strategic role under two core principles:

- **One God on the Board at a Time**: At most **one** God presides over Greece at any moment. A new spontaneous manifestation or successful **Petition** replaces the current God, sending them back to Olympus—turning Divine Petitions into both a blessing *and* a tactical way to banish an inconvenient wrathful God!
- **Dual-Tier Influence (Tile + Region)**: Every presiding God sits on a specific hex for `2–3` turns and exerts:
  1. **Tile Influence**: A strong, focused effect on the exact hex (or City-State) they occupy.
  2. **Regional Influence**: A sweeping ambient effect across the entire **`gRGN` Historical Region** they stand in (or the surrounding Sea Zone for water hexes).
- **Petitioning a God**: During Phase 4, a player with a **Temple** (or an **Oracle**) may spend **Points** (discounted by Temples, Oracles, and high **Piety**) to **Petition** any God not currently angered by them, summoning that God to a target hex/region on the next Theogony Phase (`85%` base success, `100%` if Piety ≥ 5 or Oracle-assisted).

| # | God | Nature | Tile Influence (Exact Hex / City) | Regional Influence (Entire `gRGN` Region) | Petition Cost & Targeted Summon |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | **ZEUS** | Supreme / Law | **Thunderbolt**: Strikes any army on this hex (`-2` units) unless protected by a Temple; if on a Capital, grants `+6` Points. | **Sovereign Sky**: Cities in this region gain `+2` Points/turn; Hubristic factions (`< 0`) suffer `-1` Attack here. | `18 Pts` — Summon Zeus to strike a visible enemy stack or shatter City Walls for 1 turn. |
| 2 | **NEMISIS** *(Nemesis)* | Retribution | **Scales of Hubris**: Slays `2` units or drains `-10` Points from the most Hubristic army/city on this hex. | **Humbled Pride**: The faction holding the most Cities suffers `-1` Attack & `-2` city income across this region. | `12 Pts` — Summon Nemesis onto the leading faction's region (or an oath-breaker's city). |
| 3 | **ARES** | War / Wrath | **Crucible of Blood**: Any stack on this hex gains `+3` Attack but suffers `+1` extra casualty in battle. | **Bloodlust**: All battles fought in this region deal `+1` extra casualty to both sides; neutral militias attack adjacent foes. | `14 Pts` — Summon Ares onto a friendly stack (`+2` Attack for 2 turns). |
| 4 | **HERA** | Sovereignty | **Queen's Hearth**: Doubles this City's income (`×2`) and makes its Flag immune to defection/bribery. | **Sanctity of Oaths**: Allied stacks gain `+1` Defense in this region; oath-breakers lose half regional income. | `12 Pts` — Summon Hera to an owned City (`+12` bonus Points + revolt immunity). |
| 5 | **ARTEMIS** | Hunt / Wilds | **Sacred Grove**: Grants `2` free veteran Archers if a friendly unit enters her hex; hostile Horse take `1` damage. | **Mistress of the Wilds**: Forest hexes in this region cost `1 MP` for friendly Archers and block hostile Horse flanking. | `10 Pts` — Summon Artemis to a forested region (`+3` veteran Archers at an owned city). |
| 6 | **APOLLO** | Light / Prophecy | **Pythian Vision**: Immediately reveals any hidden Mythic Relic in the nearest unsearched City-State. | **Solar Clarity**: Lifts all Fog of War across the entire region; Archers gain `+1` Opening Volley here. | `12 Pts` — Summon Apollo to lift Fog and pinpoint 1 hidden Relic's exact City. |
| 7 | **APHRODITE** | Charm / Peace | **Enchanted Ground**: No combat may be initiated on or against this hex while Aphrodite stands here. | **Truce of Beauty**: Diplomatic alliances cost half; `1` neutral defender per city in this region may defect if approached. | `14 Pts` — Summon Aphrodite to an enemy/neutral City to persuade `2` defenders to defect. |
| 8 | **EROS** | Passion / Chaos | **Golden Arrow**: A stack on this hex loses its orders for 1 turn (or switches neutral militia to friendly). | **Fickle Hearts**: Combat morale swings wildly (`±1` random roll); rival AI armies in this region hesitate to attack. | `10 Pts` — Summon Eros to force a 2-turn ceasefire or win an AI Alliance proposal. |
| 9 | **HADES** | Underworld | **Rift of Tartarus**: Any non-Hero stack ending on this hex loses `1` unit; Relics here are suppressed while he remains. | **Shadow of the Underworld**: Attrition costs `+1 MP` for marching armies across the region; spectral units gain `+1` Attack. | `16 Pts` — Summon Hades at a battlefield hex to raise `4` spectral Hoplites (last 3 turns). |
| 10 | **THANATOS** | Death | **Reaper's Touch**: Slays `25%` of troops (min `1`, Heroes immune) in the stack occupying this hex. | **Pale Shroud**: Natural healing & Wagon recovery are disabled across the entire region. | `18 Pts` — Summon Thanatos onto a targeted enemy stack (`+2` extra casualties next battle). |
| 11 | **HYPNOS** | Sleep | **Deep Slumber**: The stack or garrison on this hex is asleep (`0 MP`, `-2` Defense if attacked this turn). | **Slumbering Valley**: All land stacks in this region suffer `-2 MP` while Hypnos presides. | `14 Pts` — Summon Hypnos onto an enemy City or stack to put it to sleep for 1 turn. |
| 12 | **MORPHEUS** | Dreams / Illusion | **Phantom Banner**: Masks this hex as an illusory `8`-unit army (or hides a real stack from enemies). | **Veil of Dreams**: Enemy Fog of War cannot detect exact stack sizes anywhere inside this region. | `10 Pts` — Summon Morpheus to spawn a decoy stack or cloak one of your stacks for 2 turns. |
| 13 | **THEMIS** | Justice / Order | **Sanctuary of Law**: Clears `3` Hubris and grants `+10` Points to the pious owner of this hex/city. | **Balanced Scales**: Hostage-taking and envoy executions are blocked in this region; high-Piety stacks gain `+1` Defense. | `10 Pts` — Summon Themis to clear `3` Hubris, gain `+2` Piety, and shield Cities for 2 turns. |
| 14 | **AESCULAPIUS** | Healing | **Miracle Spring**: Fully restores HP of every unit & Hero on this hex and adds `+1` Hoplite. | **Breath of Renewal**: All friendly stacks in this region recover `+1 HP` per turn automatically. | `10 Pts` — Summon Aesculapius to fully heal a wounded stack and restore regional vitality. |
| 15 | **HERMES** | Speed / Trade | **Wayfarer's Shrine**: A stack starting on this hex gains `+3 MP` and ignores Forest/Mountain penalties this turn. | **Swift Roads**: All land stacks & Delegations in this region gain `+1 MP`; Agoras pay `+3` extra Points. | `12 Pts` — Summon Hermes to grant `+3 MP` to a stack or teleport an Oracle/Delegation. |
| 16 | **ATHENA** | Wisdom / Strategy | **Acropolis Blessing**: Grants a City free temporary Walls (`+2` Def) or a stack `+2` Defense & `+1` Attack. | **Council of War**: All armies of the region's controller gain `+1` Attack & `+1` Defense. | `15 Pts` — Summon Athena to build free permanent City Walls or fortify a frontline stack. |
| 17 | **POSEIDON** | Sea / Storms | **Maelstrom / Fair Tide**: Damages hostile Boats (`-2 HP`) on this water/port hex, or repairs pious Boats to full HP. | **Lord of the Aegean**: Coastal cities & adjacent sea lanes grant `+2 MP` to pious Boats and `-2 MP` to Hubristic fleets. | `14 Pts` — Summon Poseidon for fleet-wide `+3 MP` Fair Winds OR a Storm striking an enemy fleet. |
| 18 | **HEPHAESTUS** | Forge / Siege | **Anvil of Olympus**: Permanently grants `+1` Attack & `+1` Defense (Bronze Armor) to 1 stack on this hex. | **Master Smiths**: All City building upgrades and troop recruitment in this region cost `25%` fewer Points. | `14 Pts` — Summon Hephaestus for a free Barracks/Walls upgrade or permanent Bronze Armor on 1 stack. |

### Piety & Hubris Track
Every faction maintains a simple **`Piety / Hubris`** balance (`-10` Hubris to `+10` Piety, starting at `0`):
- **Gaining Piety (`+`)**: Building Temples (`+1`), releasing hostages (`+2`), honoring alliances (`+1`), returning Relics (`+2`). High Piety lowers Petition costs and turns fickle God appearances into Blessings!
- **Gaining Hubris (`-`)**: Executing visiting diplomatic delegations (`-3`), breaking an alliance (`-3`), holding hostages (`-1`/turn), razing Temples (`-2`). High Hubris attracts **Nemesis** and **Zeus's** wrath!

---

## 10. Diplomacy & Delegations (Honoring `Theogny.r`)

Directly adapted from the original Classic Mac resource dialogs (`DITL 131–132`, `MENU 1000`):

- **Sending a Delegation**: Any faction may dispatch an Envoy from an owned City to another City carrying one of three proposals:
  1. **Message Only** *(Taunt, coordinate attack, or offer tribute)*
  2. **Request Alliance** *(Shared Fog of War, peaceful passage through cities, joint defense; lasts minimum 5 turns)*
  3. **Offer / Demand Surrender** *(Propose vassalage or hand over a contested city/relic to end a war)*
- **Receiving a Delegation**: *"A delegation from [CITY A] has arrived from [CITY B]! What shall we do with them?"*
  1. **Accept Alliance** — Formalizes a pact (`+1 Piety` to both).
  2. **Accept Surrender** — Transfers the offered city/tribute peacefully (`+1 Piety`).
  3. **Hold Them Hostage** — Prevents the sender from attacking that city for 2 turns and extracts `5` Points ransom (`-1 Hubris` per turn held).
  4. **Kill Them** — Instant declaration of Blood War! Strikes fear (`-1` enemy morale next battle), **but incurs `-3 Hubris`**, risking immediate **Nemesis** retribution!
  5. **Release Them** — Politely declines the proposal and sends the envoys home safely (`+1 Piety`, or `+2 Piety` if releasing prior hostages).

---

## 11. Implementation Roadmap (From Operational Hex Map → Playable Game)

The map foundation (`theogny-map.js`, `index.html`, 60 authentic GIF sprites) is already operational. Once you approve or tweak these rules, implementation breaks cleanly into **4 milestones**:

- **Milestone 1 — Core Turn Engine (`theogny-engine.js`)**: Factions (`Flag 1–10`), City ownership & Point income, unit recruitment (`Hoplite`, `Horse`, `Archer`, `Boat`, `Wagon`, `Hero`, `Oracle`), stack movement/splitting/merging using existing `findHexPath()`, and combined-arms hex combat + Flag capture.
- **Milestone 2 — Buildings & Mythic Relics**: City upgrades (`Agora`, `Walls`, `Barracks`, `Temple`, `Shipyard`), hidden Relic seeding (`Golden Fleece` + 7 artifacts), Oracle divination, Relic carrying/looting, and Mythic Quest & Hegemony Victory screens.
- **Milestone 3 — The 18 Gods & Diplomacy**: Theogony Phase spontaneous appearances, Temple/Oracle Divine Petitions, Piety/Hubris tracker, and the classic `Theogny.r` Delegation dialog (`accept alliance`, `accept surrender`, `hold hostage`, `kill`, `release`).
- **Milestone 4 — AI Opponents, Save/Load & Audio**: Strategic AI rivals (expand → recruit → hunt Relics → petition Gods), `localStorage` Save/Load, procedural Web Audio Mediterranean/retro SFX + Mute (`M`), and full headless unit + CDP smoke test coverage.
