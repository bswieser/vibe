import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/StickmanStreetFight/index.html', async ({ cdp }) => {
    await cdp.waitForCondition(`Boolean(window.__ssfGame) && document.getElementById('gameCanvas').width > 0`);

    const dims = await cdp.eval(`({
        w: document.getElementById('gameCanvas').width,
        h: document.getElementById('gameCanvas').height,
        health: window.__ssfGame.getSnapshot().health
    })`);
    assert.ok(dims.w >= 320 && dims.h >= 200, `Unexpected canvas dims: ${JSON.stringify(dims)}`);
    assert.equal(dims.health, 100);

    // Move right and trigger a punch & kick via DOM controls / keyboard
    const startX = await cdp.eval(`window.__ssfGame.player.worldX`);
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD' }));
    })()`);
    await new Promise(r => setTimeout(r, 200));
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', code: 'KeyD' }));
        document.getElementById('punchBtn').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    })()`);
    const afterMove = await cdp.eval(`({
        worldX: window.__ssfGame.player.worldX,
        isPunching: window.__ssfGame.player.isPunching
    })`);
    assert.ok(afterMove.worldX > startX, 'Player should have moved right');
    assert.equal(afterMove.isPunching, true, 'Punch button should trigger punch');

    // Wait for punch to finish, then open Pose Editor
    await new Promise(r => setTimeout(r, 260));
    await cdp.eval(`document.getElementById('toggleEditorBtn').click()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('poseEditor')).display === 'block'`);

    // Select 'kick' pose and verify negative leg1 angle (-0.29) is NOT clamped to 0
    await cdp.eval(`(() => {
        const sel = document.getElementById('poseSelector');
        sel.value = 'kick';
        sel.dispatchEvent(new Event('change'));
    })()`);
    const kickSliderVal = await cdp.eval(`parseFloat(document.getElementById('leg1AngleSlider').value)`);
    assert.ok(Math.abs(kickSliderVal - (-0.29)) < 0.02, `Expected kick leg1 angle -0.29, got ${kickSliderVal}`);

    // Adjust torsoLean slider and export JSON
    await cdp.eval(`(() => {
        const sl = document.getElementById('torsoLeanSlider');
        sl.value = '0.30';
        sl.dispatchEvent(new Event('input'));
        document.getElementById('exportPosesBtn').click();
    })()`);
    const exported = await cdp.eval(`JSON.parse(document.getElementById('exportPoseTextarea').value)`);
    assert.equal(exported.kick.torsoLean, 0.3);

    // Close Pose Editor and verify isKicking does NOT leak into live gameplay
    await cdp.eval(`document.getElementById('toggleEditorBtn').click()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('poseEditor')).display === 'none'`);
    const afterClose = await cdp.eval(`({
        paused: window.__ssfGame.gamePaused,
        isKicking: window.__ssfGame.player.isKicking
    })`);
    assert.equal(afterClose.paused, false);
    assert.equal(afterClose.isKicking, false);

    console.log('StickmanStreetFight browser smoke PASSED');
});
