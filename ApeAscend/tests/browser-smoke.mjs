import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/ApeAscend/index.html', async ({ cdp }) => {
    const initial = await cdp.eval(`(() => {
        const canvas = document.getElementById('gameCanvas');
        const extLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"], script[src^="http"]'));
        const state = window.__apeApp.getState();
        return {
            w: canvas.width,
            h: canvas.height,
            extLinksCount: extLinks.length,
            status: state.status,
            stage: state.stage,
            lives: state.lives,
            score: state.score,
            playerX: state.player.x,
            playerY: state.player.y
        };
    })()`);

    assert.equal(initial.w, 800);
    assert.equal(initial.h, 600);
    assert.equal(initial.extLinksCount, 0, 'Must have zero external CDN links');
    assert.equal(initial.status, 'PLAYING');
    assert.equal(initial.stage, 1);
    assert.equal(initial.lives, 3);

    // Move right and jump via keyboard events
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    })()`);
    await new Promise(r => setTimeout(r, 220));
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', bubbles: true }));
    })()`);

    const afterMove = await cdp.eval(`window.__apeApp.getState()`);
    assert.ok(afterMove.player.x > initial.playerX, `Expected player to move right (${afterMove.player.x} > ${initial.playerX})`);
    assert.ok(afterMove.frames > 5, 'Animation loop should be advancing frames');

    // Verify Pause via P key
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true }))`);
    const pausedStatus = await cdp.eval(`window.__apeApp.getState().status`);
    assert.equal(pausedStatus, 'PAUSED');

    // Resume via P key
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true }))`);
    const resumedStatus = await cdp.eval(`window.__apeApp.getState().status`);
    assert.equal(resumedStatus, 'PLAYING');

    // Mute toggle via M key
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM', bubbles: true }))`);
    assert.equal(await cdp.eval(`window.__apeApp.isMuted()`), true);
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM', bubbles: true }))`);
    assert.equal(await cdp.eval(`window.__apeApp.isMuted()`), false);

    // Restart via button
    await cdp.eval(`document.getElementById('btn-restart').click()`);
    const restarted = await cdp.eval(`window.__apeApp.getState()`);
    assert.equal(restarted.status, 'PLAYING');
    assert.equal(restarted.lives, 3);
    assert.equal(restarted.score, 0);

    console.log('PASS: ApeAscend browser smoke test passed with 0 errors.');
});
