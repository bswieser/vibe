import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/SpacewardClone/index.html', async ({ cdp }) => {
    // 1. Verify initial render, canvas, minimap, and game state
    const initial = await cdp.eval(`(() => {
        const g = window.__spacewardGame;
        return {
            turn: document.getElementById('game-turn').textContent,
            money: Number(document.getElementById('player-money').textContent),
            metal: Number(document.getElementById('player-metal').textContent),
            planets: g.planets.length,
            canvasW: document.getElementById('game-canvas').width,
            minimapW: document.getElementById('minimap-canvas').width
        };
    })()`);
    assert.equal(initial.turn, '0', 'Initial turn should be 0');
    assert.equal(initial.money, 1000, 'Initial money should be 1000');
    assert.equal(initial.metal, 500, 'Initial metal should be 500');
    assert.equal(initial.planets, 28, 'Should spawn 8 core + 20 procedural planets');
    assert.equal(initial.canvasW, 2000);
    assert.equal(initial.minimapW, 200);

    // 2. Click Earth on the canvas (accounting for rect offset) and verify Planet Info Panel opens
    const selectedEarth = await cdp.eval(`(() => {
        const canvas = document.getElementById('game-canvas');
        const g = window.__spacewardGame;
        const earth = g.planets[0];
        const rect = canvas.getBoundingClientRect();
        canvas.dispatchEvent(new MouseEvent('mousedown', {
            bubbles: true,
            clientX: rect.left + earth.x,
            clientY: rect.top + earth.y
        }));
        canvas.dispatchEvent(new MouseEvent('mouseup', {
            bubbles: true,
            clientX: rect.left + earth.x,
            clientY: rect.top + earth.y
        }));
        return {
            hidden: document.getElementById('planet-info-box').classList.contains('hidden'),
            name: document.getElementById('planet-name').textContent
        };
    })()`);
    assert.equal(selectedEarth.hidden, false, 'Planet info box should appear on clicking Earth');
    assert.equal(selectedEarth.name, 'Earth');

    // 3. Build a Scout and toggle mining
    await cdp.eval(`document.getElementById('build-scout-btn').click()`);
    await cdp.eval(`document.getElementById('toggle-mining-btn').click()`);
    const afterBuild = await cdp.eval(`({
        fleets: Number(document.getElementById('player-fleets').textContent),
        money: Number(document.getElementById('player-money').textContent),
        miningLabel: document.getElementById('toggle-mining-btn').textContent
    })`);
    assert.equal(afterBuild.fleets, 1, 'Should have 1 built Scout fleet');
    assert.equal(afterBuild.money, 900, 'Scout should cost 100 Money');
    assert.equal(afterBuild.miningLabel, 'Mining: OFF', 'Mining toggle should switch to OFF');

    // 4. Advance a turn and verify turn increments & log populates
    await cdp.eval(`document.getElementById('next-turn-btn').click()`);
    const afterTurn = await cdp.eval(`({
        turn: document.getElementById('game-turn').textContent,
        logCount: document.querySelectorAll('#game-log-content p').length
    })`);
    assert.equal(afterTurn.turn, '1', 'Turn should advance to 1');
    assert.ok(afterTurn.logCount > 0, 'Game log should have entries');

    // 5. Click minimap to pan mapPanel
    const panned = await cdp.eval(`(() => {
        const mm = document.getElementById('minimap-canvas');
        const rect = mm.getBoundingClientRect();
        mm.dispatchEvent(new MouseEvent('mousedown', {
            bubbles: true,
            clientX: rect.left + rect.width * 0.8,
            clientY: rect.top + rect.height * 0.8
        }));
        window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        const mp = document.getElementById('map-panel');
        return mp.scrollLeft > 0 || mp.scrollTop > 0;
    })()`);
    assert.equal(panned, true, 'Clicking minimap should pan map panel');

    console.log('PASS: SpacewardClone browser smoke test passed with 0 errors.');
});
