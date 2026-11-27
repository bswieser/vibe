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

    // Verify manual Notes mode (key N + digit entry + Undo), Sound mute toggle (key M), and live timer
    const polishChecks = await cdp.eval(`(() => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'n' }));
        const notesBtnOn = document.getElementById('btn-notes').textContent;

        const empty = Array.from(document.querySelectorAll('.sudoku-cell')).find(el => !el.classList.contains('cell-given'));
        empty.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: '4' }));
        const r = Number(empty.dataset.r);
        const c = Number(empty.dataset.c);
        const hasManualNote = window.__sudokuGame.getNotes(r, c).includes(4);
        const noteRendered = document.querySelectorAll('.possibility-num.note-manual').length > 0;

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'n' }));
        const notesBtnOff = document.getElementById('btn-notes').textContent;

        const muteBefore = window.__sudokuSound.muted;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
        const muteAfter = window.__sudokuSound.muted;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));

        const timerText = document.getElementById('timer-display').textContent;
        const bestText = document.getElementById('best-time-display').textContent;

        return {
            notesBtnOn,
            notesBtnOff,
            hasManualNote,
            noteRendered,
            soundToggled: muteBefore !== muteAfter,
            timerValid: /^\\d{2}:\\d{2}$/.test(timerText),
            bestExists: bestText.length > 0
        };
    })()`);
    assert.equal(polishChecks.notesBtnOn, 'Notes: ON');
    assert.equal(polishChecks.notesBtnOff, 'Notes: OFF');
    assert.equal(polishChecks.hasManualNote, true, 'Manual note should be stored on selected empty cell');
    assert.equal(polishChecks.noteRendered, true, 'Manual note should render in cell');
    assert.equal(polishChecks.soundToggled, true, 'Pressing M should toggle Sudoku sound mute');
    assert.equal(polishChecks.timerValid, true, 'Timer should display MM:SS format');
    assert.equal(polishChecks.bestExists, true, 'Best time display should be present');

    console.log('PASS: Sudoku browser smoke test passed with 0 errors.');
});
