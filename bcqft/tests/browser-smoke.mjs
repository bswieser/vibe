import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/bcqft/index.html', async ({ cdp }) => {
    // 1. Verify viewport, player, mountains, HUD, and all 4 control buttons exist
    const layout = await cdp.eval(`(() => {
        const gc = document.getElementById('gameContainer');
        const rect = gc.getBoundingClientRect();
        return {
            width: rect.width,
            height: rect.height,
            hasPlayerSvg: !!document.querySelector('#playerContainer svg'),
            hasMountains: document.querySelectorAll('.mountainSvgWrapper svg').length === 2,
            cloudCount: document.querySelectorAll('#sky .cloud').length,
            buttons: ['slowDownButton', 'jumpButton', 'duckButton', 'speedUpButton']
                .every(id => !!document.getElementById(id)),
            scoreText: document.getElementById('score').textContent,
            speedText: document.getElementById('speedDisplay').textContent
        };
    })()`);

    assert.ok(layout.width >= 600 && layout.height === 450, `Unexpected gameContainer size: ${JSON.stringify(layout)}`);
    assert.equal(layout.hasPlayerSvg, true, 'Player SVG should render');
    assert.equal(layout.hasMountains, true, 'Both tileable mountain SVGs should render');
    assert.ok(layout.cloudCount >= 5, `Expected at least 5 clouds, got ${layout.cloudCount}`);
    assert.equal(layout.buttons, true, 'All 4 on-screen control buttons must exist');
    assert.match(layout.scoreText, /^Score: \d+/);
    assert.match(layout.speedText, /^Speed: 3\.50/);

    // 2. Test speed controls
    await cdp.eval(`document.getElementById('speedUpButton').click()`);
    await new Promise(r => setTimeout(r, 60));
    const speedUpText = await cdp.eval(`document.getElementById('speedDisplay').textContent`);
    assert.equal(speedUpText, 'Speed: 3.75', 'Speed up button should increase speed by 0.25');

    await cdp.eval(`document.getElementById('slowDownButton').click()`);
    await new Promise(r => setTimeout(r, 60));
    const speedBackText = await cdp.eval(`document.getElementById('speedDisplay').textContent`);
    assert.equal(speedBackText, 'Speed: 3.50', 'Slow down button should decrease speed by 0.25');

    // 3. Test ducking via ArrowDown keydown / keyup
    const duckResult = await cdp.eval(`(() => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        const downState = window.__bcqftEngine.player.isDucking;
        document.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowDown', bubbles: true }));
        const upState = window.__bcqftEngine.player.isDucking;
        return { downState, upState };
    })()`);
    assert.equal(duckResult.downState, true, 'ArrowDown should activate ducking');
    assert.equal(duckResult.upState, false, 'Releasing ArrowDown should stop ducking');

    // 4. Test jumping via button
    const jumped = await cdp.eval(`(() => {
        document.getElementById('jumpButton').click();
        return window.__bcqftEngine.player.isJumping;
    })()`);
    assert.equal(jumped, true, 'Jump button should initiate jump');

    // 5. Trigger Game Over, verify modal appears, then click Restart
    await cdp.eval(`(() => {
        window.__bcqftEngine.triggerGameOver('Hit a rock!');
        window.__bcqftEngine.gameOverElapsedMs = 2000;
    })()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('gameOverMessage')).display === 'flex'`, 3000);

    const reasonText = await cdp.eval(`document.getElementById('gameOverReason').textContent`);
    assert.equal(reasonText, 'Hit a rock!');

    await cdp.eval(`document.getElementById('restartButton').click()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('gameOverMessage')).display === 'none'`, 3000);
    const runningAfterRestart = await cdp.eval(`window.__bcqftEngine.running`);
    assert.equal(runningAfterRestart, true, 'Restart button should resume running state');

    console.log('PASS: bcqft browser smoke test passed with 0 errors.');
});
