import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Gorgon/index.html', async ({ cdp }) => {
    const initial = await cdp.eval(`(() => {
        const g = document.getElementById('gameCanvas');
        const r = document.getElementById('radarCanvas');
        return {
            game: g ? { width: g.width, height: g.height } : null,
            radar: r ? { width: r.width, height: r.height } : null,
            lives: document.getElementById('lives')?.textContent,
            score: document.getElementById('score')?.textContent,
            kills: document.getElementById('kills')?.textContent,
            wave: document.getElementById('wave')?.textContent,
            highScore: document.getElementById('highScore')?.textContent,
            startVisible: document.getElementById('startOverlay')?.classList.contains('visible'),
            hasStarted: window.__GORGON_UI__.getState().hasStarted
        };
    })()`);

    assert.deepEqual(initial.game, { width: 800, height: 400 }, 'Game canvas should be 800x400');
    assert.deepEqual(initial.radar, { width: 800, height: 50 }, 'Radar canvas should be 800x50');
    assert.equal(initial.lives, '3', 'Initial lives should be 3');
    assert.equal(initial.score, '00000', 'Initial score should be 00000');
    assert.equal(initial.kills, '0', 'Initial kills should be 0');
    assert.equal(initial.wave, '1', 'Initial wave should be 1');
    assert.equal(initial.startVisible, true, 'Start overlay should be visible before launch');
    assert.equal(initial.hasStarted, false, 'Game should wait on Start overlay until launched');

    // Simulate thrust right + Space (Space dismisses start overlay & fires), flip direction, let frames tick
    const initialX = await cdp.eval(`window.__GORGON_GAME__.player.x`);
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    })()`);
    await new Promise(r => setTimeout(r, 250));
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
    })()`);
    await new Promise(r => setTimeout(r, 150));

    const afterAction = await cdp.eval(`(() => ({
        x: window.__GORGON_GAME__.player.x,
        direction: window.__GORGON_GAME__.player.direction,
        humans: window.__GORGON_GAME__.humans.length,
        hasStarted: window.__GORGON_UI__.getState().hasStarted,
        startVisible: document.getElementById('startOverlay')?.classList.contains('visible')
    }))()`);

    assert.equal(afterAction.hasStarted, true, 'Game should be running after Space');
    assert.equal(afterAction.startVisible, false, 'Start overlay should hide after launch');
    assert.notEqual(afterAction.x, initialX, 'Player should move when ArrowRight is held');
    assert.equal(afterAction.direction, -1, 'Pressing X should flip player direction to -1');
    assert.equal(afterAction.humans, 6, 'Should maintain 6 humans');

    // Test Pause (P) and Mute (M)
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', bubbles: true }))`);
    assert.equal(await cdp.eval(`window.__GORGON_UI__.getState().isPaused`), true, 'P should pause game');
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', bubbles: true }))`);
    assert.equal(await cdp.eval(`window.__GORGON_UI__.getState().isPaused`), false, 'P should resume game');

    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))`);
    assert.equal(await cdp.eval(`window.__GORGON_UI__.getState().muted`), true, 'M should mute SFX');
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))`);
    assert.equal(await cdp.eval(`window.__GORGON_UI__.getState().muted`), false, 'M should unmute SFX');

    // Test window.blur releases held keys
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
        window.dispatchEvent(new Event('blur'));
    })()`);
    const heldAfterBlur = await cdp.eval(`window.__GORGON_UI__.getState().heldKeys.ArrowLeft`);
    assert.equal(heldAfterBlur, false, 'window.blur should release held keys');

    // Test Restart button resets state cleanly
    await cdp.eval(`document.getElementById('restartBtn').click()`);
    const afterRestart = await cdp.eval(`(() => ({
        direction: window.__GORGON_GAME__.player.direction,
        lives: window.__GORGON_GAME__.lives,
        score: window.__GORGON_GAME__.score,
        gorgonsDestroyed: window.__GORGON_GAME__.gorgonsDestroyed,
        gameOver: window.__GORGON_GAME__.gameOver
    }))()`);
    assert.deepEqual(afterRestart, {
        direction: 1,
        lives: 3,
        score: 0,
        gorgonsDestroyed: 0,
        gameOver: false
    });

    console.log('PASS: Gorgon browser smoke test passed with 0 errors.');
});
