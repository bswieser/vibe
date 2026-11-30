import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/SpaceWars/index.html', async ({ cdp }) => {
    const initial = await cdp.eval(`(() => {
        const canvas = document.getElementById('gameBoard');
        const extLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"], script[src^="http"]'));
        const state = window.__spacewarsApp.getState();
        return {
            w: canvas.width,
            h: canvas.height,
            extLinksCount: extLinks.length,
            status: state.status,
            gravityEnabled: state.gravityEnabled,
            difficulty: state.difficulty,
            p1Score: state.p1Score,
            aiScore: state.aiScore
        };
    })()`);

    assert.equal(initial.w, 800);
    assert.equal(initial.h, 600);
    assert.equal(initial.extLinksCount, 0, 'Must have zero external CDN links');
    assert.equal(initial.status, 'PLAYING');
    assert.equal(initial.gravityEnabled, true);
    assert.equal(initial.difficulty, 'commander');

    // Thrust and fire via keyboard events
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    })()`);
    await new Promise(r => setTimeout(r, 180));
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', bubbles: true }));
    })()`);

    const afterFire = await cdp.eval(`window.__spacewarsApp.getState()`);
    assert.ok(afterFire.player.bullets.length >= 1, 'Firing should create at least 1 bullet');
    assert.ok(afterFire.frames > 4, 'Animation loop should advance frames');

    // Toggle Central Gravity Star via UI button
    await cdp.eval(`document.getElementById('btn-gravity').click()`);
    assert.equal(await cdp.eval(`window.__spacewarsApp.getState().gravityEnabled`), false);
    await cdp.eval(`document.getElementById('btn-gravity').click()`);
    assert.equal(await cdp.eval(`window.__spacewarsApp.getState().gravityEnabled`), true);

    // Trigger Hyperspace jump via H key
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH', bubbles: true }))`);
    const hyperCooldown = await cdp.eval(`window.__spacewarsApp.getState().player.hyperspaceCooldown`);
    assert.ok(hyperCooldown > 0, 'Hyperspace jump should put cooldown > 0');

    // Change AI difficulty to Ace
    await cdp.eval(`(() => {
        const sel = document.getElementById('select-difficulty');
        sel.value = 'ace';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    assert.equal(await cdp.eval(`window.__spacewarsApp.getState().difficulty`), 'ace');

    // Pause & resume via P key
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true }))`);
    assert.equal(await cdp.eval(`window.__spacewarsApp.getState().status`), 'PAUSED');
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true }))`);
    assert.equal(await cdp.eval(`window.__spacewarsApp.getState().status`), 'PLAYING');

    // Mute toggle via M key
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM', bubbles: true }))`);
    assert.equal(await cdp.eval(`window.__spacewarsApp.isMuted()`), true);
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM', bubbles: true }))`);
    assert.equal(await cdp.eval(`window.__spacewarsApp.isMuted()`), false);

    console.log('PASS: SpaceWars browser smoke test passed with 0 errors.');
});
