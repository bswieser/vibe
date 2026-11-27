import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/SpaceParanoids/index.html', async ({ cdp }) => {
    const initial = await cdp.eval(`(() => {
        const c = document.getElementById('game-canvas');
        const m = document.getElementById('minimap-canvas');
        const startOverlay = document.getElementById('start-overlay');
        const hasGoogleFonts = !!document.querySelector('link[href*="fonts.googleapis"]');
        return {
            cw: c.width,
            ch: c.height,
            mw: m.width,
            mh: m.height,
            enemies: document.getElementById('enemies-left-value').textContent,
            health: document.getElementById('player-health-value').textContent,
            score: document.getElementById('score-value').textContent,
            phase: window.__SPACE_PARANOIDS__.getState().phase,
            startVisible: getComputedStyle(startOverlay).display === 'flex',
            hasGoogleFonts
        };
    })()`);

    assert.equal(initial.hasGoogleFonts, false, 'External Google Fonts link must be removed for offline parity');
    assert.ok(initial.cw >= 320 && initial.ch >= 180, `Game canvas should have valid dimensions: ${JSON.stringify(initial)}`);
    assert.ok(initial.mw >= 120 && initial.mh >= 70, `Minimap canvas should have valid dimensions: ${JSON.stringify(initial)}`);
    assert.equal(initial.enemies, '6');
    assert.equal(initial.health, '100');
    assert.equal(initial.score, '0');
    assert.equal(initial.phase, 'ready');
    assert.equal(initial.startVisible, true, 'Start overlay must be visible on load');

    // Launch game from Ready overlay
    await cdp.eval(`document.getElementById('start-button').click()`);
    await cdp.waitForCondition(`window.__SPACE_PARANOIDS__.getState().phase === 'playing'`, 2000);

    // Record initial player & enemy positions
    const before = await cdp.eval(`(() => {
        const s = window.__SPACE_PARANOIDS__.getState();
        return {
            x: s.player.x,
            z: s.player.z,
            yaw: s.player.yaw,
            elev: s.player.turretElevation,
            enemies: s.enemies.map(e => ({ id: e.id, x: e.x, z: e.z }))
        };
    })()`);

    // Drive forward, elevate turret, and fire using real keyboard events
    await cdp.eval(`(() => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'q', code: 'KeyQ', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
    })()`);
    await new Promise(r => setTimeout(r, 320));

    // Verify window.blur clears stuck movement keys
    await cdp.eval(`window.dispatchEvent(new Event('blur'))`);
    await new Promise(r => setTimeout(r, 120));

    const after = await cdp.eval(`(() => {
        const s = window.__SPACE_PARANOIDS__.getState();
        return {
            z: s.player.z,
            elev: s.player.turretElevation,
            elapsedSec: s.elapsedSec,
            phase: s.phase,
            enemies: s.enemies.map(e => ({ id: e.id, x: e.x, z: e.z }))
        };
    })()`);

    assert.ok(after.z > before.z, `Expected tank to drive forward down corridor (${after.z} > ${before.z})`);
    assert.ok(after.elev > before.elev, `Expected turret elevation to rise (${after.elev} > ${before.elev})`);
    assert.ok(after.elapsedSec > 0.1, `Expected elapsed time to advance (${after.elapsedSec})`);
    assert.equal(after.phase, 'playing');

    const movedEnemies = after.enemies.filter((e) => {
        const prev = before.enemies.find((p) => p.id === e.id);
        return prev && Math.hypot(e.x - prev.x, e.z - prev.z) > 0.05;
    });
    assert.ok(movedEnemies.length >= 4, `Expected Recognizers to actively patrol, moved=${movedEnemies.length}`);

    // Test Pause (P) toggle
    await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', code: 'KeyP', bubbles: true }))`);
    const pausedState = await cdp.eval(`({
        phase: window.__SPACE_PARANOIDS__.getState().phase,
        overlayVisible: getComputedStyle(document.getElementById('pause-overlay')).display === 'flex'
    })`);
    assert.equal(pausedState.phase, 'paused');
    assert.equal(pausedState.overlayVisible, true);

    await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', code: 'KeyP', bubbles: true }))`);
    const resumedPhase = await cdp.eval(`window.__SPACE_PARANOIDS__.getState().phase`);
    assert.equal(resumedPhase, 'playing');

    // Toggle audio via M key and button cleanly
    await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM', bubbles: true }))`);
    const audioAfterM = await cdp.eval(`document.getElementById('audio-btn').textContent`);
    assert.equal(audioAfterM, 'Audio: OFF');

    await cdp.eval(`document.getElementById('audio-btn').click()`);
    const audioAfterClick = await cdp.eval(`document.getElementById('audio-btn').textContent`);
    assert.equal(audioAfterClick, 'Audio: ON');

    console.log('PASS: SpaceParanoids browser smoke test passed with 0 errors.');
});
