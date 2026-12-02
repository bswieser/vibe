import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/MultiSnake/index.html', async ({ cdp }) => {
    // 1. Verify 0 external CDNs, canvas dimensions, and live Snake Standings panel
    const initial = await cdp.eval(`(() => {
        const externalRefs = [
            ...document.querySelectorAll('script[src], link[href]')
        ].map(el => el.getAttribute('src') || el.getAttribute('href') || '')
         .filter(url => /^https?:\\/\\//i.test(url));

        const canvas = document.getElementById('arenaCanvas');
        const state = window.__multisnakeApp.getState();
        const standingsRows = document.querySelectorAll('#standingsList .standing-row').length;
        return {
            externalRefs,
            width: canvas.width,
            height: canvas.height,
            status: state.status,
            aiCount: state.aiCount,
            speed: state.speed,
            standingsRows
        };
    })()`);

    assert.equal(initial.externalRefs.length, 0, `Expected 0 external CDNs, found: ${initial.externalRefs.join(', ')}`);
    assert.equal(initial.width, 600);
    assert.equal(initial.height, 600);
    assert.equal(initial.status, 'READY');
    assert.equal(initial.aiCount, 3);
    assert.equal(initial.speed, 'normal');
    assert.equal(initial.standingsRows, 4, 'Standings should show 1 human + 3 AI snakes');

    // 2. Test AI Count (5) and Speed (Fast) selectors
    const setupCheck = await cdp.eval(`(() => {
        document.querySelector('[data-ai-count="5"]').click();
        document.querySelector('[data-speed="fast"]').click();
        const s = window.__multisnakeApp.getState();
        return {
            aiCount: s.aiCount,
            totalSnakes: s.totalSnakes,
            speed: s.speed,
            standingsRows: document.querySelectorAll('#standingsList .standing-row').length
        };
    })()`);
    assert.equal(setupCheck.aiCount, 5);
    assert.equal(setupCheck.totalSnakes, 6);
    assert.equal(setupCheck.speed, 'fast');
    assert.equal(setupCheck.standingsRows, 6);

    // 3. Start match via overlay button and verify ticks advance + directional input works
    await cdp.eval(`document.getElementById('overlayActionBtn').click()`);
    await cdp.waitForCondition(`window.__multisnakeApp.getState().status === 'PLAYING' && window.__multisnakeApp.getState().tick >= 4`, 3000);

    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', code: 'ArrowUp' }));
    })()`);
    await cdp.waitForCondition(`window.__multisnakeApp.getState().tick >= 8`, 3000);

    // 4. Test Pause ('P') and Mute ('M') toggles
    const toggleCheck = await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', code: 'KeyP' }));
        const pausedOn = window.__multisnakeApp.getState().paused === true;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', code: 'KeyP' }));
        const pausedOff = window.__multisnakeApp.getState().paused === false;

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM' }));
        const mutedOn = window.__multisnakeApp.getState().muted === true;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM' }));
        const mutedOff = window.__multisnakeApp.getState().muted === false;
        return { pausedOn, pausedOff, mutedOn, mutedOff };
    })()`);
    assert.equal(toggleCheck.pausedOn, true);
    assert.equal(toggleCheck.pausedOff, true);
    assert.equal(toggleCheck.mutedOn, true);
    assert.equal(toggleCheck.mutedOff, true);

    console.log('PASS: MultiSnake browser smoke test passed with 0 errors.');
});
