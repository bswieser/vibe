import test from 'node:test';
import assert from 'node:assert/strict';
import {
    K_WIDTH,
    K_HEIGHT,
    K_PXWIDTH,
    K_PXHEIGHT,
    TOTAL_HEXES,
    K_WATER,
    K_CITY,
    GODS,
    REGION_NAMES,
    REGIONS,
    getDrawOrder,
    getHexBounds,
    getHexCenter,
    getHexInfo,
    getHexNeighbors,
    getAllCities,
    getRegionHexes,
    getRegionNameForHexId,
    hexDistance,
    pixelToHex,
    findHexPath,
    getMapStats
} from '../theogny-map.js';

import {
    GOD_IDS,
    UNIT_IDS,
    RELIC_IDS,
    BUILDING_IDS,
    SPRITE_META,
    getAllSpriteIds,
    generateSpritePixels
} from '../theogny-sprites.js';

test('map metadata matches original Greece.java dimensions, cities, regions, and gods', () => {
    const stats = getMapStats();
    assert.equal(stats.width, 63);
    assert.equal(stats.height, 49);
    assert.equal(stats.totalHexes, 3087);
    assert.equal(stats.pixelWidth, K_PXWIDTH);
    assert.equal(stats.pixelHeight, K_PXHEIGHT);
    assert.equal(REGION_NAMES.length, 25);
    assert.equal(REGIONS.length, 25);
    assert.equal(GODS.length, 18);
    assert.equal(GODS[0], 'ZEUS');

    const cities = getAllCities();
    assert.equal(cities.length, 23, 'Expected all 23 named Greek city-states');
    const names = new Set(cities.map(c => c.cityName));
    for (const expected of ['ATHENS', 'SPARTA', 'DELPHI', 'CORINTH', 'THEBES', 'OLYMPIA', 'THERMOPYLAE']) {
        assert.ok(names.has(expected), `Missing city ${expected}`);
    }
});

test('getDrawOrder matches TileImagePanel.blat() odd-before-even painter order', () => {
    const order = getDrawOrder();
    assert.ok(order.length > 2900 && order.length <= TOTAL_HEXES);
    // Row 0: odd columns must precede even columns
    const row0 = order.filter(t => t.row === 0);
    const firstEvenIdx = row0.findIndex(t => (t.col & 1) === 0);
    const lastOddIdx = row0.reduce((acc, t, idx) => ((t.col & 1) === 1 ? idx : acc), -1);
    assert.ok(lastOddIdx < firstEvenIdx, 'All odd columns in a row must render before even columns');
});

test('even-q hex neighbors and cube hexDistance are 100% symmetric and distance 1', () => {
    const sampleCoords = [
        [10, 10], [11, 10], [25, 22], [26, 22], [40, 15], [41, 15]
    ];
    for (const [col, row] of sampleCoords) {
        const nbs = getHexNeighbors(col, row);
        assert.equal(nbs.length, 6, `Interior hex (${col},${row}) should have 6 neighbors`);
        for (const nb of nbs) {
            assert.equal(hexDistance(col, row, nb.col, nb.row), 1, `Distance to neighbor ${nb.dir} must be 1`);
            const back = getHexNeighbors(nb.col, nb.row);
            assert.ok(back.some(b => b.col === col && b.row === row), `Neighbor symmetry failed between (${col},${row}) and (${nb.col},${nb.row})`);
        }
    }
});

test('pixelToHex accurately picks every city center and matches its hexId', () => {
    const cities = getAllCities();
    for (const city of cities) {
        const picked = pixelToHex(city.center.x, city.center.y);
        assert.ok(picked, `Failed to pick city ${city.cityName}`);
        assert.equal(picked.hexId, city.hexId, `pixelToHex mismatch for ${city.cityName}`);
        assert.equal(picked.isCity, true);
        assert.equal(picked.cityName, city.cityName);
    }
    // Check off-map coordinates return null
    assert.equal(pixelToHex(-10, -10), null);
    assert.equal(pixelToHex(K_PXWIDTH + 50, K_PXHEIGHT + 50), null);
});

test('historical gRGN regions use exact 1-based land hexes and border their city-states (e.g. ATTICA surrounds ATHENS)', () => {
    const cities = getAllCities();
    const athens = cities.find(c => c.cityName === 'ATHENS');
    assert.ok(athens);
    // In original Theogny.r gRGN data, regions list 1-based countryside hexes (excluding independent city hexes)
    const athensNeighbors = getHexNeighbors(athens.col, athens.row);
    assert.ok(
        athensNeighbors.some(n => getRegionNameForHexId(n.hexId) === 'ATTICA'),
        'ATHENS must be bordered by ATTICA region hexes'
    );
    const aeginaHexes = getRegionHexes(REGION_NAMES.indexOf('AEGINA'));
    assert.equal(aeginaHexes.length, 1);
    assert.equal(aeginaHexes[0].isWater, false, 'AEGINA 1-based hex must be land, not water');
    const ithacaHexes = getRegionHexes(REGION_NAMES.indexOf('ITHACA'));
    assert.equal(ithacaHexes.length, 4);
    assert.ok(ithacaHexes.every(h => !h.isWater), 'All 4 ITHACA 1-based hexes must be land');
});

test('A* hex pathfinding routes between Greek cities by land and by sea', () => {
    const cities = new Map(getAllCities().map(c => [c.cityName, c]));
    const sparta = cities.get('SPARTA');
    const athens = cities.get('ATHENS');
    const piraeus = cities.get('PIRAEUS');
    const pylos = cities.get('PYLOS');

    // Land route Sparta -> Athens across the Isthmus of Corinth
    const landRoute = findHexPath(sparta.hexId, athens.hexId, 'land');
    assert.equal(landRoute.reachable, true, 'Sparta to Athens must be reachable by land');
    assert.ok(landRoute.steps > 10 && landRoute.cost >= landRoute.steps);
    assert.equal(landRoute.path[0].hexId, sparta.hexId);
    assert.equal(landRoute.path[landRoute.path.length - 1].hexId, athens.hexId);
    assert.ok(landRoute.path.every(h => !h.isWater), 'Land route must never step onto water');

    // Sea route Piraeus -> Pylos around the Peloponnese
    const seaRoute = findHexPath(piraeus.hexId, pylos.hexId, 'sea');
    assert.equal(seaRoute.reachable, true, 'Piraeus to Pylos must be reachable by sea');
    assert.ok(seaRoute.steps > 15);
    // Intermediate hexes must all be water
    for (let i = 1; i < seaRoute.path.length - 1; i++) {
        assert.equal(seaRoute.path[i].baseType, K_WATER, 'Intermediate sea-route hexes must be water');
    }

    // Bounds check matches TileImagePanel offset math
    const oddB = getHexBounds(1, 0);
    const evenB = getHexBounds(2, 0);
    assert.equal(oddB.offset, 0);
    assert.equal(evenB.offset, 16);
    assert.equal(getHexInfo(0, 0).baseType, K_WATER);
});

test('retro pixel-art sprite engine generates all 39 icons in exact dimensions for both Color and 1-bit Mac B&W', () => {
    assert.equal(GOD_IDS.length, 18);
    assert.equal(UNIT_IDS.length, 8);
    assert.equal(RELIC_IDS.length, 8);
    assert.equal(BUILDING_IDS.length, 5);

    const allIds = getAllSpriteIds();
    assert.equal(allIds.length, 39);

    for (const id of allIds) {
        const meta = SPRITE_META[id];
        for (const style of ['color', 'bw']) {
            const spr = generateSpritePixels(id, style);
            assert.equal(spr.width, meta.width, `Width mismatch for ${id} (${style})`);
            assert.equal(spr.height, meta.height, `Height mismatch for ${id} (${style})`);
            assert.equal(spr.data.length, meta.width * meta.height * 4);
            let opaque = 0;
            for (let i = 3; i < spr.data.length; i += 4) {
                if (spr.data[i] === 255) {
                    opaque++;
                    if (style === 'bw') {
                        const r = spr.data[i - 3];
                        assert.ok(r === 0 || r === 255, `B&W sprite ${id} must be strict 1-bit black/white`);
                    }
                }
            }
            assert.ok(opaque > 25, `Sprite ${id} (${style}) should have non-trivial visible pixels`);
        }
    }
});
