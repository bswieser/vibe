import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/ColossalCave/index.html', async ({ cdp }) => {
    await cdp.waitForCondition(`document.getElementById('output')?.textContent?.includes('End of a Road')`);

    const initialLoc = await cdp.eval(`document.getElementById('statusLocation').textContent`);
    assert.equal(initialLoc, 'End of a Road');

    async function sendCmd(cmd) {
        await cdp.eval(`(() => {
            const inp = document.getElementById('input');
            inp.value = ${JSON.stringify(cmd)};
            document.getElementById('submitButton').click();
        })()`);
    }

    await sendCmd('read flyer');
    await cdp.waitForCondition(`document.getElementById('output').textContent.includes('WELCOME TO COLOSSAL CAVE ADVENTURE')`);

    await sendCmd('e');
    await cdp.waitForCondition(`document.getElementById('statusLocation').textContent === 'Inside Well House'`);

    await sendCmd('take keys');
    await sendCmd('take lamp');
    await sendCmd('light lamp');
    await sendCmd('unlock grate with keys');
    await sendCmd('d');
    await cdp.waitForCondition(`document.getElementById('statusLocation').textContent === 'Top of Grate Chamber'`);

    await sendCmd('d');
    await sendCmd('w');
    await cdp.waitForCondition(`document.getElementById('statusLocation').textContent === 'Debris Room'`);

    await sendCmd('xyzzy');
    await cdp.waitForCondition(`document.getElementById('statusLocation').textContent === 'Inside Well House'`);

    // Verify XSS safety: HTML tags in command echo must render as literal text, not DOM nodes
    await sendCmd('<img id="xssProbe" src=x>');
    const xssCount = await cdp.eval(`document.querySelectorAll('#xssProbe').length`);
    assert.equal(xssCount, 0);

    // Verify restart button resets state cleanly
    await cdp.eval(`document.getElementById('restartButton').click()`);
    await cdp.waitForCondition(`document.getElementById('statusLocation').textContent === 'End of a Road' && document.getElementById('statusTurns').textContent === '0'`);

    console.log('ColossalCave browser smoke PASSED');
});
