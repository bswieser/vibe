import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/CityChase/index.html', async ({ cdp }) => {
    // 1. Verify page structure, single restartButton (no duplicate ID!), and initial countdown state
    const init = await cdp.eval(`(() => {
        const canvas = document.getElementById('gameCanvas');
        const restartButtons = document.querySelectorAll('#restartButton').length;
        const nextBtnDisplay = getComputedStyle(document.getElementById('nextLevelButton')).display;
        const snap = window.__cityChaseEngine?.getSnapshot();
        return {
            width: canvas?.width,
            height: canvas?.height,
            restartButtons,
            nextBtnDisplay,
            level: snap?.level,
            phase: snap?.phase,
            totalCities: snap?.totalCities
        };
    })()`);

    assert.equal(init.width, 800, 'Expected 800px canvas width');
    assert.equal(init.height, 600, 'Expected 600px canvas height');
    assert.equal(init.restartButtons, 1, 'Expected exactly one #restartButton');
    assert.equal(init.nextBtnDisplay, 'none', 'Next Level button should be hidden initially');
    assert.equal(init.level, 1, 'Expected Level 1');
    assert.equal(init.phase, 'countdown', 'Expected countdown phase on start');
    assert.equal(init.totalCities, 12, 'Expected 12 cities on Level 1');

    // 2. Fast-forward countdown into playing phase and verify AI plans a move + DOM message updates
    const afterCountdown = await cdp.eval(`(() => {
        const e = window.__cityChaseEngine;
        e.step(5500, { clamp: false });
        return {
            phase: e.phase,
            aiMoving: Boolean(e.ai.targetCity),
            message: document.getElementById('message').textContent
        };
    })()`);

    assert.equal(afterCountdown.phase, 'playing', 'Expected playing phase after countdown');
    assert.equal(afterCountdown.aiMoving, true, 'Expected AI to start moving after countdown');

    // 3. Click a neutral city on the canvas and verify player begins moving toward it
    const clickResult = await cdp.eval(`(() => {
        const e = window.__cityChaseEngine;
        const canvas = document.getElementById('gameCanvas');
        const rect = canvas.getBoundingClientRect();
        const target = e.cities.find(c => c.owner === null);
        const clientX = rect.left + (target.x / canvas.width) * rect.width;
        const clientY = rect.top + (target.y / canvas.height) * rect.height;
        canvas.dispatchEvent(new MouseEvent('click', { clientX, clientY, bubbles: true }));
        return {
            playerTargetId: e.player.targetCity?.id,
            expectedId: target.id,
            message: document.getElementById('message').textContent
        };
    })()`);

    assert.equal(clickResult.playerTargetId, clickResult.expectedId, 'Clicking neutral city should set player target');
    assert.equal(clickResult.message, 'Moving to city...', 'DOM #message should update live');

    // 4. Simulate winning Level 1 -> Next Level button appears -> clicking advances to Level 2
    await cdp.eval(`(() => {
        const e = window.__cityChaseEngine;
        e._endGame('win', 'Smoke test win');
    })()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('nextLevelButton')).display !== 'none'`, 3000);

    await cdp.eval(`document.getElementById('nextLevelButton').click()`);
    const level2 = await cdp.eval(`(() => ({
        level: window.__cityChaseEngine.level,
        totalCities: window.__cityChaseEngine.cities.length,
        aiSpeed: Number(window.__cityChaseEngine.ai.speed.toFixed(1)),
        hudLevel: document.getElementById('level').textContent
    }))()`);

    assert.equal(level2.level, 2, 'Expected Level 2 after clicking Next Level');
    assert.equal(level2.totalCities, 14, 'Expected 14 cities on Level 2');
    assert.equal(level2.aiSpeed, 1.6, 'Expected AI speed 1.6 on Level 2');
    assert.equal(level2.hudLevel, '2', 'Expected HUD level to display 2');

    // 4b. Verify Pause (P) toggles pause cleanly and Retry Level appears on loss
    await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', bubbles: true }))`);
    const paused = await cdp.eval(`window.__cityChaseEngine.paused`);
    assert.equal(paused, true, 'Pressing P should pause CityChase');
    await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', bubbles: true }))`);
    const unpaused = await cdp.eval(`window.__cityChaseEngine.paused`);
    assert.equal(unpaused, false, 'Pressing P again should resume CityChase');

    await cdp.eval(`window.__cityChaseEngine._endGame('loss', 'Smoke test loss')`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('retryLevelButton')).display !== 'none'`, 3000);
    await cdp.eval(`document.getElementById('retryLevelButton').click()`);
    const retried = await cdp.eval(`window.__cityChaseEngine.getSnapshot()`);
    assert.equal(retried.level, 2, 'Retry Level should keep Level 2');
    assert.equal(retried.phase, 'countdown', 'Retry Level should restart countdown');

    // 5. Click Restart Game and verify reset back to Level 1
    await cdp.eval(`document.getElementById('restartButton').click()`);
    const restarted = await cdp.eval(`window.__cityChaseEngine.getSnapshot()`);
    assert.equal(restarted.level, 1, 'Restart should reset to Level 1');
    assert.equal(restarted.phase, 'countdown', 'Restart should enter countdown phase');

    console.log('PASS: CityChase browser smoke test passed with 0 errors.');
});
