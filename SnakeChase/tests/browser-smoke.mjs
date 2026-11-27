import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/SnakeChase/index.html', async ({ cdp }) => {
    // 1. Verify canvas, HUD, and Ready overlay (game must NOT auto-tick on load)
    const info = await cdp.eval(`(() => {
        const canvas = document.getElementById('gameCanvas');
        const score = document.getElementById('score')?.textContent;
        const aiCount = document.getElementById('ai-count')?.textContent;
        const overlayDisplay = getComputedStyle(document.getElementById('canvasOverlay')).display;
        return {
            width: canvas?.width,
            height: canvas?.height,
            score,
            aiCount,
            overlayDisplay,
            tickCount: window.__snakeChaseEngine?.tickCount,
            hasEngine: Boolean(window.__snakeChaseEngine)
        };
    })()`);

    assert.equal(info.width, 400, 'Expected 400px canvas width');
    assert.equal(info.height, 400, 'Expected 400px canvas height');
    assert.equal(info.hasEngine, true, 'Expected SnakeChaseEngine to initialize');
    assert.ok(Number(info.score) >= 3, 'Expected initial score >= 3');
    assert.notEqual(info.overlayDisplay, 'none', 'Expected Start/Ready overlay to be visible on load');
    assert.equal(info.tickCount, 0, 'Expected tickCount === 0 before starting');

    // 2. Click Start button and verify overlay hides and game loop advances
    await cdp.eval(`document.getElementById('startButton').click()`);
    await cdp.waitForCondition(`window.__snakeChaseEngine.tickCount >= 2`, 3000);

    const afterStart = await cdp.eval(`getComputedStyle(document.getElementById('canvasOverlay')).display`);
    assert.equal(afterStart, 'none', 'Expected overlay to hide while playing');

    // 3. Send keyboard input (ArrowUp) and verify human snake direction changes
    await cdp.eval(`(() => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    })()`);
    await cdp.waitForCondition(`window.__snakeChaseEngine.humanSnake.direction === 'up' || window.__snakeChaseEngine.gameOver`, 2000);

    // 4. Test Pause (P) freezes simulation and shows overlay, then Resume (P) continues
    await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', bubbles: true }))`);
    const pausedState = await cdp.eval(`(() => ({
        overlayDisplay: getComputedStyle(document.getElementById('canvasOverlay')).display,
        overlayTitle: document.getElementById('overlayTitle').textContent,
        tickCount: window.__snakeChaseEngine.tickCount
    }))()`);
    assert.notEqual(pausedState.overlayDisplay, 'none', 'Pause should show overlay');
    assert.equal(pausedState.overlayTitle, 'PAUSED', 'Pause overlay should display PAUSED');

    await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', bubbles: true }))`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('canvasOverlay')).display === 'none'`, 2000);

    // 5. Trigger restart flow cleanly by forcing game over state and clicking Restart button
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
