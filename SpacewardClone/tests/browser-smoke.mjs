import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/SpacewardClone/index.html', async ({ cdp }) => {
    await cdp.waitForCondition(`window.__spacewardApp && window.__spacewardApp.game.stars.length === 36`, 8000);

    // 1. Verify initial Medium Spiral Galaxy (1 Human + 3 AIs), 0 external CDNs, Fog of War
    const init = await cdp.eval(`(() => {
        const app = window.__spacewardApp;
        const p1 = app.game.getHumanPlayer();
        return {
            year: document.getElementById('hudYear').textContent,
            players: app.game.players.length,
            stars: app.game.stars.length,
            exploredCount: Object.keys(p1.explored).length,
            selectedStar: app.ui.selectedStarId,
            externalLinks: document.querySelectorAll('link[href^="http"], script[src^="http"]').length
        };
    })()`);
    assert.equal(init.year, '2000');
    assert.equal(init.players, 4);
    assert.equal(init.stars, 36);
    assert.equal(init.exploredCount, 1, 'Fog of War should start with only homeworld explored');
    assert.ok(init.selectedStar);
    assert.equal(init.externalLinks, 0, 'Must have 0 external CDN links');

    // 2. Test Shipyard & Custom Ship Designer, Global 100% Budget, Star List, Diplomacy, History Graph, Save/Load & Mute
    const uiCheck = await cdp.eval(`(() => {
        const app = window.__spacewardApp;
        const p1 = app.game.getHumanPlayer();
        const designsBefore = app.game.shipDesigns.filter(d => d.ownerId === p1.id).length;

        // Open Ship Designer, design & build a custom Fighter prototype
        document.getElementById('dockShipyard').click();
        const syOpen = document.getElementById('shipyardModal').classList.contains('open');
        document.getElementById('desName').value = 'Starfire';
        document.getElementById('btnDesignAndBuild').click();
        const designsAfter = app.game.shipDesigns.filter(d => d.ownerId === p1.id).length;
        app.closeAllModals();

        // Open Star List, Diplomacy & Graphs modals
        document.getElementById('dockStars').click();
        const starsOpen = document.getElementById('starsModal').classList.contains('open');
        document.getElementById('dockDiplo').click();
        const diploOpen = document.getElementById('diploModal').classList.contains('open');
        document.getElementById('btnSendDiploMsg').click();
        document.getElementById('dockGraphs').click();
        const graphsOpen = document.getElementById('graphsModal').classList.contains('open');
        app.closeAllModals();

        // Test Mute, Save & Load
        document.getElementById('btnMute').click();
        const muted = app.sfx.muted === true;
        document.getElementById('btnMute').click();
        document.getElementById('btnSave').click();
        document.getElementById('btnLoad').click();

        // Test New Galaxy Modal with 5 AIs + Solar Novas
        document.getElementById('btnNewGalaxy').click();
        document.getElementById('cfgAiCount').value = '5';
        document.getElementById('cfgNova').checked = true;
        document.getElementById('btnLaunchGalaxy').click();

        return {
            syOpen,
            designCreated: designsAfter === designsBefore + 1,
            starsOpen,
            diploOpen,
            graphsOpen,
            muted,
            newPlayerCount: app.game.players.length,
            novaOn: app.game.novaEnabled === true
        };
    })()`);

    assert.equal(uiCheck.syOpen, true);
    assert.equal(uiCheck.designCreated, true, 'Custom Ship Designer should create & build prototype');
    assert.equal(uiCheck.starsOpen, true);
    assert.equal(uiCheck.diploOpen, true);
    assert.equal(uiCheck.graphsOpen, true);
    assert.equal(uiCheck.muted, true);
    assert.equal(uiCheck.newPlayerCount, 6, '1 Human + 5 AIs = 6 empires');
    assert.equal(uiCheck.novaOn, true);

    // 3. Test live Auto Play advancing 5+ turns cleanly (50 years!)
    await cdp.eval(`(() => {
        document.getElementById('autoSpeed').value = '70';
        window.__spacewardApp.setAutoPlay(true);
    })()`);
    await cdp.waitForCondition(`window.__spacewardApp.game.turn >= 5 || window.__spacewardApp.game.gameOver`, 15000);

    const afterAuto = await cdp.eval(`(() => {
        const app = window.__spacewardApp;
        app.stopAutoPlay();
        return {
            turn: app.game.turn,
            year: app.game.year,
            historyLen: app.game.history.length,
            totalExplored: Object.keys(app.game.getHumanPlayer().explored).length
        };
    })()`);

    assert.ok(afterAuto.turn >= 5);
    assert.ok(afterAuto.year >= 2050);
    assert.ok(afterAuto.historyLen >= 6);
    assert.ok(afterAuto.totalExplored >= 2, 'Auto Play scouts should explore additional stars');

    console.log(`PASS: Spaceward Ho! browser smoke test passed (6 empires, custom designer, diplo/stars/graphs, Auto Play to Year ${afterAuto.year}, 0 errors).`);
});
