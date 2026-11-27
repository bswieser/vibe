/**
 * @file WizardsQuest/tests/browser-smoke.mjs
 * @description Headless Chromium CDP smoke test for WizardsQuest/index.html.
 */

import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/WizardsQuest/index.html', async ({ cdp }) => {
    // 1. Verify initial page load, SVG polygons, and setup modal visible
    const init = await cdp.eval(`(() => ({
        hasEngine: Boolean(window.__WQ_ENGINE__),
        modalVisible: !document.getElementById('modal-overlay').classList.contains('hidden'),
        territoryPolys: document.querySelectorAll('polygon.territory').length,
        castlePolys: document.querySelectorAll('polygon.territory.castle').length
    }))()`);

    assert.equal(init.hasEngine, true, 'Expected window.__WQ_ENGINE__');
    assert.equal(init.modalVisible, true, 'Expected setup modal visible on load');
    assert.equal(init.territoryPolys, 44, 'Expected 36 territories + 8 castles = 44 polygons');
    assert.equal(init.castlePolys, 8, 'Expected 8 castle polygons');

    // 2. Start game via Quick Start (Human Blue vs AI Red) -> jumps directly to Turn 1 Player Turn
    const started = await cdp.eval(`(() => {
        window.__WQ_UI__.autoStepDelayMs = 40;
        document.getElementById('btn-quick-start').click();
        const snap = window.__WQ_ENGINE__.getSnapshot();
        return {
            modalHidden: document.getElementById('modal-overlay').classList.contains('hidden'),
            phase: snap.phase,
            players: snap.players.length,
            men: snap.players[0]?.menAvailable,
            hasHeroBtn: Boolean(document.getElementById('btn-buy-hero')),
            hasSorcBtn: Boolean(document.getElementById('btn-buy-sorcerer'))
        };
    })()`);

    assert.equal(started.modalHidden, true, 'Setup modal should hide on Quick Start');
    assert.equal(started.phase, 8, 'Should enter PLAYER_TURN (8) after Quick Start');
    assert.equal(started.players, 2, 'Expected 2 active players');
    assert.ok(started.men > 0, 'Expected starting reinforcements on Turn 1');
    assert.equal(started.hasHeroBtn, true, 'Expected Hero recruitment button');
    assert.equal(started.hasSorcBtn, true, 'Expected Sorcerer recruitment button');

    // 3. Test territory inspection, Hero recruitment, placing all men, and Ending Turn (AI takes Turn 1 -> Turn 2!)
    const afterTurn = await cdp.eval(`(() => {
        const eng = window.__WQ_ENGINE__;
        const p0 = eng.players[0];
        const owned = eng.getPlayerTerritories(0);
        const firstId = owned[0].id;

        // Hover/inspect territory and verify name shows up
        document.getElementById('poly-' + firstId).dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        const infoHtml = document.getElementById('selection-info').textContent;

        // Recruit a Hero on first owned territory
        if (p0.menAvailable >= 2) {
            document.getElementById('btn-buy-hero').click();
            document.getElementById('poly-' + firstId).dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }
        const heroPlaced = eng.territoryState[firstId].hero;

        // Place remaining reinforcements
        while (p0.menAvailable > 0) {
            document.getElementById('poly-' + firstId).dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }

        // End human turn -> AI Red plays -> Orc/Dragon/Wizard -> Turn 2 Human Blue
        const endBtn = document.getElementById('btn-end-turn');
        const hasEndBtn = Boolean(endBtn);
        if (endBtn) endBtn.click();

        return { infoHtml, heroPlaced, hasEndBtn };
    })()`);

    assert.ok(afterTurn.infoHtml.includes('('), 'Territory info panel should display named territory');
    assert.equal(afterTurn.heroPlaced, true, 'Hero should be placed on owned territory');
    assert.equal(afterTurn.hasEndBtn, true, 'End Turn button should appear once reinforcements are spent');

    // Wait for AI Red + Turn 2 world phases to return to Human Blue on Turn 2
    await cdp.waitForCondition(
        `window.__WQ_ENGINE__.turnCount >= 2 && (window.__WQ_ENGINE__.phase === 8 && window.__WQ_ENGINE__.currentPlayerIdx === 0 || window.__WQ_ENGINE__.phase === 9)`,
        6000
    );

    // 4. Verify Batch Transfer selector, Save/Load round-trip, and Mute toggle (M)
    const uxCheck = await cdp.eval(`(() => {
        const eng = window.__WQ_ENGINE__;
        const ui = window.__WQ_UI__;
        if (eng.phase === 8 && eng.currentPlayerIdx === 0) {
            eng.players[0].menAvailable = 0;
            eng.setOwner('1,1', 0, 6);
            eng.setOwner('1,2', 0, 1);
            ui.renderAll();
        }
        const hasTransferMax = Boolean(document.getElementById('btn-transfer-max'));
        if (hasTransferMax) {
            document.getElementById('btn-transfer-max').click();
            document.getElementById('poly-1,1').dispatchEvent(new MouseEvent('click', { bubbles: true }));
            document.getElementById('poly-1,2').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }
        const afterBatch = { src: eng.territoryState['1,1'].count, dst: eng.territoryState['1,2'].count };

        // Test Save & Load
        document.getElementById('btn-save-game').click();
        const savedRaw = localStorage.getItem('wizardsquest_save_v1');
        eng.turnCount = 99;
        document.getElementById('btn-load-game').click();
        const restoredTurn = eng.turnCount;

        // Test Mute toggle via 'M' key
        const muteBefore = window.__WQ_SFX__.muted;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }));
        const muteAfter = window.__WQ_SFX__.muted;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }));

        return { hasTransferMax, afterBatch, hasSaved: Boolean(savedRaw), restoredTurn, muteBefore, muteAfter };
    })()`);

    assert.equal(uxCheck.hasTransferMax, true, 'Expected batch transfer Max button');
    assert.equal(uxCheck.afterBatch.src, 1, 'Batch Max transfer should leave 1 unit behind');
    assert.equal(uxCheck.afterBatch.dst, 6, 'Batch Max transfer should move 5 units to destination');
    assert.equal(uxCheck.hasSaved, true, 'Save button should persist wizardsquest_save_v1');
    assert.ok(uxCheck.restoredTurn < 99, 'Load button should restore saved turnCount');
    assert.equal(uxCheck.muteBefore, false, 'SFX should start unmuted');
    assert.equal(uxCheck.muteAfter, true, 'Pressing M should toggle SFX mute');

    // 5. Verify Hotseat privacy handoff triggers during SETUP_TREASURE for 2 Human players
    const privacyCheck = await cdp.eval(`(() => {
        const ui = window.__WQ_UI__;
        const eng = window.__WQ_ENGINE__;
        eng.startGame([
            { name: 'Alice', type: 'human', color: '#3498db' },
            { name: 'Bob', type: 'human', color: '#e74c3c' }
        ]);
        // Fast-forward up to SETUP_TREASURE
        while (eng.phase < 3) eng.performAutoSetupStep();
        ui.renderAll();
        const visibleBeforeReady = !document.getElementById('privacy-overlay').classList.contains('hidden');
        const msg = document.getElementById('privacy-message').textContent;
        document.getElementById('btn-privacy-ready').click();
        const hiddenAfterReady = document.getElementById('privacy-overlay').classList.contains('hidden');
        return { visibleBeforeReady, msg, hiddenAfterReady };
    })()`);

    assert.equal(privacyCheck.visibleBeforeReady, true, 'Hotseat privacy modal should appear during SETUP_TREASURE');
    assert.ok(privacyCheck.msg.includes('Pass to Alice'), 'Privacy modal should name the active human player');
    assert.equal(privacyCheck.hiddenAfterReady, true, 'Clicking Ready should dismiss privacy modal');

    // 6. Verify Victory modal renders cleanly on 3rd treasure recovery
    const winCheck = await cdp.eval(`(() => {
        const eng = window.__WQ_ENGINE__;
        eng.autoFinishSetup();
        eng.runAllAutoPhases();
        eng.players[0].treasuresFound = 3;
        eng.checkWinCondition();
        window.__WQ_UI__.renderAll();
        return {
            phase: eng.phase,
            gameOverVisible: !document.getElementById('gameover-overlay').classList.contains('hidden'),
            title: document.getElementById('gameover-title').textContent
        };
    })()`);

    assert.equal(winCheck.phase, 9, 'Expected GAME_OVER phase (9)');
    assert.equal(winCheck.gameOverVisible, true, 'Game Over modal should display on victory');
    assert.ok(winCheck.title.includes('Wins'), 'Victory title should announce winner');

    console.log('PASS: WizardsQuest browser smoke test passed with 0 errors.');
});
