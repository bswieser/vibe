import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/SnakeChase/index.html', async ({ cdp }) => {
    // Verify canvas and HUD rendered
    const info = await cdp.eval(`(() => {
        const canvas = document.getElementById('gameCanvas');
        const score = document.getElementById('score')?.textContent;
        const aiCount = document.getElementById('ai-count')?.textContent;
        return {
            width: canvas?.width,
            height: canvas?.height,
            score,
            aiCount,
            hasEngine: Boolean(window.__snakeChaseEngine)
        };
    })()`);

    assert.equal(info.width, 400, 'Expected 400px canvas width');
    assert.equal(info.height, 400, 'Expected 400px canvas height');
    assert.equal(info.hasEngine, true, 'Expected SnakeChaseEngine to initialize');
    assert.ok(Number(info.score) >= 3, 'Expected initial score >= 3');

    // Wait a couple ticks and verify game loop is advancing
    const startTick = await cdp.eval(`window.__snakeChaseEngine.tickCount`);
    await cdp.waitForCondition(`window.__snakeChaseEngine.tickCount >= ${startTick + 2}`, 3000);

    // Send keyboard input (ArrowUp) and verify human snake direction changes
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    })()`);
    await cdp.waitForCondition(`window.__snakeChaseEngine.humanSnake.direction === 'up' || window.__snakeChaseEngine.gameOver`, 2000);

    // Trigger restart flow cleanly by forcing game over state and clicking Restart button
    await cdp.eval(`(() => {
        const e = window.__snakeChaseEngine;
        e.humanSnake.isDead = true;
        e.gameOver = true;
        e.status = 'lost';
        e.message = 'Game Over! You died.';
        document.getElementById('restartButton').style.display = 'block';
    })()`);
    await cdp.eval(`document.getElementById('restartButton').click()`);

    const afterRestart = await cdp.eval(`(() => ({
        gameOver: window.__snakeChaseEngine.gameOver,
        snakes: window.__snakeChaseEngine.snakes.length,
        btnDisplay: document.getElementById('restartButton').style.display
    }))()`);

    assert.equal(afterRestart.gameOver, false, 'Restart should clear gameOver');
    assert.equal(afterRestart.snakes, 4, 'Restart should spawn 4 snakes (1 human + 3 AI)');
    assert.equal(afterRestart.btnDisplay, 'none', 'Restart button should hide after reset');

    console.log('PASS: SnakeChase browser smoke test passed with 0 errors.');
});
