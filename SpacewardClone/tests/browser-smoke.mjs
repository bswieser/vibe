import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

const SCREENSHOT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

await runBrowserSmoke('/SpacewardClone/index.html', async ({ cdp }) => {
    await cdp.waitForCondition(`window.__spacewardApp && window.__spacewardApp.game.stars.length === 36`, 8000);

    // 1. Verify initial Medium Spiral Galaxy (1 Human + 3 AIs, v5.0 default, Vector ships), 0 external CDNs, Fog of War
    const init = await cdp.eval(`(() => {
        const app = window.__spacewardApp;
        const p1 = app.game.getHumanPlayer();
        return {
            rules: app.game.rulesVersion,
            rulesBadge: document.getElementById('hudRules').textContent,
            shipStyle: app.ui.shipIconStyle,
            year: document.getElementById('hudYear').textContent,
            players: app.game.players.length,
            stars: app.game.stars.length,
            exploredCount: Object.keys(p1.explored).length,
            selectedStar: app.ui.selectedStarId,
            externalLinks: document.querySelectorAll('link[href^="http"], script[src^="http"]').length
        };
    })()`);
    assert.equal(init.rules, '5.0');
    assert.equal(init.rulesBadge, 'v5.0');
    assert.equal(init.shipStyle, 'vector');
    assert.equal(init.year, '2000');
    assert.equal(init.players, 4);
    assert.equal(init.stars, 36);
    assert.equal(init.exploredCount, 1, 'Fog of War should start with only homeworld explored');
    assert.ok(init.selectedStar);
    assert.equal(init.externalLinks, 0, 'Must have 0 external CDN links');

    // 2. Test Vector/Classic ship toggle, v5.0 Shipyard (Tanker & Dreadnought), Combined Group + Multi-Hop route, v3.0 Rule Set switch, Modals & Save/Load
    const uiCheck = await cdp.eval(`(() => {
        const app = window.__spacewardApp;
        const p1 = app.game.getHumanPlayer();
        const designsBefore = app.game.shipDesigns.filter(d => d.ownerId === p1.id).length;

        // Toggle Ship Style Vector -> Classic -> Vector
        document.getElementById('btnShipStyle').click();
        const toggledClassic = app.ui.shipIconStyle === 'classic' && document.getElementById('btnShipStyle').textContent === 'Ships: Classic';
        document.getElementById('btnShipStyle').click();
        const toggledBackVector = app.ui.shipIconStyle === 'vector';

        // Test Group All button in v5.0 & queue a multi-hop / move order so in-transit vector ship renders
        document.getElementById('btnGroupAll').click();
        const groupedCount = app.ui.groupFleetIds.size;
        const home = app.game.getStar(p1.homeStarId);
        const nearStars = app.game.stars
            .filter(s => s.id !== home.id)
            .sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y));
        const scoutFlt = app.game.getStationedFleets(home.id, p1.id).find(f => app.game.getDesign(f.designId)?.hullClass === 'Scout');
        const routeRes = app.game.orderFleetRoute(p1.id, scoutFlt.id, [nearStars[0].id]);
        app.refreshAllUI();

        // Open Ship Designer in v5.0, verify Tanker & Dreadnought hulls available, design & build a Fighter
        document.getElementById('dockShipyard').click();
        const syOpen = document.getElementById('shipyardModal').classList.contains('open');
        const v5Hulls = Array.from(document.getElementById('desHull').options).map(o => o.value);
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

        // Test New Galaxy Modal with v3.0 Classic Rule Set -> verify only 4 hulls, then launch v5.0 + 5 AIs + Solar Novas
        document.getElementById('btnNewGalaxy').click();
        document.getElementById('cfgRules').value = '3.0';
        document.getElementById('btnLaunchGalaxy').click();
        const v3Badge = document.getElementById('hudRules').textContent;
        document.getElementById('dockShipyard').click();
        const v3Hulls = Array.from(document.getElementById('desHull').options).map(o => o.value);
        app.closeAllModals();

        document.getElementById('btnNewGalaxy').click();
        document.getElementById('cfgRules').value = '5.0';
        document.getElementById('cfgAiCount').value = '5';
        document.getElementById('cfgNova').checked = true;
        document.getElementById('btnLaunchGalaxy').click();

        return {
            toggledClassic,
            toggledBackVector,
            groupedCount,
            routeOk: routeRes.ok,
            syOpen,
            v5HasTankerAndDread: v5Hulls.includes('Tanker') && v5Hulls.includes('Dreadnought'),
            v3Badge,
            v3Only4Hulls: v3Hulls.length === 4 && !v3Hulls.includes('Tanker'),
            designCreated: designsAfter === designsBefore + 1,
            starsOpen,
            diploOpen,
            graphsOpen,
            muted,
            newPlayerCount: app.game.players.length,
            novaOn: app.game.novaEnabled === true
        };
    })()`);

    assert.equal(uiCheck.toggledClassic, true);
    assert.equal(uiCheck.toggledBackVector, true);
    assert.ok(uiCheck.groupedCount >= 2, 'Group All should select multiple mobile fleets in v5.0');
    assert.equal(uiCheck.routeOk, true);
    assert.equal(uiCheck.syOpen, true);
    assert.equal(uiCheck.v5HasTankerAndDread, true, 'v5.0 Shipyard must include Tanker & Dreadnought');
    assert.equal(uiCheck.v3Badge, 'v3.0');
    assert.equal(uiCheck.v3Only4Hulls, true, 'v3.0 Classic Shipyard must show only 4 classic hulls');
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

    // 4. Save visual verification screenshots into gitignored SpacewardClone/tests/screenshots/
    await cdp.eval(`(() => {
        const app = window.__spacewardApp;
        app.game.reset({ seed: 1337, galaxySize: 'Medium', mapStyle: 'Spiral', aiCount: 3, rulesVersion: '5.0' });
        const g = app.game;
        const p1 = g.getHumanPlayer();
        const home = g.getStar(p1.homeStarId);
        const ftr = g.shipDesigns.find(d => d.ownerId === p1.id && d.hullClass === 'Fighter');
        const tnk = g.shipDesigns.find(d => d.ownerId === p1.id && d.hullClass === 'Tanker');
        if (ftr) g._spawnFleet(p1, ftr, 3, home);
        if (tnk) g._spawnFleet(p1, tnk, 1, home);

        const nearby = g.stars
            .filter(s => s.id !== home.id)
            .sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y));
        const hop1 = nearby[0], hop2 = nearby[1];
        hop1.ownerId = p1.id; hop1.population = 120;
        g._recordExploration(p1, hop1); g._recordExploration(p1, hop2);
        const scout = g.getStationedFleets(home.id, p1.id).find(f => g.getDesign(f.designId)?.hullClass === 'Scout');
        app.ui.selectedStarId = home.id;
        app.ui.selectedFleetId = scout.id;
        app.ui.dragFleetId = scout.id;
        app.ui.dragGroupIds = [scout.id];
        app.ui.dragWaypoints = [hop1.id];
        app.ui.dragCurWorldX = hop2.x;
        app.ui.dragCurWorldY = hop2.y;
        app.centerOnWorld((home.x + hop2.x) / 2, (home.y + hop2.y) / 2, 1.05);
        app.refreshAllUI();
    })()`);
    const shot1 = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, 'v5-multihop-vectors.png'), Buffer.from(shot1.data, 'base64'));

    await cdp.eval(`(() => {
        const app = window.__spacewardApp;
        const g = app.game;
        const p1 = g.getHumanPlayer();
        const home = g.getStar(p1.homeStarId);
        app.ui.dragFleetId = null; app.ui.dragWaypoints = [];
        const farTargets = g.stars
            .filter(s => s.id !== home.id)
            .map(s => ({ s, d: Math.hypot(s.x - home.x, s.y - home.y) / 68 }))
            .filter(x => x.d >= 2.2 && x.d <= 3.9)
            .sort((a, b) => b.d - a.d);
        const scouts = g.getStationedFleets(home.id, p1.id).filter(f => g.getDesign(f.designId)?.hullClass === 'Scout');
        if (scouts[0] && farTargets[0]) g.orderFleetRoute(p1.id, scouts[0].id, [farTargets[0].s.id]);
        g.endTurn();
        app.centerOnWorld(home.x, home.y, 0.95);
        app.refreshAllUI();
    })()`);
    const shot2 = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, 'v5-transit-vectors.png'), Buffer.from(shot2.data, 'base64'));

    console.log(`PASS: Spaceward Ho! browser smoke test passed (6 empires, custom designer, diplo/stars/graphs, Auto Play to Year ${afterAuto.year}, screenshots saved, 0 errors).`);
});
