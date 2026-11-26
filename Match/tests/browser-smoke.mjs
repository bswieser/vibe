import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Match/index.html', async ({ cdp }) => {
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

    // Generate schedule -> 3 matches
    await cdp.eval(`document.getElementById('generate-schedule-btn').click()`);
    const matchCards = await cdp.eval(`document.querySelectorAll('#matches-list > div').length`);
    assert.equal(matchCards, 3, 'Expected 3 matches for 3 teams');

    // Click first team button on every match to finish tournament
    await cdp.eval(`(() => {
        for (let i = 0; i < 3; i++) {
            const card = document.querySelectorAll('#matches-list > div')[i];
            card.querySelector('.match-btn').click();
        }
    })()`);

    const bannerVisible = await cdp.eval(`!document.getElementById('winner-banner').classList.contains('hidden')`);
    assert.equal(bannerVisible, true, 'Winner banner should appear when all matches complete');

    // Reset tournament via custom modal
    await cdp.eval(`document.getElementById('reset-btn').click()`);
    await cdp.waitForCondition(`!document.getElementById('custom-modal').classList.contains('hidden')`);
    await cdp.eval(`document.getElementById('modal-confirm').click()`);
    const backInSetup = await cdp.eval(`!document.getElementById('setup-phase').classList.contains('hidden')`);
    assert.equal(backInSetup, true, 'Reset should return to setup phase');

    console.log('PASS: Match browser smoke test passed with 0 errors.');
});
