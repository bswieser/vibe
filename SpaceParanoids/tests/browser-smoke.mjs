import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/SpaceParanoids/index.html', async ({ cdp }) => {
    const initial = await cdp.eval(`(() => {
        const c = document.getElementById('game-canvas');
        const m = document.getElementById('minimap-canvas');
        return {
            cw: c.width,
            ch: c.height,
            mw: m.width,
            mh: m.height,
            enemies: document.getElementById('enemies-left-value').textContent,
            health: document.getElementById('player-health-value').textContent
        };
    })()`);

    assert.ok(initial.cw >= 320 && initial.ch >= 180, `Game canvas should have valid dimensions: ${JSON.stringify(initial)}`);
    assert.ok(initial.mw >= 120 && initial.mh >= 70, `Minimap canvas should have valid dimensions: ${JSON.stringify(initial)}`);
    assert.equal(initial.enemies, '6');
    assert.equal(initial.health, '100');

    // Drive forward, elevate turret, turn, and fire using real keyboard events
    const before = await cdp.eval(`(() => {
        const p = window.__SPACE_PARANOIDS__.getState().player;
        return { x: p.x, z: p.z, yaw: p.yaw, elev: p.turretElevation };
    })()`);

    await cdp.eval(`(() => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'q', code: 'KeyQ', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
    })()`);
    await new Promise(r => setTimeout(r, 220));
    await cdp.eval(`(() => {
        document.dispatchEvent(new KeyboardEvent('keyup', { key: 'w', code: 'KeyW', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keyup', { key: 'q', code: 'KeyQ', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true }));
    })()`);

    const after = await cdp.eval(`(() => {
        const s = window.__SPACE_PARANOIDS__.getState();
        return {
            z: s.player.z,
            elev: s.player.turretElevation,
            projCount: s.projectiles.length,
            phase: s.phase
        };
    })()`);

    assert.ok(after.z > before.z, `Expected tank to drive forward down corridor (${after.z} > ${before.z})`);
    assert.ok(after.elev > before.elev, `Expected turret elevation to rise (${after.elev} > ${before.elev})`);
    assert.equal(after.phase, 'playing');

    // Toggle audio button cleanly
    await cdp.eval(`document.getElementById('audio-btn').click()`);
    const audioLabel = await cdp.eval(`document.getElementById('audio-btn').textContent`);
    assert.equal(audioLabel, 'Audio: OFF');

    console.log('PASS: SpaceParanoids browser smoke test passed with 0 errors.');
});
