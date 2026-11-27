/**
 * @file BilesToad/tests/browser-smoke.mjs
 * @description Headless Chromium/Edge CDP smoke test for BilesToad/index.html.
 */

import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/BilesToad/index.html', async ({ cdp }) => {
    // 1. Wait for sprites to load and game simulation to initialize
    await cdp.waitForCondition(`window.__BILESTOAD__ && window.__BILESTOAD__.getState().ready === true`);
    const initState = await cdp.eval(`window.__BILESTOAD__.getState()`);
    assert.equal(initState.gameState, 'PLAYING', 'Expected initial gameState PLAYING');
    assert.equal(initState.playerCount, 2, 'Expected 1 human + 1 AI by default');
    assert.equal(initState.rafActive, true, 'Expected smooth requestAnimationFrame loop active');
    assert.equal(initState.aiDifficulty, 'normal', 'Expected default AI difficulty normal');
    assert.equal(initState.loadedSprites, initState.totalSprites, `All ${initState.totalSprites} sprites must load cleanly`);

    // 2. Verify all 9 UI control button PNGs loaded with naturalWidth > 0
    const brokenButtons = await cdp.eval(`
        [...document.querySelectorAll('img.control-button')]
            .filter(img => !img.complete || img.naturalWidth === 0)
            .map(img => img.getAttribute('src'))
    `);
    assert.deepEqual(brokenButtons, [], `Control button images failed to load: ${brokenButtons}`);

    // 3. Verify canvas is rendered (non-empty)
    const canvasDims = await cdp.eval(`(() => {
        const c = document.getElementById('DemoCanvas');
        return { w: c.width, h: c.height };
    })()`);
    assert.deepEqual(canvasDims, { w: 600, h: 600 });

    // 4. Interact: switch AI count to 3, toggle antagonistic AI, apply effect, toggle debug rects
    await cdp.eval(`(() => {
        const sel = document.getElementById('numAiPlayersSelect');
        sel.value = '3';
        sel.dispatchEvent(new Event('change'));
    })()`);
    const afterAiChange = await cdp.eval(`window.__BILESTOAD__.getState()`);
    assert.equal(afterAiChange.playerCount, 4, 'Expected 1 human + 3 AI after changing selector');

    await cdp.eval(`(() => {
        document.getElementById('aiAntagonisticCheckbox').click();
        document.getElementById('debugToggle').click();
        document.getElementById('applySelectedEffectButton').click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'q', bubbles: true }));
    })()`);
    await new Promise(r => setTimeout(r, 300));
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: '1', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'q', bubbles: true }));
    })()`);

    // 5. Switch AI difficulty, toggle Mute (M), and verify spectator banner on human death with 2+ AIs alive
    await cdp.eval(`(() => {
        const diff = document.getElementById('aiDifficultySelect');
        diff.value = 'hard';
        diff.dispatchEvent(new Event('change'));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }));
    })()`);
    const diffAndMute = await cdp.eval(`window.__BILESTOAD__.getState()`);
    assert.equal(diffAndMute.aiDifficulty, 'hard', 'Expected AI difficulty updated to hard');
    assert.equal(diffAndMute.muted, true, 'Expected M key to mute audio');

    // Kill human while 3 AIs are alive -> spectator banner appears and Watch Next Fighter switches camera
    await cdp.eval(`(() => {
        const sim = window.__BILESTOAD__.getSim();
        sim.players[0].isAlive = false;
    })()`);
    await cdp.waitForCondition(`window.__BILESTOAD__.getState().spectatorVisible === true`, 2000);
    await cdp.eval(`document.getElementById('watchNextFighterButton').click()`);
    const specState = await cdp.eval(`window.__BILESTOAD__.getState()`);
    assert.ok(specState.cameraPlayerIndex > 0, 'Watch Next Fighter should switch camera to a living AI');

    // 6. Trigger Escape Phase (now inside Advanced Tools drawer) and verify exitDoor is created
    await cdp.eval(`document.getElementById('triggerEscapeButton').click()`);
    const escapeState = await cdp.eval(`window.__BILESTOAD__.getState()`);
    assert.equal(escapeState.gameState, 'ESCAPE_PHASE', 'Expected ESCAPE_PHASE after clicking Trigger Escape');
    assert.ok(escapeState.exitDoor && escapeState.exitDoor.wall, 'Expected valid exitDoor in ESCAPE_PHASE');

    // 7. Test Pause / Resume and Restart
    await cdp.eval(`document.getElementById('pauseButton').click()`);
    assert.equal(await cdp.eval(`window.__BILESTOAD__.getState().isPaused`), true);
    await cdp.eval(`document.getElementById('pauseButton').click()`);
    assert.equal(await cdp.eval(`window.__BILESTOAD__.getState().isPaused`), false);

    // Verify Play Again button exists inside #gameOverMessage
    const hasPlayAgain = await cdp.eval(`Boolean(document.querySelector('#gameOverMessage #playAgainButton'))`);
    assert.equal(hasPlayAgain, true, 'Expected clickable Play Again button inside #gameOverMessage');

    await cdp.eval(`document.getElementById('restartButton').click()`);
    const restarted = await cdp.eval(`window.__BILESTOAD__.getState()`);
    assert.equal(restarted.gameState, 'PLAYING', 'Expected PLAYING after restart');
    assert.equal(restarted.exitDoor, null, 'Expected exitDoor cleared after restart');
    assert.equal(restarted.cameraPlayerIndex, 0, 'Expected camera reset to human player after restart');
});

console.log('BilesToad browser smoke test PASSED.');
