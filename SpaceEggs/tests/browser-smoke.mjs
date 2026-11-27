import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/SpaceEggs/index.html', async ({ cdp }) => {
    const initial = await cdp.eval(`(() => {
        const c = document.getElementById('gameCanvas');
        const fontLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
            .map((el) => el.href);
        return {
            w: c.width,
            h: c.height,
            ships: document.getElementById('ships').textContent,
            wave: document.getElementById('wave').textContent,
            highScore: document.getElementById('high-score').textContent,
            startDisplay: getComputedStyle(document.getElementById('start-screen')).display,
            isStarted: window.__SPACE_EGGS__.isStarted(),
            fontLinks
        };
    })()`);
    assert.equal(initial.w, 600);
    assert.equal(initial.h, 400);
    assert.equal(initial.ships, '3');
    assert.equal(initial.wave, '1');
    assert.equal(initial.highScore, '0');
    assert.equal(initial.startDisplay, 'flex', 'Start overlay should be visible on load');
    assert.equal(initial.isStarted, false, 'Game should wait for user start');
    assert.equal(initial.fontLinks.length, 0, 'Should have no external stylesheet/font links');

    // Move ship left and fire a bullet using real keyboard events (Space starts game & fires)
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
        return {
            x: s.player.x,
            bullets: s.bullets.length,
            eggs: s.eggs.length,
            phase: s.phase,
            isStarted: window.__SPACE_EGGS__.isStarted(),
            startDisplay: getComputedStyle(document.getElementById('start-screen')).display
        };
    })()`);
    assert.equal(after.isStarted, true, 'Game should start after pressing Space');
    assert.equal(after.startDisplay, 'none', 'Start overlay should hide after start');
    assert.ok(after.x < startX, `Expected ship to move left (${after.x} < ${startX})`);
    assert.equal(after.phase, 'playing');

    // Verify window.blur releases keysPressed
    await cdp.eval(`(() => {
        document.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true }));
        window.dispatchEvent(new Event('blur'));
    })()`);
    const rightAfterBlur = await cdp.eval(`window.__SPACE_EGGS__.getKeysPressed().ArrowRight`);
    assert.equal(rightAfterBlur, false, 'window.blur should clear keysPressed');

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
