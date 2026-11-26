/**
 * @file hockey-engine.js
 * @description Pure, zero-DOM game rules, deck, dealing, scoring, series, and AI engine
 * for Hockey: The Card Game (Newfoundland / Atlantic Canadian trick-matching card game).
 */

export const SUITS = ['♥', '♦', '♣', '♠'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SPRITE_SUITS = ['c', 'd', 'h', 's']; // Row order in cards.png
export const SPRITE_RANKS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'j', 'q', 'k'];
export const SPRITE_CARD_WIDTH = 80;
export const SPRITE_CARD_HEIGHT = 110;
export const SERIES_WINS_REQUIRED = 4;
export const REGULATION_PERIODS = 3;
export const HAND_SIZE = 4;

export const GAME_MODES = {
  '1h1a': {
    label: '1 Human vs 1 AI',
    playerCount: 2,
    aiSlots: [{ name: 'AI Opponent', id: 'ai-0' }],
  },
  '2h': {
    label: '2 Humans (Pass & Play)',
    playerCount: 2,
    aiSlots: [],
  },
  '1h1a_vs_2a': {
    label: '1 Human & 1 AI vs 2 AI',
    playerCount: 4,
    aiSlots: [
      { name: 'AI Partner', id: 'ai-0' },
      { name: 'AI Opponent 1', id: 'ai-1' },
      { name: 'AI Opponent 2', id: 'ai-2' },
    ],
  },
  '2h2a': {
    label: '2 Humans vs 2 AI',
    playerCount: 4,
    aiSlots: [
      { name: 'AI Opponent 1', id: 'ai-0' },
      { name: 'AI Opponent 2', id: 'ai-1' },
    ],
  },
  '2a': {
    label: '2 AI Players (Watch)',
    playerCount: 2,
    aiSlots: [
      { name: 'AI Player 1', id: 'ai-0' },
      { name: 'AI Player 2', id: 'ai-1' },
    ],
  },
  '4a': {
    label: '4 AI Players (Watch)',
    playerCount: 4,
    aiSlots: [
      { name: 'AI Player 1', id: 'ai-0' },
      { name: 'AI Player 2', id: 'ai-1' },
      { name: 'AI Player 3', id: 'ai-2' },
      { name: 'AI Player 4', id: 'ai-3' },
    ],
  },
};

const SUIT_TO_SPRITE = { '♥': 'h', '♦': 'd', '♣': 'c', '♠': 's' };
const RANK_TO_SPRITE = { A: '1', J: 'j', Q: 'q', K: 'k' };
const RANK_NAMES = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' };
const SUIT_NAMES = { '♥': 'Hearts', '♦': 'Diamonds', '♣': 'Clubs', '♠': 'Spades' };

/**
 * Human-readable full name of a card (e.g. "Ace of Hearts").
 */
export function formatCardName(card) {
  if (!card) return '';
  const r = RANK_NAMES[card.rank] || card.rank;
  const s = SUIT_NAMES[card.suit] || card.suit;
  return `${r} of ${s}`;
}

/**
 * Pure sprite-sheet source coordinates for cards.png (80x110 grid).
 */
export function getCardSpriteCoords(card, faceUp = true) {
  if (!faceUp || !card) {
    return { sx: 0, sy: 4 * SPRITE_CARD_HEIGHT, width: SPRITE_CARD_WIDTH, height: SPRITE_CARD_HEIGHT };
  }
  const spriteSuit = SUIT_TO_SPRITE[card.suit];
  const spriteRank = RANK_TO_SPRITE[card.rank] || String(card.rank).toLowerCase();
  const suitIndex = SPRITE_SUITS.indexOf(spriteSuit);
  const rankIndex = SPRITE_RANKS.indexOf(spriteRank);

  if (rankIndex === -1 || suitIndex === -1) {
    return { sx: 0, sy: 4 * SPRITE_CARD_HEIGHT, width: SPRITE_CARD_WIDTH, height: SPRITE_CARD_HEIGHT };
  }
  return {
    sx: rankIndex * SPRITE_CARD_WIDTH,
    sy: suitIndex * SPRITE_CARD_HEIGHT,
    width: SPRITE_CARD_WIDTH,
    height: SPRITE_CARD_HEIGHT,
  };
}

/**
 * Creates a fresh 52-card standard deck in canonical order.
 */
export function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit, id: `${rank}${suit}` });
    }
  }
  return deck;
}

/**
 * Fisher-Yates shuffle returning a new shuffled array.
 */
export function shuffleDeck(cards, rng = Math.random) {
  const deck = cards.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/**
 * Builds the clockwise-ordered player roster for a given gameMode.
 * `id` is always 0..n-1 (turn order index); `seat` maps to the 4-seat board (0=bottom, 1=left, 2=top, 3=right).
 */
export function createPlayers(gameMode, aiDifficulties = []) {
  let aiIdx = 0;
  const nextDiff = () => aiDifficulties[aiIdx++] || 'medium';

  switch (gameMode) {
    case '1h1a':
      return [
        { id: 0, seat: 0, name: 'You', isHuman: true, team: 'A', hand: [], dealCount: 0 },
        { id: 1, seat: 2, name: 'AI Opponent', isHuman: false, team: 'B', hand: [], difficulty: nextDiff(), dealCount: 0 },
      ];
    case '2h':
      return [
        { id: 0, seat: 0, name: 'Player 1', isHuman: true, team: 'A', hand: [], dealCount: 0 },
        { id: 1, seat: 2, name: 'Player 2', isHuman: true, team: 'B', hand: [], dealCount: 0 },
      ];
    case '2h2a': {
      const d0 = nextDiff();
      const d1 = nextDiff();
      return [
        { id: 0, seat: 0, name: 'Human 1', isHuman: true, team: 'A', hand: [], dealCount: 0 },
        { id: 1, seat: 1, name: 'AI Opponent 1', isHuman: false, team: 'B', hand: [], difficulty: d0, dealCount: 0 },
        { id: 2, seat: 2, name: 'Human 2', isHuman: true, team: 'A', hand: [], dealCount: 0 },
        { id: 3, seat: 3, name: 'AI Opponent 2', isHuman: false, team: 'B', hand: [], difficulty: d1, dealCount: 0 },
      ];
    }
    case '2a':
      return [
        { id: 0, seat: 0, name: 'AI Player 1', isHuman: false, team: 'A', hand: [], difficulty: nextDiff(), dealCount: 0 },
        { id: 1, seat: 2, name: 'AI Player 2', isHuman: false, team: 'B', hand: [], difficulty: nextDiff(), dealCount: 0 },
      ];
    case '4a': {
      const d0 = nextDiff();
      const d1 = nextDiff();
      const d2 = nextDiff();
      const d3 = nextDiff();
      return [
        { id: 0, seat: 0, name: 'AI Player 1', isHuman: false, team: 'A', hand: [], difficulty: d0, dealCount: 0 },
        { id: 1, seat: 1, name: 'AI Player 3', isHuman: false, team: 'B', hand: [], difficulty: d2, dealCount: 0 },
        { id: 2, seat: 2, name: 'AI Player 2', isHuman: false, team: 'A', hand: [], difficulty: d1, dealCount: 0 },
        { id: 3, seat: 3, name: 'AI Player 4', isHuman: false, team: 'B', hand: [], difficulty: d3, dealCount: 0 },
      ];
    }
    case '1h1a_vs_2a':
    default: {
      const partnerDiff = nextDiff();
      const opp1Diff = nextDiff();
      const opp2Diff = nextDiff();
      return [
        { id: 0, seat: 0, name: 'You', isHuman: true, team: 'A', hand: [], dealCount: 0 },
        { id: 1, seat: 1, name: 'AI Opponent 1', isHuman: false, team: 'B', hand: [], difficulty: opp1Diff, dealCount: 0 },
        { id: 2, seat: 2, name: 'AI Partner', isHuman: false, team: 'A', hand: [], difficulty: partnerDiff, dealCount: 0 },
        { id: 3, seat: 3, name: 'AI Opponent 2', isHuman: false, team: 'B', hand: [], difficulty: opp2Diff, dealCount: 0 },
      ];
    }
  }
}

/**
 * Creates initial state for a new 7-game series.
 */
export function createSeriesState(gameMode = '1h1a_vs_2a', aiDifficulties = [], rng = Math.random) {
  const players = createPlayers(gameMode, aiDifficulties);
  const dealerIndex = Math.floor(rng() * players.length);
  const watchMode = gameMode === '2a' || gameMode === '4a';

  return {
    gameMode,
    players,
    gameInSeries: 1,
    seriesWins: { A: 0, B: 0 },
    seriesHistory: [], // Array of 'A' | 'B' for each completed game
    debugMode: watchMode,
    dealerIndex,
    currentPlayerIndex: (dealerIndex + 1) % players.length,
    deck: [],
    pot: [],
    discardPile: [],
    seenCards: [], // Publicly visible cards seen during the CURRENT period only
    scores: { A: 0, B: 0 },
    periodScores: [{ A: 0, B: 0 }, { A: 0, B: 0 }, { A: 0, B: 0 }],
    period: 1,
    isOvertime: false,
    gamePhase: 'setup', // setup | dealing | playing | periodOver | gameOver
    lastWinnerTeam: null,
    seriesWinner: null,
  };
}

/**
 * Resets per-game state while preserving players, seriesWins, seriesHistory, and dealerIndex.
 */
export function resetForNextGame(state) {
  state.players.forEach(p => { p.hand = []; });
  state.deck = [];
  state.pot = [];
  state.discardPile = [];
  state.seenCards = [];
  state.scores = { A: 0, B: 0 };
  state.periodScores = [{ A: 0, B: 0 }, { A: 0, B: 0 }, { A: 0, B: 0 }];
  state.period = 1;
  state.isOvertime = false;
  state.gamePhase = 'setup';
  state.lastWinnerTeam = null;
  state.currentPlayerIndex = (state.dealerIndex + 1) % state.players.length;
  return state;
}

/**
 * Starts a new period: resets period piles, shuffles a fresh 52-card deck,
 * deals the face-off (4 cards per player + 4 valid initial pot cards: no Jacks, no duplicate ranks).
 * Returns the exact dealSequence so a UI can animate the deal in order.
 */
export function startPeriod(state, rng = Math.random) {
  state.gamePhase = 'dealing';
  state.players.forEach(p => { p.hand = []; });
  state.pot = [];
  state.discardPile = [];
  state.seenCards = [];

  if (state.periodScores.length < state.period) {
    state.periodScores.push({ A: 0, B: 0 });
  }

  // Record that current dealer is dealing this period
  const dealer = state.players[state.dealerIndex];
  if (dealer) {
    dealer.dealCount = (dealer.dealCount || 0) + 1;
  }

  state.deck = shuffleDeck(createDeck(), rng);

  const numPlayers = state.players.length;
  const dealSequence = [];

  for (let round = 0; round < HAND_SIZE; round++) {
    for (let offset = 0; offset < numPlayers; offset++) {
      const playerIndex = (state.dealerIndex + 1 + offset) % numPlayers;
      const player = state.players[playerIndex];
      const card = state.deck.pop();
      if (card) {
        player.hand.push(card);
        dealSequence.push({ type: 'player', playerId: player.id, card });
      }
    }

    // Draw a valid initial pot card (no Jacks, no duplicate rank already in initial pot)
    let potCard = null;
    let guard = 0;
    const maxAttempts = state.deck.length * 4 + 100;
    while (state.deck.length > 0 && guard < maxAttempts) {
      guard++;
      const candidate = state.deck.pop();
      const isJack = candidate.rank === 'J';
      const isDuplicate = state.pot.some(c => c.rank === candidate.rank);
      if (!isJack && !isDuplicate) {
        potCard = candidate;
        break;
      }
      // Randomly re-insert invalid card back into remaining deck
      const insertAt = Math.floor(rng() * (state.deck.length + 1));
      state.deck.splice(insertAt, 0, candidate);
    }

    if (potCard) {
      state.pot.push(potCard);
      state.seenCards.push(potCard); // Face-up pot card is publicly visible
      dealSequence.push({ type: 'pot', card: potCard });
    }
  }

  state.currentPlayerIndex = (state.dealerIndex + 1) % numPlayers;
  state.gamePhase = 'playing';

  return { dealSequence };
}

/**
 * Evaluates the outcome of playing `card` onto `pot` (without mutating either).
 * Returns 'score' | 'breakaway' | 'add'.
 */
export function evaluatePlayOutcome(card, pot) {
  if (!card) throw new Error('evaluatePlayOutcome requires a card');
  if (card.rank === 'J') {
    return 'breakaway';
  }
  const potSize = pot.length;
  if (potSize === 0) {
    return 'add';
  }
  const topCard = pot[potSize - 1];
  if (card.rank === topCard.rank) {
    return potSize === 1 ? 'score' : 'breakaway';
  }
  return 'add';
}

/**
 * Plays `cardId` for `playerId`, enforcing turn order and updating pot, scores,
 * discardPile, seenCards, and phase transitions.
 */
export function playCard(state, playerId, cardId) {
  if (state.gamePhase !== 'playing') {
    return { ok: false, error: `Cannot play card in phase "${state.gamePhase}".` };
  }

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer || currentPlayer.id !== playerId) {
    return { ok: false, error: 'Not this player\'s turn.' };
  }

  const cardIndex = currentPlayer.hand.findIndex(c => c.id === cardId);
  if (cardIndex === -1) {
    return { ok: false, error: `Card "${cardId}" is not in player's hand.` };
  }

  const [card] = currentPlayer.hand.splice(cardIndex, 1);
  const outcome = evaluatePlayOutcome(card, state.pot);

  state.pot.push(card);
  state.seenCards.push(card);

  let clearedCards = [];
  let suddenDeath = false;
  let winnerTeam = null;
  let seriesWinner = null;

  if (outcome === 'score') {
    state.scores[currentPlayer.team]++;
    if (state.periodScores.length < state.period) {
      state.periodScores.push({ A: 0, B: 0 });
    }
    state.periodScores[state.period - 1][currentPlayer.team]++;

    clearedCards = state.pot.slice();
    state.discardPile.push(...clearedCards);
    state.pot = [];

    if (state.isOvertime) {
      suddenDeath = true;
      const fin = finalizeGame(state);
      winnerTeam = fin.winnerTeam;
      seriesWinner = fin.seriesWinner;
      return {
        ok: true,
        playerId,
        team: currentPlayer.team,
        card,
        outcome,
        clearedCards,
        suddenDeath,
        winnerTeam,
        seriesWinner,
        roundOver: false,
        needsRedeal: false,
        periodOver: false,
      };
    }
  } else if (outcome === 'breakaway') {
    clearedCards = state.pot.slice();
    state.discardPile.push(...clearedCards);
    state.pot = [];
  }

  // Turn ALWAYS proceeds clockwise to next player
  state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;

  const roundOver = state.players.every(p => p.hand.length === 0);
  const needsRedeal = roundOver && state.deck.length > 0;
  const periodOver = roundOver && state.deck.length === 0;

  if (periodOver) {
    state.gamePhase = 'periodOver';
  }

  return {
    ok: true,
    playerId,
    team: currentPlayer.team,
    card,
    outcome,
    clearedCards,
    suddenDeath: false,
    winnerTeam: null,
    seriesWinner: null,
    roundOver,
    needsRedeal,
    periodOver,
  };
}

/**
 * Deals a fresh 4-card hand to each player clockwise from the dealer's left
 * when all hands are empty and cards remain in the deck.
 */
export function dealNextRound(state) {
  const numPlayers = state.players.length;
  const dealSequence = [];

  for (let round = 0; round < HAND_SIZE; round++) {
    for (let offset = 0; offset < numPlayers; offset++) {
      const playerIndex = (state.dealerIndex + 1 + offset) % numPlayers;
      const player = state.players[playerIndex];
      if (state.deck.length > 0) {
        const card = state.deck.pop();
        player.hand.push(card);
        dealSequence.push({ type: 'player', playerId: player.id, card });
      }
    }
  }

  return { dealSequence };
}

/**
 * Finalizes a completed game: increments seriesWins, records seriesHistory,
 * picks the next dealer on the losing team (preferring the player who has dealt least).
 */
export function finalizeGame(state) {
  const winnerTeam = state.scores.A > state.scores.B ? 'A' : 'B';
  const loserTeam = winnerTeam === 'A' ? 'B' : 'A';

  state.seriesWins[winnerTeam]++;
  state.seriesHistory.push(winnerTeam);
  state.gameInSeries++;
  state.lastWinnerTeam = winnerTeam;

  // Official rule 2.2: losing team deals next game, preference to player who has dealt least
  const losingPlayers = state.players.filter(p => p.team === loserTeam);
  losingPlayers.sort((a, b) => (a.dealCount || 0) - (b.dealCount || 0));
  if (losingPlayers.length > 0) {
    state.dealerIndex = state.players.indexOf(losingPlayers[0]);
  }

  state.seriesWinner =
    state.seriesWins.A >= SERIES_WINS_REQUIRED
      ? 'A'
      : state.seriesWins.B >= SERIES_WINS_REQUIRED
      ? 'B'
      : null;

  state.gamePhase = 'gameOver';
  return { winnerTeam, seriesWinner: state.seriesWinner };
}

/**
 * Concludes a completed period (deck exhausted & all hands empty).
 * Clears remaining pot cards to discardPile and decides whether the game is over
 * or advances to the next period / Sudden Death Overtime.
 */
export function finishPeriod(state) {
  const clearedCards = state.pot.slice();
  if (clearedCards.length > 0) {
    state.discardPile.push(...clearedCards);
    state.pot = [];
  }

  if (state.period >= REGULATION_PERIODS && state.scores.A !== state.scores.B) {
    const { winnerTeam, seriesWinner } = finalizeGame(state);
    return { status: 'gameOver', winnerTeam, seriesWinner, clearedCards };
  }

  const enteringOvertime = state.period >= REGULATION_PERIODS && state.scores.A === state.scores.B;
  if (enteringOvertime) {
    state.isOvertime = true;
  }

  state.period++;
  state.dealerIndex = (state.dealerIndex + 1) % state.players.length;

  return {
    status: 'nextPeriod',
    period: state.period,
    isOvertime: state.isOvertime,
    enteringOvertime,
    clearedCards,
  };
}

/**
 * Computes how many cards of each rank are still unseen from `player`'s perspective.
 * Uses ONLY publicly seen cards in the current period (scaled by memoryFactor) + `player.hand`.
 * Never peeks at other players' hands and never double-subtracts.
 */
export function computeUnseenRankCounts(state, player, memoryFactor = 1.0) {
  const remaining = {};
  for (const rank of RANKS) {
    remaining[rank] = 4;
  }

  const seenCount = Math.floor(state.seenCards.length * Math.max(0, Math.min(1, memoryFactor)));
  for (let i = 0; i < seenCount; i++) {
    const c = state.seenCards[i];
    if (remaining[c.rank] > 0) remaining[c.rank]--;
  }

  for (const c of player.hand) {
    if (remaining[c.rank] > 0) remaining[c.rank]--;
  }

  return remaining;
}

/**
 * Chooses a legal card for an AI player without mutating `player.hand`.
 * Difficulty levels: 'easy', 'medium', 'expert'.
 */
export function chooseAIMove(state, playerId, rng = Math.random) {
  const player = state.players.find(p => p.id === playerId);
  if (!player || player.hand.length === 0) {
    return null;
  }

  const potSize = state.pot.length;
  const topCard = potSize > 0 ? state.pot[potSize - 1] : null;
  const nonJackHand = player.hand.filter(c => c.rank !== 'J');

  const scoreMove = potSize === 1 && topCard ? nonJackHand.find(c => c.rank === topCard.rank) : null;
  const breakawayMove = potSize >= 2 && topCard ? nonJackHand.find(c => c.rank === topCard.rank) : null;
  const jackMove = player.hand.find(c => c.rank === 'J') || null;

  const difficulty = player.difficulty || 'medium';

  if (difficulty === 'easy') {
    return (
      scoreMove ||
      breakawayMove ||
      jackMove ||
      player.hand[Math.floor(rng() * player.hand.length)]
    );
  }

  if (difficulty === 'medium') {
    if (scoreMove) return scoreMove;
    if (breakawayMove) return breakawayMove;
    if (jackMove && potSize >= 2) return jackMove;

    const unseen = computeUnseenRankCounts(state, player, 0.75);
    const candidates = nonJackHand.length > 0 ? nonJackHand.slice() : player.hand.slice();
    candidates.sort((a, b) => unseen[a.rank] - unseen[b.rank]);
    return candidates[0];
  }

  // Expert AI:
  // 1. Always take a guaranteed score on a 1-card pot.
  // 2. Take a natural rank-match breakaway on a 2+ card pot.
  // 3. Use a Jack aggressively on any non-empty pot (potSize >= 1) to clear the pot
  //    and force the next player (an opponent) to lead into an empty pot.
  // 4. On an empty pot (or when no match/Jack), lead the safest non-Jack card
  //    (fewest remaining unseen copies of that rank, so opponent is least likely to score).
  if (scoreMove) return scoreMove;
  if (breakawayMove) return breakawayMove;
  if (jackMove && potSize >= 1) return jackMove;

  const unseen = computeUnseenRankCounts(state, player, 1.0);
  const candidates = nonJackHand.length > 0 ? nonJackHand.slice() : player.hand.slice();
  candidates.sort((a, b) => unseen[a.rank] - unseen[b.rank]);
  return candidates[0];
}

/**
 * Determines whether a player's hand should be displayed face-up on screen.
 */
export function shouldShowPlayerHand(state, player) {
  if (state.debugMode) return true;
  if (!player.isHuman) return false;
  const humanCount = state.players.filter(p => p.isHuman).length;
  if (humanCount > 1) {
    return state.players[state.currentPlayerIndex]?.id === player.id;
  }
  return true;
}

/**
 * Formats period label ('1', '2', '3', 'OT1', 'OT2', ...).
 */
export function getPeriodLabel(periodNumber) {
  return periodNumber <= REGULATION_PERIODS
    ? String(periodNumber)
    : `OT${periodNumber - REGULATION_PERIODS}`;
}

/**
 * Formats verbose period banner text ('Period 1', 'Overtime 1').
 */
export function getPeriodTitle(periodNumber) {
  return periodNumber <= REGULATION_PERIODS
    ? `Period ${periodNumber}`
    : `Overtime ${periodNumber - REGULATION_PERIODS}`;
}
