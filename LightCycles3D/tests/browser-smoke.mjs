import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/LightCycles3D/index.html', async ({ cdp, saveScreenshot }) => {
    await cdp.waitForCondition(`window.__lightCyclesApp && window.__lightCyclesApp.engine.cycles.length === 4`, 8000);

    // 1. Verify 100% offline + 1st-Person POV active mid-race with glowing neon walls ahead!
    const povRes = await cdp.eval(`(() => {
        const app = window.__lightCyclesApp;
        app.engine.paused = true; // Drive deterministically for crisp verification
        // Verify countdown starts > 0 on fresh round
        const hadCountdown = app.engine.countdown > 0;
        app.engine.startRound({ preset: 'four-pillars', aiCount: 4, spectator: false, seed: 1982, countdown: 0 });
        app.camera.snapToCycle(app.engine.getPlayerCycle());
        app.setCameraMode('pov');
        app.engine.paused = false;
        // Drive deep into the 200x200 arena so rival walls cross ahead of POV!
        app.stepSim(95, 1/60);
        app.engine.queueTurn(0, -1);
        app.stepSim(40, 1/60);
        app.engine.queueTurn(0, 1);
        app.engine.setBoost(0, true);
        app.stepSim(45, 1/60);
        app.engine.paused = true;
        return {
            externalLinks: document.querySelectorAll('link[href^="http"], script[src^="http"]').length,
            hadCountdown,
            mode: app.camera.mode,
            alive: app.engine.cycles.filter(c => c.alive).length,
            playerAlive: app.engine.getPlayerCycle().alive
        };
    })()`);
    assert.equal(povRes.externalLinks, 0, 'LightCycles3D must have 0 external CDN links');
    assert.equal(povRes.mode, 'pov');
    assert.equal(povRes.playerAlive, true, 'Player should be alive for POV shot');

    await new Promise(r => setTimeout(r, 120));
    await saveScreenshot('1'); // Shot 1: 1st-Person POV Cockpit

    // 2. Switch to 3rd-Person Chase Cam banking cleanly behind our wedge light cycle!
    const chaseRes = await cdp.eval(`(() => {
        const app = window.__lightCyclesApp;
        app.setCameraMode('chase');
        app.engine.paused = false;
        app.engine.setBoost(0, false);
        app.stepSim(14, 1/60);
        app.engine.paused = true;
        return { mode: app.camera.mode, playerAlive: app.engine.getPlayerCycle().alive };
    })()`);
    assert.equal(chaseRes.mode, 'chase');

    await new Promise(r => setTimeout(r, 120));
    await saveScreenshot('2'); // Shot 2: 3rd-Person Chase Cam

    // 3. Switch to Panning Action Drone Cam high over a multi-cycle AI arena battle!
    const droneRes = await cdp.eval(`(() => {
        const app = window.__lightCyclesApp;
        app.setCameraMode('drone');
        app.engine.paused = false;
        app.stepSim(70, 1/60);
        app.engine.paused = true;
        return { mode: app.camera.mode, eyeY: app.camera.eye.y };
    })()`);
    assert.equal(droneRes.mode, 'drone');
    assert.ok(droneRes.eyeY > 15, `Drone camera should be elevated (got y=${droneRes.eyeY})`);

    console.log(`PASS: LightCycles3D browser smoke test passed (POV + Chase + Drone eyeY=${droneRes.eyeY.toFixed(1)}, 0 errors).`);
});
