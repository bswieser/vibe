import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Sudoku/index.html', async ({ cdp }) => {
    const cellCount = await cdp.eval(`document.querySelectorAll('.sudoku-cell').length`);
    assert.equal(cellCount, 81, 'Expected 81 Sudoku cells');

    // Toggle pencil marks ON
    await cdp.eval(`document.getElementById('toggle-container').click()`);
    const ariaChecked = await cdp.eval(`document.getElementById('toggle-poss').getAttribute('aria-checked')`);
    assert.equal(ariaChecked, 'true', 'Pencil marks toggle should set aria-checked=true');

    // Select first empty cell and reveal its answer
    const revealed = await cdp.eval(`(() => {
        const empty = Array.from(document.querySelectorAll('.sudoku-cell')).find(el => !el.classList.contains('cell-given'));
        if (!empty) return false;
        empty.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        document.getElementById('btn-reveal').click();
        return !document.getElementById('btn-undo').disabled;
    })()`);
    assert.equal(revealed, true, 'Reveal should populate empty cell and enable Undo');

    // Undo should disable undo button again
    await cdp.eval(`document.getElementById('btn-undo').click()`);
    const undoDisabled = await cdp.eval(`document.getElementById('btn-undo').disabled`);
    assert.equal(undoDisabled, true, 'Undo should revert move and disable button');

    // Switch difficulty to easy
    await cdp.eval(`(() => {
        const sel = document.getElementById('difficulty');
        sel.value = 'easy';
        sel.dispatchEvent(new Event('change'));
    })()`);
    const givenEasy = await cdp.eval(`document.querySelectorAll('.sudoku-cell.cell-given').length`);
    assert.equal(givenEasy, 61, 'Easy mode should leave 61 given clues');

    console.log('PASS: Sudoku browser smoke test passed with 0 errors.');
});
