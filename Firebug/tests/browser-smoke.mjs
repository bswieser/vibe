import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Firebug/index.html', async ({ cdp }) => {
    const canvasInfo = await cdp.eval(`(() => {
        const c = document.getElementById('gameCanvas');
        return c ? { width: c.width, height: c.height } : null;
    })()`);
    assert.deepEqual(canvasInfo, { width: 660, height: 450 }, 'Canvas should be 22x15 * 30px (660x450)');

    // Click Start Game
    await cdp.eval(`document.getElementById('startButton').click()`);
    const btnText = await cdp.eval(`document.getElementById('startButton').textContent`);
    assert.equal(btnText, 'Reset Game', 'Start button should switch to Reset Game');

    // Move right 4 cells from (1,1) to (5,1) to pick up a gas can, then right 1 cell and drop gas
    const afterPlay = await cdp.eval(`(() => {
        for (let i = 0; i < 4; i++) {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        }
        const gasAfterPickup = Number(document.getElementById('gas').textContent);
        const scoreAfterPickup = Number(document.getElementById('score').textContent);

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
        const gasAfterDrop = Number(document.getElementById('gas').textContent);
        const exitsCount = window.__FIREBUG_GAME__.exits.length;

        return { gasAfterPickup, scoreAfterPickup, gasAfterDrop, exitsCount };
    })()`);

    assert.equal(afterPlay.gasAfterPickup, 1, 'Picking up gas can at (5,1) should increment gas');
    assert.equal(afterPlay.scoreAfterPickup, 5, 'Picking up gas can should add 5 score');
    assert.equal(afterPlay.gasAfterDrop, 0, 'Dropping gas with Spacebar should decrement gas');
    assert.equal(afterPlay.exitsCount, 3, 'All 3 exits should be present in the maze');

    // Trigger Reset Game and dismiss modal
    const modalText = await cdp.eval(`(() => {
        document.getElementById('startButton').click();
        const box = document.getElementById('messageBox');
        const txt = document.getElementById('messageText').textContent;
        const visible = box.style.display === 'block';
        document.getElementById('messageButton').click();
        return { visible, txt, hiddenAfter: box.style.display === 'none' };
    })()`);

    assert.equal(modalText.visible, true, 'Reset modal should appear');
    assert.match(modalText.txt, /Game Reset!/, 'Modal should confirm Game Reset');
    assert.equal(modalText.hiddenAfter, true, 'Clicking OK should close modal');

    console.log('PASS: Firebug browser smoke test passed with 0 errors.');
});
