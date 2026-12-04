import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Choplifter3D/index.html', async ({ cdp }) => {
    // 1. Verify main 3D canvas, minimap canvas, HUD elements, and active animation loop
    const initial = await cdp.eval(`(() => {
        const g = window.__choplifter3DGame;
        const mainCanvas = document.getElementById('gameCanvas');
        const miniCanvas = document.getElementById('minimapCanvas');
        const mainCtx = mainCanvas.getContext('2d');
        const miniCtx = miniCanvas.getContext('2d');
        const mainSample = mainCtx.getImageData(
            Math.floor(mainCanvas.width / 2),
            Math.floor(mainCanvas.height / 2),
            1, 1
        ).data;
        const miniSample = miniCtx.getImageData(
            Math.floor(miniCanvas.width / 2),
            Math.floor(miniCanvas.height / 2),
            1, 1
        ).data;
        return {
            hasGame: Boolean(g),
            tick0: g ? g.tick : -1,
            mainW: mainCanvas.width,
            mainH: mainCanvas.height,
            miniW: miniCanvas.width,
            miniH: miniCanvas.height,
            mainAlpha: mainSample[3],
            miniAlpha: miniSample[3],
            score: document.getElementById('score').textContent,
            onboard: document.getElementById('onboard').textContent,
            groundPeople: Number(document.getElementById('ground-people').textContent)
        };
    })()`);

    assert.equal(initial.hasGame, true, 'window.__choplifter3DGame should be exposed');
    assert.ok(initial.mainW >= 320 && initial.mainH >= 240, 'Main canvas should have valid dimensions');
    assert.equal(initial.miniW, 156, 'Minimap canvas width should be 156');
    assert.equal(initial.miniH, 156, 'Minimap canvas height should be 156');
    assert.ok(initial.mainAlpha > 0, 'Main 3D canvas should have rendered pixels');
    assert.ok(initial.miniAlpha > 0, 'Minimap canvas should have rendered pixels');
    assert.equal(initial.score, '0');
    assert.equal(initial.onboard, '0');
    assert.equal(initial.groundPeople, 10);

    // Wait for a few animation frames to confirm live loop & rotor spin
    await cdp.waitForCondition(`window.__choplifter3DGame.tick > ${initial.tick0 + 4}`, 5000);

    // 2. Toggle wireframe with 'T' key, then back with button click
    const wireframeCheck = await cdp.eval(`(() => {
        const g = window.__choplifter3DGame;
        const before = g.wireframe;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', code: 'KeyT', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keyup', { key: 't', code: 'KeyT', bubbles: true }));
        const afterKey = g.wireframe;
        const btnTextWire = document.getElementById('toggle-fill-btn').textContent;
        document.getElementById('toggle-fill-btn').click();
        const afterBtn = g.wireframe;
        const btnTextSolid = document.getElementById('toggle-fill-btn').textContent;
        return { before, afterKey, afterBtn, btnTextWire, btnTextSolid };
    })()`);

    assert.equal(wireframeCheck.before, false);
    assert.equal(wireframeCheck.afterKey, true, 'Pressing T should toggle wireframe ON');
    assert.match(wireframeCheck.btnTextWire, /Wireframe/);
    assert.equal(wireframeCheck.afterBtn, false, 'Clicking Toggle Fill button should toggle wireframe OFF');
    assert.match(wireframeCheck.btnTextSolid, /Solid/);

    // 3. Verify Arrow/Space preventDefault and fly helicopter with keyboard inputs
    const flightCheck = await cdp.eval(`(() => {
        const g = window.__choplifter3DGame;
        const startX = g.helicopter.x;
        const startZ = g.helicopter.z;
        const startY = g.helicopter.y;

        const arrowEv = new KeyboardEvent('keydown', { key: 'ArrowUp', code: 'ArrowUp', bubbles: true, cancelable: true });
        document.dispatchEvent(arrowEv);
        const spaceEv = new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true });
        document.dispatchEvent(spaceEv);

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', bubbles: true, cancelable: true }));

        for (let i = 0; i < 20; i++) {
            g.step(window.__choplifter3DKeys);
        }

        document.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp', code: 'ArrowUp', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keyup', { key: 'a', code: 'KeyA', bubbles: true }));

        return {
            arrowPrevented: arrowEv.defaultPrevented,
            spacePrevented: spaceEv.defaultPrevented,
            movedEast: g.helicopter.x > startX,
            movedNorth: g.helicopter.z < startZ,
            ascended: g.helicopter.y > startY
        };
    })()`);

    assert.equal(flightCheck.arrowPrevented, true, 'ArrowUp should call preventDefault()');
    assert.equal(flightCheck.spacePrevented, true, 'Space should call preventDefault()');
    assert.equal(flightCheck.movedEast, true, 'ArrowRight should fly East (+X)');
    assert.equal(flightCheck.movedNorth, true, 'ArrowUp should fly North (-Z)');
    assert.equal(flightCheck.ascended, true, 'A key should ascend');

    // 4. Test Camera View Switching (Tactical -> Chase -> POV via V / Digit keys & buttons) and Firing
    const camAndCombat = await cdp.eval(`(() => {
        const g = window.__choplifter3DGame;
        document.getElementById('cam-chase-btn').click();
        const afterChase = g.cameraMode;
        document.getElementById('cam-pov-btn').click();
        const afterPov = g.cameraMode;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', code: 'KeyV', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keyup', { key: 'v', code: 'KeyV', bubbles: true }));
        const afterCycle = g.cameraMode;
        g.fireCooldown = 0;
        const projBefore = g.projectiles.length;
        document.getElementById('fire-btn').click();
        const projAfter = g.projectiles.length;
        return {
            afterChase,
            afterPov,
            afterCycle,
            fired: projAfter > projBefore,
            enemies: g.enemies.length,
            level: g.level
        };
    })()`);
    assert.equal(camAndCombat.afterChase, 'chase', 'Chase button should switch camera to chase');
    assert.equal(camAndCombat.afterPov, 'pov', 'POV button should switch camera to pov');
    assert.equal(camAndCombat.afterCycle, 'tactical', 'V key should cycle POV back to tactical');
    assert.equal(camAndCombat.fired, true, 'Fire button should spawn nose cannon projectile');
    assert.ok(camAndCombat.enemies >= 3, 'Level 1 should spawn hostile Ground Raiders');
    assert.equal(camAndCombat.level, 1);

    // 5. Test Reset button restores starting position cleanly
    const resetCheck = await cdp.eval(`(() => {
        document.getElementById('reset-btn').click();
        const g = window.__choplifter3DGame;
        return { x: g.helicopter.x, z: g.helicopter.z, rescued: g.rescued, onboard: g.onboard, level: g.level, gameOver: g.gameOver };
    })()`);
    assert.equal(resetCheck.x, 0);
    assert.equal(resetCheck.z, 0);
    assert.equal(resetCheck.rescued, 0);
    assert.equal(resetCheck.onboard, 0);
    assert.equal(resetCheck.level, 1);
    assert.equal(resetCheck.gameOver, false);

    console.log('PASS: Choplifter3D browser smoke test passed with 0 errors.');
});
