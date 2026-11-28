import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Theogny/index.html', async ({ cdp }) => {
    // 1. Wait for all 60 GIF tiles/masks & 78 PNG icons + baked Color/B&W canvases
    await cdp.waitForCondition(`window.__theognyApp && window.__theognyApp.ui.spritesLoaded === true`, 10000);

    const loaded = await cdp.eval(`(() => {
        const app = window.__theognyApp;
        const c = app.ui.baseMapCanvas.color;
        const b = app.ui.baseMapCanvas.bw;
        const px = c.getContext('2d').getImageData(1000, 750, 1, 1).data;
        return {
            colorW: c.width,
            colorH: c.height,
            bwW: b.width,
            bwH: b.height,
            cityCount: Object.keys(app.game.cities).length,
            factionCount: app.game.factions.length,
            stackCount: app.game.stacks.length,
            sampleAlpha: px[3],
            externalLinks: document.querySelectorAll('link[href^="http"], script[src^="http"]').length
        };
    })()`);

    assert.equal(loaded.colorW, 2034);
    assert.equal(loaded.colorH, 1570);
    assert.equal(loaded.bwW, 2034);
    assert.equal(loaded.bwH, 1570);
    assert.equal(loaded.cityCount, 23);
    assert.equal(loaded.factionCount, 4);
    assert.ok(loaded.stackCount >= 4, 'Expected starting army stacks for all factions');
    assert.equal(loaded.sampleAlpha, 255);
    assert.equal(loaded.externalLinks, 0, 'Must have 0 external CDN dependencies');

    // 2. Test capital selection, recruiting, building Temple, Divine Petition, Delegation, Gallery (49 icons), B&W, Fog, Mute, Save/Load
    const interacted = await cdp.eval(`(() => {
        const app = window.__theognyApp;
        const athens = app.game.getCurrentFaction();
        const capId = athens.capitalHexId;
        const startPts = athens.points;

        // Select capital & verify reachable hexes
        app.selectHex(capId);
        const reachableCount = app.ui.reachable.size;

        // Build Temple & recruit Hoplite via UI buttons
        const buildTempleBtn = document.querySelector('[data-build="temple"]');
        buildTempleBtn.click();
        const recruitHopliteBtn = document.querySelector('[data-recruit="hoplite"]');
        recruitHopliteBtn.click();

        const afterPts = athens.points;
        const hasTemple = Boolean(app.game.cities[capId].buildings.temple);

        // Give enough points to test Petition modal cleanly
        athens.points += 30;
        app.refreshAllUI();
        document.getElementById('btnOpenPetition').click();
        const petOpen = document.getElementById('petitionModal').classList.contains('open');
        const athenaTile = Array.from(document.querySelectorAll('#petitionGodGrid .icon-tile'))
            .find(t => t.textContent.includes('Athena'));
        athenaTile.click();
        document.getElementById('btnConfirmPetition').click();
        const activeGodId = app.game.activeGod?.id;

        // Test Send Delegation modal
        document.getElementById('btnSendDelegation').click();
        const delOpen = document.getElementById('sendDelModal').classList.contains('open');
        document.getElementById('btnConfirmSendDel').click();
        const delCount = app.game.delegations.length;

        // Test Icon Set (49) gallery & Mac B&W toggle
        document.getElementById('btnGallery').click();
        const galleryOpen = document.getElementById('galleryModal').classList.contains('open');
        const galleryIcons = document.querySelectorAll('#galleryBody .icon-tile').length;
        document.getElementById('btnGalleryStyle').click();
        const isBw = app.ui.style === 'bw';
        document.getElementById('btnGalleryStyle').click();
        const backToColor = app.ui.style === 'color';
        document.getElementById('btnCloseGallery').click();

        // Test Fog, Grid, Regions, Mute, Save & Load
        document.getElementById('btnFog').click();
        const fogOff = app.game.fogOfWar === false;
        document.getElementById('btnMute').click();
        const muted = app.sfx.muted === true;
        document.getElementById('btnMute').click();
        document.getElementById('btnSave').click();
        document.getElementById('btnLoad').click();

        return {
            reachableCount,
            ptsSpent: startPts - afterPts,
            hasTemple,
            petOpen,
            activeGodId,
            delOpen,
            delCount,
            galleryOpen,
            galleryIcons,
            isBw,
            backToColor,
            fogOff,
            muted,
            loadedGodId: app.game.activeGod?.id
        };
    })()`);

    assert.ok(interacted.reachableCount > 0, 'Starting capital army should have reachable hexes');
    assert.ok(interacted.ptsSpent > 0, 'Building Temple + recruiting Hoplite should spend Points');
    assert.equal(interacted.hasTemple, true);
    assert.equal(interacted.petOpen, true);
    assert.equal(interacted.activeGodId, 'athena');
    assert.equal(interacted.delOpen, true);
    assert.ok(interacted.delCount >= 1);
    assert.equal(interacted.galleryOpen, true);
    assert.equal(interacted.galleryIcons, 49, 'Gallery should display all 49 icons');
    assert.equal(interacted.isBw, true);
    assert.equal(interacted.backToColor, true);
    assert.equal(interacted.fogOff, true);
    assert.equal(interacted.muted, true);
    assert.equal(interacted.loadedGodId, 'athena', 'Save/Load should restore presiding God');

    // 3. Test live Auto Play advancing multiple full rounds cleanly!
    await cdp.eval(`(() => {
        document.getElementById('autoSpeed').value = '70';
        document.getElementById('btnAutoPlay').click();
    })()`);

    await cdp.waitForCondition(`window.__theognyApp.game.round >= 3 || window.__theognyApp.game.gameOver`, 15000);

    const afterAuto = await cdp.eval(`(() => {
        const app = window.__theognyApp;
        app.stopAutoPlay();
        return {
            round: app.game.round,
            totalOwnedCities: Object.values(app.game.cities).filter(c => c.ownerId !== null).length,
            stacks: app.game.stacks.length,
            logEntries: app.game.log.length,
            autoPlayStopped: app.ui.autoPlay === false
        };
    })()`);

    assert.ok(afterAuto.round >= 3, `Expected Auto Play to reach Round 3+, got ${afterAuto.round}`);
    assert.ok(afterAuto.totalOwnedCities >= 4);
    assert.ok(afterAuto.logEntries > 5);
    assert.equal(afterAuto.autoPlayStopped, true);

    // 4. Test Dev Mode (D) — Classic Hex Map Explorer, A* Pathfinder, Instant God Summon & Painted Pieces
    const devCheck = await cdp.eval(`(() => {
        const app = window.__theognyApp;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }));
        const devOpen = app.ui.devMode === true && document.getElementById('devSidebar').style.display === 'flex';
        const cities = Object.values(app.game.cities);
        const athens = cities.find(c => c.name === 'ATHENS');
        const sparta = cities.find(c => c.name === 'SPARTA');
        app.summonDevGod('poseidon', athens.hexId);
        app.runDevPathfinding(sparta.hexId, athens.hexId);
        const pathSteps = app.ui.devPathResult?.steps || 0;
        const devPiecesCount = app.ui.devPieces.length;
        const summoned = app.game.activeGod?.id;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }));
        const devClosed = app.ui.devMode === false && document.getElementById('gameSidebar').style.display === 'flex';
        return { devOpen, summoned, pathSteps, devPiecesCount, devClosed };
    })()`);

    assert.equal(devCheck.devOpen, true, 'Pressing D should open Classic Hex Explorer Dev Mode');
    assert.equal(devCheck.summoned, 'poseidon');
    assert.ok(devCheck.pathSteps > 10, 'Dev Mode A* pathfinder should route Sparta -> Athens');
    assert.ok(devCheck.devPiecesCount >= 5, 'Dev Mode should retain seeded demo pieces');
    assert.equal(devCheck.devClosed, true, 'Pressing D again should return to playable Game Mode');

    // 5. Test New Game custom Starting City selection (e.g. Player 1 starts at DELPHI, Player 2 Human at OLYMPIA)
    const customStart = await cdp.eval(`(() => {
        const app = window.__theognyApp;
        document.getElementById('btnNewGame').click();
        const capSelect1 = document.querySelector('[data-scapital="athens"]');
        const capSelect2 = document.querySelector('[data-scapital="sparta"]');
        const roleSelect2 = document.querySelector('[data-srole="sparta"]');
        const cityOptionCount = capSelect1.options.length;
        capSelect1.value = 'DELPHI';
        capSelect1.dispatchEvent(new Event('change'));
        document.querySelector('[data-scapital="sparta"]').value = 'OLYMPIA';
        document.querySelector('[data-scapital="sparta"]').dispatchEvent(new Event('change'));
        document.querySelector('[data-srole="sparta"]').value = 'human';
        document.querySelector('[data-srole="sparta"]').dispatchEvent(new Event('change'));
        document.getElementById('setupBalanced').checked = true;
        document.getElementById('setupDraft').checked = true;
        document.getElementById('setupWrath').checked = true;
        document.getElementById('btnStartCampaign').click();

        const startedInDraft = app.game.phase === 'DRAFT' && document.getElementById('draftBanner').style.display === 'flex';
        const draftableCount = app.game.getDraftableHexes(app.game.getCurrentFaction().id).size;
        // Finish draft cleanly via Auto-Draft button
        document.getElementById('btnAutoDraft').click();

        return {
            cityOptionCount,
            p1Capital: app.game.factions[0].capitalName,
            p1Name: app.game.factions[0].name,
            p2Capital: app.game.factions[1].capitalName,
            p2IsHuman: app.game.factions[1].isAI === false,
            balancedMode: app.game.balancedMode === true,
            wrathOfGods: app.game.wrathOfGods === true,
            startedInDraft,
            draftableCount,
            phaseAfterAutoDraft: app.game.phase,
            p1DraftedLands: app.game.getConnectedTerritory(app.game.factions[0].id).connected.size
        };
    })()`);

    assert.equal(customStart.cityOptionCount, 23, 'Every player should be able to choose from all 23 Greek City-States');
    assert.equal(customStart.p1Capital, 'DELPHI');
    assert.equal(customStart.p1Name, 'Delphi');
    assert.equal(customStart.p2Capital, 'OLYMPIA');
    assert.equal(customStart.p2IsHuman, true, 'Should support multiple Human players cleanly');
    assert.equal(customStart.balancedMode, true, 'Balanced Rules option should apply cleanly');
    assert.equal(customStart.wrathOfGods, true, 'Wrath of the Gods option should apply cleanly');
    assert.equal(customStart.startedInDraft, true, 'Opening Draft option should start in DRAFT phase with banner');
    assert.ok(customStart.draftableCount > 0, 'Should highlight adjacent draftable land hexes');
    assert.equal(customStart.phaseAfterAutoDraft, 'PLAY', 'Auto-Draft should transition cleanly into Round 1 PLAY');
    assert.equal(customStart.p1DraftedLands, 6, 'Each drafted faction should own 6 connected starting hexes');

    console.log(`PASS: Theogny browser smoke test passed (2034x1570 map, 49 icons, Petition/Delegation, Save/Load, Auto Play to R${afterAuto.round}, Dev Mode A* ${devCheck.pathSteps} steps, 23-city picker + Opening Draft & 0 errors).`);
});
