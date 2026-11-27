import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Sabotage/index.html', async ({ cdp }) => {
    // 1. Verify Start overlay, canvas dimensions, HUD, and collapsed Dev Tools
    const initial = await cdp.eval(`(() => {
        const canvas = document.getElementById('gameCanvas');
        return {
            width: canvas.width,
            height: canvas.height,
            score: document.getElementById('score').textContent,
            best: document.getElementById('highScoreDisplay').textContent,
            wave: document.getElementById('waveDisplay').textContent,
            landed: document.getElementById('landedDisplay').textContent,
            startVisible: getComputedStyle(document.getElementById('startOverlay')).display === 'block',
            devToolsHidden: getComputedStyle(document.getElementById('devToolsPanel')).display === 'none',
            running: window.__sabotageEngine.gameRunning
        };
    })()`);

    assert.equal(initial.width, 800);
    assert.equal(initial.height, 600);
    assert.equal(initial.score, 'Score: 0');
    assert.ok(initial.best.startsWith('Best:'));
    assert.equal(initial.wave, 'Wave: 1');
    assert.equal(initial.landed, 'Landed (L/R): 0/0');
    assert.equal(initial.startVisible, true, 'Start overlay should appear before starting');
    assert.equal(initial.devToolsHidden, true, 'Dev Tools should be collapsed by default');
    assert.equal(initial.running, false, 'Engine should wait on Start screen');

    // Start the game via Space key
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    })()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('startOverlay')).display === 'none' && window.__sabotageEngine.gameRunning === true`, 2000);

    // Toggle Mute ('M') and Dev Tools panel
    const uiCheck = await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyM' }));
        const mutedAfterM = window.__sabotageSfx.muted === true && document.getElementById('muteButton').textContent.includes('Muted');
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyM' }));
        const unmutedAfterM = window.__sabotageSfx.muted === false;

        document.getElementById('devToolsToggle').click();
        const devOpen = getComputedStyle(document.getElementById('devToolsPanel')).display !== 'none';
        document.getElementById('devToolsToggle').click();
        const devClosed = getComputedStyle(document.getElementById('devToolsPanel')).display === 'none';

        return { mutedAfterM, unmutedAfterM, devOpen, devClosed };
    })()`);
    assert.equal(uiCheck.mutedAfterM, true, 'M key should mute SFX');
    assert.equal(uiCheck.unmutedAfterM, true, 'M key again should unmute SFX');
    assert.equal(uiCheck.devOpen, true, 'Dev Tools toggle should open panel');
    assert.equal(uiCheck.devClosed, true, 'Dev Tools toggle should close panel');

    // 2. Test click-to-aim, Jet spawn ('J'), Pause ('P'), and Asset Debugger ('D')
    await cdp.eval(`(() => {
        const canvas = document.getElementById('gameCanvas');
        const rect = canvas.getBoundingClientRect();
        canvas.dispatchEvent(new MouseEvent('click', { clientX: rect.left + 600, clientY: rect.top + 180, bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' }));
    })()`);

    await cdp.waitForCondition(`window.__sabotageEngine.planes.length >= 1 && window.__sabotageEngine.bullets.length >= 1`, 3000);

    // Toggle Pause on and off
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyP' }));
    })()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('pauseOverlay')).display === 'block'`, 2000);
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyP' }));
    })()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('pauseOverlay')).display === 'none'`, 2000);

    // Open and close Asset Debugger ('D')
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));
    })()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('debugOverlay')).display === 'block'`, 2000);
    const debugSections = await cdp.eval(`document.querySelectorAll('#debugContentContainer .debug-section').length`);
    assert.equal(debugSections, 11, 'Asset debugger should render 9 pose sections + helicopter + plane');

    await cdp.eval(`document.getElementById('exitDebugMode').click()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('debugOverlay')).display === 'none'`, 2000);

    // 3. Trigger Game Over cleanly and verify Enter shortcut restarts state
    await cdp.eval(`(() => {
        window.__sabotageEngine.startGameOverAnimation('Bomb Hit The Ground! Base Destroyed!');
        window.__sabotageEngine.endGame();
    })()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('messageOverlay')).display === 'block'`, 2000);

    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter' }));
    })()`);
    await cdp.waitForCondition(`getComputedStyle(document.getElementById('messageOverlay')).display === 'none'`, 2000);

    const afterRestart = await cdp.eval(`({
        gameOver: window.__sabotageEngine.gameOver,
        wave: window.__sabotageEngine.wave,
        score: window.__sabotageEngine.score,
        planes: window.__sabotageEngine.planes.length
    })`);
    assert.equal(afterRestart.gameOver, false);
    assert.equal(afterRestart.wave, 1);
    assert.equal(afterRestart.score, 0);
    assert.equal(afterRestart.planes, 0);

    console.log('PASS: Sabotage browser smoke test passed with 0 errors.');
});
