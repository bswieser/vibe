import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Eagle/index.html', async ({ cdp }) => {
    // 1. Wait for viewer handle and studio Eagle.3ds model load (or procedural fallback)
    await cdp.waitForCondition(
        `Boolean(window.__EAGLE_VIEWER__ && window.__EAGLE_VIEWER__.viewer && window.__EAGLE_VIEWER__.getMissionSnapshot())`,
        12000
    );

    await cdp.waitForCondition(
        `Boolean(window.__EAGLE_VIEWER__.viewer.eagle3ds.loaded || window.__EAGLE_VIEWER__.viewer.eagleProcedural.root.visible)`,
        12000
    );

    const init = await cdp.eval(`(() => {
        const api = window.__EAGLE_VIEWER__;
        const canvas = document.getElementById('viewport');
        const snap = api.getMissionSnapshot();
        return {
            loaded3ds: Boolean(api.viewer.eagle3ds.loaded),
            canvasW: canvas.width,
            canvasH: canvas.height,
            viewMode: api.viewer.getViewMode(),
            phaseName: snap.phaseName,
            duration: snap.duration
        };
    })()`);

    assert.equal(init.loaded3ds, true, 'Studio Eagle.3ds model must load cleanly from ./Eagle.3ds');
    assert.ok(init.canvasW > 300 && init.canvasH > 200, `Unexpected canvas size ${init.canvasW}x${init.canvasH}`);
    assert.equal(init.viewMode, 'chase', 'Default view mode should be chase');
    assert.equal(init.duration, 68, 'Mission duration should be 68s');

    // 2. Scrub mission timeline across key flight phases & verify telemetry + thruster bars
    const phaseCheck = await cdp.eval(`(async () => {
        const api = window.__EAGLE_VIEWER__;
        const v = api.viewer;
        const waitFrames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

        v.mission.playing = false;

        // Orbital Insertion Burn (t = 15.0s)
        v.mission.seek(15.0);
        await waitFrames();
        const insertSnap = api.getMissionSnapshot();
        const insertTitle = document.getElementById('phase-title').textContent;

        // Lunar Orbit Coast (t = 32.0s)
        v.mission.seek(32.0);
        await waitFrames();
        const orbitSnap = api.getMissionSnapshot();

        // De-Orbit Retro-Burn (t = 49.5s)
        v.mission.seek(49.5);
        await waitFrames();
        const retroSnap = api.getMissionSnapshot();

        // Touchdown on Pad 2 (t = 66.8s)
        v.mission.seek(66.8);
        await waitFrames();
        const landSnap = api.getMissionSnapshot();

        return {
            insertTitle,
            insertMain: insertSnap.mainThrust,
            insertGear: insertSnap.gearExtended,
            orbitAlt: orbitSnap.altitude,
            retroMain: retroSnap.mainThrust,
            retroYaw: retroSnap.yawDeg,
            landAlt: landSnap.altitude,
            landGear: landSnap.gearExtended
        };
    })()`);

    assert.equal(phaseCheck.insertTitle, 'ORBITAL INSERTION BURN');
    assert.ok(phaseCheck.insertMain > 0.8, `Expected main thrust > 0.8 during insertion, got ${phaseCheck.insertMain}`);
    assert.equal(phaseCheck.insertGear, false, 'Landing gear must be retracted during orbital insertion');
    assert.equal(Math.round(phaseCheck.orbitAlt), 135, 'Lunar orbit coast altitude must be 135m');
    assert.ok(phaseCheck.retroMain > 0.8, 'Main engines must fire during de-orbit retro-burn');
    assert.ok(Math.abs(phaseCheck.retroYaw - 180) < 2, `Craft must face 180° retrograde during retro-burn, got ${phaseCheck.retroYaw}`);
    assert.equal(phaseCheck.landAlt, 0, 'Touchdown altitude must be 0m');
    assert.equal(phaseCheck.landGear, true, 'Landing gear must be down for touchdown');

    // 3. Test all 4 camera views (POV, Drone, Hangar, Chase), Mission Pods, Exploded & Wireframe toggles
    const uiCheck = await cdp.eval(`(async () => {
        const api = window.__EAGLE_VIEWER__;
        const waitFrames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

        // Switch to 1st-Person POV during lunar orbit
        api.viewer.mission.seek(29.0);
        document.querySelector('#view-buttons button[data-view="pov"]').click();
        await waitFrames();
        const povVisible = !document.getElementById('pov-hud').hidden;

        // Switch to Drone Cam
        document.querySelector('#view-buttons button[data-view="drone"]').click();
        await waitFrames();
        const droneMode = api.viewer.getViewMode();

        // Switch to Hangar Inspector + Rescue Pod + Exploded/Wireframe toggles
        document.querySelector('#view-buttons button[data-view="hangar"]').click();
        await waitFrames();
        const hangarControlsVisible = !document.getElementById('hangar-controls').hidden;

        document.querySelector('#pod-buttons button[data-pod="rescue"]').click();
        document.getElementById('btn-wireframe').click();
        document.getElementById('btn-exploded').click();
        await waitFrames();
        const stateToggled = { ...api.viewer.eagle.getState() };

        // Restore clean visual state on Chase Cam at Orbital Insertion for Shot 2
        document.getElementById('btn-wireframe').click();
        document.getElementById('btn-exploded').click();
        document.querySelector('#pod-buttons button[data-pod="passenger"]').click();
        document.querySelector('#view-buttons button[data-view="chase"]').click();
        api.viewer.mission.seek(14.5);
        await waitFrames();

        return {
            povVisible,
            droneMode,
            hangarControlsVisible,
            podType: stateToggled.podType,
            wireframe: stateToggled.wireframe,
            exploded: stateToggled.exploded
        };
    })()`);

    assert.equal(uiCheck.povVisible, true, 'POV cockpit HUD must be visible in POV mode');
    assert.equal(uiCheck.droneMode, 'drone', 'Drone camera mode must activate');
    assert.equal(uiCheck.hangarControlsVisible, true, 'Hangar controls must appear in Hangar mode');
    assert.equal(uiCheck.podType, 'rescue', 'Mission pod must switch to rescue');
    assert.equal(uiCheck.wireframe, true, 'Wireframe toggle must activate');
    assert.equal(uiCheck.exploded, true, 'Exploded view toggle must activate');

    console.log('PASS: Eagle One Mk-IX (Space: 1999) browser smoke test passed (Eagle.3ds loaded, all 4 views, 68s orbit timeline, pods & hangar verified, 0 errors).');
});
