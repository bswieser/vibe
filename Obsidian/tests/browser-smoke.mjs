import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Obsidian/index.html', async ({ cdp }) => {
    // Verify character creation screen loads cleanly
    const title = await cdp.eval(`document.querySelector('h1')?.textContent`);
    assert.equal(title, 'The Obsidian Labyrinth');

    // Create a 2-member party (testing Human default visibility + non-Human slot)
    await cdp.eval(`(() => {
        const sel = document.getElementById('party-size');
        sel.value = '2';
        document.getElementById('confirm-party-size').click();
    })()`);

    // Verify Human bonus section is visible immediately for default HUMAN race (fixes original bug)
    const humanBonusVisible = await cdp.eval(`!document.getElementById('human-bonus-0').classList.contains('hidden')`);
    assert.equal(humanBonusVisible, true, 'Human bonus selector should be visible by default when HUMAN is selected');

    // Roll stats and confirm both adventurers
    await cdp.eval(`(() => {
        document.getElementById('roll-stats-0').click();
        document.getElementById('confirm-char-0').click();
        document.getElementById('race-1').value = 'ELF';
        document.getElementById('race-1').dispatchEvent(new Event('change'));
        document.getElementById('roll-stats-1').click();
        document.getElementById('confirm-char-1').click();
    })()`);

    const finalizeVisible = await cdp.eval(`!document.getElementById('finalize-party-button').classList.contains('hidden')`);
    assert.equal(finalizeVisible, true, 'Finalize Party button should appear once all members are confirmed');

    // Finalize party -> Oakhaven Town
    await cdp.eval(`document.getElementById('finalize-party-button').click()`);
    const townVisible = await cdp.eval(`!document.getElementById('town-screen').classList.contains('hidden')`);
    assert.equal(townVisible, true, 'Town screen should be active after finalizing party');

    // Visit tavern and enter labyrinth
    await cdp.eval(`(() => {
        document.getElementById('visit-tavern-button').click();
        document.getElementById('enter-labyrinth-button').click();
    })()`);
    const dungeonState = await cdp.eval(`({
        visible: !document.getElementById('dungeon-screen').classList.contains('hidden'),
        coords: document.getElementById('dungeon-coords')?.textContent,
        minimapCells: document.querySelectorAll('#minimap-grid .map-cell').length
    })`);
    assert.equal(dungeonState.visible, true, 'Dungeon screen should be visible');
    assert.equal(dungeonState.minimapCells, 81, '9x9 minimap should render 81 cells');

    // Navigate in the dungeon: turn right (East), move forward 3 steps to (7,7), turn left (North), move forward 2 steps to Fountain (7,5)
    await cdp.eval(`(() => {
        document.getElementById('btn-turn-right').click();
        document.getElementById('btn-move-forward').click();
        document.getElementById('btn-move-forward').click();
        document.getElementById('btn-move-forward').click();
    })()`);
    const afterMove = await cdp.eval(`document.getElementById('dungeon-coords')?.textContent`);
    assert.ok(afterMove.includes('(7, 7)') && afterMove.includes('East'), `Expected (7, 7) facing East, got: ${afterMove}`);

    // Walk north from (7,7) to (7,5) Fountain, then West to (4,5) Goblin encounter -> enters combat!
    await cdp.eval(`(() => {
        document.getElementById('btn-turn-left').click(); // North
        document.getElementById('btn-move-forward').click(); // 7,6
        document.getElementById('btn-move-forward').click(); // 7,5 Fountain
        document.getElementById('btn-turn-left').click(); // West
        document.getElementById('btn-move-forward').click(); // 6,5
        document.getElementById('btn-move-forward').click(); // 5,5
        document.getElementById('btn-move-forward').click(); // 4,5 Combat!
    })()`);
    const combatVisible = await cdp.eval(`!document.getElementById('combat-screen').classList.contains('hidden')`);
    assert.equal(combatVisible, true, 'Stepping onto an enemy tile should enter combat screen');

    // Execute an attack and verify combat log updates cleanly
    await cdp.eval(`document.getElementById('btn-combat-attack').click()`);
    const logLines = await cdp.eval(`document.querySelectorAll('#combat-log p').length`);
    assert.ok(logLines >= 2, 'Combat log should record actions');

    // Verify localStorage persistence
    const saved = await cdp.eval(`JSON.parse(localStorage.getItem('obsidian-labyrinth-v1'))`);
    assert.equal(saved.party.length, 2, 'Saved party should have 2 members in localStorage');

    console.log('PASS: Obsidian browser smoke test passed with 0 errors.');
});
