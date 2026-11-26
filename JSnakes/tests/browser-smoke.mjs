import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/JSnakes/index.html', async ({ cdp }) => {
    // 1. Verify splash render and default controls
    const initial = await cdp.eval(`(() => {
        const canvas = document.getElementById('gameCanvas');
        return {
            width: canvas.width,
            height: canvas.height,
            theme: document.getElementById('gameTheme').value,
            ai: document.getElementById('aiOpponents').value,
            legendVisible: getComputedStyle(document.getElementById('fruitLegend')).display !== 'none',
            legendItems: document.querySelectorAll('#fruitLegend li').length
        };
    })()`);

    assert.equal(initial.width, 600);
    assert.equal(initial.height, 400);
    assert.equal(initial.theme, 'snakes');
    assert.equal(initial.ai, '3');
    assert.equal(initial.legendVisible, true);
    assert.equal(initial.legendItems, 4, 'Fruit legend should show all 4 scored fruits');

    // 2. Enable Happy, start Snakes game, verify sprites & loop run
    await cdp.eval(`(() => {
        document.getElementById('addHappy').checked = true;
        document.getElementById('gameSpeed').value = '60';
        document.getElementById('startButton').click();
    })()`);

    await cdp.waitForCondition(`window.__jsnakesEngine.gameRunning && window.__jsnakesEngine.tickCount >= 2`, 4000);

    // Send directional input
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }))`);
    await new Promise(r => setTimeout(r, 150));

    const runningState = await cdp.eval(`({
        theme: window.__jsnakesEngine.theme,
        aiCount: window.__jsnakesEngine.aiSnakes.length,
        hasFood: window.__jsnakesEngine.currentFood !== null && window.__jsnakesEngine.currentFood.x >= 0,
        hasHappy: window.__jsnakesEngine.happyEnemy !== null && window.__jsnakesEngine.happyEnemy.isActive
    })`);
    assert.equal(runningState.theme, 'snakes');
    assert.equal(runningState.aiCount, 3);
    assert.equal(runningState.hasFood, true);
    assert.equal(runningState.hasHappy, true);

    // 3. Trigger Snakes Game Over and verify modal preserves finalScore span cleanly
    await cdp.eval(`(() => {
        const e = window.__jsnakesEngine;
        e.score = 12;
        e.playerSnake.alive = false;
        e.gameOver = true;
    })()`);

    await cdp.waitForCondition(`getComputedStyle(document.getElementById('gameOverModal')).display === 'flex'`, 3000);
    const snakesModal = await cdp.eval(`({
        scoreText: document.getElementById('finalScore')?.textContent,
        scoreRowVisible: getComputedStyle(document.getElementById('finalScoreRow')).display !== 'none'
    })`);
    assert.equal(snakesModal.scoreText, '12');
    assert.equal(snakesModal.scoreRowVisible, true);

    // 4. Switch to Cycles mode, click Play Again, trigger Cycles Game Over (verifies former DOM crash is fixed)
    await cdp.eval(`(() => {
        const sel = document.getElementById('gameTheme');
        sel.value = 'cycles';
        sel.dispatchEvent(new Event('change'));
        document.getElementById('restartButton').click();
    })()`);

    await cdp.waitForCondition(`window.__jsnakesEngine.gameRunning && window.__jsnakesEngine.theme === 'cycles' && window.__jsnakesEngine.tickCount >= 2`, 4000);

    await cdp.eval(`(() => {
        const e = window.__jsnakesEngine;
        e.playerSnake.kill('cycles');
        e.gameOver = true;
    })()`);

    await cdp.waitForCondition(`getComputedStyle(document.getElementById('gameOverModal')).display === 'flex'`, 3000);
    const cyclesModal = await cdp.eval(`({
        title: document.getElementById('gameOverTitle').textContent,
        scoreRowDisplay: getComputedStyle(document.getElementById('finalScoreRow')).display,
        scoreSpanStillExists: document.getElementById('finalScore') !== null
    })`);
    assert.equal(cyclesModal.title, 'Eliminated!');
    assert.equal(cyclesModal.scoreRowDisplay, 'none');
    assert.equal(cyclesModal.scoreSpanStillExists, true, 'finalScore span must not be destroyed');

    console.log('PASS: JSnakes browser smoke test passed with 0 errors.');
});
