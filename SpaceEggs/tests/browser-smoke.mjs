import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/SpaceEggs/index.html', async ({ cdp }) => {
    const dims = await cdp.eval(`(() => {
        const c = document.getElementById('gameCanvas');
        return { w: c.width, h: c.height, ships: document.getElementById('ships').textContent, wave: document.getElementById('wave').textContent };
    })()`);
    assert.equal(dims.w, 600);
    assert.equal(dims.h, 400);
    assert.equal(dims.ships, '3');
    assert.equal(dims.wave, '1');

    // Move ship left and fire a bullet using real keyboard events
    const startX = await cdp.eval(`window.__SPACE_EGGS__.getState().player.x`);
    await cdp.eval(`(() => {
        document.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    })()`);
    await new Promise(r => setTimeout(r, 220));
    await cdp.eval(`(() => {
        document.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', bubbles: true }));
    })()`);

    const after = await cdp.eval(`(() => {
        const s = window.__SPACE_EGGS__.getState();
        return { x: s.player.x, bullets: s.bullets.length, eggs: s.eggs.length, phase: s.phase };
    })()`);
    assert.ok(after.x < startX, `Expected ship to move left (${after.x} < ${startX})`);
    assert.equal(after.phase, 'playing');

    // Toggle pause with 'P' and resume
    await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true }))`);
    const pausedPhase = await cdp.eval(`window.__SPACE_EGGS__.getState().phase`);
    assert.equal(pausedPhase, 'paused');
    await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true }))`);
    const resumedPhase = await cdp.eval(`window.__SPACE_EGGS__.getState().phase`);
    assert.equal(resumedPhase, 'playing');

    // Toggle audio checkbox
    await cdp.eval(`document.getElementById('soundCheckbox').click()`);
    const audioChecked = await cdp.eval(`document.getElementById('soundCheckbox').checked`);
    assert.equal(audioChecked, false);

    console.log('PASS: SpaceEggs browser smoke test passed with 0 errors.');
});
