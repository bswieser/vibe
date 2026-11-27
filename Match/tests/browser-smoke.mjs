import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Match/index.html', async ({ cdp }) => {
    // Verify 100% offline readiness (no external CDN scripts/stylesheets)
    const externalRefs = await cdp.eval(`
        Array.from(document.querySelectorAll('script[src], link[href]'))
            .map(el => el.src || el.href)
            .filter(u => /^https?:\\/\\//i.test(u) && !u.includes('127.0.0.1'))
    `);
    assert.equal(externalRefs.length, 0, `Unexpected external CDN dependencies: ${externalRefs.join(', ')}`);

    // Ensure clean localStorage state
    await cdp.eval(`localStorage.clear(); location.reload();`);
    await cdp.waitForCondition(`document.getElementById('setup-phase') && !document.getElementById('setup-phase').classList.contains('hidden')`);

    // Add 3 teams
    for (const name of ['Shuttle A', 'Shuttle B', 'Shuttle C']) {
        await cdp.eval(`(() => {
            const input = document.getElementById('team-input');
            input.value = ${JSON.stringify(name)};
            document.getElementById('add-team-form').dispatchEvent(new Event('submit', { cancelable: true }));
        })()`);
    }
    const countText = await cdp.eval(`document.getElementById('team-count').textContent.trim()`);
    assert.equal(countText, '3 / 10');

    // Verify edit/delete buttons are visible without hover (touch accessibility)
    const editOpacity = await cdp.eval(`getComputedStyle(document.querySelector('.edit-team-btn')).opacity`);
    assert.equal(editOpacity, '1', 'Team edit button should be visible on touch screens');

    // Generate schedule -> 3 matches & 3 BYE badges (one per round)
    await cdp.eval(`document.getElementById('generate-schedule-btn').click()`);
    const matchCards = await cdp.eval(`document.querySelectorAll('#matches-list > div').length`);
    assert.equal(matchCards, 3, 'Expected 3 matches for 3 teams');

    const byeBadges = await cdp.eval(`document.querySelectorAll('.bye-badge').length`);
    assert.equal(byeBadges, 3, 'Expected 3 BYE badges across 3 rounds for 3 teams');

    // Verify Export JSON / CSV / Print buttons exist
    const exportBtnsPresent = await cdp.eval(`
        Boolean(document.getElementById('export-json-btn') && document.getElementById('export-csv-btn') && document.getElementById('print-schedule-btn'))
    `);
    assert.equal(exportBtnsPresent, true, 'Export JSON, CSV, and Print buttons should be present');

    // Click first team button on every match to finish tournament
    await cdp.eval(`(() => {
        for (let i = 0; i < 3; i++) {
            const card = document.querySelectorAll('#matches-list > div')[i];
            card.querySelector('.match-btn').click();
        }
    })()`);

    const bannerVisible = await cdp.eval(`!document.getElementById('winner-banner').classList.contains('hidden')`);
    assert.equal(bannerVisible, true, 'Winner banner should appear when all matches complete');

    // Verify Escape key dismisses modal safely
    await cdp.eval(`document.getElementById('reset-btn').click()`);
    await cdp.waitForCondition(`!document.getElementById('custom-modal').classList.contains('hidden')`);
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
    await cdp.waitForCondition(`document.getElementById('custom-modal').classList.contains('hidden')`);

    // Reset tournament via custom modal confirm
    await cdp.eval(`document.getElementById('reset-btn').click()`);
    await cdp.waitForCondition(`!document.getElementById('custom-modal').classList.contains('hidden')`);
    await cdp.eval(`document.getElementById('modal-confirm').click()`);
    const backInSetup = await cdp.eval(`!document.getElementById('setup-phase').classList.contains('hidden')`);
    assert.equal(backInSetup, true, 'Reset should return to setup phase');

    console.log('PASS: Match browser smoke test passed with 0 errors.');
});
