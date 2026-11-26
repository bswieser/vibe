import assert from 'node:assert/strict';
import { runBrowserSmoke } from '../../tests/cdp-harness.mjs';

await runBrowserSmoke('/Hockey/index.html', async ({ cdp }) => {
  // 1. Verify title & assets loaded cleanly
  const title = await cdp.eval('document.title');
  assert.equal(title, 'Hockey: The Card Game');

  // Dismiss splash screen immediately by clicking it
  await cdp.eval(`document.getElementById('splash-screen').click()`);
  await cdp.waitForCondition(`!document.getElementById('setup-modal').classList.contains('hidden')`);

  // Verify cards.png sprite sheet actually loaded with expected 1041x691 dimensions
  const spriteInfo = await cdp.eval(`(() => {
    const img = document.getElementById('card-sprite-sheet');
    return { complete: img.complete, w: img.naturalWidth, h: img.naturalHeight };
  })()`);
  assert.equal(spriteInfo.complete, true, 'cards.png must load');
  assert.ok(spriteInfo.w >= 1040 && spriteInfo.h >= 600, `Unexpected cards.png size: ${JSON.stringify(spriteInfo)}`);

  // 2. Open and close Official Rules modal
  await cdp.eval(`document.getElementById('show-rules-btn').click()`);
  await cdp.waitForCondition(`!document.getElementById('rules-modal').classList.contains('hidden')`);
  const rulesText = await cdp.eval(`document.getElementById('rules-content').textContent`);
  assert.ok(rulesText.includes('Breakaways') && rulesText.includes('Sudden Death'), 'Official rules content must render');
  await cdp.eval(`document.getElementById('close-rules-btn').click()`);
  await cdp.waitForCondition(`document.getElementById('rules-modal').classList.contains('hidden')`);

  // 3. Select 1 Human vs 1 AI mode and start a series in Fast speed
  await cdp.eval(`(() => {
    const sel = document.getElementById('game-mode');
    sel.value = '1h1a';
    sel.dispatchEvent(new Event('change'));
    window.HockeyGame.fastMode = true;
    document.getElementById('hud-speed-btn').textContent = 'Speed: Fast';
    document.getElementById('start-game-btn').click();
  })()`);

  // Wait until face-off dealing completes and a playable card appears for the human player
  await cdp.waitForCondition(`
    window.HockeyGame.state &&
    window.HockeyGame.state.gamePhase === 'playing' &&
    !window.HockeyGame.visibleCounts &&
    document.querySelectorAll('.card-canvas.playable').length > 0
  `, 10000);

  const initialSummary = await cdp.eval(`(() => ({
    potCount: window.HockeyGame.state.pot.length,
    potHasJack: window.HockeyGame.state.pot.some(c => c.rank === 'J'),
    humanPlayable: document.querySelectorAll('.card-canvas.playable').length,
    deckRemaining: window.HockeyGame.state.deck.length,
  }))()`);
  assert.equal(initialSummary.potHasJack, false, 'Initial pot must have no Jacks');
  assert.ok(initialSummary.humanPlayable >= 3 && initialSummary.humanPlayable <= 4, 'Human should have playable cards');

  // 4. Play 2 human turns and verify cards are removed and AI responds cleanly
  const handBefore = await cdp.eval(`window.HockeyGame.state.players[0].hand.length`);
  await cdp.eval(`document.querySelector('.card-canvas.playable').click()`);

  // Wait for human's hand to decrement and for AI to finish its turn so it's human's turn again
  await cdp.waitForCondition(`
    window.HockeyGame.state.players[0].hand.length === ${handBefore - 1} &&
    document.querySelectorAll('.card-canvas.playable').length === ${handBefore - 1}
  `, 10000);

  // Toggle Peek mode and verify tooltips / cards render cleanly
  await cdp.eval(`document.getElementById('hud-debug-btn').click()`);
  const debugOn = await cdp.eval(`window.HockeyGame.state.debugMode`);
  assert.equal(debugOn, true, 'Peek button should enable debugMode');

  // Play a second card
  await cdp.eval(`document.querySelector('.card-canvas.playable').click()`);
  await cdp.waitForCondition(`
    window.HockeyGame.state.players[0].hand.length === ${handBefore - 2}
  `, 10000);

  // 5. Return to Main Menu and start a 4-player game to verify all 4 seats render visibly
  await cdp.eval(`document.getElementById('hud-menu-btn').click()`);
  await cdp.waitForCondition(`!document.getElementById('setup-modal').classList.contains('hidden')`);
  await cdp.eval(`(() => {
    const sel = document.getElementById('game-mode');
    sel.value = '1h1a_vs_2a';
    sel.dispatchEvent(new Event('change'));
    document.getElementById('start-game-btn').click();
  })()`);
  await cdp.waitForCondition(`document.querySelectorAll('.player-area').length === 4`, 8000);

  const visibleSeats = await cdp.eval(`
    Array.from(document.querySelectorAll('.player-area')).filter(el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }).length
  `);
  assert.equal(visibleSeats, 4, 'All 4 player areas must be visible');

  console.log('PASS: Hockey browser smoke test completed with 0 errors.');
});
