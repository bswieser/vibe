import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
    DEFAULT_ELEMENTS,
    SNAP_THRESHOLD,
    getDefaultElements,
    normalizeElement,
    normalizeElements,
    normalizeDoorType,
    createElement,
    isObjectOnWall,
    checkOverlap,
    calculateSnap,
    moveElement,
    resizeElement,
    nudgeElement,
    flipElement,
    deleteElement,
    updateElementProps,
    computeWallSegments,
    getDoorSwingPath,
    getCameraConePath,
    createHistory,
    commitHistory,
    undoHistory,
    redoHistory,
    serializeJSON,
    parseJSON,
    exportTakeoffCSV,
    exportFloorplanSVG
} from '../floorplan-engine.js';

const FLOORPLAN_JSON_PATH = path.resolve(import.meta.dirname, '..', 'floorplan.json');

test('preserves all 41 elements from floorplan.json identically as DEFAULT_ELEMENTS', () => {
    const fileData = JSON.parse(fs.readFileSync(FLOORPLAN_JSON_PATH, 'utf8'));
    const defaults = getDefaultElements();

    assert.equal(DEFAULT_ELEMENTS.length, 41, 'Expected all 41 preserved elements from latest save');
    assert.equal(fileData.length, 41, 'floorplan.json should contain all 41 elements');
    assert.equal(defaults.length, 41);

    const byType = defaults.reduce((acc, el) => {
        acc[el.type] = (acc[el.type] || 0) + 1;
        return acc;
    }, {});
    assert.deepEqual(byType, {
        wall: 9,
        door: 6,
        window: 4,
        fireplace: 1,
        region: 20,
        camera: 1
    });

    // Spot-check key user elements
    const labels = new Set(defaults.map(e => e.label));
    for (const expected of ['Top Wall', 'A (32x80.5)', 'B (24x84)', 'C (32x84)', 'Garage I', 'Double J', 'Door K', 'D', 'E', 'F', 'G', 'Fireplace H']) {
        assert.ok(labels.has(expected), `Missing preserved element label: ${expected}`);
    }

    const cam = defaults.find(e => e.id === 'camera-1792272590509');
    assert.ok(cam, 'Preserved camera element must exist');
    assert.equal(cam.angle, 273);
    assert.equal(cam.fov, 60);
    assert.equal(cam.elevation, 60);
    assert.equal('userDataMesh' in cam, false, 'Obsolete Three.js userDataMesh must be stripped');

    // Verify floorplan.json round-trips cleanly to identical normalized data
    const parsedFromFile = parseJSON(fs.readFileSync(FLOORPLAN_JSON_PATH, 'utf8'));
    assert.deepEqual(parsedFromFile, defaults);
});

test('normalizeElement strips userDataMesh, handles legacy z/zh and doorType aliases', () => {
    const legacyDoor = normalizeElement({
        id: 'd-old',
        type: 'door',
        label: 'Legacy',
        x: 10,
        y: 20,
        w: 32,
        h: 10,
        zh: 82,
        z: 2,
        doorType: 'in',
        userDataMesh: { huge: true }
    });
    assert.equal(legacyDoor.zHeight, 82);
    assert.equal(legacyDoor.elevation, 2);
    assert.equal(legacyDoor.doorType, 'in-left');
    assert.equal('userDataMesh' in legacyDoor, false);
    assert.equal(normalizeDoorType('out'), 'out-left');
    assert.equal(normalizeDoorType(undefined), 'open');
});

test('add, update, and delete elements', () => {
    let els = getDefaultElements();
    const added = createElement('window', { id: 'win-test', label: 'Skylight', x: 100, y: 120 });
    assert.equal(added.type, 'window');
    assert.equal(added.w, 30);
    assert.equal(added.h, 10);
    assert.equal(added.elevation, 36);

    els = [...els, added];
    assert.equal(els.length, 42);

    els = updateElementProps(els, 'win-test', { label: 'Bay Window', w: 48, elevation: 40 });
    const updated = els.find(e => e.id === 'win-test');
    assert.equal(updated.label, 'Bay Window');
    assert.equal(updated.w, 48);
    assert.equal(updated.elevation, 40);

    els = deleteElement(els, 'win-test');
    assert.equal(els.length, 41);
    assert.equal(els.find(e => e.id === 'win-test'), undefined);
});

test('calculateSnap aligns and auto-rotates doors/windows to walls within SNAP_THRESHOLD', () => {
    const horizWall = createElement('wall', { id: 'wh', x: 100, y: 200, w: 200, h: 6 });
    const vertWall = createElement('wall', { id: 'wv', x: 100, y: 200, w: 6, h: 200 });

    // Vertical door dragged near horizontal wall -> rotates to horizontal & centers on wall
    const door = createElement('door', { id: 'd-snap', x: 150, y: 195, w: 10, h: 32 });
    const snappedH = calculateSnap(door, [horizWall], 150, 195, SNAP_THRESHOLD);
    assert.equal(snappedH.w, 32, 'Door should auto-rotate to horizontal width');
    assert.equal(snappedH.h, 10, 'Door should auto-rotate to horizontal depth');
    assert.equal(snappedH.y, horizWall.y + (horizWall.h - 10) / 2);

    // Horizontal window dragged near vertical wall -> rotates to vertical & centers on wall
    const win = createElement('window', { id: 'w-snap', x: 92, y: 280, w: 30, h: 10 });
    const snappedV = calculateSnap(win, [vertWall], 92, 280, SNAP_THRESHOLD);
    assert.equal(snappedV.w, 10, 'Window should auto-rotate to vertical width');
    assert.equal(snappedV.h, 30, 'Window should auto-rotate to vertical height');
    assert.equal(snappedV.x, vertWall.x + (vertWall.w - 10) / 2);
});

test('moveElement carries attached objects and Ctrl-stretches connected perpendicular walls', () => {
    const wallTop = createElement('wall', { id: 'wt', x: 100, y: 100, w: 200, h: 6 });
    const wallRight = createElement('wall', { id: 'wr', x: 294, y: 106, w: 6, h: 100 });
    const doorOnTop = createElement('door', { id: 'dt', x: 150, y: 98, w: 32, h: 10 });

    assert.equal(isObjectOnWall(doorOnTop, wallTop), true);

    // Drag top wall down by +35 (outside 20px corner-snap radius) with Ctrl held -> stretches right wall and carries door
    const moved = moveElement([wallTop, wallRight, doorOnTop], 'wt', 0, 35, { ctrlKey: true });
    const wt2 = moved.find(e => e.id === 'wt');
    const wr2 = moved.find(e => e.id === 'wr');
    const dt2 = moved.find(e => e.id === 'dt');

    assert.equal(wt2.y, 135);
    assert.equal(dt2.y, 133, 'Attached door must move with its parent wall');
    assert.equal(wr2.y, 141, 'Connected perpendicular wall top edge should shift down by 35');
    assert.equal(wr2.h, 65, 'Connected perpendicular wall height should shrink by 35');

    // Dragging within corner snap threshold snaps corners together cleanly
    const snapped = moveElement([wallTop, wallRight, doorOnTop], 'wt', 0, 14, { ctrlKey: true });
    assert.equal(snapped.find(e => e.id === 'wt').y, 106, 'Corner snap should align top wall corner to right wall corner');
});

test('joint region moves overlapping elements only when isJoint is true', () => {
    const wall = createElement('wall', { id: 'w-j', x: 100, y: 100, w: 80, h: 6 });
    const joint = createElement('region', { id: 'r-j', x: 98, y: 98, w: 20, h: 20, isJoint: true });
    const nonJoint = createElement('region', { id: 'r-nj', x: 98, y: 98, w: 20, h: 20, isJoint: false });

    assert.equal(checkOverlap(wall, joint), true);
    const movedJoint = moveElement([wall, joint], 'r-j', 15, 10);
    assert.equal(movedJoint.find(e => e.id === 'w-j').x, 115);

    const movedNonJoint = moveElement([wall, nonJoint], 'r-nj', 15, 10);
    assert.equal(movedNonJoint.find(e => e.id === 'w-j').x, 100);
});

test('resizeElement handles all 8 resize handles and clamps minimum dimensions', () => {
    const base = [createElement('wall', { id: 'r1', x: 100, y: 100, w: 60, h: 40 })];
    assert.equal(resizeElement(base, 'r1', 'resize-e', 25, 0)[0].w, 85);
    assert.equal(resizeElement(base, 'r1', 'resize-s', 0, 15)[0].h, 55);

    const wRes = resizeElement(base, 'r1', 'resize-w', 10, 0)[0];
    assert.equal(wRes.x, 110);
    assert.equal(wRes.w, 50);

    const nwRes = resizeElement(base, 'r1', 'resize-nw', 200, 200)[0];
    assert.equal(nwRes.w, 1, 'Width must clamp to >= 1');
    assert.equal(nwRes.h, 1, 'Height must clamp to >= 1');
});

test('flipElement rotates wall + attached door 90 degrees and rotates camera yaw +90', () => {
    const wall = createElement('wall', { id: 'wf', x: 100, y: 200, w: 100, h: 10 });
    const door = createElement('door', { id: 'df', x: 110, y: 200, w: 20, h: 10 });
    const cam = createElement('camera', { id: 'cf', x: 50, y: 50, angle: 315 });

    const flippedWall = flipElement([wall, door], 'wf');
    const wf = flippedWall.find(e => e.id === 'wf');
    const df = flippedWall.find(e => e.id === 'df');
    assert.equal(wf.w, 10);
    assert.equal(wf.h, 100);
    assert.equal(df.w, 10, 'Attached door should rotate with wall');
    assert.equal(df.h, 20);

    const flippedCam = flipElement([cam], 'cf')[0];
    assert.equal(flippedCam.angle, 45, '315 + 90 mod 360 = 45');
});

test('nudgeElement moves wall and attached objects together', () => {
    const wall = createElement('wall', { id: 'wn', x: 100, y: 100, w: 100, h: 6 });
    const win = createElement('window', { id: 'winn', x: 120, y: 98, w: 30, h: 10 });
    const nudged = nudgeElement([wall, win], 'wn', 10, -5);
    assert.equal(nudged[0].x, 110);
    assert.equal(nudged[0].y, 95);
    assert.equal(nudged[1].x, 130);
    assert.equal(nudged[1].y, 93);
});

test('undo / redo history tracks snapshots cleanly and clears redo stack on new commit', () => {
    let hist = createHistory(10);
    const s0 = getDefaultElements();
    hist = commitHistory(hist, s0);
    const s1 = [...s0, createElement('wall', { id: 'extra-1', x: 10, y: 10 })];
    hist = commitHistory(hist, s1);
    const s2 = [...s1, createElement('door', { id: 'extra-2', x: 20, y: 20 })];

    const u1 = undoHistory(hist, s2);
    assert.equal(u1.changed, true);
    assert.equal(u1.elements.length, 42);
    hist = u1.history;

    const u2 = undoHistory(hist, u1.elements);
    assert.equal(u2.changed, true);
    assert.equal(u2.elements.length, 41);
    hist = u2.history;

    const r1 = redoHistory(hist, u2.elements);
    assert.equal(r1.changed, true);
    assert.equal(r1.elements.length, 42);
    hist = r1.history;

    // New commit wipes remaining future branch
    hist = commitHistory(hist, r1.elements);
    assert.equal(hist.future.length, 0);
});

test('computeWallSegments carves openings with headers and sills for preserved floorplan walls', () => {
    const defaults = getDefaultElements();
    const w3 = defaults.find(e => e.id === 'w3'); // Right Wall with 4 windows D/E/F/G (elev 44, zH 37.5)
    const segs = computeWallSegments(w3, defaults);
    // 4 windows -> 5 full-height pillars + 4 headers + 4 sills = 13 wall segments!
    assert.equal(segs.length, 13, 'Wall w3 with 4 windows should carve into 13 3D wall boxes');
    const headers = segs.filter(s => s.elevation > 80);
    const sills = segs.filter(s => s.elevation === 0 && s.zHeight === 44);
    assert.equal(headers.length, 4, 'Should generate 4 window headers');
    assert.equal(sills.length, 4, 'Should generate 4 window sills');
});

test('door swing paths and camera FOV cone generate valid SVG paths', () => {
    for (const dt of ['in-left', 'in-right', 'out-left', 'out-right', 'double-in', 'double-out']) {
        const hPath = getDoorSwingPath({ type: 'door', w: 32, h: 10, doorType: dt });
        const vPath = getDoorSwingPath({ type: 'door', w: 10, h: 32, doorType: dt });
        assert.ok(hPath.startsWith('M '), `Horizontal swing path missing for ${dt}`);
        assert.ok(vPath.startsWith('M '), `Vertical swing path missing for ${dt}`);
    }
    assert.equal(getDoorSwingPath({ type: 'door', w: 32, h: 10, doorType: 'open' }), '');

    const cone = getCameraConePath({ type: 'camera', w: 16, h: 16, angle: 273, fov: 60 });
    assert.ok(cone.startsWith('M 8 8 L '), 'Camera cone should start at camera center');
});

test('CSV takeoff, SVG export, and JSON round-trip work cleanly', () => {
    const defaults = getDefaultElements();

    const csv = exportTakeoffCSV(defaults);
    const lines = csv.trim().split('\n');
    assert.equal(lines[0], 'ID,Type,Label,X,Y,Width,Depth,Vertical_Height,Elevation,Door_Type,Related');
    assert.equal(lines.length, 42, 'Header + 41 element rows');
    assert.ok(csv.includes('d5,door,"Double J"'), 'CSV should contain Double J door row');
    assert.ok(csv.includes('fp1,fireplace,"Fireplace H"'), 'CSV should contain Fireplace H row');

    const svg = exportFloorplanSVG(defaults);
    assert.ok(svg.startsWith('<?xml version="1.0"'));
    assert.ok(svg.includes('<svg ') && svg.includes('</svg>'));
    assert.equal((svg.match(/data-id="/g) || []).length, 41, 'SVG should render all 41 elements');

    const jsonStr = serializeJSON(defaults);
    assert.deepEqual(parseJSON(jsonStr), defaults);
    assert.throws(() => parseJSON('{bad json'), /Invalid JSON/);
    assert.throws(() => parseJSON('{}'), /expected a JSON array/);
    assert.equal(normalizeElements([]).length, 41, 'Empty list falls back to DEFAULT_ELEMENTS');
});
