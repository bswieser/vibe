// E.O.S.: Earth Orbit Stations — Complete 39-Module Catalog (Appendix A & F)
window.EOS = window.EOS || {};

window.EOS.MODULES = [
  // ======================== SUPPORT MODULES (9) ========================
  {
    id: 'command', name: 'Command', shortName: 'Command', category: 'Support',
    baseCostBuy: 25.0, baseCostOp: 5.0, baseCharge: 0,
    life: 0, ggym: 0, power: 0, mass: 2,
    techPrereq: null, stationClass: 'All Mod', activities: [],
    footprint: { w: 2, h: 1 },
    ports: [
      { x: 0, y: 0, dir: 'W' }, { x: 0, y: 0, dir: 'N' }, { x: 0, y: 0, dir: 'S' },
      { x: 1, y: 0, dir: 'E' }
    ],
    desc: 'Core command and control hub. Required for every operational modular station. Provides 4 docking ports.'
  },
  {
    id: 'logistics', name: 'Logistics', shortName: 'Logistics', category: 'Support',
    baseCostBuy: 15.0, baseCostOp: 3.0, baseCharge: 0,
    life: 0, ggym: 0, power: 0, mass: 2,
    techPrereq: null, stationClass: 'All Mod', activities: [],
    footprint: { w: 2, h: 1 },
    ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Supply, storage, and consumables transfer bay. Required alongside Command for any modular station.'
  },
  {
    id: 'station_power', name: 'Station Power', shortName: 'Stat Power', category: 'Support',
    baseCostBuy: 10.0, baseCostOp: 2.0, baseCharge: 0,
    life: 0, ggym: 0, power: 35, mass: 1,
    techPrereq: null, stationClass: 'All Mod', activities: [],
    footprint: { w: 2, h: 1 },
    ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Compact photovoltaic power wing supplying +35 electrical power points to the station.'
  },
  {
    id: 'life_a', name: 'Life A', shortName: 'Life A', category: 'Support',
    baseCostBuy: 10.0, baseCostOp: 2.0, baseCharge: 0,
    life: 4, ggym: 0, power: -5, mass: 1,
    techPrereq: null, stationClass: 'All Mod', activities: [],
    footprint: { w: 1, h: 1 },
    ports: [{ x: 0, y: 0, dir: 'W' }, { x: 0, y: 0, dir: 'E' }],
    desc: 'Compact spherical habitation pod supporting 4 crew (+4 Life, -5 Power) with pass-through docking.'
  },
  {
    id: 'life_b', name: 'Life B', shortName: 'Life B', category: 'Support',
    baseCostBuy: 18.0, baseCostOp: 3.6, baseCharge: 0,
    life: 8, ggym: 0, power: -10, mass: 2,
    techPrereq: null, stationClass: 'All Mod', activities: [],
    footprint: { w: 2, h: 1 },
    ports: [{ x: 0, y: 0, dir: 'W' }, { x: 1, y: 0, dir: 'E' }],
    desc: 'Standard cylindrical habitation module supporting 8 crew (+8 Life, -10 Power).'
  },
  {
    id: 'life_lh2', name: 'Life LH2', shortName: 'Life LH2', category: 'Support',
    baseCostBuy: 12.0, baseCostOp: 2.4, baseCharge: 0,
    life: 16, ggym: 0, power: -15, mass: 2,
    techPrereq: { activity: 'Con', level: 50 }, stationClass: 'All Mod', activities: [],
    footprint: { w: 3, h: 1 },
    ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Converted Shuttle External LH2 Tank outfitted as high-density crew quarters (+16 Life, -15 Power).'
  },
  {
    id: 'galley_gym', name: 'Galley & Gym', shortName: 'Galley&Gym', category: 'Support',
    baseCostBuy: 25.0, baseCostOp: 5.0, baseCharge: 0,
    life: 0, ggym: 24, power: -10, mass: 2,
    techPrereq: null, stationClass: 'All Mod', activities: [],
    footprint: { w: 2, h: 1 },
    ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Crew dining, zero-G exercise, and morale facility providing +24 GGym capacity (-10 Power).'
  },
  {
    id: 'short_connector', name: 'Short Connector', shortName: 'Short Conn', category: 'Support',
    baseCostBuy: 5.0, baseCostOp: 1.0, baseCharge: 0,
    life: 0, ggym: 0, power: 0, mass: 1,
    techPrereq: null, stationClass: 'All Mod', activities: [],
    footprint: { w: 1, h: 1 },
    ports: [
      { x: 0, y: 0, dir: 'N' }, { x: 0, y: 0, dir: 'S' },
      { x: 0, y: 0, dir: 'E' }, { x: 0, y: 0, dir: 'W' }
    ],
    desc: '4-way structural docking node linking modules in all four cardinal directions.'
  },
  {
    id: 'long_connector', name: 'Long Connector', shortName: 'Long Conn', category: 'Support',
    baseCostBuy: 8.0, baseCostOp: 1.6, baseCharge: 0,
    life: 0, ggym: 0, power: 0, mass: 2,
    techPrereq: null, stationClass: 'All Mod', activities: [],
    footprint: { w: 2, h: 1 },
    ports: [
      { x: 0, y: 0, dir: 'W' }, { x: 0, y: 0, dir: 'N' }, { x: 0, y: 0, dir: 'S' },
      { x: 1, y: 0, dir: 'E' }, { x: 1, y: 0, dir: 'N' }, { x: 1, y: 0, dir: 'S' }
    ],
    desc: '6-port extended pressurized truss spine for densely packing laboratories and wings.'
  },

  // ======================== COMMERCE / RESEARCH MODULES (18) ========================
  {
    id: 'solar_collector', name: 'Solar Collector', shortName: 'Solar Coll', category: 'CommerceResearch',
    baseCostBuy: 60.0, baseCostOp: 2.0, baseCharge: 20.0,
    life: 0, ggym: 0, power: 100, mass: 4,
    techPrereq: null, stationClass: 'All Mod', activities: ['Eng'],
    footprint: { w: 4, h: 2 },
    ports: [{ x: 0, y: 1, dir: 'W' }],
    desc: 'Massive solar array supplying +100 Power. Can also beam commercial power or research Energy tech.'
  },
  {
    id: 'energy_platform', name: 'Energy Platform', shortName: 'Energy Plt', category: 'CommerceResearch',
    baseCostBuy: 30.0, baseCostOp: 2.5, baseCharge: 23.0,
    life: -1, ggym: -1, power: -20, mass: 2,
    techPrereq: { activity: 'Eng', level: 50 }, stationClass: 'Sci', activities: ['Eng'],
    footprint: { w: 2, h: 2, mask: [[1, 0], [1, 1]] },
    ports: [{ x: 0, y: 1, dir: 'W' }],
    desc: 'High-efficiency space power conversion & microwave beaming lab. Advances Energy technology.'
  },
  {
    id: 'chemical_lab', name: 'Chemical Lab', shortName: 'Chem Lab', category: 'CommerceResearch',
    baseCostBuy: 26.0, baseCostOp: 2.5, baseCharge: 18.0,
    life: -3, ggym: -3, power: -10, mass: 2,
    techPrereq: null, stationClass: 'Sci', activities: ['Sci', 'Mat'],
    footprint: { w: 2, h: 1 },
    ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Zero-G chemical synthesis laboratory producing ultra-pure crystals and advancing Sciences & Materials.'
  },
  {
    id: 'computer_lab', name: 'Computer Lab', shortName: 'Comput Lab', category: 'CommerceResearch',
    baseCostBuy: 40.0, baseCostOp: 4.0, baseCharge: 31.0,
    life: -4, ggym: -4, power: -20, mass: 4,
    techPrereq: null, stationClass: 'Sci', activities: ['Inf'],
    footprint: { w: 2, h: 2 },
    ports: [{ x: 0, y: 0, dir: 'N' }, { x: 0, y: 1, dir: 'W' }, { x: 0, y: 1, dir: 'S' }],
    desc: 'Orbital supercomputing facility for data processing, telemetry modeling, and Information commerce.'
  },
  {
    id: 'communications', name: 'Communications', shortName: 'Communicat', category: 'CommerceResearch',
    baseCostBuy: 36.0, baseCostOp: 2.5, baseCharge: 16.0,
    life: -1, ggym: -1, power: -20, mass: 2,
    techPrereq: null, stationClass: 'Com', activities: ['Inf', 'Com', 'Ent'],
    footprint: { w: 1, h: 1 },
    ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Multi-band orbital broadcast & relay array spanning Information, Communications, and Entertainment.'
  },
  {
    id: 'deep_space_relay', name: 'Deep Space Relay', shortName: 'Deep Space', category: 'CommerceResearch',
    baseCostBuy: 40.0, baseCostOp: 3.0, baseCharge: 30.0,
    life: -2, ggym: -2, power: -20, mass: 4,
    techPrereq: { activity: 'Com', level: 50 }, stationClass: 'Com', activities: ['Com'],
    footprint: { w: 2, h: 2 },
    ports: [{ x: 0, y: 1, dir: 'W' }],
    desc: 'High-gain parabolic dish array for long-range interplanetary communications and Com Base specialization.'
  },
  {
    id: 'space_telescope', name: 'Space Telescope', shortName: 'Space Tele', category: 'CommerceResearch',
    baseCostBuy: 37.0, baseCostOp: 4.0, baseCharge: 27.0,
    life: -4, ggym: -4, power: -20, mass: 4,
    techPrereq: null, stationClass: 'Sci', activities: ['Sci', 'Phy'],
    footprint: { w: 2, h: 2 },
    ports: [{ x: 0, y: 1, dir: 'W' }, { x: 1, y: 1, dir: 'E' }],
    desc: 'Unobstructed orbital astronomical observatory advancing Sciences and Physics.'
  },
  {
    id: 'weather_center', name: 'Weather Center', shortName: 'Weather Cn', category: 'CommerceResearch',
    baseCostBuy: 17.0, baseCostOp: 1.5, baseCharge: 10.0,
    life: -2, ggym: -2, power: -5, mass: 1,
    techPrereq: null, stationClass: 'Sci', activities: ['Phy', 'Ag'],
    footprint: { w: 1, h: 1 },
    ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Compact Earth-observation meteorology pod selling precision forecasts to Physics & Agriculture markets.'
  },
  {
    id: 'resource_platform', name: 'Resource Platform', shortName: 'Resour Plt', category: 'CommerceResearch',
    baseCostBuy: 21.0, baseCostOp: 1.5, baseCharge: 10.0,
    life: -1, ggym: -1, power: -10, mass: 2,
    techPrereq: null, stationClass: 'Life', activities: ['Res', 'For', 'Ag'],
    footprint: { w: 2, h: 1 },
    ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Multi-spectral Earth remote-sensing platform serving Resources, Forestry, and Agriculture.'
  },
  {
    id: 'forestry_lab', name: 'Forestry Lab', shortName: 'Forestry', category: 'CommerceResearch',
    baseCostBuy: 14.0, baseCostOp: 1.0, baseCharge: 10.0,
    life: -1, ggym: -1, power: -5, mass: 1,
    techPrereq: { activity: 'For', level: 50 }, stationClass: 'Life', activities: ['Res', 'For'],
    footprint: { w: 1, h: 1 },
    ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Orbital timber & biosphere monitoring pod with low overhead for Resources and Forestry.'
  },
  {
    id: 'agriculture_lab', name: 'Agriculture Lab', shortName: 'Agric Lab', category: 'CommerceResearch',
    baseCostBuy: 56.0, baseCostOp: 6.5, baseCharge: 40.0,
    life: -5, ggym: -5, power: -40, mass: 4,
    techPrereq: { activity: 'Ag', level: 50 }, stationClass: 'Life', activities: ['Res', 'Ag'],
    footprint: { w: 3, h: 2 },
    ports: [{ x: 0, y: 1, dir: 'W' }],
    desc: 'Four-pod orbital hydroponics & crop genetics greenhouse serving Resources and Agriculture.'
  },
  {
    id: 'biology_lab', name: 'Biology Lab', shortName: 'Biology', category: 'CommerceResearch',
    baseCostBuy: 36.0, baseCostOp: 2.5, baseCharge: 26.0,
    life: -3, ggym: -3, power: -10, mass: 2,
    techPrereq: { activity: 'Sci', level: 50 }, stationClass: 'Life', activities: ['Sci', 'Bio', 'Pha'],
    footprint: { w: 2, h: 1 },
    ports: [{ x: 0, y: 0, dir: 'W' }, { x: 1, y: 0, dir: 'E' }],
    desc: 'Microgravity cellular and biotech laboratory advancing Sciences, Biology, and Pharmaceutics.'
  },
  {
    id: 'pharmaceutic_lab', name: 'Pharmaceutic Lab', shortName: 'Pharma Lab', category: 'CommerceResearch',
    baseCostBuy: 32.0, baseCostOp: 2.5, baseCharge: 20.0,
    life: -3, ggym: -3, power: -10, mass: 2,
    techPrereq: null, stationClass: 'Life', activities: ['Pha', 'Med'],
    footprint: { w: 2, h: 1 },
    ports: [{ x: 0, y: 0, dir: 'N' }, { x: 0, y: 0, dir: 'S' }],
    desc: 'Zero-G electrophoresis drug manufacturing lab for Pharmaceutics and Medical research.'
  },
  {
    id: 'shuttle_port', name: 'Shuttle Port', shortName: 'ShuttlePrt', category: 'CommerceResearch',
    baseCostBuy: 77.0, baseCostOp: 9.5, baseCharge: 74.0,
    life: -5, ggym: -5, power: -70, mass: 4,
    techPrereq: null, stationClass: 'Tra', activities: ['Tra'],
    footprint: { w: 3, h: 3 },
    ports: [{ x: 0, y: 2, dir: 'W' }],
    desc: 'ShuttlePorts provide facilities to dock a Space Shuttle to a space station. 3 qualify a Trans Base.'
  },
  {
    id: 'space_tug', name: 'Space Tug', shortName: 'Space Tug', category: 'CommerceResearch',
    baseCostBuy: 23.0, baseCostOp: 1.5, baseCharge: 19.0,
    life: -1, ggym: -1, power: -10, mass: 2,
    techPrereq: { activity: 'Tra', level: 100 }, stationClass: 'Tra', activities: ['Tra'],
    footprint: { w: 2, h: 1 },
    ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Orbital transfer vehicle berth for satellite servicing and compact Transportation research.'
  },
  {
    id: 'space_alloys_lab', name: 'Space Alloys Lab', shortName: 'SpaceAlloy', category: 'CommerceResearch',
    baseCostBuy: 44.0, baseCostOp: 4.0, baseCharge: 33.0,
    life: -4, ggym: -4, power: -20, mass: 4,
    techPrereq: { activity: 'Mat', level: 100 }, stationClass: 'Con', activities: ['Mat'],
    footprint: { w: 2, h: 2 },
    ports: [{ x: 0, y: 0, dir: 'N' }, { x: 0, y: 1, dir: 'W' }, { x: 1, y: 1, dir: 'E' }],
    desc: 'Zero-G metallurgy furnace producing exotic space alloys and advancing Materials to D-00.'
  },
  {
    id: 'fabrication_lab', name: 'Fabrication Lab', shortName: 'Fabric Lab', category: 'CommerceResearch',
    baseCostBuy: 41.0, baseCostOp: 4.0, baseCharge: 29.0,
    life: -4, ggym: -4, power: -20, mass: 4,
    techPrereq: { activity: 'Con', level: 100 }, stationClass: 'Con', activities: ['Con', 'Fab'],
    footprint: { w: 2, h: 2 },
    ports: [{ x: 0, y: 1, dir: 'W' }, { x: 1, y: 1, dir: 'E' }],
    desc: 'Automated orbital component fabrication facility advancing Construction and Fabrication.'
  },
  {
    id: 'building_platform', name: 'Building Platform', shortName: 'Build Pltf', category: 'CommerceResearch',
    baseCostBuy: 34.0, baseCostOp: 2.5, baseCharge: 26.0,
    life: -2, ggym: -2, power: -20, mass: 2,
    techPrereq: null, stationClass: 'Con', activities: ['Con'],
    footprint: { w: 2, h: 2, mask: [[1, 0], [1, 1]] },
    ports: [{ x: 0, y: 1, dir: 'W' }],
    desc: 'Zero-G truss assembly crane and work deck for Construction commerce and Dry Dock R&D.'
  },

  // ======================== ADVANCED CARGO & PROPULSION (12) ========================
  {
    id: 'cargo_space_hospital', name: 'Space Hospital', shortName: 'Space Hosp', category: 'Cargo',
    baseCostBuy: 60.0, baseCostOp: 50.0, baseCharge: 100.0,
    life: 2, ggym: 2, power: 40, mass: 2,
    techPrereq: { activity: 'Med', level: 150 }, stationClass: 'Spa Hos', activities: ['Pha', 'Med'],
    footprint: { w: 2, h: 1 }, ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Cargo module for constructing an orbital Space Hospital (12 required). Generates high medical revenue.'
  },
  {
    id: 'cargo_dry_dock', name: 'Dry Dock', shortName: 'Dry Dock', category: 'Cargo',
    baseCostBuy: 10.0, baseCostOp: 7.0, baseCharge: 0,
    life: 2, ggym: 2, power: 20, mass: 2,
    techPrereq: { activity: 'Con', level: 150 }, stationClass: 'Dry Doc', activities: [],
    footprint: { w: 2, h: 1 }, ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Cargo module for assembling an orbital Dry Dock (20 required). Unlocks Cargoliners & Jupiter Explorers.'
  },
  {
    id: 'cargo_settlement_life', name: 'Settlement Life', shortName: 'Settl Life', category: 'Cargo',
    baseCostBuy: 20.0, baseCostOp: 10.0, baseCharge: 0,
    life: 4, ggym: 4, power: 10, mass: 2,
    techPrereq: { activity: 'Fab', level: 200 }, stationClass: 'Setl', activities: [],
    footprint: { w: 2, h: 1 }, ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Pressurized planetary habitat cargo module (4 required per Settlement, Fuel Depot, or Ore Mine).'
  },
  {
    id: 'cargo_settlement_power', name: 'Settlement Power', shortName: 'Settl Pwr', category: 'Cargo',
    baseCostBuy: 15.0, baseCostOp: 2.0, baseCharge: 0,
    life: 0, ggym: 0, power: 20, mass: 2,
    techPrereq: { activity: 'Eng', level: 200 }, stationClass: 'Setl', activities: [],
    footprint: { w: 2, h: 1 }, ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Surface nuclear/solar power reactor cargo module (8 required per Settlement, Fuel Depot, or Ore Mine).'
  },
  {
    id: 'cargo_mine_ore', name: 'Mine/Ore', shortName: 'Mine/Ore', category: 'Cargo',
    baseCostBuy: 35.0, baseCostOp: 14.0, baseCharge: 0,
    life: -1, ggym: -1, power: -5, mass: 2,
    techPrereq: { activity: 'Res', level: 200 }, stationClass: 'Setl', activities: [],
    footprint: { w: 2, h: 1 }, ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Planetary regolith excavation & propellant extractor cargo (8 required for Fuel Depot or Ore Mine).'
  },
  {
    id: 'cargo_mass_driver', name: 'Mass Driver', shortName: 'Mass Drvr', category: 'Cargo',
    baseCostBuy: 50.0, baseCostOp: 8.0, baseCharge: 0,
    life: -1, ggym: -1, power: -15, mass: 2,
    techPrereq: { activity: 'Phy', level: 200 }, stationClass: 'Mass Dr', activities: [],
    footprint: { w: 2, h: 1 }, ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Electromagnetic lunar catapult launching raw ore payloads into orbit (16 required for an Ore Mine).'
  },
  {
    id: 'cargo_catcher', name: 'Catcher', shortName: 'Catcher', category: 'Cargo',
    baseCostBuy: 25.0, baseCostOp: 15.0, baseCharge: 0,
    life: 1, ggym: 1, power: 100, mass: 2,
    techPrereq: { activity: 'Tra', level: 250 }, stationClass: 'Cat', activities: [],
    footprint: { w: 2, h: 1 }, ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Orbital mass-catcher net receiving 1 ore/qtr from an Ore Mine (8 cargo modules required).'
  },
  {
    id: 'cargo_materials_plant', name: 'Materials Plant', shortName: 'Mater Plnt', category: 'Cargo',
    baseCostBuy: 35.0, baseCostOp: 25.0, baseCharge: 0,
    life: 2, ggym: 2, power: 25, mass: 2,
    techPrereq: { activity: 'Mat', level: 300 }, stationClass: 'Mat', activities: [],
    footprint: { w: 2, h: 1 }, ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Zero-G orbital smelter refining 4 ore/qtr from Catchers for Fabrication Plants (32 required).'
  },
  {
    id: 'cargo_fabrication_plant', name: 'Fabrication Plant', shortName: 'Fabr Plant', category: 'Cargo',
    baseCostBuy: 30.0, baseCostOp: 21.0, baseCharge: 0,
    life: 2, ggym: 2, power: 20, mass: 2,
    techPrereq: { activity: 'Fab', level: 300 }, stationClass: 'Fab', activities: [],
    footprint: { w: 2, h: 1 }, ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Orbital shipyard turning 4 refined ore/qtr into Space Colony hull plates (40 required).'
  },
  {
    id: 'cargo_space_colony', name: 'Space Colony', shortName: 'Space Col', category: 'Cargo',
    baseCostBuy: 70.0, baseCostOp: 44.0, baseCharge: 0,
    life: 25, ggym: 25, power: 100, mass: 2,
    techPrereq: { activity: 'Con', level: 300 }, stationClass: 'Spa Col', activities: [],
    footprint: { w: 2, h: 1 }, ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'O\'Neill cylinder habitat modules (100 cargo + 40 processed ore completes the Space Colony!).'
  },
  {
    id: 'cargo_jupiter_explorer', name: 'Jupiter Explorer', shortName: 'Jupit Expl', category: 'Cargo',
    baseCostBuy: 25.0, baseCostOp: 14.0, baseCharge: 0,
    life: 1, ggym: 1, power: 30, mass: 2,
    techPrereq: { activity: 'Tra', level: 200 }, stationClass: 'Jup Exp', activities: [],
    footprint: { w: 2, h: 1 }, ports: [{ x: 0, y: 0, dir: 'W' }],
    desc: 'Deep-space fast scout ship (15 required in LEO + Dry Dock). 2x speed, never needs refueling!'
  },
  {
    id: 'propulsion_unit', name: 'Propulsion Unit', shortName: 'Propulsion', category: 'Propulsion',
    baseCostBuy: 55.0, baseCostOp: 20.0, baseCharge: 0,
    life: 0, ggym: 0, power: -30, mass: 4,
    techPrereq: { activity: 'Tra', level: 150 }, stationClass: 'Car, Jup', activities: [],
    footprint: { w: 2, h: 3 },
    ports: [{ x: 0, y: 1, dir: 'W' }],
    desc: 'Provides propulsion to move space stations to new worlds. Change class to Cargoliner to change orbits.'
  }
];

window.EOS.MODULE_BY_ID = Object.fromEntries(window.EOS.MODULES.map(m => [m.id, m]));
