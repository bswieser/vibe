import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Theogny/index.html', async ({ cdp }) => {
    // Wait for all 60 masked GIF sprites & both pre-baked Color/B&W canvases to finish loading
    await cdp.waitForCondition(`window.__theognyApp && window.__theognyApp.state.spritesLoaded === true`, 8000);

    const loaded = await cdp.eval(`(() => {
        const app = window.__theognyApp;
        const c = app.state.baseMapCanvas.color;
        const b = app.state.baseMapCanvas.bw;
        // Sample center pixel of color map to ensure non-empty rendering
        const px = c.getContext('2d').getImageData(1000, 750, 1, 1).data;
        return {
            colorW: c.width,
            colorH: c.height,
            bwW: b.width,
            bwH: b.height,
            cityCount: app.CITIES.length,
            seedPieces: app.state.pieces.length,
            sampleAlpha: px[3],
            externalLinks: document.querySelectorAll('link[href^="http"], script[src^="http"]').length
        };
    })()`);

    assert.equal(loaded.colorW, 2034);
    assert.equal(loaded.colorH, 1570);
    assert.equal(loaded.bwW, 2034);
    assert.equal(loaded.bwH, 1570);
    assert.equal(loaded.cityCount, 23);
    assert.ok(loaded.seedPieces >= 5, 'Expected seeded authentic sprites on map');
    assert.equal(loaded.sampleAlpha, 255);
    assert.equal(loaded.externalLinks, 0, 'Must have 0 external CDN dependencies');

    // Exercise style toggle (Color <-> Mac B&W), Grid, Regions, Single-God summon, Gallery, City selection, and A* pathfinding
    const interacted = await cdp.eval(`(() => {
        const app = window.__theognyApp;
        const initialGod = app.state.activeGod?.id;
        document.getElementById('btnStyle').click();
        const isBw = app.state.style === 'bw';
        document.getElementById('btnStyle').click();
        document.getElementById('btnGrid').click();
        document.getElementById('btnRegions').click();

        const athens = app.CITIES.find(c => c.cityName === 'ATHENS');
        const sparta = app.CITIES.find(c => c.cityName === 'SPARTA');
        app.summonPresidingGod('athena', athens.hexId);
        const summonedGod = app.state.activeGod?.id;
        const godRegionIdx = app.state.activeGod?.regionIndex;

        document.getElementById('btnGallery').click();
        const galleryOpen = document.getElementById('galleryModal').classList.contains('open');
        const galleryIcons = document.querySelectorAll('#galleryBody .icon-tile').length;
        document.getElementById('btnCloseGallery').click();

        app.selectHexById(athens.hexId);
        app.runPathfinding(sparta.hexId, athens.hexId);

        return {
            initialGod,
            summonedGod,
            godRegionIdx,
            galleryOpen,
            galleryIcons,
            isBw,
            backToColor: app.state.style === 'color',
            gridOn: app.state.showGrid,
            regionsOn: app.state.showRegions,
            selectedCity: app.state.selectedHex?.cityName,
            pathReachable: app.state.pathResult?.reachable,
            pathSteps: app.state.pathResult?.steps,
            badgeText: document.getElementById('selectedHexBadge').textContent
        };
    })()`);

    assert.equal(interacted.initialGod, 'zeus');
    assert.equal(interacted.summonedGod, 'athena');
    assert.ok(interacted.godRegionIdx >= 0, 'Athena at Athens should illuminate Attica region');
    assert.equal(interacted.galleryOpen, true);
    assert.equal(interacted.galleryIcons, 49, 'Gallery should display all 49 icons (18 gods + 8 units + 8 relics + 5 buildings + 10 flags)');
    assert.equal(interacted.isBw, true);
    assert.equal(interacted.backToColor, true);
    assert.equal(interacted.gridOn, true);
    assert.equal(interacted.regionsOn, true);
    assert.equal(interacted.selectedCity, 'ATHENS');
    assert.equal(interacted.pathReachable, true);
    assert.ok(interacted.pathSteps > 10);
    assert.ok(interacted.badgeText.startsWith('#'));

    console.log(`PASS: Theogny browser smoke test passed (2034x1570 map, 49 icons, single-God aura, A* path ${interacted.pathSteps} steps, 0 errors).`);
});
