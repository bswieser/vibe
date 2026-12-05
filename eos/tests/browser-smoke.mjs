import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/eos/index.html', async ({ cdp }) => {
    // 1. Verify title screen, 7 mission buttons, and rendered title canvas pixels
    const initial = await cdp.eval(`(() => {
        const tc = document.getElementById('title-canvas');
        const ctx = tc ? tc.getContext('2d') : null;
        let nonZero = 0;
        if (ctx) {
            const data = ctx.getImageData(0, 0, tc.width, tc.height).data;
            for (let i = 0; i < data.length; i += 40) {
                if (data[i] > 20 || data[i + 1] > 20 || data[i + 2] > 20) nonZero++;
            }
        }
        return {
            hasEOS: Boolean(window.EOS && window.EOS.App && window.EOS.Sim),
            screen: window.EOS?.App?.getUI?.()?.screen,
            missionButtons: document.querySelectorAll('[data-pick-mission]').length,
            canvasPixels: nonZero,
            titleText: document.getElementById('left-win-title')?.textContent
        };
    })()`);

    assert.equal(initial.hasEOS, true, 'window.EOS.App and Sim should be loaded');
    assert.equal(initial.screen, 'title', 'App should boot onto Title / Mission Setup screen');
    assert.equal(initial.missionButtons, 7, 'All 7 missions should be selectable on Title screen');
    assert.ok(initial.canvasPixels > 50, 'Title canvas should draw retro SS logo & curved Earth');

    // 2. Launch Research mission and verify live orbital station grid + top menus
    await cdp.eval(`window.EOS.App.startNewMission()`);
    await new Promise((r) => setTimeout(r, 200));

    const launched = await cdp.eval(`(() => {
        const st = window.EOS.App.getState();
        const ui = window.EOS.App.getUI();
        const sc = document.getElementById('station-canvas');
        return {
            screen: ui.screen,
            view: ui.view,
            quarter: st ? st.quarter : -1,
            directors: st ? st.directors.length : 0,
            hasStationCanvas: Boolean(sc && sc.width > 100 && sc.height > 100)
        };
    })()`);

    assert.equal(launched.screen, 'game', 'startNewMission should enter live game screen');
    assert.equal(launched.view, 'stations', 'Initial workspace view should be stations');
    assert.equal(launched.quarter, 0, 'Game should start in Spring 1996 (quarter 0)');
    assert.equal(launched.directors, 2, 'Default roster has Commander + ARIA-7');
    assert.equal(launched.hasStationCanvas, true, 'Station grid canvas should render');

    // 3. Dock a Command module, switch across Tools / Goodies / View menus, and advance 1 quarter
    const afterActions = await cdp.eval(`(() => {
        const app = window.EOS.App;
        const st = app.getState();
        const dir = st.directors[0];
        const station = dir.stations[0];
        const r1 = app.dispatch({ type: 'PLACE_MODULE', stationId: station.id, defId: 'command', x: 4, y: 5, rotation: 0 });
        document.getElementById('btn-menu-goodies')?.click();
        const goodiesView = app.getUI().view;
        document.getElementById('btn-menu-view')?.click();
        const viewMenuView = app.getUI().view;
        document.getElementById('btn-menu-tools')?.click();
        app.dispatch({ type: 'ADVANCE_QUARTER' });
        return {
            placedOk: r1.ok,
            modulesCount: station.modules.length,
            goodiesView,
            viewMenuView,
            quarterAfter: st.quarter,
            dateText: document.getElementById('top-info-bar')?.textContent
        };
    })()`);

    assert.equal(afterActions.placedOk, true, 'Command module should dock cleanly');
    assert.equal(afterActions.modulesCount, 1);
    assert.equal(afterActions.goodiesView, 'bank', 'Goodies menu should open EOS Bank');
    assert.equal(afterActions.viewMenuView, 'news', 'View menu should open Space News');
    assert.equal(afterActions.quarterAfter, 1, 'ADVANCE_QUARTER should advance to quarter 1');
    assert.match(afterActions.dateText || '', /SUMMER 1996/i, 'Header should update to Summer 1996');

    console.log('PASS: Space Stations (EOS) browser smoke test passed with 0 errors.');
});
