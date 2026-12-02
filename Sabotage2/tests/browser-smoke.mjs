import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Sabotage2/index.html', async ({ cdp }) => {
    // 1. Verify 0 external CDN scripts/stylesheets and authentic 280x192 HGR canvas
    const initial = await cdp.eval(`(() => {
        const externalRefs = [
            ...document.querySelectorAll('script[src], link[href]')
        ].map(el => el.getAttribute('src') || el.getAttribute('href') || '')
         .filter(url => /^https?:\\/\\//i.test(url));

        const canvas = document.getElementById('hgrCanvas');
        const state = window.__sabotage2App.getState();
        return {
            externalRefs,
            width: canvas.width,
            height: canvas.height,
            mode: state.mode,
            phosphor: state.phosphor,
            score: document.getElementById('scoreVal').textContent,
            wave: document.getElementById('waveVal').textContent
        };
    })()`);

    assert.equal(initial.externalRefs.length, 0, `Expected 0 external CDNs, found: ${initial.externalRefs.join(', ')}`);
    assert.equal(initial.width, 280);
    assert.equal(initial.height, 192);
    assert.equal(initial.mode, 'TITLE');
    assert.equal(initial.score, '0000');
    assert.equal(initial.wave, '1');

    // 2. Start game via Space key
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space' }));
    })()`);
    await cdp.waitForCondition(`window.__sabotage2App.getState().mode === 'PLAYING'`, 2000);

    // 3. Aim and fire bullets via keyboard & mouse click
    await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', code: 'KeyD' }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space' }));
        const canvas = document.getElementById('hgrCanvas');
        const rect = canvas.getBoundingClientRect();
        canvas.dispatchEvent(new MouseEvent('mousedown', {
            button: 0,
            clientX: rect.left + rect.width * 0.65,
            clientY: rect.top + rect.height * 0.35,
            bubbles: true
        }));
    })()`);
    await cdp.waitForCondition(`window.__sabotage2App.getState().bullets >= 1`, 2000);

    // 4. Test CRT Phosphor Mode switching (Green IIe -> Amber -> Apple White)
    const phosphorCheck = await cdp.eval(`(() => {
        document.querySelector('[data-phosphor-choice="green"]').click();
        const green = document.body.dataset.phosphor === 'green' && window.__sabotage2App.getState().phosphor === 'green';
        document.querySelector('[data-phosphor-choice="amber"]').click();
        const amber = document.body.dataset.phosphor === 'amber' && window.__sabotage2App.getState().phosphor === 'amber';
        document.querySelector('[data-phosphor-choice="white"]').click();
        const white = document.body.dataset.phosphor === 'white' && window.__sabotage2App.getState().phosphor === 'white';
        // Leave on Green IIe for an iconic Shot 2 screenshot
        document.querySelector('[data-phosphor-choice="green"]').click();
        return { green, amber, white };
    })()`);
    assert.equal(phosphorCheck.green, true, 'Green IIe phosphor switch failed');
    assert.equal(phosphorCheck.amber, true, 'Amber phosphor switch failed');
    assert.equal(phosphorCheck.white, true, 'Apple White phosphor switch failed');

    // 5. Test Pause ('P') and Mute ('M') toggles
    const toggleCheck = await cdp.eval(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', code: 'KeyP' }));
        const pausedOn = window.__sabotage2App.getState().paused === true;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', code: 'KeyP' }));
        const pausedOff = window.__sabotage2App.getState().paused === false;

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM' }));
        const mutedOn = window.__sabotage2App.getState().muted === true;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM' }));
        const mutedOff = window.__sabotage2App.getState().muted === false;
        return { pausedOn, pausedOff, mutedOn, mutedOff };
    })()`);
    assert.equal(toggleCheck.pausedOn, true);
    assert.equal(toggleCheck.pausedOff, true);
    assert.equal(toggleCheck.mutedOn, true);
    assert.equal(toggleCheck.mutedOff, true);

    // Let active gameplay spawn a helicopter for Shot 2
    await cdp.waitForCondition(`window.__sabotage2App.getState().helicopters >= 1`, 3000);

    console.log('PASS: Sabotage2 browser smoke test passed with 0 errors.');
});
