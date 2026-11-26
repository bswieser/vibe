import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/TreasureChest/index.html', async ({ cdp }) => {
    // Adjust sliders
    await cdp.eval(`(() => {
        const s1 = document.getElementById('lidScaleSlider');
        s1.value = '1.5';
        s1.dispatchEvent(new Event('input'));
        const s2 = document.getElementById('boxWallHeightSlider');
        s2.value = '60';
        s2.dispatchEvent(new Event('input'));
    })()`);
    const lidVal = await cdp.eval(`document.getElementById('lidScaleValue').textContent`);
    const wallVal = await cdp.eval(`document.getElementById('boxWallHeightValue').textContent`);
    assert.equal(lidVal, '1.5');
    assert.equal(wallVal, '60');

    // Trigger animation and confirm transform updates
    const beforeTransform = await cdp.eval(`document.getElementById('animatedLid').getAttribute('transform')`);
    await cdp.eval(`document.getElementById('animateButton').click()`);
    await new Promise(r => setTimeout(r, 250));
    const midTransform = await cdp.eval(`document.getElementById('animatedLid').getAttribute('transform')`);
    assert.notEqual(midTransform, beforeTransform, 'Animate Lid should update SVG transform');

    console.log('PASS: TreasureChest browser smoke test passed with 0 errors.');
});
