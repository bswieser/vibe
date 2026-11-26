import assert from 'node:assert/strict';
import { runBrowserSmoke } from './cdp-harness.mjs';

await runBrowserSmoke('/', async ({ cdp }) => {
    const linkCount = await cdp.eval(`document.querySelectorAll('#game-links .game-link').length`);
    assert.ok(linkCount >= 25, `Expected >= 25 game links in vibe.htm, got ${linkCount}`);

    // Click Sudoku link and verify iframe loads it cleanly
    await cdp.eval(`(() => {
        const link = Array.from(document.querySelectorAll('#game-links .game-link')).find(a => a.textContent.trim() === 'Sudoku');
        link.click();
    })()`);
    await cdp.waitForCondition(`document.getElementById('game-frame').getAttribute('src') === 'Sudoku/index.html'`);
    await cdp.waitForCondition(`(() => {
        const doc = document.getElementById('game-frame').contentDocument;
        return doc && doc.querySelectorAll('.sudoku-cell').length === 81;
    })()`);

    console.log(`PASS: Vibe Hub (vibe.htm) smoke test passed (${linkCount} links, iframe verified, 0 errors).`);
});
