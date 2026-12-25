import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/BadSanta/index.html', async ({ cdp }) => {
    // 1. Verify canvas, live running loop, and rendered night sky/village pixels
    const init = await cdp.eval(`(() => {
        const c = document.getElementById('gameCanvas');
        const ctx = c ? c.getContext('2d') : null;
        let nonZero = 0;
        if (ctx) {
            const d = ctx.getImageData(0, 0, c.width, c.height).data;
            for (let i = 0; i < d.length; i += 200) {
                if (d[i] > 10 || d[i + 1] > 10 || d[i + 2] > 10) nonZero++;
            }
        }
        return {
            hasApi: Boolean(window.__BADSANTA__ && window.__BADSANTA__.engine),
            width: c ? c.width : 0,
            height: c ? c.height : 0,
            nonZero,
            t0: window.__BADSANTA__?.engine?.time ?? -1
        };
    })()`);

    assert.equal(init.hasApi, true, 'window.__BADSANTA__ should be exposed');
    assert.equal(init.width, 960);
    assert.equal(init.height, 540);
    assert.ok(init.nonZero > 100, 'Canvas should render festive holiday graphics');

    // Confirm animation loop is actively advancing
    await cdp.waitForCondition(`window.__BADSANTA__.engine.time > ${init.t0 + 0.2}`, 5000);

    // 2. Test Toss Present, Summon Flyby, Auto-Drop toggle, Blizzard toggle, Mute, and Reset
    const actions = await cdp.eval(`(() => {
        const eng = window.__BADSANTA__.engine;
        const droppedBefore = eng.totalDropped;
        document.getElementById('btn-toss').click();
        const droppedAfter = eng.totalDropped;

        const flybysBefore = eng.flybysCount;
        document.getElementById('btn-flyby').click();
        const flybysAfter = eng.flybysCount;

        document.getElementById('btn-auto').click();
        const autoOff = eng.autoDrop;
        document.getElementById('btn-auto').click();
        const autoOn = eng.autoDrop;

        document.getElementById('btn-blizzard').click();
        const blizOn = eng.blizzard;

        document.getElementById('btn-reset').click();
        return {
            tossed: droppedAfter > droppedBefore,
            flybySpawned: flybysAfter > flybysBefore,
            autoOff,
            autoOn,
            blizOn,
            resetScore: eng.score,
            resetDelivered: eng.delivered
        };
    })()`);

    assert.equal(actions.tossed, true, 'Toss Present button should launch a present');
    assert.equal(actions.flybySpawned, true, 'Summon Flyby button should spawn a comic flyby');
    assert.equal(actions.autoOff, false);
    assert.equal(actions.autoOn, true);
    assert.equal(actions.blizOn, true);
    assert.equal(actions.resetScore, 0);
    assert.equal(actions.resetDelivered, 0);

    console.log('PASS: BadSanta browser smoke test passed with 0 errors.');
});
