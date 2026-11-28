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
   - Roll for **Divine Manifestation** (default `40%` chance per round, rising if players commit Hubris or build many Temples).
   - If a God manifests, they appear on a hex/city/region for `1–3` turns (rendered with their divine marker/Zeus sprite), applying their **Blessing or Detriment**, and any **Divine Petitions** queued on the previous turn take effect.
   - Any active roaming God drifts `1–3` hexes or departs back to Olympus when their duration expires.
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

## 9. The Pantheon of 18 Gods (Appearances & Petitions)

All **18 Gods** from the original `Greece.java` / `Theogny.r` roster play an active strategic role.

- **Spontaneous Appearances**: During the **Theogony Phase**, a God may manifest on a hex, city, or region for `1–3` turns—granting a **Blessing** (to nearby pious factions) or inflicting a **Detriment** (on wrathful/hubristic factions or anyone trespassing in their aura!).
- **Petitioning a God**: During Phase 4, a player with a **Temple** (or an **Oracle**) may spend **Points** (discounted by Temples, Oracles, and high **Piety**) to **Petition** any God not currently angered by them. Petitions resolve on the following Theogony Phase (with `85%` base success, `100%` if Piety ≥ 5 or Oracle-assisted).

| # | God | Nature | Spontaneous Appearance (Map Event) | Petition Cost & Blessing |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **ZEUS** | Supreme / Law | **Thunderbolt Aura** (`3`-hex radius): Strikes the strongest military stack in range (`-2` units) unless protected by a Temple; boosts King/Capital income `+5`. | `18 Pts` — **Bolt of Olympus**: Strike any visible enemy stack or city (`3` direct damage, shatters Walls for 1 turn). |
| 2 | **NEMISIS** *(Nemesis)* | Retribution | **Scales of Hubris**: Automatically targets the faction with the highest **Hubris** (most captured cities or executed envoys), draining `-10` Points and `-1` Attack for 2 turns. | `12 Pts` — **Divine Retribution**: Inflict `-2` Attack and `-5` Points on the current leading faction (or any faction that broke an alliance). |
| 3 | **ARES** | War / Wrath | **Bloodlust** (`4`-hex radius): All battles fought within range deal double casualties; neutral militias become aggressive. | `14 Pts` — **Fury of Ares**: Target friendly stack gains `+2` Attack on all combat units for 2 turns. |
| 4 | **HERA** | Sovereignty | **Favor of the Queen**: Doubles Tribute Points in the region where she appears, OR halves income of any faction that recently broke a treaty. | `12 Pts` — **Royal Mandate**: Target City-State immediately yields `+12` bonus Points and resists revolt/bribery for 3 turns. |
| 5 | **ARTEMIS** | Hunt / Wilds | **Mistress of the Forest**: Forest hexes in her region grant `+2` Defense and free movement to friendly Archers, while hostile Horse cannot enter Forests. | `10 Pts` — **Call of the Hunt**: Summon `3` veteran **Archers** in any owned City bordering Forest terrain. |
| 6 | **APOLLO** | Light / Prophecy | **Solar Clarity**: Lifts all Fog of War across an entire Region and hints at any Mythic Relic within `8` hexes! | `12 Pts` — **Oracle of Delphi**: Permanently reveal a `6`-hex radius anywhere on the map and pinpoint the exact City holding 1 hidden Relic. |
| 7 | **APHRODITE** | Charm / Peace | **Enchanted Truce**: Armies adjacent to her hex cannot attack for 1 turn; diplomatic alliances cost half. | `14 Pts` — **Seduction of the Garrison**: Persuade `2` enemy/neutral defenders in a targeted City to defect to your side! |
| 8 | **EROS** | Passion / Chaos | **Fickle Arrows**: Causes two neighboring armies (or a neutral city) to swap allegiance or refuse orders for 1 turn. | `10 Pts` — **Arrow of Accord**: Force an immediate 2-turn ceasefire with a rival faction (or make an AI accept a pending Alliance). |
| 9 | **HADES** | Underworld | **Shadow of Tartarus**: Curses a Region—armies marching through lose `1` unit to attrition, and enemy Relics inside cannot be used for 1 turn. | `16 Pts` — **Shade Legion**: Raise `4` spectral **Hoplites** (lasting 3 turns, immune to Archer volleys) at any hex where a battle recently occurred. |
| 10 | **THANATOS** | Death | **Reaper's Touch**: Strikes the largest stacked army on the map, slaying `20%` of its troops (rounded down; Heroes immune). | `18 Pts` — **Mark of Thanatos**: Curse a targeted enemy stack—it takes `+2` extra casualties in its next battle. |
| 11 | **HYPNOS** | Sleep | **Slumbering Valley**: Puts all armies in a `3`-hex radius to sleep (`0 MP` next turn, `-1` Defense if ambushed). | `14 Pts` — **Veil of Sleep**: Immobilize a targeted enemy stack or put an enemy City garrison to sleep (`-2` Defense) for 1 turn! |
| 12 | **MORPHEUS** | Dreams / Illusion | **Phantom Armies**: Spawns illusory enemy flags/stacks in Fog of War that vanish when approached. | `10 Pts` — **Dream Decoy**: Create a decoy army stack (visible to enemies as full strength for 2 turns) OR cloak one of your stacks from enemy radar. |
| 13 | **THEMIS** | Justice / Order | **Edict of Law**: Rewards the faction with the highest **Piety** (`+10` Points) and punishes any faction holding hostages or with broken treaties. | `10 Pts` — **Sanctuary of Law**: Clear `3` points of Hubris, grant `+2` Piety, and protect your Cities from sabotage/theft for 2 turns. |
| 14 | **AESCULAPIUS** | Healing | **Spring of Renewal**: Every friendly & neutral army within `4` hexes is restored to full HP and gains `+1` Hoplite reinforcement. | `10 Pts` — **Miracle of Healing**: Fully heal every wounded unit and Hero in a targeted stack (or across an entire Region). |
| 15 | **HERMES** | Speed / Trade | **Swift Winds**: All land stacks and Delegations in his Region gain `+2 MP` for 2 turns; Agoras pay `+3` extra Points. | `12 Pts` — **Haste of Hermes**: Grant `+3 MP` to a targeted stack (or immediately teleport 1 **Oracle** or **Delegation** to any friendly city). |
| 16 | **ATHENA** | Wisdom / Strategy | **Council of War**: Grants `+1` Attack & `+1` Defense to the faction controlling the nearest City-State (especially *Athens*) for 2 turns. | `15 Pts` — **Aegis of Strategy**: Target City immediately gains free **City Walls** (or target stack gains `+2` Defense & `+1` Attack for 2 turns). |
| 17 | **POSEIDON** | Sea / Storms | **Tempest or Fair Wind**: Either whips up a **Storm** (halving Boat MP and damaging ships at sea) OR grants **Fair Winds** (`+3 MP` to all Boats) depending on regional Piety. | `14 Pts` — **Wrath / Favor of the Sea**: Either grant all your Boats `+3 MP` for 2 turns **or** conjure a Storm that damages (`-2 HP`) and stalls an enemy fleet! |
| 18 | **HEPHAESTUS** | Forge / Siege | **Master Smith**: Reduces building & unit costs by `25%` in the nearest City-State for 2 turns. | `14 Pts` — **Bronze Forging**: Permanently upgrade a targeted City's **Barracks/Walls** (free building) OR forge bronze armor (`+1` Attack & `+1` Defense permanently for 1 stack). |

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
