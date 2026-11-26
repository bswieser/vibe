import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Broadsides/index.html', async ({ cdp }) => {
    // 1. Verify initial page load, canvas size, and live engine
    const init = await cdp.eval(`(() => {
        const canvas = document.getElementById('gameCanvas');
        const snap = window.__broadsidesEngine?.getSnapshot();
        return {
            width: canvas?.width,
            height: canvas?.height,
            playerHull: document.getElementById('playerHull')?.textContent,
            sailSetting: document.getElementById('playerSailSetting')?.textContent,
            windInfo: document.getElementById('windInfo')?.textContent,
            gameOver: snap?.gameOver
        };
    })()`);

    assert.equal(init.width, 800, 'Expected 800px canvas width');
    assert.equal(init.height, 600, 'Expected 600px canvas height');
    assert.equal(init.playerHull, '100', 'Expected player hull 100 on start');
    assert.equal(init.sailSetting, '0/5', 'Expected initial sail setting 0/5');
    assert.equal(init.gameOver, false, 'Expected active battle on start');

    // 2. Interact via keyboard: raise sails with 'w', jump to '3', fire broadside with Space
    const afterInput = await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w' }));
        const afterW = window.__broadsidesEngine.playerShip.currentSailSetting;

        window.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: '3' }));
        const afterThree = window.__broadsidesEngine.playerShip.currentSailSetting;

        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
        window.__broadsidesEngine.step(16.67);
        window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }));

        return {
            afterW,
            afterThree,
            shots: window.__broadsidesEngine.stats.playerShots,
            projectiles: window.__broadsidesEngine.projectiles.length
        };
    })()`);

    assert.equal(afterInput.afterW, 1, 'Pressing w should raise sail setting to 1');
    assert.equal(afterInput.afterThree, 3, 'Pressing 3 should set sail setting to 3');
    assert.equal(afterInput.shots, 6, 'Pressing Space should fire 6 broadside cannonballs');
    assert.ok(afterInput.projectiles >= 6, 'Expected spawned cannonballs in flight');

    // 3. Verify victory overlay appears when enemy sinks, and Play Again resets cleanly
    await cdp.eval(`(() => {
        window.__broadsidesEngine.aiShip.hullHealth = 0;
        window.__broadsidesEngine.step(16.67);
    })()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('gameOverMessage')).display === 'block'`, 3000);

    const winTitle = await cdp.eval(`document.getElementById('gameOverTitle').textContent`);
    assert.equal(winTitle, 'YOU WIN!', 'Expected victory title when AI ship sinks');

    await cdp.eval(`document.getElementById('playAgainButton').click()`);
    const afterReset = await cdp.eval(`(() => ({
        gameOver: window.__broadsidesEngine.gameOver,
        aiHull: window.__broadsidesEngine.aiShip.hullHealth,
        overlayHidden: getComputedStyle(document.getElementById('gameOverMessage')).display === 'none'
    }))()`);

    assert.equal(afterReset.gameOver, false, 'Expected gameOver false after Play Again');
    assert.equal(afterReset.aiHull, 100, 'Expected AI hull restored to 100');
    assert.equal(afterReset.overlayHidden, true, 'Expected gameOverMessage hidden after Play Again');

    console.log('PASS: Broadsides browser smoke test passed with 0 errors.');
});
