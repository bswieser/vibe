/**
 * @file CoptsnRobbers/tests/browser-smoke.mjs
 * @description Headless Chromium/Edge CDP browser smoke tests for BOTH
 * /CoptsnRobbers/index.html (Game) and /CoptsnRobbers/editor.html (Map Master Pro).
 */

import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

async function testGamePage() {
    await runBrowserSmoke('/CoptsnRobbers/index.html', async ({ cdp }) => {
        await cdp.waitForCondition('Boolean(window.__coptsGame && window.__coptsGame.getState())');

        const initInfo = await cdp.eval(`(() => {
            const s = window.__coptsGame.getState();
            const cvs = document.getElementById('gameCanvas');
            const ctx = cvs.getContext('2d');
            const img = ctx.getImageData(0, 0, cvs.width, cvs.height).data;
            let nonBlack = 0;
            for (let i = 0; i < img.length; i += 16) {
                if (img[i] > 0 || img[i+1] > 0 || img[i+2] > 0) nonBlack++;
            }
            return {
                levelId: s.levelId,
                roomId: s.currentRoomId,
                rooms: s.mapState.length,
                nonBlack,
                title: document.title
            };
        })()`);

        assert.equal(initInfo.levelId, 1);
        assert.equal(initInfo.roomId, 1);
        assert.equal(initInfo.rooms, 16);
        assert.ok(initInfo.nonBlack > 100, `Expected non-blank game canvas, got ${initInfo.nonBlack}`);

        // Pick up Key programmatically via game hook & verify HUD updates
        const picked = await cdp.eval(`(() => {
            const s = window.__coptsGame.getState();
            const key = s.items.find(i => i.type === 'Key');
            s.player.x = key.x;
            s.player.y = key.y;
            const res = window.__coptsGame.action();
            return { action: res.action, hudInv: document.getElementById('inventory').textContent };
        })()`);
        assert.equal(picked.action, 'pickup');
        assert.equal(picked.hudInv, 'Key');

        // Switch to Level 2 (Wings) and Level 3 (Adventure)
        const lvl2 = await cdp.eval(`(() => {
            window.__coptsGame.setLevel(2);
            const s = window.__coptsGame.getState();
            return { levelId: s.levelId, roomId: s.currentRoomId, vaultVisible: getComputedStyle(document.getElementById('vaultStarsContainer')).display };
        })()`);
        assert.equal(lvl2.levelId, 2);
        assert.equal(lvl2.roomId, 0);
        assert.equal(lvl2.vaultVisible, 'block');

        const lvl3 = await cdp.eval(`(() => {
            window.__coptsGame.setLevel(3);
            const s = window.__coptsGame.getState();
            return {
                levelId: s.levelId,
                roomId: s.currentRoomId,
                vaultVisible: getComputedStyle(document.getElementById('vaultStarsContainer')).display,
                advVisible: getComputedStyle(document.getElementById('adventureObjContainer')).display
            };
        })()`);
        assert.equal(lvl3.levelId, 3);
        assert.equal(lvl3.roomId, 34);
        assert.equal(lvl3.vaultVisible, 'none');
        assert.equal(lvl3.advVisible, 'block');

        // Verify Victory overlay + Next Level -> button on Level 1 win
        const lvl1WinOverlay = await cdp.eval(`(() => {
            window.__coptsGame.setLevel(1);
            const s = window.__coptsGame.getState();
            s.hasWon = true;
            s.message = 'YOU ESCAPED!';
            window.__coptsGame.syncUI();
            const overlayDisplay = getComputedStyle(document.getElementById('canvasOverlay')).display;
            const nextBtnDisplay = getComputedStyle(document.getElementById('nextLevelBtn')).display;
            document.getElementById('nextLevelBtn').click();
            return {
                overlayDisplay,
                nextBtnDisplay,
                afterClickLevel: window.__coptsGame.getState().levelId
            };
        })()`);
        assert.equal(lvl1WinOverlay.overlayDisplay, 'flex');
        assert.notEqual(lvl1WinOverlay.nextBtnDisplay, 'none');
        assert.equal(lvl1WinOverlay.afterClickLevel, 2, 'Next Level button should advance Level 1 -> Level 2');

        // Verify Game Over overlay + Play Again button
        const gameOverOverlay = await cdp.eval(`(() => {
            const s = window.__coptsGame.getState();
            s.isGameOver = true;
            s.message = 'A Mummy killed you!';
            window.__coptsGame.syncUI();
            const overlayDisplay = getComputedStyle(document.getElementById('canvasOverlay')).display;
            const nextBtnDisplay = getComputedStyle(document.getElementById('nextLevelBtn')).display;
            const restartText = document.getElementById('overlayRestartBtn').textContent;
            document.getElementById('overlayRestartBtn').click();
            return {
                overlayDisplay,
                nextBtnDisplay,
                restartText,
                restartedGameOver: window.__coptsGame.getState().isGameOver
            };
        })()`);
        assert.equal(gameOverOverlay.overlayDisplay, 'flex');
        assert.equal(gameOverOverlay.nextBtnDisplay, 'none');
        assert.equal(gameOverOverlay.restartText, 'Play Again');
        assert.equal(gameOverOverlay.restartedGameOver, false);

        // Click Pause & Restart buttons
        await cdp.eval(`(() => {
            document.getElementById('pauseBtn').click();
            document.getElementById('pauseBtn').click();
            document.getElementById('restartBtn').click();
        })()`);
    });
    console.log('PASS: /CoptsnRobbers/index.html browser smoke test');
}

async function testEditorPage() {
    await runBrowserSmoke('/CoptsnRobbers/editor.html', async ({ cdp }) => {
        await cdp.waitForCondition('Boolean(window.__mapEditor && window.__mapEditor.getState().templates.length > 0)');

        // Verify Fuse (AND) button exists in Extractor tab
        const hasFuseAnd = await cdp.eval(`Boolean(document.getElementById('fuseAndBtn'))`);
        assert.equal(hasFuseAnd, true, 'Fuse (AND) button should exist');

        // Switch to Templates tab and test Nudge buttons + Vault & Castle toggles + resize
        const tmplCheck = await cdp.eval(`(() => {
            window.__mapEditor.switchTab('tab-templates');
            document.getElementById('nudgeUpBtn').click();
            document.getElementById('nudgeRightBtn').click();
            document.getElementById('nudgeDownBtn').click();
            document.getElementById('nudgeLeftBtn').click();
            const vaultCb = document.getElementById('editTmplVault');
            vaultCb.checked = true;
            vaultCb.dispatchEvent(new Event('change'));
            const castleCb = document.getElementById('editTmplCastle');
            castleCb.checked = true;
            castleCb.dispatchEvent(new Event('change'));
            const cells = document.querySelectorAll('#visualGrid .grid-cell').length;
            const st = window.__mapEditor.getState();
            return {
                cells,
                vaultFlag: st.templates[0].metadata.vault,
                castleFlag: st.templates[0].metadata.castle,
                hasZeroBorder: st.templates[0].data[0][0] === 0 || st.templates[0].data[0][15] === 0
            };
        })()`);
        assert.equal(tmplCheck.cells, 160);
        assert.equal(tmplCheck.vaultFlag, true);
        assert.equal(tmplCheck.castleFlag, true);
        assert.equal(tmplCheck.hasZeroBorder, true);

        // Switch to Topology tab, add a room, toggle table/canvas, zoom
        const topoCheck = await cdp.eval(`(() => {
            window.__mapEditor.switchTab('tab-state');
            document.getElementById('addNodeBtn').click();
            document.getElementById('btnTopoTable').click();
            const rows = document.querySelectorAll('#topoTableBody tr').length;
            document.getElementById('btnTopoVisual').click();
            document.getElementById('zoomInBtn').click();
            document.getElementById('zoomResetBtn').click();
            return { rows, nodes: window.__mapEditor.getState().stateGraph.length };
        })()`);
        assert.equal(topoCheck.rows, 2);
        assert.equal(topoCheck.nodes, 2);

        // Switch to Preview tab and verify mapCanvas renders
        const previewCheck = await cdp.eval(`(() => {
            window.__mapEditor.switchTab('tab-map');
            const cvs = document.getElementById('mapCanvas');
            return { w: cvs.width, h: cvs.height };
        })()`);
        assert.ok(previewCheck.w > 0 && previewCheck.h > 0, 'Preview canvas should have positive dimensions');

        // Open Dump JS modal and verify valid exported config with vault & castle metadata
        const exportCheck = await cdp.eval(`(() => {
            document.getElementById('dumpJsBtn').click();
            const txt = document.getElementById('exportText').value;
            const visible = getComputedStyle(document.getElementById('exportOverlay')).display;
            document.getElementById('closeExportBtn').click();
            return {
                visible,
                hasTemplates: txt.includes('const LEVEL_TEMPLATES'),
                hasState: txt.includes('const MAP_STATE'),
                hasVault: txt.includes('"vault": true'),
                hasCastle: txt.includes('"castle": true')
            };
        })()`);
        assert.equal(exportCheck.visible, 'flex');
        assert.equal(exportCheck.hasTemplates, true);
        assert.equal(exportCheck.hasState, true);
        assert.equal(exportCheck.hasVault, true);
        assert.equal(exportCheck.hasCastle, true);

        // Verify Playtest Map saves valid map payload to localStorage['copts_playtest_map']
        // and navigate in-place to index.html?playtest=1 to verify round-trip playtest loading!
        const playtestPayload = await cdp.eval(`(() => {
            window.__mapEditor.playtestMap(false);
            return JSON.parse(localStorage.getItem('copts_playtest_map') || 'null');
        })()`);
        assert.ok(playtestPayload && playtestPayload.templates.length > 0 && playtestPayload.mapState.length === 2);

        await cdp.eval(`window.location.href = 'index.html?playtest=1'`);
        await cdp.waitForCondition('Boolean(window.__coptsGame && window.__coptsGame.getState() && window.__coptsGame.getState().isCustom)', 5000);
        const playtestLoaded = await cdp.eval(`(() => {
            const s = window.__coptsGame.getState();
            return {
                isCustom: s.isCustom,
                rooms: s.mapState.length,
                selectVal: document.getElementById('levelSelect').value
            };
        })()`);
        assert.equal(playtestLoaded.isCustom, true);
        assert.equal(playtestLoaded.rooms, 2);
        assert.equal(playtestLoaded.selectVal, 'playtest');
    });
    console.log('PASS: /CoptsnRobbers/editor.html + Playtest bridge browser smoke test');
}

await testGamePage();
await testEditorPage();
console.log('ALL BROWSER SMOKE TESTS PASSED!');
