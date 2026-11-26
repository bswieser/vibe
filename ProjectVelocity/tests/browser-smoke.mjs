import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/ProjectVelocity/index.html', async ({ cdp }) => {
    await cdp.eval(`localStorage.clear(); location.reload();`);
    await cdp.waitForCondition(`document.querySelectorAll('#watchlist-body tr').length === 2`);

    // Enter data in Dropzone and verify Prompt Pad updates
    await cdp.eval(`(() => {
        const di = document.getElementById('data-input');
        di.value = 'MSFT +2.5%';
        di.dispatchEvent(new Event('input'));
    })()`);
    const promptVal = await cdp.eval(`document.getElementById('prompt-output').value`);
    assert.ok(promptVal.includes('MSFT +2.5%'), 'Prompt output should merge dropzone data');

    // Add a ticker and toggle its BUY/SELL button
    await cdp.eval(`(() => {
        document.getElementById('input-ticker').value = 'MSFT';
        document.getElementById('input-entry').value = '$420';
        document.getElementById('input-target').value = '$450';
        document.getElementById('add-ticker-form').dispatchEvent(new Event('submit', { cancelable: true }));
    })()`);
    const rowsAfterAdd = await cdp.eval(`document.querySelectorAll('#watchlist-body tr').length`);
    assert.equal(rowsAfterAdd, 3, 'Expected 3 watchlist rows after adding MSFT');

    await cdp.eval(`document.querySelectorAll('#watchlist-body .toggle-btn')[2].click()`);
    const newStatus = await cdp.eval(`document.querySelectorAll('#watchlist-body tr')[2].children[1].textContent.trim()`);
    assert.equal(newStatus, 'ACTIVE', 'Clicking BUY should toggle status to ACTIVE');

    console.log('PASS: ProjectVelocity browser smoke test passed with 0 errors.');
});
