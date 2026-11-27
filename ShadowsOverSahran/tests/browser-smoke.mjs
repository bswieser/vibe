/**
 * @file ShadowsOverSahran/tests/browser-smoke.mjs
 * @description Headless Chromium CDP smoke test for ShadowsOverSahran/index.html.
 */

import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/ShadowsOverSahran/index.html?seed=1337', async ({ cdp }) => {
    // 1. Verify initial page load, engine wiring, canvas, and zero external CDN tags
    const init = await cdp.eval(`(() => {
        const eng = window.__SAHRAN_ENGINE__;
        const canvas = document.getElementById('game-canvas');
        const extScripts = [...document.querySelectorAll('script[src]')].map(s => s.src);
        return {
            hasEngine: Boolean(eng),
            hasUI: Boolean(window.__SAHRAN_UI__),
            canvasW: canvas.width,
            canvasH: canvas.height,
            extScripts,
            turnText: document.getElementById('turn-indicator').textContent.trim(),
            unitInfo: document.getElementById('unit-info').textContent.trim(),
            selectedUnitId: eng.selectedUnitId,
            unitCount: eng.units.length
        };
    })()`);

    assert.equal(init.hasEngine, true, 'Expected window.__SAHRAN_ENGINE__');
    assert.equal(init.hasUI, true, 'Expected window.__SAHRAN_UI__');
    assert.ok(init.canvasW > 0 && init.canvasH > 0, 'Canvas should be sized');
    assert.equal(init.extScripts.length, 0, 'Should have zero external script CDN tags');
    assert.ok(init.turnText.includes('PLAYER TURN'), `Unexpected turn indicator: ${init.turnText}`);
    assert.equal(init.selectedUnitId, 1, 'Kaelen should be auto-selected on load');
    assert.equal(init.unitCount, 5, 'Expected 5 initial units');

    // 2. Move Kaelen by dispatching a real canvas click on a reachable tile, then activate Bulwark
    const combatActions = await cdp.eval(`(() => {
        const eng = window.__SAHRAN_ENGINE__;
        const ui = window.__SAHRAN_UI__;
        const canvas = document.getElementById('game-canvas');
        const rect = canvas.getBoundingClientRect();

        const reachable = eng.getReachableTiles(1);
        const dest = reachable[0];
        const pt = ui.isoToScreen(dest.x, dest.y);
        // Click center of the isometric diamond (pos.x, pos.y + TILE_H/2)
        canvas.dispatchEvent(new MouseEvent('click', {
            bubbles: true,
            clientX: rect.left + pt.x,
            clientY: rect.top + pt.y + 16
        }));

        const kaelen = eng.getUnit(1);
        const movedPos = { x: kaelen.x, y: kaelen.y, ap: kaelen.ap };

        // Click Bulwark button
        const bulwarkBtn = document.querySelector('[data-ability-id="bulwark"]');
        bulwarkBtn.click();

        // Switch to Mira via roster pill and verify Arcane Shift button arms
        const rosterBtns = document.querySelectorAll('.roster-pill');
        rosterBtns[1].click();
        const miraSelected = eng.selectedUnitId;
        const shiftBtn = document.querySelector('[data-ability-id="arcane_shift"]');
        shiftBtn.click();
        const armedIdx = eng.armedAbilityIndex;

        return {
            dest,
            movedPos,
            bulwarkActive: kaelen.bulwarkActive,
            shieldHp: kaelen.shieldHp,
            miraSelected,
            armedIdx
        };
    })()`);

    assert.equal(combatActions.movedPos.x, combatActions.dest.x, 'Kaelen should move to clicked tile X');
    assert.equal(combatActions.movedPos.y, combatActions.dest.y, 'Kaelen should move to clicked tile Y');
    assert.ok(combatActions.movedPos.ap < 6, 'Moving should consume AP');
    assert.equal(combatActions.bulwarkActive, true, 'Bulwark button should activate shield buff');
    assert.equal(combatActions.shieldHp, 20, 'Bulwark should grant 20 shield HP');
    assert.equal(combatActions.miraSelected, 2, 'Clicking Mira roster pill should select Mira');
    assert.equal(combatActions.armedIdx, 1, 'Clicking Arcane Shift should arm teleport targeting');

    // 3. Open Deduction Board, link 2 discovered clues, click Deduce, verify realization & bonus
    const deductionRes = await cdp.eval(`(() => {
        const eng = window.__SAHRAN_ENGINE__;
        eng.discoverClue('clue_1');
        eng.discoverClue('clue_3');
        window.__SAHRAN_UI__.renderUI();

        document.getElementById('btn-deduction').click();
        const overlayVisible = !document.getElementById('deduction-overlay').classList.contains('hidden');

        document.querySelector('[data-clue-id="clue_1"]').click();
        document.querySelector('[data-clue-id="clue_3"]').click();
        const solveDisabledBefore = document.getElementById('solve-btn').disabled;
        document.getElementById('solve-btn').click();

        const feedback = document.getElementById('deduction-feedback').textContent.trim();
        const realizationCount = document.querySelectorAll('.realization-card').length;
        const bonusActive = eng.bonuses.blakeWeakness;

        document.getElementById('btn-close-deduction').click();
        const overlayClosed = document.getElementById('deduction-overlay').classList.contains('hidden');

        return {
            overlayVisible,
            solveDisabledBefore,
            feedback,
            realizationCount,
            bonusActive,
            overlayClosed
        };
    })()`);

    assert.equal(deductionRes.overlayVisible, true, 'Deduction overlay should open');
    assert.equal(deductionRes.solveDisabledBefore, false, 'Deduce button should enable when 2 clues selected');
    assert.ok(deductionRes.feedback.includes('Inside Betrayal'), `Expected deduction feedback, got: ${deductionRes.feedback}`);
    assert.equal(deductionRes.realizationCount, 1, 'Expected 1 rendered realization card');
    assert.equal(deductionRes.bonusActive, true, 'Expected blakeWeakness tactical bonus');
    assert.equal(deductionRes.overlayClosed, true, 'Deduction overlay should close');

    // 4. End Turn and wait for Enemy AI phase to complete -> Turn 2 PLAYER TURN
    await cdp.eval(`(() => {
        window.__SAHRAN_UI__.enemyStepDelayMs = 40;
        document.getElementById('btn-end-turn').click();
    })()`);

    await cdp.waitForCondition(
        `window.__SAHRAN_ENGINE__.turnNumber >= 2 && window.__SAHRAN_ENGINE__.turn === 'PLAYER'`,
        5000
    );

    const afterTurn = await cdp.eval(`(() => ({
        turnNumber: window.__SAHRAN_ENGINE__.turnNumber,
        turn: window.__SAHRAN_ENGINE__.turn,
        kaelenAp: window.__SAHRAN_ENGINE__.getUnit(1).ap,
        bulwarkExpired: !window.__SAHRAN_ENGINE__.getUnit(1).bulwarkActive,
        turnText: document.getElementById('turn-indicator').textContent.trim()
    }))()`);

    assert.equal(afterTurn.turnNumber, 2, 'Should advance to Turn 2');
    assert.equal(afterTurn.turn, 'PLAYER', 'Should return to PLAYER turn');
    assert.equal(afterTurn.kaelenAp, 6, 'Kaelen AP should restore on new turn');
    assert.equal(afterTurn.bulwarkExpired, true, 'Bulwark should expire at start of next player turn');
    assert.ok(afterTurn.turnText.includes('T2'), 'Turn indicator should show T2');

    // 5. Verify Victory overlay and Restart button
    const restartCheck = await cdp.eval(`(() => {
        const eng = window.__SAHRAN_ENGINE__;
        for (const e of eng.getLivingUnits('ENEMY')) {
            e.hp = 0;
            e.isDead = true;
        }
        eng._checkGameOver();
        window.__SAHRAN_UI__.renderUI();

        const victoryVisible = !document.getElementById('gameover-overlay').classList.contains('hidden');
        const victoryTitle = document.getElementById('gameover-title').textContent.trim();

        document.getElementById('btn-play-again').click();
        return {
            victoryVisible,
            victoryTitle,
            resetOverlayHidden: document.getElementById('gameover-overlay').classList.contains('hidden'),
            resetTurn: eng.turnNumber,
            resetStatus: eng.status,
            livingEnemies: eng.getLivingUnits('ENEMY').length
        };
    })()`);

    assert.equal(restartCheck.victoryVisible, true, 'Victory modal should display');
    assert.ok(restartCheck.victoryTitle.includes('Victory'), 'Victory title should appear');
    assert.equal(restartCheck.resetOverlayHidden, true, 'Play Again should hide modal');
    assert.equal(restartCheck.resetTurn, 1, 'Restart should reset to Turn 1');
    assert.equal(restartCheck.resetStatus, 'PLAYING', 'Restart should reset to PLAYING');
    assert.equal(restartCheck.livingEnemies, 3, 'Restart should respawn all 3 enemies');

    console.log('PASS: ShadowsOverSahran browser smoke test passed with 0 errors.');
});
