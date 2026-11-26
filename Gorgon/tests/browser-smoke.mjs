import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Gorgon/index.html', async ({ cdp }) => {
    const canvases = await cdp.eval(`(() => {
        const g = document.getElementById('gameCanvas');
        const r = document.getElementById('radarCanvas');
        return {
            game: g ? { width: g.width, height: g.height } : null,
            radar: r ? { width: r.width, height: r.height } : null,
            lives: document.getElementById('lives')?.textContent,
            score: document.getElementById('score')?.textContent
        };
    })()`);

    assert.deepEqual(canvases.game, { width: 800, height: 400 }, 'Game canvas should be 800x400');
    assert.deepEqual(canvases.radar, { width: 800, height: 50 }, 'Radar canvas should be 800x50');
    assert.equal(canvases.lives, '3', 'Initial lives should be 3');
    assert.equal(canvases.score, '00000', 'Initial score should be 00000');

    // Simulate thrust right, flip direction, fire laser, and let a few frames tick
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
        humans: window.__GORGON_GAME__.humans.length
    }))()`);

    assert.notEqual(afterAction.x, initialX, 'Player should move when ArrowRight is held');
    assert.equal(afterAction.direction, -1, 'Pressing X should flip player direction to -1');
    assert.equal(afterAction.humans, 6, 'Should maintain 6 humans');

    // Test Restart button resets state cleanly
    await cdp.eval(`document.getElementById('restartBtn').click()`);
    const afterRestart = await cdp.eval(`(() => ({
        direction: window.__GORGON_GAME__.player.direction,
        lives: window.__GORGON_GAME__.lives,
        score: window.__GORGON_GAME__.score,
        gameOver: window.__GORGON_GAME__.gameOver
    }))()`);
    assert.deepEqual(afterRestart, { direction: 1, lives: 3, score: 0, gameOver: false });

    console.log('PASS: Gorgon browser smoke test passed with 0 errors.');
});
