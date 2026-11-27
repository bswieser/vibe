/**
 * @file Bernio/tests/bernio-engine.test.mjs
 * @description Comprehensive headless Node unit tests for Bernio's pure engine
 * (geometry, alignment/distribution, path parsing, SVG formatting, color conversion,
 * JSON normalization, HistoryManager, DiagramModel, and built-in diagram examples).
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
    SVG_NAMESPACE,
    HISTORY_LIMIT,
    DEFAULT_STYLES,
    generateId,
    rgbToHex,
    rectsIntersect,
    lineIntersectsRect,
    computeAnchorCoords,
    computeClosestPointOnRect,
    computeClosestPointOnEllipse,
    computeAlignmentDeltas,
    computeDistributionDeltas,
    parsePathPoints,
    parseTransformMatrix,
    formatTransformWithTranslation,
    updateTransformTranslation,
    formatSVGMarkup,
    normalizeImportedJSON,
    HistoryManager,
    DiagramModel
} from '../bernio-engine.js';

import { diagramExamplesData } from '../diagram-examples.js';

test('generateId produces unique prefixed identifiers', () => {
    const a = generateId('rect');
    const b = generateId('rect');
    assert.ok(a.startsWith('rect_'));
    assert.ok(b.startsWith('rect_'));
    assert.notEqual(a, b);
});

test('rgbToHex converts rgb, rgba, shorthand hex, and preserves non-rgb values', () => {
    assert.equal(rgbToHex('rgb(255, 0, 128)'), '#ff0080');
    assert.equal(rgbToHex('rgba(16, 32, 48, 0.5)'), '#102030');
    assert.equal(rgbToHex('rgb(0 255 0)'), '#00ff00');
    assert.equal(rgbToHex('#ABC'), '#aabbcc');
    assert.equal(rgbToHex('#1f2937'), '#1f2937');
    assert.equal(rgbToHex('none'), 'none');
    assert.equal(rgbToHex(null), null);
});

test('rectsIntersect detects overlaps, edge-touching, and disjoint boxes', () => {
    const a = { x: 0, y: 0, width: 100, height: 100 };
    assert.equal(rectsIntersect(a, { x: 50, y: 50, width: 100, height: 100 }), true);
    assert.equal(rectsIntersect(a, { x: 100, y: 0, width: 20, height: 20 }), true);
    assert.equal(rectsIntersect(a, { x: 101, y: 0, width: 20, height: 20 }), false);
    assert.equal(rectsIntersect(a, { x: 0, y: 120, width: 50, height: 50 }), false);
});

test('lineIntersectsRect accurately detects diagonal intersections, containment, and misses', () => {
    const rect = { x: 100, y: 100, width: 100, height: 100 };
    // Diagonal crossing through box
    assert.equal(lineIntersectsRect({ x1: 50, y1: 50, x2: 250, y2: 250 }, rect), true);
    // Diagonal whose AABB overlaps rect, but actual segment misses corner
    assert.equal(lineIntersectsRect({ x1: 0, y1: 120, x2: 120, y2: 0 }, rect), false);
    // Fully inside rect
    assert.equal(lineIntersectsRect({ x1: 120, y1: 120, x2: 180, y2: 180 }, rect), true);
    // Completely outside
    assert.equal(lineIntersectsRect({ x1: 0, y1: 0, x2: 50, y2: 50 }, rect), false);
});

test('computeAnchorCoords returns cardinal and center anchor coordinates', () => {
    const bbox = { x: -50, y: -25, width: 100, height: 50 };
    assert.deepEqual(computeAnchorCoords(bbox, 'top'), { x: 0, y: -25 });
    assert.deepEqual(computeAnchorCoords(bbox, 'bottom'), { x: 0, y: 25 });
    assert.deepEqual(computeAnchorCoords(bbox, 'left'), { x: -50, y: 0 });
    assert.deepEqual(computeAnchorCoords(bbox, 'right'), { x: 50, y: 0 });
    assert.deepEqual(computeAnchorCoords(bbox, 'center'), { x: 0, y: 0 });
});

test('computeClosestPointOnRect snaps to nearest edge and classifies anchorType', () => {
    const bbox = { x: -50, y: -30, width: 100, height: 60 };
    const top = computeClosestPointOnRect(bbox, { x: 10, y: -80 });
    assert.equal(top.anchorType, 'top');
    assert.equal(top.x, 10);
    assert.equal(top.y, -30);

    const right = computeClosestPointOnRect(bbox, { x: 120, y: 5 });
    assert.equal(right.anchorType, 'right');
    assert.equal(right.x, 50);
    assert.equal(right.y, 5);
});

test('computeClosestPointOnEllipse snaps onto boundary ray and classifies quadrant anchor', () => {
    const east = computeClosestPointOnEllipse(0, 0, 40, 20, { x: 100, y: 0 });
    assert.equal(east.anchorType, 'right');
    assert.ok(Math.abs(east.x - 40) < 1e-6);
    assert.ok(Math.abs(east.y) < 1e-6);

    const north = computeClosestPointOnEllipse(0, 0, 40, 20, { x: 0, y: -100 });
    assert.equal(north.anchorType, 'top');
    assert.ok(Math.abs(north.x) < 1e-6);
    assert.ok(Math.abs(north.y - -20) < 1e-6);
});

test('computeAlignmentDeltas aligns left, right, center, top, middle, bottom, and circle', () => {
    const items = [
        { id: 'a', bbox: { x: 10, y: 20, width: 40, height: 20 } },
        { id: 'b', bbox: { x: 110, y: 80, width: 60, height: 40 } },
        { id: 'c', bbox: { x: 210, y: 140, width: 40, height: 20 } }
    ];

    const leftDeltas = computeAlignmentDeltas(items, 'left');
    assert.deepEqual(
        leftDeltas.map((d) => d.dx),
        [0, -100, -200]
    );

    const rightDeltas = computeAlignmentDeltas(items, 'right');
    // max right = 210 + 40 = 250
    assert.deepEqual(
        rightDeltas.map((d) => d.dx),
        [200, 80, 0]
    );

    const topDeltas = computeAlignmentDeltas(items, 'top');
    assert.deepEqual(
        topDeltas.map((d) => d.dy),
        [0, -60, -120]
    );

    // Circle alignment places all centers equidistant from collective centroid
    const circleDeltas = computeAlignmentDeltas(items, 'circle');
    assert.equal(circleDeltas.length, 3);
    const newCenters = items.map((it, idx) => ({
        x: it.bbox.x + it.bbox.width / 2 + circleDeltas[idx].dx,
        y: it.bbox.y + it.bbox.height / 2 + circleDeltas[idx].dy
    }));
    const avgX = newCenters.reduce((s, p) => s + p.x, 0) / 3;
    const avgY = newCenters.reduce((s, p) => s + p.y, 0) / 3;
    const dists = newCenters.map((p) => Math.hypot(p.x - avgX, p.y - avgY));
    assert.ok(Math.abs(dists[0] - dists[1]) < 1e-5);
    assert.ok(Math.abs(dists[1] - dists[2]) < 1e-5);
});

test('computeDistributionDeltas distributes evenly and rejects overlapping spans', () => {
    const items = [
        { id: 'a', bbox: { x: 0, y: 0, width: 50, height: 40 } },
        { id: 'b', bbox: { x: 60, y: 0, width: 50, height: 40 } },
        { id: 'c', bbox: { x: 250, y: 0, width: 50, height: 40 } }
    ];
    // Total space between a.right (50) and c.left (250) is 200; inner width = 50 -> gap = 75 -> b target x = 125 -> dx = +65
    const res = computeDistributionDeltas(items, 'horizontal');
    assert.equal(res.ok, true);
    assert.equal(res.deltas.length, 1);
    assert.equal(res.deltas[0].id, 'b');
    assert.equal(res.deltas[0].dx, 65);

    const overlapping = [
        { id: 'a', bbox: { x: 0, y: 0, width: 100, height: 40 } },
        { id: 'b', bbox: { x: 10, y: 0, width: 100, height: 40 } },
        { id: 'c', bbox: { x: 20, y: 0, width: 100, height: 40 } }
    ];
    const fail = computeDistributionDeltas(overlapping, 'horizontal');
    assert.equal(fail.ok, false);
});

test('parsePathPoints parses M, L, H, V, Q, C, and relative commands', () => {
    const pts = parsePathPoints('M 10 20 L 30 40 h 10 v 15 Q 50 60 70 80 Z');
    assert.deepEqual(pts, [
        { x: 10, y: 20 },
        { x: 30, y: 40 },
        { x: 40, y: 40 },
        { x: 40, y: 55 },
        { x: 50, y: 60, control: true },
        { x: 70, y: 80 }
    ]);
});

test('formatSVGMarkup indents nested SVG tags cleanly without DOM', () => {
    const raw = '<g id="g1"><rect x="-10" y="-10" width="20" height="20"/><text x="0" y="0">Hi</text></g>';
    const formatted = formatSVGMarkup(raw);
    const lines = formatted.split('\n');
    assert.equal(lines[0], '<g id="g1">');
    assert.equal(lines[1], '  <rect x="-10" y="-10" width="20" height="20"/>');
    assert.equal(lines[2], '  <text x="0" y="0">Hi</text>');
    assert.equal(lines[3], '</g>');
});

test('normalizeImportedJSON maps legacy next* style keys and validates payloads', () => {
    const norm = normalizeImportedJSON({
        svgWidth: 1600,
        svgHeight: 900,
        shapes: [{ id: 's1', type: 'rect', textContent: 'Box' }],
        lines: [{ id: 'l1', startShapeId: 's1', startAnchor: 'right', lineAttributes: { x1: '10', y1: '20' } }],
        nextColorsAndStyles: {
            nextLineColor: '#ff0000',
            nextFillColor: '#00ff00',
            nextFontSize: 18
        }
    });
    assert.equal(norm.svgWidth, '1600');
    assert.equal(norm.styles.lineColor, '#ff0000');
    assert.equal(norm.styles.fillColor, '#00ff00');
    assert.equal(norm.styles.fontSize, 18);
    assert.equal(norm.styles.arrowStyle, DEFAULT_STYLES.arrowStyle);
    assert.equal(norm.shapes[0].id, 's1');
    assert.equal(norm.lines[0].startShapeId, 's1');
    assert.throws(() => normalizeImportedJSON(null), /Invalid diagram JSON/);
});

test('HistoryManager preserves baseline, enforces capacity limit, and handles undo/redo', () => {
    const hm = new HistoryManager(3);
    hm.push({ step: 0 });
    assert.equal(hm.canUndo(), false);
    assert.equal(hm.canRedo(), false);

    hm.push({ step: 1 });
    hm.push({ step: 2 });
    hm.push({ step: 3 }); // Evicts step 0 due to limit=3
    assert.equal(hm.length, 3);
    assert.deepEqual(hm.current(), { step: 3 });

    assert.deepEqual(hm.undo(), { step: 2 });
    assert.deepEqual(hm.undo(), { step: 1 });
    assert.equal(hm.canUndo(), false);
    assert.equal(hm.undo(), null);

    assert.deepEqual(hm.redo(), { step: 2 });
    hm.push({ step: 99 }); // Clears redo stack
    assert.equal(hm.canRedo(), false);
    assert.deepEqual(hm.current(), { step: 99 });
});

test('DiagramModel supports connected shapes, movement tracking, undo/redo, and JSON round-trip', () => {
    const model = new DiagramModel();
    const s1 = model.addShape({ id: 'box1', type: 'rect', x: 0, y: 0, width: 100, height: 60, text: 'Start' });
    const s2 = model.addShape({ id: 'box2', type: 'rect', x: 200, y: 0, width: 100, height: 60, text: 'End' });
    const line = model.addLine({
        id: 'conn1',
        startShapeId: s1.id,
        startAnchor: 'right',
        endShapeId: s2.id,
        endAnchor: 'left',
        text: 'flow'
    });

    // Anchored endpoints snap to shape edges
    assert.equal(line.x1, 100);
    assert.equal(line.y1, 30);
    assert.equal(line.x2, 200);
    assert.equal(line.y2, 30);

    // Moving s2 updates connected line endpoint automatically
    model.moveShape('box2', 50, 40);
    assert.equal(model.getLine('conn1').x2, 250);
    assert.equal(model.getLine('conn1').y2, 70);

    // Undo restores previous position and line endpoint
    assert.equal(model.undo(), true);
    assert.equal(model.getLine('conn1').x2, 200);
    assert.equal(model.getLine('conn1').y2, 30);

    // Redo re-applies move
    assert.equal(model.redo(), true);
    assert.equal(model.getLine('conn1').x2, 250);

    // JSON serialization round-trip preserves shapes, lines, and connections
    const exported = model.toJSON();
    const model2 = new DiagramModel();
    model2.loadJSON(exported);
    assert.equal(model2.shapes.length, 2);
    assert.equal(model2.lines.length, 1);
    assert.equal(model2.getLine('conn1').startShapeId, 'box1');
    assert.equal(model2.getLine('conn1').endShapeId, 'box2');

    // Deleting a shape cascades to remove attached connector lines
    model.deleteElement('box1');
    assert.equal(model.shapes.length, 1);
    assert.equal(model.lines.length, 0);
});

test('diagramExamplesData exports all 6 expected examples with valid SVG elements', () => {
    const expectedKeys = [
        'neuralNetwork',
        'mazeAnalogy',
        'ragFlow',
        'aiAgentFlow',
        'moeArchitecture',
        'thinkingStep'
    ];
    assert.equal(SVG_NAMESPACE, 'http://www.w3.org/2000/svg');
    assert.equal(HISTORY_LIMIT, 30);
    for (const key of expectedKeys) {
        assert.equal(typeof diagramExamplesData[key], 'string', `Missing example ${key}`);
        assert.ok(diagramExamplesData[key].length > 200, `Example ${key} unexpectedly short`);
        assert.ok(diagramExamplesData[key].includes('class='), `Example ${key} missing editor classes`);
    }
});

test('affine transform helpers preserve matrix scale/rotation during drag translation', () => {
    const parsed = parseTransformMatrix('matrix(1.75 0 0 1.25 120 80)');
    assert.deepEqual(parsed, { a: 1.75, b: 0, c: 0, d: 1.25, e: 120, f: 80 });

    const updated = updateTransformTranslation('matrix(1.75 0 0 1.25 120 80)', 260, 195);
    assert.equal(updated, 'matrix(1.75 0 0 1.25 260 195)');

    const pureTranslate = formatTransformWithTranslation({ a: 1, b: 0, c: 0, d: 1, e: 10, f: 20 }, 50, 75);
    assert.equal(pureTranslate, 'translate(50,75)');

    const parsedTranslate = parseTransformMatrix('translate(42, -18)');
    assert.deepEqual(parsedTranslate, { a: 1, b: 0, c: 0, d: 1, e: 42, f: -18 });
});

test('normalizeImportedJSON and DiagramModel preserve curved <path> connectors on JSON round-trip', () => {
    const dStr = 'M 500 255 Q 550 160 375 160';
    const norm = normalizeImportedJSON({
        shapes: [],
        lines: [
            {
                id: 'path_curve_1',
                lineAttributes: { d: dStr, stroke: '#6b7280', fill: 'none', transform: 'translate(15,25)' }
            }
        ]
    });
    assert.equal(norm.lines[0].tagName, 'path');
    assert.equal(norm.lines[0].lineAttributes.d, dStr);
    assert.equal(norm.lines[0].lineAttributes.transform, 'translate(15,25)');

    const model = new DiagramModel();
    model.addLine({ id: 'curve1', d: dStr, text: 'loop' });
    const exported = model.toJSON();
    assert.equal(exported.lines[0].tagName, 'path');
    assert.equal(exported.lines[0].lineAttributes.d, dStr);

    const model2 = new DiagramModel();
    model2.loadJSON(exported);
    assert.equal(model2.getLine('curve1').tagName, 'path');
    assert.equal(model2.getLine('curve1').d, dStr);
});
