/**
 * @file trumpman/tests/browser-smoke.mjs
 * @description Headless Chromium CDP smoke test for trumpman/index.html.
 */

import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/trumpman/index.html', async ({ cdp }) => {
    // 1. Verify page load, canvas size, and live engine
    const init = await cdp.eval(`(() => {
        const canvas = document.getElementById('gameCanvas');
        const eng = window.__TRUMPMAN_ENGINE__;
        return {
            hasEngine: Boolean(eng),
            width: canvas?.width,
            height: canvas?.height,
            state: eng?.gameState,
            level: eng?.currentLevel,
            lives: eng?.lives,
            bags: eng?.totalCashBags
        };
    })()`);

    assert.equal(init.hasEngine, true, 'Expected window.__TRUMPMAN_ENGINE__');
    assert.equal(init.width, 21 * 28, 'Expected 588px canvas width for 21-col Level 1');
    assert.equal(init.height, 12 * 28, 'Expected 336px canvas height for 12-row Level 1');
    assert.equal(init.level, 1);
    assert.equal(init.lives, 3);
    assert.ok(init.bags > 50, 'Expected cash bags on start');

    // 2. Skip countdown cleanly into PLAYING, test WASD 's' (Down) moves Trumpman without firing Supreme Court!
    const wasdCheck = await cdp.eval(`(() => {
        const eng = window.__TRUMPMAN_ENGINE__;
        eng.startNewGame({ skipCountdown: true });
        window.__TRUMPMAN_SYNC__();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 's' }));
        for (let i = 0; i < 20; i++) eng.step(30);
        window.__TRUMPMAN_SYNC__();
        return {
            y: eng.trumpman.y,
            score: eng.score,
            supremeCourtUsed: eng.supremeCourtUsed,
            state: eng.gameState,
            scoreText: document.getElementById('scoreBoard').textContent
        };
    })()`);

    assert.ok(wasdCheck.y > 1, 'Pressing S (WASD Down) must move Trumpman down');
    assert.equal(wasdCheck.supremeCourtUsed, false, 'Pressing S must NOT accidentally trigger Supreme Court');
    assert.ok(wasdCheck.score > 0, 'Moving over cash bags should increase score');

    // 3. Test Supreme Court via 'j' hotkey, Pause via 'p', and Editor via '`'
    const controlsCheck = await cdp.eval(`(() => {
        const eng = window.__TRUMPMAN_ENGINE__;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j' }));
        const courtTriggered = eng.gameState === 'SUPREME_COURT' && eng.supremeCourtUsed === true;
        const courtBoardText = document.getElementById('courtBoard').textContent;

        // Pause and resume
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p' }));
        const pausedState = eng.gameState;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p' }));
        const resumedState = eng.gameState;

        // Mute toggle via 'm'
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
        const mutedState = window.__TRUMPMAN_SFX__.muted === true && document.getElementById('muteButton').textContent.includes('Muted');
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
        const unmutedState = window.__TRUMPMAN_SFX__.muted === false;

        // Toggle editor, export & import JSON, mouse-paint a tile
        window.dispatchEvent(new KeyboardEvent('keydown', { key: '\`' }));
        const editorState = eng.gameState;
        const editorToolbarVisible = !document.getElementById('editorToolbar').classList.contains('hidden');
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));
        const exportVisible = !document.getElementById('mapExportContainer').classList.contains('hidden');
        const exportValidJson = Array.isArray(JSON.parse(document.getElementById('mapExportTextArea').value));

        document.getElementById('importJsonBtn').click();
        const importSucceeded = eng.message.text.includes('Imported');

        // Restart cleanly via button
        window.dispatchEvent(new KeyboardEvent('keydown', { key: '\`' }));
        document.getElementById('restartBtnSmall').click();
        const restartedLevel = eng.currentLevel;
        const copCount = eng.cops.length;

        return {
            courtTriggered,
            courtBoardText,
            pausedState,
            resumedState,
            mutedState,
            unmutedState,
            editorState,
            editorToolbarVisible,
            exportVisible,
            exportValidJson,
            importSucceeded,
            restartedLevel,
            copCount
        };
    })()`);

    assert.equal(controlsCheck.courtTriggered, true, 'Pressing J should trigger Supreme Court');
    assert.ok(controlsCheck.courtBoardText.includes('Used'), 'Court HUD badge should show Used');
    assert.equal(controlsCheck.pausedState, 'PAUSED', 'Pressing P should pause');
    assert.equal(controlsCheck.resumedState, 'SUPREME_COURT', 'Pressing P again should resume SUPREME_COURT');
    assert.equal(controlsCheck.mutedState, true, 'Pressing M should mute SFX');
    assert.equal(controlsCheck.unmutedState, true, 'Pressing M again should unmute SFX');
    assert.equal(controlsCheck.editorState, 'EDITOR', 'Pressing backtick should enter EDITOR');
    assert.equal(controlsCheck.editorToolbarVisible, true, 'Editor toolbar should appear in EDITOR mode');
    assert.equal(controlsCheck.exportVisible, true, 'Pressing E in editor should reveal map export box');
    assert.equal(controlsCheck.exportValidJson, true, 'Exported map should be valid JSON array');
    assert.equal(controlsCheck.importSucceeded, true, 'Import JSON button should import valid map JSON');
    assert.equal(controlsCheck.restartedLevel, 1, 'Restart button should reset to Level 1');
    assert.equal(controlsCheck.copCount, 4, 'All 4 Cops should spawn on Level 1');

    console.log('PASS: Trumpman browser smoke test passed with 0 errors.');
});
