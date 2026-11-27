import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Choplifter/index.html', async ({ cdp }) => {
    // 1. Verify Start overlay, canvas, minimap, and HUD initial state
    const initial = await cdp.eval(`(() => {
        const g = window.__choplifterGame;
        return {
            startVisible: getComputedStyle(document.getElementById('startOverlay')).display === 'flex',
            level: document.getElementById('currentLevelDisplay').textContent,
            health: document.getElementById('chopperHealth').textContent,
            lost: document.getElementById('hostagesLostCount').textContent,
            targetTotal: document.getElementById('totalHostagesInLevelDisplay').textContent,
            canvasW: document.getElementById('gameCanvas').width,
            minimapW: document.getElementById('minimapCanvas').width,
            frame0: g.gameFrame
        };
    })()`);
    assert.equal(initial.startVisible, true, 'Start overlay should be visible on load');
    assert.equal(initial.level, '1');
    assert.equal(initial.health, '100');
    assert.equal(initial.lost, '0');
    assert.equal(initial.targetTotal, '8');
    assert.equal(initial.canvasW, 800);
    assert.equal(initial.minimapW, 200);

    // Launch mission via Start button and confirm fixed-timestep loop ticks
    await cdp.eval(`document.getElementById('startMissionButton').click()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('startOverlay')).display === 'none'`, 3000);
    await cdp.waitForCondition(`window.__choplifterGame.gameFrame > ${initial.frame0 + 3}`, 5000);

    // 2. Test Pause (P), Resume (P), and Mute (M)
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }))`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('pauseOverlay')).display === 'flex'`, 3000);
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' }))`);
    const muteText = await cdp.eval(`document.getElementById('btnMute').textContent`);
    assert.match(muteText, /OFF/);
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }))`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('pauseOverlay')).display === 'none'`, 3000);

    // 3. Test Rotate button, Fire button, and keyboard flight
    const interacted = await cdp.eval(`(() => {
        const g = window.__choplifterGame;
        const startX = g.helicopter.worldX;
        const startOri = g.helicopter.logicalOrientation;
        document.getElementById('btnRotate').click();
        let sawAutoFire = false;
        for (let i = 0; i < 20; i++) {
            g.step({ ArrowRight: true, KeyF: true });
            if (g.bullets.length > 0) sawAutoFire = true;
        }
        g.helicopter.fireCooldown = 0;
        const fired = Boolean(g.firePlayerWeapon());
        return {
            clearOfBaseWall: startX - g.helicopter.width / 2 > g.base.worldX + g.base.width,
            movedRight: g.helicopter.worldX > startX,
            orientationChanged: g.helicopter.logicalOrientation !== startOri,
            firedOk: sawAutoFire && fired
        };
    })()`);
    assert.equal(interacted.clearOfBaseWall, true, 'Helicopter should start over Helipad clear of BASE wall');
    assert.equal(interacted.movedRight, true, 'Helicopter should move right under ArrowRight thrust');
    assert.equal(interacted.orientationChanged, true, 'Rotate button should change helicopter orientation');
    assert.equal(interacted.firedOk, true, 'Firing weapon should spawn projectile');

    // 4. Trigger Game Over overlay, verify Mission Summary stats, and verify Restart button restores Level 1 cleanly
    await cdp.eval(`(() => {
        const g = window.__choplifterGame;
        g.score.tanksDestroyed = 2;
        g.score.hostagesLost = 1;
        g.triggerGameOver('Test crash');
    })()`);
    await cdp.waitForCondition(`document.getElementById('gameOverScreen').style.display === 'flex'`, 3000);
    const summary = await cdp.eval(`({
        tanks: document.getElementById('summaryTanks').textContent,
        lost: document.getElementById('summaryLost').textContent,
        level: document.getElementById('summaryLevel').textContent
    })`);
    assert.equal(summary.tanks, '2');
    assert.equal(summary.lost, '1');
    assert.equal(summary.level, '1');

    await cdp.eval(`document.getElementById('gameOverRestartButton').click()`);
    const restarted = await cdp.eval(`({
        gameOver: window.__choplifterGame.gameOver,
        overlayDisplay: document.getElementById('gameOverScreen').style.display,
        health: document.getElementById('chopperHealth').textContent,
        lost: document.getElementById('hostagesLostCount').textContent
    })`);
    assert.equal(restarted.gameOver, false);
    assert.equal(restarted.overlayDisplay, 'none');
    assert.equal(restarted.health, '100');
    assert.equal(restarted.lost, '0');

    console.log('PASS: Choplifter browser smoke test passed with 0 errors.');
});

await runBrowserSmoke('/Choplifter/modeler.html', async ({ cdp }) => {
    await cdp.waitForCondition(`document.getElementById('svg-output').value.includes('<svg')`, 4000);
    // Test preset buttons, SVG generation modes, adding frames, Delete Selected, and Clear Film Strip
    await cdp.eval(`(() => {
        document.querySelector('[data-preset="front-right"]').click();
        document.getElementById('svg-depth').click();
        document.getElementById('add-animation-frame').click();
        document.querySelector('[data-preset="left"]').click();
        document.getElementById('svg-simplified').click();
        document.getElementById('add-animation-frame').click();
        document.getElementById('toggle-main-2d-animation').click();
    })()`);
    const frameCount = await cdp.eval(`document.querySelectorAll('#film-strip-frames-container .film-strip-frame').length`);
    assert.equal(frameCount, 2, 'Expected 2 captured frames in film strip');

    // Delete selected frame -> 1 remaining
    await cdp.eval(`document.getElementById('delete-selected-frame').click()`);
    const afterDelete = await cdp.eval(`document.querySelectorAll('#film-strip-frames-container .film-strip-frame').length`);
    assert.equal(afterDelete, 1, 'Expected 1 frame after deleting selected frame');

    // Clear film strip -> 0 remaining
    await cdp.eval(`document.getElementById('clear-film-strip').click()`);
    const afterClear = await cdp.eval(`document.querySelectorAll('#film-strip-frames-container .film-strip-frame').length`);
    assert.equal(afterClear, 0, 'Expected 0 frames after clearing film strip');

    console.log('PASS: Choplifter 3D Apache Modeler smoke test passed with 0 errors.');
});
