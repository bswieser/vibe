import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/DART/index.html', async ({ cdp }) => {
    // 1. Verify Start overlay, canvas dimensions, HUD, and active simulation setup
    const initial = await cdp.eval(`(() => {
        const canvas = document.getElementById('gameCanvas');
        const ctx = canvas.getContext('2d');
        const sample = ctx.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
        return {
            startVisible: getComputedStyle(document.getElementById('start-overlay')).display === 'block',
            width: canvas.width,
            height: canvas.height,
            centerAlpha: sample[3],
            score: document.getElementById('score').innerText,
            level: document.getElementById('level').innerText,
            health: document.getElementById('earth-health').innerText,
            asteroidCount: window.__dartEngine.asteroids.length
        };
    })()`);

    assert.equal(initial.startVisible, true, 'Title/Start overlay should be visible on load');
    assert.ok(initial.width > 0 && initial.height > 0, `Canvas should have positive size: ${JSON.stringify(initial)}`);
    assert.ok(initial.centerAlpha > 0, 'Canvas should be rendered');
    assert.equal(initial.score, '0');
    assert.equal(initial.level, '1');
    assert.equal(initial.health, '100');
    assert.equal(initial.asteroidCount, 1, 'Level 1 should spawn 1 incoming asteroid');

    // Start defense via Start button
    await cdp.eval(`document.getElementById('start-btn').click()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('start-overlay')).display === 'none'`, 3000);

    // 2. Test Pause (P), Mute (M), and Resume (P)
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }))`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('pause-overlay')).display === 'block'`, 3000);
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' }))`);
    const muteLabel = await cdp.eval(`document.getElementById('mute-btn').textContent`);
    assert.match(muteLabel, /OFF/);
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }))`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('pause-overlay')).display === 'none'`, 3000);

    // 3. Test mouse charge & kinetic impactor launch
    await cdp.eval(`(() => {
        window.dispatchEvent(new MouseEvent('mousemove', { clientX: 850, clientY: 250 }));
        window.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 850, clientY: 250 }));
    })()`);
    await new Promise(r => setTimeout(r, 150));

    const charged = await cdp.eval(`window.__dartEngine.chargeLevel`);
    assert.ok(charged > 0, `Expected chargeLevel > 0 while holding click, got ${charged}`);

    await cdp.eval(`window.dispatchEvent(new MouseEvent('mouseup', { button: 0, clientX: 850, clientY: 250 }))`);
    const postFire = await cdp.eval(`({
        missiles: window.__dartEngine.missiles.length,
        charge: window.__dartEngine.chargeLevel
    })`);
    assert.ok(postFire.missiles >= 1, 'Releasing mouse should launch a kinetic impactor missile');
    assert.equal(postFire.charge, 0, 'Charge should reset to 0 after launch');

    // 4. Verify notification banner clears on restart, Game Over overlay & Levels Cleared, then restart cleanly
    await cdp.eval(`(() => {
        document.getElementById('notifications').style.opacity = '1';
        window.__dartEngine.triggerGameOver();
    })()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('game-over')).display === 'block'`, 3000);

    const gameOverStats = await cdp.eval(`({
        finalLevel: document.getElementById('final-level').innerText,
        finalScore: document.getElementById('final-score').innerText
    })`);
    assert.equal(gameOverStats.finalLevel, '0', 'Dying on Level 1 should report 0 Levels Cleared');

    await cdp.eval(`document.getElementById('restart-btn').click()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('game-over')).display === 'none'`, 3000);

    const afterRestart = await cdp.eval(`({
        isGameOver: window.__dartEngine.isGameOver,
        health: window.__dartEngine.earthHealth,
        level: window.__dartEngine.level,
        missiles: window.__dartEngine.missiles.length,
        notifOpacity: document.getElementById('notifications').style.opacity
    })`);
    assert.equal(afterRestart.isGameOver, false);
    assert.equal(afterRestart.health, 100);
    assert.equal(afterRestart.level, 1);
    assert.equal(afterRestart.missiles, 0, 'Clicking Restart must not ghost-fire a missile');
    assert.equal(afterRestart.notifOpacity, '0', 'Restart must clear active notifications banner');

    console.log('PASS: DART browser smoke test passed with 0 errors.');
});
