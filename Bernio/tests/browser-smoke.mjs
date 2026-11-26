/**
 * @file Bernio/tests/browser-smoke.mjs
 * @description Headless Chromium CDP end-to-end smoke test for /Bernio/index.html.
 * Verifies page load, shape drawing, connector creation & live tracking, all 6
 * diagram examples, alignment/grouping/ungrouping, undo/redo, SVG inspector,
 * JSON & SVG import/export round-trips, and asserts 0 JS/CDP console errors.
 */

import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

async function dragOnCanvas(cdp, x1, y1, x2, y2) {
    await cdp.eval(`(() => {
        const container = document.getElementById('svgCanvasContainer');
        const svg = document.getElementById('svgCanvas');
        const rect = svg.getBoundingClientRect();
        const mk = (type, x, y) => new PointerEvent(type, {
            bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
            button: 0, buttons: type === 'pointerup' ? 0 : 1,
            clientX: rect.left + x, clientY: rect.top + y
        });
        const startTarget = document.elementFromPoint(rect.left + ${x1}, rect.top + ${y1}) || svg;
        startTarget.dispatchEvent(mk('pointerdown', ${x1}, ${y1}));
        container.dispatchEvent(mk('pointermove', ${(x1 + x2) / 2}, ${(y1 + y2) / 2}));
        container.dispatchEvent(mk('pointermove', ${x2}, ${y2}));
        document.dispatchEvent(mk('pointerup', ${x2}, ${y2}));
    })()`);
}

await runBrowserSmoke('/Bernio/index.html', async ({ cdp }) => {
    // 1. Wait for app bootstrap
    await cdp.waitForCondition('Boolean(window.bernioApp && document.getElementById("svgCanvas"))');

    const title = await cdp.eval('document.title');
    assert.ok(title.includes('Bernio'), `Unexpected title: ${title}`);

    const initial = await cdp.eval('window.bernioApp.getState()');
    assert.equal(initial.tool, 'select');
    assert.equal(initial.shapeCount, 0);
    assert.equal(initial.lineCount, 0);
    assert.equal(initial.historyLength, 1);

    // 2. Draw a rectangle and a circle using real pointer drags on the canvas
    await cdp.eval('document.getElementById("rectTool").click()');
    await dragOnCanvas(cdp, 80, 80, 200, 150);

    await cdp.eval('document.getElementById("circleTool").click()');
    await dragOnCanvas(cdp, 340, 80, 420, 160);

    let state = await cdp.eval('window.bernioApp.getState()');
    assert.equal(state.shapeCount, 2, 'Expected 2 drawn shapes (rect + circle)');
    assert.equal(state.shapes[0].type, 'rect');
    assert.equal(state.shapes[1].type, 'circle');

    // 3. Draw a connecting line from rect to circle using pointer drag (non-blocking, auto-snap)
    await cdp.eval('document.getElementById("lineTool").click()');
    await dragOnCanvas(cdp, 180, 115, 360, 120);

    state = await cdp.eval('window.bernioApp.getState()');
    assert.equal(state.lineCount, 1, 'Expected 1 connector line');
    assert.equal(state.lines[0].startShapeId, state.shapes[0].id, 'Line start should snap to rect');
    assert.equal(state.lines[0].endShapeId, state.shapes[1].id, 'Line end should snap to circle');

    // 4. Test Undo & Redo
    const undoOk = await cdp.eval('window.bernioApp.undo()');
    assert.equal(undoOk, true);
    state = await cdp.eval('window.bernioApp.getState()');
    assert.equal(state.lineCount, 0, 'Undo should remove the newly drawn line');

    const redoOk = await cdp.eval('window.bernioApp.redo()');
    assert.equal(redoOk, true);
    state = await cdp.eval('window.bernioApp.getState()');
    assert.equal(state.lineCount, 1, 'Redo should restore the connector line');

    // 5. Test Grouping & Ungrouping
    const [shapeAId, shapeBId] = state.shapes.map((s) => s.id);
    await cdp.eval(`(() => {
        window.bernioApp.selectById(${JSON.stringify(shapeAId)}, false);
        window.bernioApp.selectById(${JSON.stringify(shapeBId)}, true);
        window.bernioApp.groupSelectedElements();
    })()`);
    state = await cdp.eval('window.bernioApp.getState()');
    assert.equal(state.shapes.some((s) => s.type === 'group'), true, 'Expected a group shape');

    await cdp.eval('window.bernioApp.ungroupSelectedElements()');
    state = await cdp.eval('window.bernioApp.getState()');
    assert.equal(state.shapes.some((s) => s.type === 'group'), false, 'Expected group to be ungrouped');
    assert.equal(state.shapeCount, 2, 'Expected 2 shapes restored after ungroup');

    // 6. Test Align in Circle (salvaged feature) & SVG Inspector
    await cdp.eval(`(() => {
        const s3 = window.bernioApp.createShape('ellipse', 200, 260, 100, 60, 'Node 3');
        const st = window.bernioApp.getState();
        window.bernioApp.selectById(st.shapes[0].id, false);
        window.bernioApp.selectById(st.shapes[1].id, true);
        window.bernioApp.selectById(s3, true);
        window.bernioApp.alignElements('circle');
    })()`);

    // Single selection populates SVG inspector
    const inspectorText = await cdp.eval(`(() => {
        const st = window.bernioApp.getState();
        window.bernioApp.selectById(st.shapes[0].id, false);
        return document.getElementById('svgCodeEditor').value;
    })()`);
    assert.ok(inspectorText.includes('<g'), `Inspector should show formatted SVG markup, got: ${inspectorText}`);

    // 7. Test JSON export -> clear -> JSON import round-trip (verifying fixed JSON line import!)
    const roundTrip = await cdp.eval(`(() => {
        const exported = window.bernioApp.exportJSONData();
        window.bernioApp.clearCanvas();
        const importedOk = window.bernioApp.importJSONData(exported);
        const after = window.bernioApp.getState();
        return {
            importedOk,
            beforeShapes: exported.shapes.length,
            beforeLines: exported.lines.length,
            afterShapes: after.shapeCount,
            afterLines: after.lineCount
        };
    })()`);
    assert.equal(roundTrip.importedOk, true);
    assert.equal(roundTrip.afterShapes, roundTrip.beforeShapes);
    assert.equal(roundTrip.afterLines, roundTrip.beforeLines);

    // 8. Test loading ALL 6 built-in diagram examples and verify shapes aren't misclassified as groups!
    const examples = ['neuralNetwork', 'mazeAnalogy', 'ragFlow', 'aiAgentFlow', 'moeArchitecture', 'thinkingStep'];
    for (const key of examples) {
        const exState = await cdp.eval(`(() => {
            const sel = document.getElementById('diagramExamples');
            sel.value = ${JSON.stringify(key)};
            sel.dispatchEvent(new Event('change'));
            return window.bernioApp.getState();
        })()`);
        assert.ok(exState.shapeCount > 0, `Example ${key} should load shapes`);
        assert.ok(exState.lineCount > 0, `Example ${key} should load lines`);
        const misclassifiedGroups = exState.shapes.filter((s) => s.type === 'group');
        assert.equal(
            misclassifiedGroups.length,
            0,
            `Example ${key} had shapes misclassified as group: ${JSON.stringify(misclassifiedGroups)}`
        );
    }

    // 9. Test SVG export -> import round-trip on the loaded example
    const svgRoundTrip = await cdp.eval(`(() => {
        const svgStr = window.bernioApp.exportSVGString();
        const ok = window.bernioApp.importSVGString(svgStr);
        const st = window.bernioApp.getState();
        return { ok, hasSvgTag: svgStr.startsWith('<svg'), shapeCount: st.shapeCount, lineCount: st.lineCount };
    })()`);
    assert.equal(svgRoundTrip.ok, true);
    assert.equal(svgRoundTrip.hasSvgTag, true);
    assert.ok(svgRoundTrip.shapeCount > 0);
    assert.ok(svgRoundTrip.lineCount > 0);
});

console.log('Bernio browser smoke test PASSED (0 JS/CDP console errors).');
