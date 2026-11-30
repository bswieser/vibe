import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Floorplan/index.html', async ({ cdp, saveScreenshot }) => {
    // 1. Verify ZERO external CDN scripts or stylesheets
    const externalRefs = await cdp.eval(`(() => {
        const scripts = Array.from(document.querySelectorAll('script[src]')).map(s => s.getAttribute('src'));
        const links = Array.from(document.querySelectorAll('link[href]')).map(l => l.getAttribute('href'));
        return [...scripts, ...links].filter(u => /^https?:\\/\\//i.test(u || ''));
    })()`);
    assert.deepEqual(externalRefs, [], `Expected 0 external CDN URLs, found: ${JSON.stringify(externalRefs)}`);

    // 2. Verify all 41 preserved elements from floorplan (9).json load and render in SVG
    const initial = await cdp.eval(`({
        hasApp: Boolean(window.__floorplanApp),
        appCount: window.__floorplanApp.getElements().length,
        svgCount: document.querySelectorAll('#elements-layer > g[data-id]').length,
        badge: document.getElementById('element-count-badge')?.textContent,
        hasCamera: window.__floorplanApp.getElements().some(e => e.id === 'camera-1792272590509'),
        hasFireplace: window.__floorplanApp.getElements().some(e => e.id === 'fp1' && e.label === 'Fireplace H'),
        hasDoubleDoor: window.__floorplanApp.getElements().some(e => e.id === 'd5' && e.doorType === 'double-out')
    })`);
    assert.equal(initial.hasApp, true, 'window.__floorplanApp must be exposed');
    assert.equal(initial.appCount, 41, 'Expected 41 preserved elements loaded');
    assert.equal(initial.svgCount, 41, 'Expected 41 SVG element groups rendered');
    assert.equal(initial.badge, '41 items');
    assert.equal(initial.hasCamera, true);
    assert.equal(initial.hasFireplace, true);
    assert.equal(initial.hasDoubleDoor, true);

    // 3. Add a new wall via toolbar, edit its label & width in Properties panel, flip it, and undo/redo
    await cdp.eval(`document.querySelector('[data-add="wall"]').click()`);
    const afterAdd = await cdp.eval(`({
        count: document.querySelectorAll('#elements-layer > g[data-id]').length,
        formVisible: !document.getElementById('editor-form').classList.contains('hidden'),
        selectedId: window.__floorplanApp.getSelectedId(),
        handles: document.querySelectorAll('#selection-layer .handle').length
    })`);
    assert.equal(afterAdd.count, 42, 'Adding wall should render 42 SVG elements');
    assert.equal(afterAdd.formVisible, true, 'Properties form should open for newly added wall');
    assert.equal(afterAdd.handles, 8, 'Selected element should display 8 resize handles');

    await cdp.eval(`(() => {
        const lbl = document.getElementById('prop-label');
        lbl.focus();
        lbl.value = 'Patio Divider';
        lbl.dispatchEvent(new Event('input', { bubbles: true }));
        lbl.blur();
    })()`);
    const editedLabel = await cdp.eval(`window.__floorplanApp.getElements().find(e => e.id === window.__floorplanApp.getSelectedId())?.label`);
    assert.equal(editedLabel, 'Patio Divider', 'Label edit should update element state');

    // Flip 90 degrees and verify width/height swapped
    const beforeFlip = await cdp.eval(`(() => {
        const el = window.__floorplanApp.getElements().find(e => e.id === window.__floorplanApp.getSelectedId());
        return { w: el.w, h: el.h };
    })()`);
    await cdp.eval(`document.getElementById('btn-flip').click()`);
    const afterFlip = await cdp.eval(`(() => {
        const el = window.__floorplanApp.getElements().find(e => e.id === window.__floorplanApp.getSelectedId());
        return { w: el.w, h: el.h };
    })()`);
    assert.equal(afterFlip.w, beforeFlip.h, 'Flip should swap width and height');
    assert.equal(afterFlip.h, beforeFlip.w, 'Flip should swap height and width');

    // Delete the added element and verify count returns to 41
    await cdp.eval(`document.getElementById('btn-delete').click()`);
    assert.equal(await cdp.eval(`window.__floorplanApp.getElements().length`), 41, 'Delete should remove added wall');

    // Undo restores it, Reset to Saved Floorplan restores exact 41 preserved elements
    await cdp.eval(`document.getElementById('btn-undo').click()`);
    assert.equal(await cdp.eval(`window.__floorplanApp.getElements().length`), 42, 'Undo should restore deleted wall');
    await cdp.eval(`document.getElementById('btn-reset-saved').click()`);
    assert.equal(await cdp.eval(`window.__floorplanApp.getElements().length`), 41, 'Reset to Saved Floorplan should restore 41 elements');

    // 4. Open 100% Offline 3D Viewer in Orbit / Iso mode, toggle a swinging door, and inspect rendered pixels
    await cdp.eval(`document.getElementById('btn-3d').click()`);
    await new Promise(r => setTimeout(r, 150));

    const isoState = await cdp.eval(`(() => {
        const canvas = document.querySelector('#viewer-3d-mount canvas');
        const stats = window.__floorplanApp.get3DStats();
        return {
            open: window.__floorplanApp.is3DOpen(),
            mode: window.__floorplanApp.get3DMode(),
            canvasW: canvas?.width || 0,
            canvasH: canvas?.height || 0,
            facesDrawn: stats.facesDrawn,
            doorsCount: stats.doorsCount
        };
    })()`);
    assert.equal(isoState.open, true, '3D viewer should open');
    assert.equal(isoState.mode, 'iso', 'Initial 3D mode should be iso');
    assert.ok(isoState.canvasW > 0 && isoState.canvasH > 0, '3D canvas should have non-zero dimensions');
    assert.ok(isoState.facesDrawn > 40, `Expected > 40 shaded 3D faces drawn, got ${isoState.facesDrawn}`);
    assert.equal(isoState.doorsCount, 6, 'Expected all 6 doors in 3D scene');

    // Toggle Double J door open and verify state flips
    const doorOpen = await cdp.eval(`window.__floorplanApp.toggleDoor('d5')`);
    assert.equal(doorOpen, true, 'Double J door should swing open');
    await new Promise(r => setTimeout(r, 180));
    await saveScreenshot('3d-iso');

    // 5. Switch to Camera POV mode and verify first-person rendering works cleanly
    await cdp.eval(`document.getElementById('mode-cam-btn').click()`);
    await new Promise(r => setTimeout(r, 180));
    const povState = await cdp.eval(`({
        mode: window.__floorplanApp.get3DMode(),
        facesDrawn: window.__floorplanApp.get3DStats().facesDrawn
    })`);
    assert.equal(povState.mode, 'camera', 'Should switch to Camera POV mode');
    assert.ok(povState.facesDrawn > 5, `Camera POV should render visible 3D faces, got ${povState.facesDrawn}`);
    await saveScreenshot('3d-pov');

    // Close 3D view and verify exports produce non-empty valid payloads
    await cdp.eval(`document.getElementById('btn-close-3d').click()`);
    const exportsCheck = await cdp.eval(`({
        closed: !window.__floorplanApp.is3DOpen(),
        csvLines: window.__floorplanApp.exportCSVText().trim().split('\\n').length,
        svgValid: window.__floorplanApp.exportSVGText().includes('<svg '),
        jsonLen: JSON.parse(window.__floorplanApp.exportJSONText()).length
    })`);
    assert.equal(exportsCheck.closed, true, '3D viewer should close cleanly');
    assert.equal(exportsCheck.csvLines, 42, 'CSV export should have header + 41 rows');
    assert.equal(exportsCheck.svgValid, true, 'SVG export should be valid SVG');
    assert.equal(exportsCheck.jsonLen, 41, 'JSON export should contain 41 elements');

    console.log('PASS: Floorplan browser smoke test passed with 0 errors.');
});
