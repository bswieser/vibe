import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/fishao/index.html', async ({ cdp }) => {
    // 1. Verify canvas & initial HUD
    const initial = await cdp.eval(`(() => ({
        canvasW: document.getElementById('gameCanvas').width,
        canvasH: document.getElementById('gameCanvas').height,
        score: document.getElementById('scoreDisplay').textContent.trim(),
        state: window.__fishao.state.gameState
    }))()`);

    assert.equal(initial.canvasW, 800);
    assert.equal(initial.canvasH, 600);
    assert.equal(initial.score, 'Score: 0');
    assert.equal(initial.state, 'IDLE');

    // 2. Click Cast button -> enters CASTING
    await cdp.eval(`document.getElementById('castBtn').click()`);
    const afterCast = await cdp.eval(`window.__fishao.state.gameState`);
    assert.equal(afterCast, 'CASTING', 'Clicking Cast should enter CASTING state');

    // 3. Deterministically advance through landing, hooking a fish, fighting, and catching it
    const outcome = await cdp.eval(`(() => {
        const f = window.__fishao;
        const detRng = () => 0.2; // < 0.7 biteChance, picks Minnow
        for (let i = 0; i < 40 && f.state.gameState === 'CASTING'; i++) {
            f.step(0.05, detRng);
        }
        const waitedState = f.state.gameState;
        for (let i = 0; i < 120 && f.state.gameState === 'WAITING_FOR_BITE'; i++) {
            f.step(0.05, detRng);
        }
        const fightingState = f.state.gameState;
        // Center indicator and finish fight timer
        f.state.gauge.indicatorPos = f.state.gauge.width / 2;
        f.state.fightTimer = 0.01;
        f.step(0.05, detRng);
        return {
            waitedState,
            fightingState,
            finalState: f.state.gameState,
            scoreText: document.getElementById('scoreDisplay').textContent.trim(),
            catchesText: document.getElementById('catchesDisplay').textContent.trim(),
            lastFish: f.state.lastOutcomeFish?.name
        };
    })()`);

    assert.equal(outcome.waitedState, 'WAITING_FOR_BITE');
    assert.equal(outcome.fightingState, 'FIGHTING_FISH');
    assert.equal(outcome.finalState, 'CAUGHT');
    assert.equal(outcome.scoreText, 'Score: 10');
    assert.equal(outcome.catchesText, 'Caught: 1');
    assert.equal(outcome.lastFish, 'Minnow');

    // 4. Test keyboard Space recast from CAUGHT state
    await cdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space' }))`);
    const recastState = await cdp.eval(`window.__fishao.state.gameState`);
    assert.equal(recastState, 'CASTING', 'Space key should recast from CAUGHT state');

    console.log('PASS: FishAO browser smoke test passed with 0 errors.');
});
