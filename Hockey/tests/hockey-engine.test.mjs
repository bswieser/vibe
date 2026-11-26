import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  SUITS,
  RANKS,
  SPRITE_CARD_WIDTH,
  SPRITE_CARD_HEIGHT,
  createDeck,
  shuffleDeck,
  createPlayers,
  createSeriesState,
  resetForNextGame,
  startPeriod,
  evaluatePlayOutcome,
  playCard,
  dealNextRound,
  finishPeriod,
  finalizeGame,
  computeUnseenRankCounts,
  chooseAIMove,
  shouldShowPlayerHand,
  getCardSpriteCoords,
  formatCardName,
  getPeriodLabel,
  getPeriodTitle,
} from '../hockey-engine.js';

/** Simple deterministic LCG PRNG for reproducible tests */
function makeRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('Deck, Shuffling & Sprite Math', () => {
  it('creates a valid 52-card unique deck', () => {
    const deck = createDeck();
    assert.equal(deck.length, 52);
    const ids = new Set(deck.map((c) => c.id));
    assert.equal(ids.size, 52);
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        assert.ok(ids.has(`${rank}${suit}`), `missing ${rank}${suit}`);
      }
    }
  });

  it('shuffles without mutating input and preserves all 52 cards', () => {
    const deck = createDeck();
    const copy = deck.map((c) => c.id);
    const shuffled = shuffleDeck(deck, makeRng(123));
    assert.deepEqual(deck.map((c) => c.id), copy);
    assert.equal(shuffled.length, 52);
    assert.equal(new Set(shuffled.map((c) => c.id)).size, 52);
    assert.notDeepEqual(shuffled.map((c) => c.id), copy);
  });

  it('computes accurate sprite coordinates for faces and card backs', () => {
    // Row order in cards.png: clubs(0), diamonds(1), hearts(2), spades(3); ranks A(0)..K(12)
    assert.deepEqual(getCardSpriteCoords({ rank: 'A', suit: '♣' }, true), {
      sx: 0,
      sy: 0,
      width: SPRITE_CARD_WIDTH,
      height: SPRITE_CARD_HEIGHT,
    });
    assert.deepEqual(getCardSpriteCoords({ rank: 'K', suit: '♠' }, true), {
      sx: 12 * SPRITE_CARD_WIDTH,
      sy: 3 * SPRITE_CARD_HEIGHT,
      width: SPRITE_CARD_WIDTH,
      height: SPRITE_CARD_HEIGHT,
    });
    assert.deepEqual(getCardSpriteCoords({ rank: '5', suit: '♥' }, false), {
      sx: 0,
      sy: 4 * SPRITE_CARD_HEIGHT,
      width: SPRITE_CARD_WIDTH,
      height: SPRITE_CARD_HEIGHT,
    });
    assert.equal(formatCardName({ rank: 'A', suit: '♥' }), 'Ace of Hearts');
    assert.equal(formatCardName({ rank: '7', suit: '♠' }), '7 of Spades');
  });
});

describe('Players, Face-Off Deal & Official Pot Rules', () => {
  it('assigns non-mutating IDs and opposite-seat teams across all game modes', () => {
    const p2 = createPlayers('1h1a', ['expert']);
    assert.equal(p2.length, 2);
    assert.deepEqual(p2.map((p) => p.id), [0, 1]);
    assert.deepEqual(p2.map((p) => p.seat), [0, 2]);
    assert.deepEqual(p2.map((p) => p.team), ['A', 'B']);

    const p4 = createPlayers('1h1a_vs_2a', ['expert', 'easy', 'medium']);
    assert.equal(p4.length, 4);
    assert.deepEqual(p4.map((p) => p.id), [0, 1, 2, 3]);
    assert.deepEqual(p4.map((p) => p.seat), [0, 1, 2, 3]);
    assert.deepEqual(p4.map((p) => p.team), ['A', 'B', 'A', 'B']);
    assert.equal(p4[2].difficulty, 'expert'); // AI Partner
    assert.equal(p4[1].difficulty, 'easy');   // AI Opponent 1
    assert.equal(p4[3].difficulty, 'medium'); // AI Opponent 2
  });

  it('deals initial pot with NO Jacks and NO duplicate ranks across 30 random seeds', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rng = makeRng(seed * 997);
      const state = createSeriesState('1h1a_vs_2a', ['medium', 'medium', 'medium'], rng);
      const { dealSequence } = startPeriod(state, rng);

      assert.equal(state.pot.length, 4);
      assert.equal(state.pot.some((c) => c.rank === 'J'), false, 'Initial pot must never contain a Jack');
      assert.equal(new Set(state.pot.map((c) => c.rank)).size, 4, 'Initial pot must have 4 distinct ranks');

      // 4 players * 4 cards + 4 pot cards = 20 dealt, 32 left in deck
      assert.equal(dealSequence.length, 20);
      assert.equal(state.deck.length, 32);
      state.players.forEach((p) => assert.equal(p.hand.length, 4));

      // Only the 4 face-up pot cards should be in seenCards (no hidden hand leakage!)
      assert.equal(state.seenCards.length, 4);
      assert.deepEqual(state.seenCards.map((c) => c.id), state.pot.map((c) => c.id));

      // First player to act is clockwise left of dealer
      assert.equal(state.currentPlayerIndex, (state.dealerIndex + 1) % 4);
    }
  });
});

describe('Play Outcomes: Score, Breakaway, Jack & Turn Progression', () => {
  it('evaluates add, score, match-breakaway, and Jack-breakaway accurately', () => {
    assert.equal(evaluatePlayOutcome({ rank: '5', suit: '♣' }, []), 'add');
    assert.equal(evaluatePlayOutcome({ rank: 'J', suit: '♦' }, []), 'breakaway');
    assert.equal(evaluatePlayOutcome({ rank: 'J', suit: '♦' }, [{ rank: '5', suit: '♣' }]), 'breakaway');
    assert.equal(evaluatePlayOutcome({ rank: '5', suit: '♦' }, [{ rank: '5', suit: '♣' }]), 'score');
    assert.equal(evaluatePlayOutcome({ rank: '6', suit: '♦' }, [{ rank: '5', suit: '♣' }]), 'add');
    assert.equal(
      evaluatePlayOutcome({ rank: '8', suit: '♦' }, [{ rank: '6', suit: '♣' }, { rank: '8', suit: '♠' }]),
      'breakaway'
    );
    assert.equal(
      evaluatePlayOutcome({ rank: '6', suit: '♦' }, [{ rank: '6', suit: '♣' }, { rank: '8', suit: '♠' }]),
      'add'
    );
  });

  it('rejects out-of-turn plays and missing cards', () => {
    const state = createSeriesState('1h1a', ['medium'], makeRng(5));
    startPeriod(state, makeRng(5));
    const wrongId = (state.currentPlayerIndex + 1) % 2;
    const wrongRes = playCard(state, wrongId, state.players[wrongId].hand[0].id);
    assert.equal(wrongRes.ok, false);

    const rightId = state.players[state.currentPlayerIndex].id;
    const badCardRes = playCard(state, rightId, '99Z');
    assert.equal(badCardRes.ok, false);
  });

  it('scores +1 on single-card pot match, clears pot, and still advances turn clockwise', () => {
    const state = createSeriesState('2h', [], makeRng(1));
    state.gamePhase = 'playing';
    state.dealerIndex = 1;
    state.currentPlayerIndex = 0;
    state.pot = [{ rank: '9', suit: '♣', id: '9♣' }];
    state.players[0].hand = [{ rank: '9', suit: '♥', id: '9♥' }, { rank: '2', suit: '♠', id: '2♠' }];
    state.players[1].hand = [{ rank: 'K', suit: '♦', id: 'K♦' }, { rank: '3', suit: '♣', id: '3♣' }];

    const res = playCard(state, 0, '9♥');
    assert.equal(res.ok, true);
    assert.equal(res.outcome, 'score');
    assert.equal(state.scores.A, 1);
    assert.equal(state.periodScores[0].A, 1);
    assert.equal(state.pot.length, 0);
    assert.equal(state.discardPile.length, 2);
    assert.equal(state.currentPlayerIndex, 1, 'Turn must still advance clockwise after scoring');
  });

  it('triggers Sudden Death immediate game win on first score in Overtime', () => {
    const state = createSeriesState('2h', [], makeRng(2));
    state.gamePhase = 'playing';
    state.period = 4;
    state.isOvertime = true;
    state.scores = { A: 5, B: 5 };
    state.periodScores = [{ A: 2, B: 1 }, { A: 2, B: 2 }, { A: 1, B: 2 }, { A: 0, B: 0 }];
    state.currentPlayerIndex = 1; // Team B
    state.pot = [{ rank: 'Q', suit: '♠', id: 'Q♠' }];
    state.players[0].hand = [{ rank: '4', suit: '♣', id: '4♣' }];
    state.players[1].hand = [{ rank: 'Q', suit: '♥', id: 'Q♥' }];

    const res = playCard(state, 1, 'Q♥');
    assert.equal(res.ok, true);
    assert.equal(res.outcome, 'score');
    assert.equal(res.suddenDeath, true);
    assert.equal(res.winnerTeam, 'B');
    assert.equal(state.gamePhase, 'gameOver');
    assert.equal(state.scores.B, 6);
    assert.equal(state.periodScores[3].B, 1);
    assert.equal(state.seriesWins.B, 1);
    assert.deepEqual(state.seriesHistory, ['B']);
  });
});

describe('Fair Card-Counting AI & Visibility Rules', () => {
  it('never leaks hidden opponent cards or double-subtracts in computeUnseenRankCounts', () => {
    const state = createSeriesState('1h1a', ['expert'], makeRng(7));
    state.seenCards = [
      { rank: 'A', suit: '♥', id: 'A♥' },
      { rank: 'A', suit: '♦', id: 'A♦' },
    ];
    // Opponent holds A♣ secretly; AI holds A♠
    state.players[0].hand = [{ rank: 'A', suit: '♣', id: 'A♣' }];
    state.players[1].hand = [{ rank: 'A', suit: '♠', id: 'A♠' }];

    const unseenForAI = computeUnseenRankCounts(state, state.players[1], 1.0);
    // 4 Aces total - 2 seen - 1 in AI's own hand = 1 unseen (the opponent's A♣!)
    assert.equal(unseenForAI['A'], 1);
    assert.equal(unseenForAI['K'], 4);
  });

  it('AI prioritizes score, then breakaway, and does not mutate its hand array', () => {
    const state = createSeriesState('1h1a', ['expert'], makeRng(9));
    state.gamePhase = 'playing';
    state.currentPlayerIndex = 1;
    state.pot = [{ rank: '7', suit: '♣', id: '7♣' }];
    state.players[1].hand = [
      { rank: '2', suit: '♥', id: '2♥' },
      { rank: 'J', suit: '♠', id: 'J♠' },
      { rank: '7', suit: '♦', id: '7♦' },
    ];
    const orderBefore = state.players[1].hand.map((c) => c.id);
    const chosen = chooseAIMove(state, 1, makeRng(9));
    assert.equal(chosen.id, '7♦');
    assert.deepEqual(state.players[1].hand.map((c) => c.id), orderBefore);

    // On an empty pot, Expert leads the rank with fewest unseen copies (safe lead)
    state.pot = [];
    state.seenCards = [
      { rank: 'K', suit: '♣', id: 'K♣' },
      { rank: 'K', suit: '♦', id: 'K♦' },
      { rank: 'K', suit: '♥', id: 'K♥' },
    ];
    state.players[1].hand = [
      { rank: '4', suit: '♠', id: '4♠' },
      { rank: 'J', suit: '♣', id: 'J♣' },
      { rank: 'K', suit: '♠', id: 'K♠' },
    ];
    const safeLead = chooseAIMove(state, 1, makeRng(9));
    assert.equal(safeLead.id, 'K♠', 'Expert AI should lead 100% safe King (0 unseen) over wasting Jack or unsafe 4');
  });

  it('hides non-active human hands in pass-and-play but keeps solo human visible', () => {
    const solo = createSeriesState('1h1a', ['medium'], makeRng(1));
    solo.currentPlayerIndex = 1; // AI's turn
    assert.equal(shouldShowPlayerHand(solo, solo.players[0]), true);
    assert.equal(shouldShowPlayerHand(solo, solo.players[1]), false);

    const passPlay = createSeriesState('2h', [], makeRng(1));
    passPlay.currentPlayerIndex = 0;
    assert.equal(shouldShowPlayerHand(passPlay, passPlay.players[0]), true);
    assert.equal(shouldShowPlayerHand(passPlay, passPlay.players[1]), false);
    passPlay.debugMode = true;
    assert.equal(shouldShowPlayerHand(passPlay, passPlay.players[1]), true);
  });
});

describe('Full Period, Overtime, Dealer Rotation & Best-of-7 Series Simulation', () => {
  it('simulates complete 4-player AI games through 3+ periods and a full 7-game series without errors', () => {
    const rng = makeRng(20250624);
    const state = createSeriesState('4a', ['easy', 'medium', 'expert', 'expert'], rng);
    let gamesPlayed = 0;

    while (!state.seriesWinner && gamesPlayed < 7) {
      if (gamesPlayed > 0) resetForNextGame(state);
      let safetyTurns = 0;

      while (state.gamePhase !== 'gameOver') {
        startPeriod(state, rng);
        while (state.gamePhase === 'playing') {
          const current = state.players[state.currentPlayerIndex];
          const card = chooseAIMove(state, current.id, rng);
          assert.ok(card, 'AI must always choose a legal card');
          const res = playCard(state, current.id, card.id);
          assert.equal(res.ok, true, res.error);
          safetyTurns++;
          assert.ok(safetyTurns < 2000, 'Infinite loop guard');

          if (res.suddenDeath) break;
          if (res.needsRedeal) {
            const { dealSequence } = dealNextRound(state);
            assert.equal(dealSequence.length, 16);
          }
          if (res.periodOver) {
            const transition = finishPeriod(state);
            if (transition.status === 'gameOver') break;
          }
        }
      }

      gamesPlayed++;
      assert.equal(state.seriesHistory.length, gamesPlayed);
      assert.equal(state.seriesWins.A + state.seriesWins.B, gamesPlayed);
      assert.notEqual(state.scores.A, state.scores.B, 'Completed game must not end tied');

      // Losing team must supply the next dealer
      const losingTeam = state.lastWinnerTeam === 'A' ? 'B' : 'A';
      assert.equal(state.players[state.dealerIndex].team, losingTeam);
    }

    assert.ok(state.seriesWinner === 'A' || state.seriesWinner === 'B');
    assert.equal(state.seriesWins[state.seriesWinner], 4);
    assert.ok(gamesPlayed >= 4 && gamesPlayed <= 7);
  });

  it('prefers the losing-team player with fewest deals when assigning next game dealer', () => {
    const state = createSeriesState('1h1a_vs_2a', ['medium', 'medium', 'medium'], makeRng(10));
    state.scores = { A: 4, B: 2 };
    // Team B players are id=1 and id=3
    state.players[1].dealCount = 3;
    state.players[3].dealCount = 1;
    finalizeGame(state);
    assert.equal(state.dealerIndex, 3);
  });

  it('formats regulation and overtime period labels cleanly', () => {
    assert.equal(getPeriodLabel(1), '1');
    assert.equal(getPeriodLabel(3), '3');
    assert.equal(getPeriodLabel(4), 'OT1');
    assert.equal(getPeriodLabel(5), 'OT2');
    assert.equal(getPeriodTitle(2), 'Period 2');
    assert.equal(getPeriodTitle(4), 'Overtime 1');
  });
});
