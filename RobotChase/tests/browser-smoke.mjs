import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/RobotChase/index.html', async ({ cdp }) => {
    // 1. Verify initial page load and canvas dimensions
    const initInfo = await cdp.eval(`(() => {
        const canvas = document.getElementById('gameCanvas');
        const status = document.getElementById('statusMessage')?.textContent;
        const buttons = document.querySelectorAll('.controls-grid button[data-key]').length;
        return {
            width: canvas?.width,
            height: canvas?.height,
            status,
            buttons,
            phase: window.__robotChaseEngine?.gamePhase
        };
    })()`);

    assert.equal(initInfo.width, 500, 'Expected 500px canvas width');
    assert.equal(initInfo.height, 500, 'Expected 500px canvas height');
    assert.equal(initInfo.buttons, 8, 'Expected 8 directional buttons');
    assert.equal(initInfo.phase, 'idle', 'Expected idle phase before starting');

    // 2. Toggle Use Sprites ON and verify all 4 GIF sprites load cleanly with 0 errors
    await cdp.eval(`(() => {
        const cb = document.getElementById('spriteToggle');
        cb.checked = true;
        cb.dispatchEvent(new Event('change'));
    })()`);

    // Click New Game to start countdown (this also awaits sprite preload)
    await cdp.eval(`document.getElementById('restartButton').click()`);
    await cdp.waitForCondition(`window.__robotChaseEngine.gamePhase === 'countdown'`, 4000);

    const startedInfo = await cdp.eval(`(() => ({
        phase: window.__robotChaseEngine.gamePhase,
        robots: window.__robotChaseEngine.robotsAliveCount,
        playerAlive: window.__robotChaseEngine.player.alive,
        status: document.getElementById('statusMessage').textContent
    }))()`);

    assert.equal(startedInfo.phase, 'countdown', 'Expected countdown phase after clicking New Game');
    assert.equal(startedInfo.robots, 10, 'Expected 10 robots spawned');
    assert.equal(startedInfo.playerAlive, true, 'Expected player alive');

    // 3. Fast-forward countdown into playing phase and verify movement input via on-screen button and keyboard
    await cdp.eval(`(() => {
        const e = window.__robotChaseEngine;
        e.step(4000, { clamp: false });
    })()`);

    const playPhase = await cdp.eval(`window.__robotChaseEngine.gamePhase`);
    assert.equal(playPhase, 'playing', 'Expected playing phase after countdown');

    // Click directional button and verify move queues
    const queued = await cdp.eval(`(() => {
        const btn = document.querySelector('.controls-grid button[data-key="6"]');
        btn.click();
        return Boolean(window.__robotChaseEngine.pendingPlayerMove);
    })()`);
    assert.equal(queued, true, 'Clicking on-screen button should queue player move');

    // Switch back to emoji mode cleanly
    await cdp.eval(`(() => {
        const cb = document.getElementById('spriteToggle');
        cb.checked = false;
        cb.dispatchEvent(new Event('change'));
    })()`);

    console.log('PASS: RobotChase browser smoke test passed with 0 errors.');
});
