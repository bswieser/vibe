/**
 * @file CoptsnRobbers/tests/copts-engine.test.mjs
 * @description Comprehensive unit tests for copts-engine.js and editor-engine.js.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    ROOM_COLS, ROOM_ROWS, EMPTY, WALL, BARRIER_1, BARRIER_2, WIN_DEPOSIT, GATE_CLOSED,
    KEY, STAR, VASE, RING, STONE, MAGNET, MUMMY_TOUCH_GRACE_MS, LEVELS,
    decodeTemplates, encodeTemplateDataToHex, decodeMapState, encodeMapStateToCsv,
    buildMaze, isAreaClear, findValidSpawn, createGameState, isGateOpen,
    movePlayer, performAction, stepGhosts, stepMummies, stepMagnet,
    checkMummyCollision, handleTransition, computeMinimapLayout
} from '../copts-engine.js';

import {
    APPLE_PALETTE, createDefaultProject, snapToGrid, snapColor, isWallPixel,
    autoDetectTileSize, extractRoomFromPixels, fuseTemplates,
    resizeTemplateGrid, nudgeTemplateGrid, renameTemplateInProject, deleteTemplateFromProject,
    matchTemplate, linkTopologyAdjacencyAndWrap, connectBidirectional, severLink,
    deleteNodeFromGraph, getAnchorPoint, distToSegment, routeOrthogonalLinks,
    calculateOptimalLayout, serializeProject, parseProject, exportGameConfigJs
} from '../editor-engine.js';

function makeSeededRng(seed = 42) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe('copts-engine: codecs & all 3 levels', () => {
    it('round-trips hex templates for 8, 35, and 46 column widths and empty rows', () => {
        const raw = [
            { id: 'T8', metadata: { cols: 8, rows: 2 }, colors: ['#31b52d'], data: [[1, 0, 1, 0, 0, 1, 0, 1], [0, 0, 0, 0, 0, 0, 0, 0]] },
            { id: 'T35', metadata: { cols: 35, rows: 1 }, colors: ['#c247a8'], data: [Array.from({ length: 35 }, (_, i) => i % 2)] },
            { id: 'T46', metadata: { cols: 46, rows: 1 }, colors: ['#4066e5'], data: [Array.from({ length: 46 }, (_, i) => (i % 3 === 0 ? 1 : 0))] }
        ];
        const packed = raw.map(t => ({ ...t, data: encodeTemplateDataToHex(t.data, t.metadata.cols) }));
        const unpacked = decodeTemplates(packed);
        raw.forEach((orig, idx) => {
            assert.deepEqual(unpacked[idx].data, orig.data);
        });
        assert.deepEqual(encodeTemplateDataToHex([[]], 4), ['0']);
    });

    it('round-trips CSV map state with and without editor coordinates', () => {
        const nodes = [
            { id: 1, templateId: 'Tmpl_2', color: '#4066e5', n: 2, e: null, s: 3, w: null, edX: 120, edY: 60 },
            { id: 2, templateId: 'Tmpl_3', color: '#f26d21', n: null, e: 1, s: null, w: 3, edX: null, edY: null }
        ];
        const csv = encodeMapStateToCsv(nodes, true);
        const decoded = decodeMapState(csv);
        assert.deepEqual(decoded, nodes);
    });

    it('initializes all 3 levels with valid spawns, valid exits, and 100% reachability', () => {
        for (const lvlId of [1, 2, 3]) {
            const state = createGameState(lvlId, makeSeededRng(lvlId * 101));
            assert.equal(state.levelId, lvlId);
            assert.equal(state.currentRoomId, LEVELS[lvlId].spawnRoom);
            assert.ok(isAreaClear(state.maze, state.currentRoomId, state.player.x, state.player.y, 1));
            assert.equal(state.items.length, 1);
            assert.equal(state.items[0].type, KEY);
            assert.equal(state.coffins.length, 12);
            assert.equal(state.ghosts.length, 3);

            // BFS reachability from spawnRoom
            const visited = new Set([state.currentRoomId]);
            const queue = [state.currentRoomId];
            while (queue.length > 0) {
                const cur = queue.shift();
                const node = state.mapState.find(m => m.id === cur);
                assert.ok(node, `Missing room ${cur} in level ${lvlId}`);
                for (const d of ['n', 'e', 's', 'w']) {
                    if (node[d] !== null && !visited.has(node[d])) {
                        visited.add(node[d]);
                        queue.push(node[d]);
                    }
                }
            }
            assert.equal(visited.size, state.mapState.length, `Unreachable rooms in level ${lvlId}`);
        }
    });
});

describe('copts-engine: items, coffins, vault & castle gates', () => {
    it('picks up Key, opens coffins (item & mummy), swaps and drops items, and blocks post-game actions', () => {
        const state = createGameState(1, makeSeededRng(7));
        // Move player onto Key
        const keyItem = state.items[0];
        state.player.x = keyItem.x;
        state.player.y = keyItem.y;
        const pickRes = performAction(state);
        assert.equal(pickRes.action, 'pickup');
        assert.equal(state.player.inventory, KEY);

        // Test drop action away from coffins, then verify coffin stays locked without Key
        const dropRes = performAction(state);
        assert.equal(dropRes.action, 'drop');
        assert.equal(state.player.inventory, null);

        // Move adjacent to a closed item coffin without Key
        const starCoffin = state.coffins.find(c => c.content === STAR);
        state.currentRoomId = starCoffin.roomId;
        state.player.roomId = starCoffin.roomId;
        state.player.x = starCoffin.x + 2;
        state.player.y = starCoffin.y;

        const lockedRes = performAction(state);
        assert.equal(lockedRes.action, 'locked');
        assert.equal(starCoffin.isOpen, false);

        // Give Key back and open item coffin
        state.player.inventory = KEY;
        const openRes = performAction(state);
        assert.equal(openRes.action, 'open_item');
        assert.equal(starCoffin.isOpen, true);
        assert.ok(state.items.some(i => i.roomId === starCoffin.roomId && i.type === STAR));

        // Open mummy coffin
        const mummyCoffin = state.coffins.find(c => c.content === 'Mummy');
        state.currentRoomId = mummyCoffin.roomId;
        state.player.roomId = mummyCoffin.roomId;
        state.player.x = mummyCoffin.x + 2;
        state.player.y = mummyCoffin.y;
        const mRes = performAction(state);
        assert.equal(mRes.action, 'open_mummy');
        assert.equal(state.mummies.length, 1);

        // Post-game guard
        state.isGameOver = true;
        const ignored = performAction(state);
        assert.equal(ignored.action, 'ignored');
    });

    it('deposits 4 Stars in Vault to dissolve barriers, then wins with Vase', () => {
        const state = createGameState(1);
        state.currentRoomId = state.vaultRoomId;
        state.player.roomId = state.vaultRoomId;

        // Verify BARRIER_1 and BARRIER_2 exist initially
        assert.equal(state.maze[state.vaultRoomId][36][40], BARRIER_1);
        assert.equal(state.maze[state.vaultRoomId][36][108], BARRIER_2);

        for (let i = 1; i <= 4; i++) {
            state.player.inventory = STAR;
            state.player.x = 34;
            state.player.y = 48;
            const res = movePlayer(state, 2, 0, i * 100);
            assert.equal(state.player.deposited, i);
            assert.equal(state.player.inventory, null);
            assert.ok(res.sounds.includes('deposit'));
        }

        // Barriers should now be EMPTY
        assert.equal(state.maze[state.vaultRoomId][36][40], EMPTY);
        assert.equal(state.maze[state.vaultRoomId][36][108], EMPTY);

        // Place Vase at WIN_DEPOSIT (108..119, 40..55)
        state.player.inventory = VASE;
        state.player.x = 106;
        state.player.y = 48;
        const winRes = movePlayer(state, 2, 0, 500);
        assert.equal(state.hasWon, true);
        assert.ok(winRes.sounds.includes('win'));
    });

    it('opens Level 3 Castle Gate with Key across rows 6..13 and wins by bringing Vase to Room 1', () => {
        const state = createGameState(3, makeSeededRng(12));
        const castleRoom = 35; // Tmpl_8 White Castle
        state.currentRoomId = castleRoom;
        state.player.roomId = castleRoom;
        state.player.inventory = null;

        // Verify gate tiles span sourceR 6..13 (y=24..55) at center col (x=70)
        assert.equal(state.maze[castleRoom][28][70], GATE_CLOSED);
        assert.equal(state.maze[castleRoom][48][70], GATE_CLOSED);
        assert.equal(isGateOpen(state, castleRoom), false);

        // Player blocked without Key
        state.player.x = 70;
        state.player.y = 58;
        const blocked = movePlayer(state, 0, -4, 100);
        assert.equal(blocked.moved, false);

        // Holding Key opens the gate and lets player walk straight north through the portcullis
        state.player.inventory = KEY;
        assert.equal(isGateOpen(state, castleRoom), true);
        let walkedThrough = true;
        for (let step = 0; step < 20; step++) {
            const r = movePlayer(state, 0, -2, 200 + step * 16);
            if (!r.moved) { walkedThrough = false; break; }
        }
        assert.equal(walkedThrough, true, 'Player with Key should walk freely through Castle portcullis');

        // Also opens when Key is on the ground in the Castle room
        state.player.inventory = null;
        state.items.push({ roomId: castleRoom, x: 70, y: 70, type: KEY });
        assert.equal(isGateOpen(state, castleRoom), true);

        // Win condition: entering Room 1 while carrying Vase
        state.currentRoomId = 6;
        state.player.roomId = 6;
        state.player.inventory = VASE;
        state.player.x = 70;
        state.player.y = 1;
        const winMove = movePlayer(state, 0, -2, 900);
        assert.equal(state.currentRoomId, 1);
        assert.equal(state.hasWon, true);
        assert.ok(winMove.sounds.includes('win'));
    });
});

describe('copts-engine: Mummy, Ring, Stone, Magnet, Ghost & Minimap', () => {
    it('enforces Mummy grace window, room-exit heal, Ring repel/immunity, and Stone kill', () => {
        const state = createGameState(1);
        const mummy = { roomId: state.currentRoomId, x: state.player.x, y: state.player.y };
        state.mummies.push(mummy);

        // First touch warns and sets grace window
        const r1 = checkMummyCollision(state, mummy, 1000);
        assert.equal(r1.event, 'touched');
        assert.equal(state.player.mTouch, true);
        assert.equal(state.isGameOver, false);

        // Touch 16ms later is absorbed by grace window
        const rGrace = checkMummyCollision(state, mummy, 1016);
        assert.equal(rGrace.event, 'grace');
        assert.equal(state.isGameOver, false);

        // Touch after grace window kills player
        const rKill = checkMummyCollision(state, mummy, 1000 + MUMMY_TOUCH_GRACE_MS + 10);
        assert.equal(rKill.event, 'killed');
        assert.equal(state.isGameOver, true);

        // Reset and test Ring immunity + repel
        state.isGameOver = false;
        state.player.mTouch = false;
        state.player.inventory = RING;
        mummy.x = state.player.x + 2;
        mummy.y = state.player.y;
        assert.equal(checkMummyCollision(state, mummy, 3000).event, 'immune');
        const oldDist = Math.hypot(mummy.x - state.player.x, mummy.y - state.player.y);
        stepMummies(state, 3100, makeSeededRng(3));
        const newDist = Math.hypot(mummy.x - state.player.x, mummy.y - state.player.y);
        assert.ok(newDist > oldDist, 'Mummy should flee from Ring');

        // Test Stone smashes Mummy
        state.player.inventory = STONE;
        mummy.x = state.player.x;
        mummy.y = state.player.y;
        const smash = checkMummyCollision(state, mummy, 3200);
        assert.equal(smash.event, 'smashed');
        assert.equal(state.mummies.length, 0);
    });

    it('pulls non-Ring items with Magnet, steals player item with Ghost, and warps on null exits', () => {
        const state = createGameState(3, makeSeededRng(9));
        // Magnet pulls Star but ignores Ring
        state.player.inventory = MAGNET;
        const star = { roomId: state.currentRoomId, x: state.player.x + 10, y: state.player.y, type: STAR };
        const ring = { roomId: state.currentRoomId, x: state.player.x + 10, y: state.player.y, type: RING };
        state.items.push(star, ring);
        assert.equal(stepMagnet(state), true);
        assert.equal(star.x, state.player.x + 8);
        assert.equal(ring.x, state.player.x + 10);

        // Ghost steals player's Magnet
        state.ghosts = [{ roomId: state.currentRoomId, x: state.player.x, y: state.player.y, vx: 0, vy: 0, carrying: null, pickupCooldown: 0 }];
        const gRes = stepGhosts(state, () => 0.99);
        assert.equal(state.player.inventory, null);
        assert.equal(state.ghosts[0].carrying, MAGNET);
        assert.ok(gRes.sounds.includes('hit'));

        // Unlinked edge warp in Level 3 Room 34 (south exit is null)
        const warp = handleTransition(state, { roomId: 34, x: 70, y: 95 }, 70, ROOM_ROWS + 1, true, makeSeededRng(5));
        assert.equal(warp.warped, true);
        assert.ok(state.mapState.some(m => m.id === warp.roomId));

        // Minimap projection
        const mm = computeMinimapLayout(state.mapState, 360, 240);
        const pt = mm.project(34, 70, 48);
        assert.ok(pt.x >= 0 && pt.x <= 360 && pt.y >= 0 && pt.y <= 240);
    });

    it('stepMagnet never pulls items into WALL, closed GATE_CLOSED, or Vault barrier tiles', () => {
        const state = createGameState(1, makeSeededRng(21));
        const roomId = state.currentRoomId;
        const grid = state.maze[roomId];

        // Construct a clean horizontal corridor separated by a vertical WALL at x = 60
        for (let y = 40; y <= 56; y++) {
            for (let x = 50; x <= 70; x++) {
                grid[y][x] = EMPTY;
            }
            grid[y][60] = WALL;
        }

        state.player.x = 55;
        state.player.y = 48;
        state.player.inventory = MAGNET;

        const keyItem = { roomId, x: 62, y: 48, type: KEY };
        state.items = [keyItem];

        // Repeated magnet ticks should pull key up to x=61 (adjacent to wall at x=60) and stop — NEVER enter x=60
        for (let i = 0; i < 10; i++) {
            stepMagnet(state);
            assert.notEqual(grid[keyItem.y][keyItem.x], WALL, `Item entered WALL at (${keyItem.x},${keyItem.y})`);
        }
        assert.equal(keyItem.x, 61);

        // Also test closed Castle portcullis (GATE_CLOSED) blocks magnet pull
        grid[48][60] = GATE_CLOSED;
        const vaseItem = { roomId, x: 61, y: 48, type: VASE };
        state.items = [vaseItem];
        assert.equal(stepMagnet(state), false);
        assert.equal(vaseItem.x, 61);

        // Also test Vault BARRIER_1 blocks magnet pull
        grid[48][60] = BARRIER_1;
        assert.equal(stepMagnet(state), false);
        assert.equal(vaseItem.x, 61);
    });

    it('Level 3 spawns 0 useless Stars, handles empty coffins, and Levels 2 & 3 have aligned edX,edY minimap coords', () => {
        const lvl3 = createGameState(3, makeSeededRng(99));
        assert.equal(lvl3.coffins.length, 12);
        const starCoffins = lvl3.coffins.filter(c => c.content === STAR);
        assert.equal(starCoffins.length, 0, 'Level 3 must spawn 0 useless Stars');
        assert.equal(lvl3.coffins.filter(c => c.content === VASE).length, 1);

        // Opening an empty coffin works cleanly
        const emptyCoffin = lvl3.coffins.find(c => c.content === null);
        assert.ok(emptyCoffin, 'Level 3 should include empty coffins');
        lvl3.currentRoomId = emptyCoffin.roomId;
        lvl3.player.roomId = emptyCoffin.roomId;
        lvl3.player.x = emptyCoffin.x + 2;
        lvl3.player.y = emptyCoffin.y;
        lvl3.player.inventory = KEY;
        const emptyRes = performAction(lvl3);
        assert.equal(emptyRes.action, 'open_empty');
        assert.equal(emptyCoffin.isOpen, true);

        // Verify all rooms in Level 1, 2, and 3 have non-null unique (edX, edY) minimap coordinates
        for (const lvlId of [1, 2, 3]) {
            const st = createGameState(lvlId, makeSeededRng(lvlId));
            const seen = new Set();
            for (const rm of st.mapState) {
                assert.equal(typeof rm.edX, 'number', `Level ${lvlId} room ${rm.id} missing edX`);
                assert.equal(typeof rm.edY, 'number', `Level ${lvlId} room ${rm.id} missing edY`);
                const key = `${rm.edX},${rm.edY}`;
                assert.equal(seen.has(key), false, `Duplicate minimap coord ${key} in Level ${lvlId}`);
                seen.add(key);
            }
        }
    });

    it('stepMummies early-exits once state.isGameOver becomes true', () => {
        const state = createGameState(1, makeSeededRng(5));
        state.player.mTouch = true;
        state.player.mTouchAt = 0;
        const m1 = { roomId: state.currentRoomId, x: state.player.x + 1, y: state.player.y };
        const m2 = { roomId: state.currentRoomId, x: state.player.x + 20, y: state.player.y };
        state.mummies = [m1, m2];

        const res = stepMummies(state, MUMMY_TOUCH_GRACE_MS + 500, makeSeededRng(1));
        assert.equal(state.isGameOver, true);
        assert.equal(res.sounds.length, 1);
        assert.equal(m2.x, state.player.x + 20, 'Second mummy should not move after first mummy kills player');
    });
});

describe('editor-engine: extraction, templates, topology, A* routing & export', () => {
    it('snaps Apple II colors, classifies walls, auto-detects tile size, and extracts room grids', () => {
        assert.equal(snapColor(50, 180, 44), '#31b52d');
        assert.equal(snapColor(240, 110, 30), '#f26d21');
        assert.equal(isWallPixel(49, 181, 45, false), true);
        assert.equal(isWallPixel(10, 10, 10, false), false);
        assert.equal(isWallPixel(10, 10, 10, true), true);
        assert.equal(snapToGrid(23), 30);

        // Build synthetic 16x16 RGBA image with 4x4 green wall tiles around border
        const sw = 16, sh = 16;
        const rgba = new Uint8ClampedArray(sw * sh * 4);
        for (let y = 0; y < sh; y++) {
            for (let x = 0; x < sw; x++) {
                const isBorder = x < 4 || x >= 12 || y < 4 || y >= 12;
                const i = (y * sw + x) * 4;
                rgba[i] = isBorder ? 49 : 0;
                rgba[i + 1] = isBorder ? 181 : 0;
                rgba[i + 2] = isBorder ? 45 : 0;
                rgba[i + 3] = 255;
            }
        }
        const detected = autoDetectTileSize(rgba, sw, sh, false);
        assert.equal(detected.tileW, 4);
        assert.equal(detected.tileH, 4);

        const ext = extractRoomFromPixels(rgba, sw, sh, 4, 4, false);
        assert.equal(ext.cols, 4);
        assert.equal(ext.rows, 4);
        assert.equal(ext.hasWall, true);
        assert.equal(ext.domColor, '#31b52d');
        assert.deepEqual(ext.grid, [
            [1, 1, 1, 1],
            [1, 0, 0, 1],
            [1, 0, 0, 1],
            [1, 1, 1, 1]
        ]);
    });

    it('fuses, resizes, nudges, renames, and safely deletes templates', () => {
        const t1 = { id: 'A', metadata: { cols: 3, rows: 3 }, colors: ['#31b52d'], data: [[1, 0, 0], [0, 0, 0], [0, 0, 0]] };
        const t2 = { id: 'B', metadata: { cols: 3, rows: 3 }, colors: ['#4066e5'], data: [[0, 0, 1], [0, 0, 0], [0, 0, 0]] };

        const fused = fuseTemplates([t1, t2], 'OR', 'Fused_1');
        assert.deepEqual(fused.data[0], [1, 0, 1]);
        assert.equal(fused.colors.length, 2);

        const t3 = { id: 'C', metadata: { cols: 3, rows: 3 }, colors: ['#31b52d'], data: [[1, 1, 0], [0, 0, 0], [0, 0, 0]] };
        const fusedAnd = fuseTemplates([t1, t3], 'AND', 'Fused_AND');
        assert.deepEqual(fusedAnd.data[0], [1, 0, 0]);

        // Nudge right by 1, down by 1
        assert.equal(nudgeTemplateGrid(t1, 1, 1), true);
        assert.deepEqual(t1.data, [[0, 0, 0], [0, 1, 0], [0, 0, 0]]);

        // Resize to 4x2
        assert.equal(resizeTemplateGrid(t1, 4, 2), true);
        assert.equal(t1.metadata.cols, 4);
        assert.equal(t1.metadata.rows, 2);
        assert.deepEqual(t1.data, [[0, 0, 0, 0], [0, 1, 0, 0]]);

        // Rename & delete protection
        const proj = createDefaultProject();
        assert.equal(renameTemplateInProject(proj.templates, proj.stateGraph, 'Template_1', 'Room_A'), true);
        assert.equal(proj.stateGraph[0].templateId, 'Room_A');
        assert.equal(deleteTemplateFromProject(proj.templates, proj.stateGraph, 'Room_A').deleted, false);
    });

    it('reconstructs adjacency + wrap-around links, routes A* orthogonal edges, computes layout & exports to game engine', () => {
        const openTmpl = {
            id: 'Open',
            metadata: { width: 140, height: 96, cols: 4, rows: 4, vault: true },
            colors: ['#c247a8'],
            vault: true,
            data: [
                [1, 0, 0, 1],
                [0, 0, 0, 0],
                [0, 0, 0, 0],
                [1, 0, 0, 1]
            ]
        };
        const match = matchTemplate(openTmpl.data, [openTmpl], 0.6);
        assert.equal(match.template.id, 'Open');
        assert.equal(match.score, 1);

        const graph = [
            { id: 0, templateId: 'Open', color: '#c247a8', n: null, e: null, s: null, w: null, edX: 60, edY: 60, _imgX: 0, _imgY: 0 },
            { id: 1, templateId: 'Open', color: '#c247a8', n: null, e: null, s: null, w: null, edX: 210, edY: 60, _imgX: 140, _imgY: 0 }
        ];
        linkTopologyAdjacencyAndWrap(graph, [openTmpl], 140, 96);
        assert.equal(graph[0].e, 1);
        assert.equal(graph[1].w, 0);
        // Torus wrap-around links west of 0 -> 1 and east of 1 -> 0
        assert.equal(graph[0].w, 1);
        assert.equal(graph[1].e, 0);

        // Bidirectional connect / sever / A* route / force layout
        assert.equal(connectBidirectional(graph, 0, 's', 1, 'n'), true);
        const links = routeOrthogonalLinks(graph);
        assert.ok(links.length >= 1);
        assert.ok(links[0].segments.length >= 1);

        assert.ok(distToSegment(5, 5, 0, 0, 10, 0) === 5);
        assert.deepEqual(getAnchorPoint({ edX: 0, edY: 0 }, 'n'), { x: 45, y: -8 });

        const layout = calculateOptimalLayout(graph, 140, 96, makeSeededRng(11));
        assert.ok(layout[0] && layout[1]);
        assert.notEqual(`${layout[0].x},${layout[0].y}`, `${layout[1].x},${layout[1].y}`);

        // Project JSON round-trip
        const parsed = parseProject(serializeProject([openTmpl], graph));
        assert.equal(parsed.templates.length, 1);
        assert.equal(parsed.stateGraph.length, 2);

        // Export JS round-trip directly into copts-engine.js (including castle flag & custom playtest state)
        openTmpl.castle = true;
        openTmpl.metadata.castle = true;
        const { configStr, exportTemplates, exportState } = exportGameConfigJs([openTmpl], graph);
        assert.ok(configStr.includes('const LEVEL_TEMPLATES ='));
        assert.ok(configStr.includes('const MAP_STATE ='));
        assert.equal(exportTemplates[0].metadata.vault, true);
        assert.equal(exportTemplates[0].metadata.castle, true);

        const decodedTmpls = decodeTemplates(exportTemplates);
        const decodedMap = decodeMapState(exportState);
        const { maze, vaultRoomId } = buildMaze(decodedMap, decodedTmpls, 1);
        assert.equal(vaultRoomId, 0);
        assert.ok(maze[0] && maze[1]);

        const customState = createGameState({
            name: 'Playtest Map',
            spawnRoom: 0,
            templates: exportTemplates,
            mapState: exportState
        }, makeSeededRng(7));
        assert.equal(customState.isCustom, true);
        assert.equal(customState.currentRoomId, 0);
        assert.equal(customState.mapState.length, 2);

        // Sever & delete node cleanup
        severLink(graph, 0, 's');
        assert.equal(graph[0].s, null);
        const reduced = deleteNodeFromGraph(graph, 1);
        assert.equal(reduced.length, 1);
        assert.equal(reduced[0].e, null);
        assert.equal(reduced[0].w, null);
    });
});
