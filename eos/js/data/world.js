// E.O.S.: Earth Orbit Stations — Activities, Advanced Classes, Solar System & Missions
window.EOS = window.EOS || {};

window.EOS.ACTIVITIES = [
  { id: 'Eng', name: 'Energy',         short: 'Energy',     ptsPerLevel: 20, desc: 'Solar power collection, orbital beaming, and space reactor engineering.' },
  { id: 'Sci', name: 'Sciences',       short: 'Sciences',   ptsPerLevel: 25, desc: 'Fundamental microgravity physics, chemistry, and pure orbital science.' },
  { id: 'Phy', name: 'Physics',        short: 'Physics',    ptsPerLevel: 20, desc: 'Astrophysics, atmospheric dynamics, and electromagnetic mass drivers.' },
  { id: 'Inf', name: 'Information',    short: 'Informat',   ptsPerLevel: 20, desc: 'Orbital supercomputing, telemetry processing, and global data routing.' },
  { id: 'Com', name: 'Communications', short: 'Communica',  ptsPerLevel: 20, desc: 'Satellite relays, broadcast networks, and deep-space high-gain telemetry.' },
  { id: 'Ent', name: 'Entertainment',  short: 'Entertain',  ptsPerLevel: 15, desc: 'Direct-to-home orbital television, media feeds, and zero-G broadcasts.' },
  { id: 'Res', name: 'Resources',      short: 'Resources',  ptsPerLevel: 25, desc: 'Earth mineral sensing, planetary regolith mining, and volatile extraction.' },
  { id: 'For', name: 'Forestry',       short: 'Forestry',   ptsPerLevel: 15, desc: 'Global timber health surveying, fire tracking, and canopy analytics.' },
  { id: 'Ag',  name: 'Agriculture',    short: 'Agricultur', ptsPerLevel: 25, desc: 'Crop yield forecasting, orbital hydroponics, and closed-loop ecosystems.' },
  { id: 'Bio', name: 'Biology',        short: 'Biology',    ptsPerLevel: 20, desc: 'Microgravity cellular research, genetics, and astrobiology studies.' },
  { id: 'Pha', name: 'Pharmaceutics',  short: 'Pharma',     ptsPerLevel: 20, desc: 'Pharmaceutics activities involve the development and production of new pharmaceutic products in space.' },
  { id: 'Med', name: 'Medical',        short: 'Medical',    ptsPerLevel: 20, desc: 'Zero-G clinical care, burn/cardiac therapy, and orbital space hospitals.' },
  { id: 'Tra', name: 'Transportation', short: 'Transport',  ptsPerLevel: 20, desc: 'Shuttle docking, orbital tugs, propulsion engines, and mass catchers.' },
  { id: 'Mat', name: 'Materials',      short: 'Materials',  ptsPerLevel: 20, desc: 'Ultra-pure crystals, zero-G exotic alloys, and orbital ore smelting.' },
  { id: 'Fab', name: 'Fabrication',    short: 'Fabricat',   ptsPerLevel: 20, desc: 'Automated orbital manufacturing of habitats and colony hull structures.' },
  { id: 'Con', name: 'Construction',   short: 'Construct',  ptsPerLevel: 20, desc: 'Large-scale space trusses, dry docks, and O\'Neill space colonies.' }
];

window.EOS.ACTIVITY_BY_ID = Object.fromEntries(window.EOS.ACTIVITIES.map(a => [a.id, a]));

window.EOS.ADVANCED_CLASSES = {
  space_hospital: {
    id: 'space_hospital', name: 'Space Hospital', placement: 'orbit', defaultBody: 'mars',
    cargo: { cargo_space_hospital: 12 }, oreRequired: 0,
    opCost: 50, baseCharge: 100, activities: ['Pha', 'Med'],
    desc: 'Orbital medical facility generating strong Pharma/Medical revenue and research. Objective of Mars Rescue.'
  },
  dry_dock: {
    id: 'dry_dock', name: 'Dry Dock', placement: 'orbit', defaultBody: 'earth',
    cargo: { cargo_dry_dock: 20 }, oreRequired: 0,
    opCost: 14, baseCharge: 0, activities: [],
    desc: 'Orbital shipyard enabling construction of Cargoliners and Jupiter Explorers. Objective of Dry Dock.'
  },
  settlement: {
    id: 'settlement', name: 'Settlement', placement: 'surface', defaultBody: 'moon',
    cargo: { cargo_settlement_life: 4, cargo_settlement_power: 8 }, oreRequired: 0,
    opCost: 12, baseCharge: 0, activities: [],
    desc: 'Permanent planetary surface outpost. Highest discovery rate in Search For Life; objective of Lunar Base.'
  },
  fuel_depot: {
    id: 'fuel_depot', name: 'Fuel Depot', placement: 'surface', defaultBody: 'moon',
    cargo: { cargo_settlement_life: 4, cargo_settlement_power: 8, cargo_mine_ore: 8 }, oreRequired: 0,
    opCost: 18, baseCharge: 0, activities: [],
    desc: 'Refuels visiting Cargoliners back to 20 fuel units during a 1-quarter stopover.'
  },
  ore_mine: {
    id: 'ore_mine', name: 'Ore Mine', placement: 'surface', defaultBody: 'moon',
    cargo: { cargo_settlement_life: 4, cargo_settlement_power: 8, cargo_mine_ore: 8, cargo_mass_driver: 16 }, oreRequired: 0,
    opCost: 26, baseCharge: 0, activities: [],
    desc: 'Extracts 1 unit of planetary ore per quarter and launches it via Mass Driver to an orbital Catcher.'
  },
  catcher: {
    id: 'catcher', name: 'Catcher', placement: 'orbit', defaultBody: 'earth',
    cargo: { cargo_catcher: 8 }, oreRequired: 0,
    opCost: 15, baseCharge: 0, activities: [],
    desc: 'Catches 1 ore unit per quarter from an Ore Mine and relays it to a Materials Plant.'
  },
  materials_plant: {
    id: 'materials_plant', name: 'Materials Plant', placement: 'orbit', defaultBody: 'earth',
    cargo: { cargo_materials_plant: 32 }, oreRequired: 0,
    opCost: 25, baseCharge: 0, activities: [],
    desc: 'Refines up to 4 ore units per quarter from Catchers and forwards them to Fabrication Plants.'
  },
  fabrication_plant: {
    id: 'fabrication_plant', name: 'Fabrication Plant', placement: 'orbit', defaultBody: 'earth',
    cargo: { cargo_fabrication_plant: 40 }, oreRequired: 0,
    opCost: 21, baseCharge: 0, activities: [],
    desc: 'Processes up to 4 refined ore units per quarter into finished hull plates for a Space Colony.'
  },
  space_colony: {
    id: 'space_colony', name: 'Space Colony', placement: 'orbit', defaultBody: 'earth',
    cargo: { cargo_space_colony: 100 }, oreRequired: 40,
    opCost: 44, baseCharge: 0, activities: [],
    desc: 'Permanent self-sustaining O\'Neill Space Colony (100 Space Colony cargo + 40 processed ore). Wins Space Colony!'
  },
  jupiter_explorer: {
    id: 'jupiter_explorer', name: 'Jupiter Explorer', placement: 'orbit', defaultBody: 'earth',
    cargo: { cargo_jupiter_explorer: 15 }, oreRequired: 0, requiresDryDock: true,
    opCost: 14, baseCharge: 0, activities: [],
    desc: 'Fast interplanetary scout ship (2x speed, no refueling). Surveys distant worlds for Mission Points & Life.'
  }
};

// Complete Solar System Orbit Library (matching EOS screenshots, including all 10 Saturn moons!)
window.EOS.SOLAR_SYSTEM = [
  // Mercury
  { id: 'mercury', name: 'Mercury', system: 'Mercury', type: 'planet', dist: 1, fuelEscape: 10, lifeChance: 0.02, outer: false,
    desc: 'Sun-scorched, cratered innermost world with extreme day/night temperatures and iron-rich crust.' },
  // Venus
  { id: 'venus', name: 'Venus', system: 'Venus', type: 'planet', dist: 1, fuelEscape: 10, lifeChance: 0.14, outer: false,
    desc: 'Shrouded in dense sulfuric clouds; high-altitude temperate cloud decks intrigue astrobiologists.' },
  // Earth System
  { id: 'earth', name: 'Earth (LEO)', system: 'Earth', type: 'planet', dist: 0, fuelEscape: 10, lifeChance: 0.0, outer: false,
    desc: 'Low Earth Orbit — home cradle of the Federation of Space Stations. Automatic Cargoliner refueling.' },
  { id: 'moon', name: 'Moon', system: 'Earth', type: 'moon', dist: 0.5, fuelEscape: 2, lifeChance: 0.03, outer: false,
    desc: 'Earth\'s airless lunar companion. Prime site for Lunar Base settlements, Fuel Depots, and Mass Driver Ore Mines.' },
  // Mars System
  { id: 'mars', name: 'Mars', system: 'Mars', type: 'planet', dist: 2, fuelEscape: 10, lifeChance: 0.35, outer: false,
    desc: 'The Red Planet — ancient riverbeds, polar ice caps, and site of the Mars 1 Settlement emergency.' },
  { id: 'phobos', name: 'Phobos', system: 'Mars', type: 'moon', dist: 2, fuelEscape: 2, lifeChance: 0.05, outer: false,
    desc: 'Innermost carbonaceous moon of Mars; tiny gravity well makes it an ideal interplanetary fuel staging point.' },
  { id: 'deimos', name: 'Deimos', system: 'Mars', type: 'moon', dist: 2, fuelEscape: 2, lifeChance: 0.04, outer: false,
    desc: 'Outer Martian moon with low escape velocity and potential volatile-rich regolith.' },
  // Jupiter System
  { id: 'jupiter', name: 'Jupiter', system: 'Jupiter', type: 'planet', dist: 4, fuelEscape: 12, lifeChance: 0.18, outer: false,
    desc: 'Gas giant king of the outer planets. A Com Base here is required to relay signals from Saturn and beyond.' },
  { id: 'io', name: 'Io', system: 'Jupiter', type: 'moon', dist: 4, fuelEscape: 2, lifeChance: 0.08, outer: false,
    desc: 'Most volcanically active world in the solar system, driven by Jupiter\'s tidal flexing.' },
  { id: 'europa', name: 'Europa', system: 'Jupiter', type: 'moon', dist: 4, fuelEscape: 2, lifeChance: 0.65, outer: false,
    desc: 'Smooth fractured ice shell hiding a global tidal-heated saltwater ocean — prime candidate for life!' },
  { id: 'ganymede', name: 'Ganymede', system: 'Jupiter', type: 'moon', dist: 4, fuelEscape: 2, lifeChance: 0.25, outer: false,
    desc: 'Largest moon in the solar system with ice-rock mantle and abundant water ice for Fuel Depots.' },
  { id: 'callisto', name: 'Callisto', system: 'Jupiter', type: 'moon', dist: 4, fuelEscape: 2, lifeChance: 0.18, outer: false,
    desc: 'Heavily cratered outer Galilean moon sitting outside Jupiter\'s harshest radiation belts.' },
  // Saturn System (exact 10 moons from EOS screenshot!)
  { id: 'saturn', name: 'Saturn', system: 'Saturn', type: 'planet', dist: 6, fuelEscape: 12, lifeChance: 0.12, outer: true,
    desc: 'Ringed gas giant. Requires a Com Base in the Jupiter system to relay data back to Earth.' },
  { id: 'janus', name: 'Janus', system: 'Saturn', type: 'moon', dist: 6, fuelEscape: 2, lifeChance: 0.03, outer: true,
    desc: 'Co-orbital icy inner moonlet skimming Saturn\'s outer rings.' },
  { id: 'mimas', name: 'Mimas', system: 'Saturn', type: 'moon', dist: 6, fuelEscape: 2, lifeChance: 0.05, outer: true,
    desc: 'Small icy moon dominated by the giant Herschel impact crater.' },
  { id: 'enceladus', name: 'Enceladus', system: 'Saturn', type: 'moon', dist: 6, fuelEscape: 2, lifeChance: 0.58, outer: true,
    desc: 'Brilliant reflective icy world with active cryovolcanic plumes venting from a warm subsurface ocean.' },
  { id: 'tethys', name: 'Tethys', system: 'Saturn', type: 'moon', dist: 6, fuelEscape: 2, lifeChance: 0.06, outer: true,
    desc: 'Low-density water-ice moon scarred by the immense Ithaca Chasma canyon.' },
  { id: 'dione', name: 'Dione', system: 'Saturn', type: 'moon', dist: 6, fuelEscape: 2, lifeChance: 0.10, outer: true,
    desc: 'Bright icy moon crisscrossed with wispy tectonic ice cliffs.' },
  { id: 'rhea', name: 'Rhea', system: 'Saturn', type: 'moon', dist: 6, fuelEscape: 2, lifeChance: 0.09, outer: true,
    desc: 'Second-largest moon of Saturn, composed primarily of water ice and silicate rock.' },
  { id: 'titan', name: 'Titan', system: 'Saturn', type: 'moon', dist: 6, fuelEscape: 3, lifeChance: 0.72, outer: true,
    desc: 'An abundance of organic compounds are produced on orange-colored Titan.' },
  { id: 'hyperion', name: 'Hyperion', system: 'Saturn', type: 'moon', dist: 6, fuelEscape: 2, lifeChance: 0.04, outer: true,
    desc: 'Irregularly shaped, chaotically tumbling porous icy moon.' },
  { id: 'iapetus', name: 'Iapetus', system: 'Saturn', type: 'moon', dist: 6, fuelEscape: 2, lifeChance: 0.08, outer: true,
    desc: 'Two-toned moon with one pitch-black carbon-rich hemisphere and one bright icy hemisphere.' },
  { id: 'phoebe', name: 'Phoebe', system: 'Saturn', type: 'moon', dist: 6, fuelEscape: 2, lifeChance: 0.05, outer: true,
    desc: 'Distant retrograde captured asteroid orbiting far outside Saturn\'s main moons.' },
  // Uranus System
  { id: 'uranus', name: 'Uranus', system: 'Uranus', type: 'planet', dist: 8, fuelEscape: 12, lifeChance: 0.08, outer: true,
    desc: 'Ice giant tilted dramatically onto its side with faint dark rings.' },
  { id: 'miranda', name: 'Miranda', system: 'Uranus', type: 'moon', dist: 8, fuelEscape: 2, lifeChance: 0.07, outer: true,
    desc: 'Patchwork icy moon featuring towering 20km cliffs and surreal coronae.' },
  { id: 'ariel', name: 'Ariel', system: 'Uranus', type: 'moon', dist: 8, fuelEscape: 2, lifeChance: 0.11, outer: true,
    desc: 'Brightest Uranian moon with signs of ancient cryovolcanic resurfacing.' },
  { id: 'titania', name: 'Titania', system: 'Uranus', type: 'moon', dist: 8, fuelEscape: 2, lifeChance: 0.15, outer: true,
    desc: 'Largest moon of Uranus, possibly harboring a thin frozen-over subterranean water layer.' },
  // Neptune & Pluto
  { id: 'neptune', name: 'Neptune', system: 'Neptune', type: 'planet', dist: 10, fuelEscape: 12, lifeChance: 0.07, outer: true,
    desc: 'Deep azure ice giant swept by supersonic winds.' },
  { id: 'triton', name: 'Triton', system: 'Neptune', type: 'moon', dist: 10, fuelEscape: 2, lifeChance: 0.30, outer: true,
    desc: 'Retrograde frozen moon with nitrogen geysers and exotic organic surface chemistry.' },
  { id: 'pluto', name: 'Pluto', system: 'Pluto', type: 'planet', dist: 12, fuelEscape: 6, lifeChance: 0.06, outer: true,
    desc: 'Distant icy frontier world paired with its large moon Charon at the edge of the known system.' }
];

window.EOS.BODY_BY_ID = Object.fromEntries(window.EOS.SOLAR_SYSTEM.map(b => [b.id, b]));

// All 7 Official Scenarios (Appendix D)
window.EOS.MISSIONS = [
  {
    id: 'research', name: 'Research', short: 'Research',
    maxQuarters: 8, // Spring 1996 -> start of Spring 1998
    startingCash: 250, shuttlesDefault: false,
    difficulty: '1 - Beginner (2 yrs)',
    summary: 'You have two years to build a space station in Earth Orbit. After developing a steady income, research for technology points. Space Director with the most technology points by Spring 1998 is declared winner.',
    hint: 'Build a basic station and follow market trends. Use commerce to grow fast for 3–4 quarters, then flip modules into research. Multi-activity modules earn tech points across every linked activity!'
  },
  {
    id: 'dry_dock', name: 'Dry Dock', short: 'Dry Dock',
    maxQuarters: null,
    startingCash: 250, shuttlesDefault: false,
    difficulty: '2 - Standard (Race)',
    summary: 'The first Space Director to build a Dry Dock (20 Dry Dock cargo modules) in Low Earth Orbit wins. Focus research in Construction to reach Con B-50.',
    hint: 'Build Construction stations with Building Platforms in Commerce until you save 200+ credits, then flip to Construction Research to hit Con B-50 and deliver 20 Dry Dock cargo modules.'
  },
  {
    id: 'shuttle', name: 'Shuttle!', short: 'Shuttle!',
    maxQuarters: 16, // Spring 1996 -> start of Spring 2000
    startingCash: 280, shuttlesDefault: true,
    difficulty: '3 - Intermediate (4 yrs)',
    summary: 'Use Space Shuttles & SD/HLVs to deliver modules to Earth Orbit. Schedule cargo at least one quarter in advance. Highest technology points by Spring 2000 wins!',
    hint: 'Reserve shuttle tonnage early! Unused modules expire at quarter end unless traded to rivals. You can corner the market on support modules and resell them.'
  },
  {
    id: 'mars_rescue', name: 'Mars Rescue', short: 'Mars Rescue',
    maxQuarters: 14, // Spring 1996 -> Fall 1999
    startingCash: 1000, shuttlesDefault: false,
    difficulty: '4 - Hard (3.5 yrs)',
    summary: 'An explosion at the Mars 1 Settlement has critically damaged their oxygen supply. Build a Space Hospital (12 cargo modules) in Mars orbit by Fall 1999! Each Director starts with 1,000 credits.',
    hint: 'You need Con B-50 (Dry Dock), Tra B-50 (Propulsion), and Med B-50 (Space Hospital). Build Life Sci (Pharma), Const Base (Building Pltf), and Trans Base (ShuttlePort) early, then rush a Cargoliner to Mars!'
  },
  {
    id: 'lunar_base', name: 'Lunar Base', short: 'Lunar Base',
    maxQuarters: null,
    startingCash: 300, shuttlesDefault: false,
    difficulty: '5 - Advanced (Race)',
    summary: 'The first Director to build a Lunar Settlement (4 Settlement Life + 8 Settlement Power) on the Moon wins. Extra mission points are awarded for Fuel Depots and Ore Mines.',
    hint: 'Research Construction→Fabrication (Fab C-00), Energy (Eng C-00), Con B-50 (Dry Dock), and Tra B-50 (Propulsion). Load a Cargoliner with Settlement Life & Power and fly to the Moon!'
  },
  {
    id: 'space_colony', name: 'Space Colony', short: 'Space Colony',
    maxQuarters: null,
    startingCash: 350, shuttlesDefault: false,
    difficulty: '6 - Expert (Grand)',
    summary: 'The first Director to complete an orbiting Space Colony (100 Space Colony cargo modules + 40 processed ore via Ore Mine → Catcher → Materials Plant → Fabrication Plant) wins!',
    hint: 'Build a massive multi-station economic empire first. Note the 4:4:1:1 throughput: 4 Ore Mines + 4 Catchers feed 1 Materials Plant + 1 Fabrication Plant at 4 ore/quarter.'
  },
  {
    id: 'search_life', name: 'Search For Life', short: 'Search Life',
    maxQuarters: 40, // Spring 1996 -> Spring 2006 (10 years)
    startingCash: 350, shuttlesDefault: false,
    difficulty: '7 - Epic (10 yrs)',
    summary: 'Search for extraterrestrial life across the Solar System! Launch Probes, build Com Bases (Earth + Jupiter), Jupiter Explorers, Lab Cargoliners, and Research Settlements. Highest Discovery Points by Spring 2006 wins!',
    hint: 'Read the Orbit Library for astrobiology clues (Europa, Titan, Enceladus, Mars, Triton!). Remember: you need a Com Base in Earth orbit for up to Jupiter, and a Com Base at Jupiter for Saturn and beyond.'
  }
];

window.EOS.MISSION_BY_ID = Object.fromEntries(window.EOS.MISSIONS.map(m => [m.id, m]));

window.EOS.SHUTTLE_NAMES = [
  'Enterprise', 'Columbia', 'Discovery', 'Atlantis', 'Endeavour', 'SD/HLV Heavy'
];

window.EOS.SEASONS = ['Spring', 'Summer', 'Fall', 'Winter'];

window.EOS.formatQuarter = function (q) {
  const year = 1996 + Math.floor(q / 4);
  const season = window.EOS.SEASONS[q % 4];
  return `${season} ${year}`;
};

window.EOS.formatTechLevel = function (lvl) {
  const safe = Math.max(0, Math.floor(lvl || 0));
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const tier = Math.min(letters.length - 1, Math.floor(safe / 100));
  const sub = String(safe % 100).padStart(2, '0');
  return `${letters[tier]}-${sub}`;
};
