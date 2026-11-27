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

    // 10. Regression: Resized group preserves scale on drag AND connected line stays snapped to grouped child
    await cdp.eval('window.bernioApp.clearCanvas()');
    const groupScaleAndConn = await cdp.eval(`(() => {
        const idA = window.bernioApp.createShape('rect', 60, 60, 100, 60, 'A');
        const idB = window.bernioApp.createShape('rect', 60, 180, 100, 60, 'B');
        const idExt = window.bernioApp.createShape('rect', 340, 100, 100, 60, 'Ext');

        // Draw a line connecting A (will be grouped) -> Ext (external)
        document.getElementById('lineTool').click();
        const svg = document.getElementById('svgCanvas');
        const container = document.getElementById('svgCanvasContainer');
        const rect = svg.getBoundingClientRect();
        const mk = (type, x, y) => new PointerEvent(type, {
            bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
            button: 0, buttons: type === 'pointerup' ? 0 : 1,
            clientX: rect.left + x, clientY: rect.top + y
        });
        const aEl = document.getElementById(idA);
        aEl.dispatchEvent(mk('pointerdown', 110, 90));
        container.dispatchEvent(mk('pointermove', 380, 130));
        document.dispatchEvent(mk('pointerup', 380, 130));

        // Group A and B
        window.bernioApp.selectById(idA, false);
        window.bernioApp.selectById(idB, true);
        window.bernioApp.groupSelectedElements();

        const stGroup = window.bernioApp.getState();
        const groupObj = stGroup.shapes.find((s) => s.type === 'group');
        const groupEl = document.getElementById(groupObj.id);
        const lineId = stGroup.lines[0].id;
        const lineEl = document.getElementById(lineId);

        // Resize the group via its SE handle
        const seHandle = groupEl.querySelector('.resize-handle[data-handle-type="se"]');
        const seBox = seHandle.getBoundingClientRect();
        seHandle.dispatchEvent(new PointerEvent('pointerdown', {
            bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
            button: 0, buttons: 1, clientX: seBox.left + 4, clientY: seBox.top + 4
        }));
        container.dispatchEvent(new PointerEvent('pointermove', {
            bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
            button: 0, buttons: 1, clientX: seBox.left + 64, clientY: seBox.top + 44
        }));
        document.dispatchEvent(new PointerEvent('pointerup', {
            bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
            button: 0, buttons: 0, clientX: seBox.left + 64, clientY: seBox.top + 44
        }));

        const mAfterResize = groupEl.transform.baseVal.consolidate().matrix;
        const scaleAfterResize = { a: mAfterResize.a, d: mAfterResize.d };
        const x1BeforeDrag = parseFloat(lineEl.getAttribute('x1'));
        const y1BeforeDrag = parseFloat(lineEl.getAttribute('y1'));

        // Now drag the resized group by (+50, +30)
        const gBox = groupEl.getBoundingClientRect();
        const dragStartX = gBox.left + gBox.width * 0.5;
        const dragStartY = gBox.top + gBox.height * 0.5;
        groupEl.dispatchEvent(new PointerEvent('pointerdown', {
            bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
            button: 0, buttons: 1, clientX: dragStartX, clientY: dragStartY
        }));
        container.dispatchEvent(new PointerEvent('pointermove', {
            bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
            button: 0, buttons: 1, clientX: dragStartX + 50, clientY: dragStartY + 30
        }));
        document.dispatchEvent(new PointerEvent('pointerup', {
            bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
            button: 0, buttons: 0, clientX: dragStartX + 50, clientY: dragStartY + 30
        }));

        const mAfterDrag = groupEl.transform.baseVal.consolidate().matrix;
        const x1AfterDrag = parseFloat(lineEl.getAttribute('x1'));
        const y1AfterDrag = parseFloat(lineEl.getAttribute('y1'));

        return {
            scaleAfterResize,
            scaleAfterDrag: { a: mAfterDrag.a, d: mAfterDrag.d },
            lineDeltaX: x1AfterDrag - x1BeforeDrag,
            lineDeltaY: y1AfterDrag - y1BeforeDrag
        };
    })()`);
    assert.ok(groupScaleAndConn.scaleAfterResize.a > 1.2, `Expected resized group scaleX > 1.2, got ${groupScaleAndConn.scaleAfterResize.a}`);
    assert.ok(
        Math.abs(groupScaleAndConn.scaleAfterDrag.a - groupScaleAndConn.scaleAfterResize.a) < 1e-3,
        `Dragging resized group reset scaleX: ${groupScaleAndConn.scaleAfterResize.a} -> ${groupScaleAndConn.scaleAfterDrag.a}`
    );
    assert.ok(
        Math.abs(groupScaleAndConn.scaleAfterDrag.d - groupScaleAndConn.scaleAfterResize.d) < 1e-3,
        `Dragging resized group reset scaleY: ${groupScaleAndConn.scaleAfterResize.d} -> ${groupScaleAndConn.scaleAfterDrag.d}`
    );
    assert.ok(
        Math.abs(groupScaleAndConn.lineDeltaX - 50) < 2 && Math.abs(groupScaleAndConn.lineDeltaY - 30) < 2,
        `Connected line did not track grouped child during drag: delta=(${groupScaleAndConn.lineDeltaX}, ${groupScaleAndConn.lineDeltaY})`
    );

    // 11. Regression: Curved <path class="line connectable"> drag + JSON round-trip
    const pathRoundTrip = await cdp.eval(`(() => {
        window.bernioApp.loadExample('aiAgentFlow');
        const pathEl = document.getElementById('path_agent_loop');
        const origD = pathEl.getAttribute('d');
        window.bernioApp.selectById('path_agent_loop', false);
        const centerHandle = document.querySelector('.line-center-handle[data-parent-id="path_agent_loop"]');
        const hBox = centerHandle.getBoundingClientRect();
        const container = document.getElementById('svgCanvasContainer');
        centerHandle.dispatchEvent(new PointerEvent('pointerdown', {
            bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
            button: 0, buttons: 1, clientX: hBox.left + 4, clientY: hBox.top + 4
        }));
        container.dispatchEvent(new PointerEvent('pointermove', {
            bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
            button: 0, buttons: 1, clientX: hBox.left + 34, clientY: hBox.top + 24
        }));
        document.dispatchEvent(new PointerEvent('pointerup', {
            bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
            button: 0, buttons: 0, clientX: hBox.left + 34, clientY: hBox.top + 24
        }));
        const hasDeadX1 = pathEl.hasAttribute('x1');
        const transformAfterDrag = pathEl.getAttribute('transform') || '';

        const exported = window.bernioApp.exportJSONData();
        window.bernioApp.clearCanvas();
        const ok = window.bernioApp.importJSONData(exported);
        const restoredPath = document.getElementById('path_agent_loop');
        return {
            ok,
            hasDeadX1,
            transformAfterDrag,
            restoredTag: restoredPath?.tagName?.toLowerCase(),
            restoredD: restoredPath?.getAttribute('d'),
            origD
        };
    })()`);
    assert.equal(pathRoundTrip.ok, true);
    assert.equal(pathRoundTrip.hasDeadX1, false, '<path> drag should not write dead x1 attribute');
    assert.ok(pathRoundTrip.transformAfterDrag.includes('translate'), `Expected transform translate on dragged <path>, got: ${pathRoundTrip.transformAfterDrag}`);
    assert.equal(pathRoundTrip.restoredTag, 'path', 'JSON round-trip must preserve <path> connector tag');
    assert.equal(pathRoundTrip.restoredD, pathRoundTrip.origD, 'JSON round-trip must preserve <path d="...">');

    // 12. Regression: Duplicate (Ctrl+D), Copy/Paste, Arrow start/both, Clear Canvas button, & Autosave
    const uxChecks = await cdp.eval(`(() => {
        window.bernioApp.clearCanvas();
        const s1 = window.bernioApp.createShape('rect', 100, 100, 80, 50, 'Orig');
        window.bernioApp.selectById(s1, false);

        // Trigger Ctrl+D keyboard shortcut
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true, bubbles: true }));
        const afterDupCount = window.bernioApp.getState().shapeCount;

        // Trigger Ctrl+C then Ctrl+V
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, bubbles: true }));
        const afterPasteCount = window.bernioApp.getState().shapeCount;

        // Verify autosave populated localStorage
        const autosavePresent = Boolean(window.localStorage.getItem('bernio_autosave_v1'));

        // Verify arrow styles start & both exist and PNG export button exists
        const arrowOptions = Array.from(document.getElementById('arrowStyle').options).map((o) => o.value);
        const hasStartMarker = Boolean(document.getElementById('arrowhead-start'));
        const hasPngBtn = Boolean(document.getElementById('exportPNG'));

        // Verify visible Clear Canvas button with confirmation modal
        document.getElementById('clearCanvas').click();
        const modalVisible = !document.getElementById('confirmationModal').classList.contains('hidden');
        document.getElementById('modalConfirmBtn').click();
        const afterClearCount = window.bernioApp.getState().shapeCount;
        const autosaveCleared = window.localStorage.getItem('bernio_autosave_v1') === null;

        return {
            afterDupCount,
            afterPasteCount,
            autosavePresent,
            arrowOptions,
            hasStartMarker,
            hasPngBtn,
            modalVisible,
            afterClearCount,
            autosaveCleared
        };
    })()`);
    assert.equal(uxChecks.afterDupCount, 2, 'Ctrl+D should duplicate selected shape');
    assert.equal(uxChecks.afterPasteCount, 3, 'Ctrl+C/V should copy & paste selected shape');
    assert.equal(uxChecks.autosavePresent, true, 'Autosave should write bernio_autosave_v1');
    assert.ok(uxChecks.arrowOptions.includes('start') && uxChecks.arrowOptions.includes('both'), 'Arrow style must include start and both');
    assert.equal(uxChecks.hasStartMarker, true, 'SVG <defs> must include #arrowhead-start');
    assert.equal(uxChecks.hasPngBtn, true, 'Toolbar/Footer must include #exportPNG button');
    assert.equal(uxChecks.modalVisible, true, 'Clear Canvas button should show confirmation modal');
    assert.equal(uxChecks.afterClearCount, 0, 'Confirming Clear Canvas should empty canvas');
    assert.equal(uxChecks.autosaveCleared, true, 'Clearing canvas should clear autosave draft');
});

console.log('Bernio browser smoke test PASSED (0 JS/CDP console errors).');
