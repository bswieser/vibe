import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Broadsides/index.html', async ({ cdp }) => {
    // 1. Verify initial page load: Start overlay visible, canvas 800x600, default player sail 1/5
    const init = await cdp.eval(`(() => {
        const canvas = document.getElementById('gameCanvas');
        const snap = window.__broadsidesEngine?.getSnapshot();
        const uiState = window.__broadsidesUI?.getState();
        return {
            width: canvas?.width,
            height: canvas?.height,
            playerHull: document.getElementById('playerHull')?.textContent,
            sailSetting: document.getElementById('playerSailSetting')?.textContent,
            portReload: document.getElementById('playerPortReload')?.textContent,
            stbdReload: document.getElementById('playerStarboardReload')?.textContent,
            startVisible: getComputedStyle(document.getElementById('startOverlay')).display !== 'none',
            gameStarted: uiState?.gameStarted,
            gameOver: snap?.gameOver
        };
    })()`);

    assert.equal(init.width, 800, 'Expected 800px canvas width');
    assert.equal(init.height, 600, 'Expected 600px canvas height');
    assert.equal(init.playerHull, '100', 'Expected player hull 100 on start');
    assert.equal(init.sailSetting, '1/5', 'Expected initial sail setting 1/5');
    assert.equal(init.portReload, 'Ready', 'Expected Port reload Ready');
    assert.equal(init.stbdReload, 'Ready', 'Expected Starboard reload Ready');
    assert.equal(init.startVisible, true, 'Expected Start overlay visible on load');
    assert.equal(init.gameStarted, false, 'Expected battle waiting on Start overlay');
    assert.equal(init.gameOver, false, 'Expected active battle on start');

    // 2. Click Set Sail to begin battle, then test W, 3, Q (port), E (starboard), P (pause), M (mute)
    await cdp.eval(`document.getElementById('startBattleButton').click()`);
    const afterStart = await cdp.eval(`(() => ({
        gameStarted: window.__broadsidesUI.getState().gameStarted,
        startHidden: getComputedStyle(document.getElementById('startOverlay')).display === 'none'
    }))()`);
    assert.equal(afterStart.gameStarted, true, 'Expected battle started after clicking Set Sail');
    assert.equal(afterStart.startHidden, true, 'Expected Start overlay hidden after clicking Set Sail');

    const afterInput = await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w' }));
        const afterW = window.__broadsidesEngine.playerShip.currentSailSetting;

        window.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: '3' }));
        const afterThree = window.__broadsidesEngine.playerShip.currentSailSetting;

        // Fire Port only (Q) -> 3 shots, starboard still ready
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'q' }));
        window.__broadsidesEngine.step(16.67);
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'q' }));
        const afterPortShots = window.__broadsidesEngine.stats.playerShots;
        const stbdTimerAfterPort = window.__broadsidesEngine.playerShip.starboardReloadTimer;

        // Fire Starboard only (E) -> +3 shots (6 total)
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));
        window.__broadsidesEngine.step(16.67);
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'e' }));
        const afterStbdShots = window.__broadsidesEngine.stats.playerShots;

        // Test Pause (P) and Mute (M)
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'p' }));
        const paused = window.__broadsidesUI.getState().isPaused;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'p' }));
        const resumed = !window.__broadsidesUI.getState().isPaused;

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'm' }));
        const muted = window.__broadsidesUI.getState().muted;

        return {
            afterW,
            afterThree,
            afterPortShots,
            stbdTimerAfterPort,
            afterStbdShots,
            paused,
            resumed,
            muted,
            projectiles: window.__broadsidesEngine.projectiles.length
        };
    })()`);

    assert.equal(afterInput.afterW, 2, 'Pressing w should raise sail setting from 1 to 2');
    assert.equal(afterInput.afterThree, 3, 'Pressing 3 should set sail setting to 3');
    assert.equal(afterInput.afterPortShots, 3, 'Pressing Q should fire 3 port cannonballs');
    assert.equal(afterInput.stbdTimerAfterPort, 0, 'Starboard cannons should stay ready after firing Port');
    assert.equal(afterInput.afterStbdShots, 6, 'Pressing E should fire 3 starboard cannonballs (6 total)');
    assert.equal(afterInput.paused, true, 'Pressing P should pause battle');
    assert.equal(afterInput.resumed, true, 'Pressing P again should resume battle');
    assert.equal(afterInput.muted, true, 'Pressing M should mute audio');
    assert.ok(afterInput.projectiles >= 6, 'Expected spawned cannonballs in flight');

    // 3. Verify victory overlay appears when enemy sinks, record updates in localStorage, and Play Again resets cleanly
    await cdp.eval(`(() => {
        window.__broadsidesEngine.aiShip.hullHealth = 0;
        window.__broadsidesEngine.step(16.67);
    })()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('gameOverMessage')).display === 'block'`, 3000);

    const winCheck = await cdp.eval(`(() => ({
        title: document.getElementById('gameOverTitle').textContent,
        savedRecord: JSON.parse(localStorage.getItem('broadsides_record_v1') || '{}')
    }))()`);
    assert.equal(winCheck.title, 'YOU WIN!', 'Expected victory title when AI ship sinks');
    assert.ok(winCheck.savedRecord.wins >= 1, 'Expected win persisted in localStorage[broadsides_record_v1]');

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
