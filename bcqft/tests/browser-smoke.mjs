import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/bcqft/index.html', async ({ cdp }) => {
    // 1. Verify viewport, Start overlay, offline fonts, player, mountains, HUD, and control buttons
    const layout = await cdp.eval(`(() => {
        const gc = document.getElementById('gameContainer');
        const rect = gc.getBoundingClientRect();
        const startOverlay = document.getElementById('startOverlay');
        return {
            width: rect.width,
            height: rect.height,
            hasGoogleFonts: !!document.querySelector('link[href*="fonts.googleapis"]'),
            hasPlayerSvg: !!document.querySelector('#playerContainer svg'),
            hasMountains: document.querySelectorAll('.mountainSvgWrapper svg').length === 2,
            cloudCount: document.querySelectorAll('#sky .cloud').length,
            buttons: ['slowDownButton', 'jumpButton', 'duckButton', 'speedUpButton', 'pauseButton', 'muteButton']
                .every(id => !!document.getElementById(id)),
            scoreText: document.getElementById('score').textContent,
            speedText: document.getElementById('speedDisplay').textContent,
            startVisible: getComputedStyle(startOverlay).display === 'flex',
            started: window.__bcqftEngine.started,
            running: window.__bcqftEngine.running
        };
    })()`);

    assert.equal(layout.hasGoogleFonts, false, 'External Google Fonts link must be removed for offline parity');
    assert.ok(layout.width >= 600 && Math.abs(layout.height - 450) <= 2, `Unexpected gameContainer size: ${JSON.stringify(layout)}`);
    assert.equal(layout.hasPlayerSvg, true, 'Player SVG should render on Start overlay');
    assert.equal(layout.hasMountains, true, 'Both tileable mountain SVGs should render');
    assert.ok(layout.cloudCount >= 5, `Expected at least 5 clouds, got ${layout.cloudCount}`);
    assert.equal(layout.buttons, true, 'All 6 on-screen buttons must exist');
    assert.match(layout.scoreText, /^Score: \d+/);
    assert.match(layout.speedText, /^Speed: 3\.50/);
    assert.equal(layout.startVisible, true, 'Start overlay must be visible on page load');
    assert.equal(layout.started, false, 'Game must wait in ready state until player starts');

    // 2. Start the game via Start button
    await cdp.eval(`document.getElementById('startButton').click()`);
    await cdp.waitForCondition(`window.__bcqftEngine.running === true && getComputedStyle(document.getElementById('startOverlay')).display === 'none'`, 2000);

    // 3. Test speed controls
    await cdp.eval(`document.getElementById('speedUpButton').click()`);
    await new Promise(r => setTimeout(r, 60));
    const speedUpText = await cdp.eval(`document.getElementById('speedDisplay').textContent`);
    assert.equal(speedUpText, 'Speed: 3.75', 'Speed up button should increase speed by 0.25');

    await cdp.eval(`document.getElementById('slowDownButton').click()`);
    await new Promise(r => setTimeout(r, 60));
    const speedBackText = await cdp.eval(`document.getElementById('speedDisplay').textContent`);
    assert.equal(speedBackText, 'Speed: 3.50', 'Slow down button should decrease speed by 0.25');

    // 4. Test ducking via ArrowDown + window.blur clearing stuck duck & pressed state
    const duckResult = await cdp.eval(`(() => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        const downState = window.__bcqftEngine.player.isDucking;
        const pressedBeforeBlur = document.getElementById('duckButton').classList.contains('pressed');
        window.dispatchEvent(new Event('blur'));
        const afterBlurDuck = window.__bcqftEngine.player.isDucking;
        const pressedAfterBlur = document.getElementById('duckButton').classList.contains('pressed');
        return { downState, pressedBeforeBlur, afterBlurDuck, pressedAfterBlur };
    })()`);
    assert.equal(duckResult.downState, true, 'ArrowDown should activate ducking');
    assert.equal(duckResult.pressedBeforeBlur, true, 'Duck button should show pressed state');
    assert.equal(duckResult.afterBlurDuck, false, 'window.blur must release ducking');
    assert.equal(duckResult.pressedAfterBlur, false, 'window.blur must clear .pressed state');

    // 5. Test Pause (P) toggle
    await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', code: 'KeyP', bubbles: true }))`);
    const paused = await cdp.eval(`({
        paused: window.__bcqftEngine.paused,
        overlayVisible: getComputedStyle(document.getElementById('pauseOverlay')).display === 'flex'
    })`);
    assert.equal(paused.paused, true);
    assert.equal(paused.overlayVisible, true);

    await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', code: 'KeyP', bubbles: true }))`);
    const resumed = await cdp.eval(`window.__bcqftEngine.paused`);
    assert.equal(resumed, false);

    // 6. Test Mute (M) toggle & button
    await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM', bubbles: true }))`);
    const mutedLabel = await cdp.eval(`document.getElementById('muteButton').textContent`);
    assert.equal(mutedLabel, 'SFX: OFF');
    await cdp.eval(`document.getElementById('muteButton').click()`);
    const unmutedLabel = await cdp.eval(`document.getElementById('muteButton').textContent`);
    assert.equal(unmutedLabel, 'SFX: ON');

    // 7. Test jumping via button
    const jumped = await cdp.eval(`(() => {
        document.getElementById('jumpButton').click();
        return window.__bcqftEngine.player.isJumping;
    })()`);
    assert.equal(jumped, true, 'Jump button should initiate jump');

    // 8. Trigger Game Over, verify modal appears, then click Restart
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
