const delay = ms => new Promise(res => setTimeout(res, ms));

class HockeyGame {
    constructor(players, gameType) {
        this.players = players.map(p => ({
            ...p,
            hand: [] 
        }));
        this.gameType = gameType;
        this.deck = [];
        this.pot = [];
        this.discardPile = [];
        this.playedCards = [];
        this.currentPlayerIndex = 0;
        this.dealerIndex = Math.floor(Math.random() * this.players.length);
        this.scores = { 'A': 0, 'B': 0 };
        this.periodScores = [{ A: 0, B: 0 }, { A: 0, B: 0 }, { A: 0, B: 0 }];
        this.gamePhase = 'setup';
        this.period = 1;
        this.isOvertime = false;

        this.config = {
            suits: ['♥', '♦', '♣', '♠'],
            ranks: ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'],
        };
    }

    getStateForPlayer(socketId) {
        const playersSanitized = this.players.map(p => {
            const isCurrentClient = p.socketId === socketId;
            return {
                id: p.socketId,
                name: p.username,
                team: p.team,
                isHuman: p.isHuman,
                // If it's the current client, send the full hand. Otherwise, send the hand size.
                hand: isCurrentClient ? p.hand : p.hand.length 
            };
        });

        return {
            players: playersSanitized,
            pot: this.pot,
            currentPlayerIndex: this.currentPlayerIndex,
            dealerIndex: this.dealerIndex,
            scores: this.scores,
            periodScores: this.periodScores,
            gamePhase: this.gamePhase,
            period: this.period,
            isOvertime: this.isOvertime,
            deckSize: this.deck.length
        };
    }

    startPeriod() {
        this.gamePhase = 'dealing';
        this.pot = [];
        this.playedCards.push(...this.discardPile);
        this.discardPile = [];
        this.createAndShuffleDeck();
        this.dealFaceOff();
        this.gamePhase = 'playing';
        this.currentPlayerIndex = (this.dealerIndex + 1) % this.players.length;
    }

    createAndShuffleDeck() {
        this.deck = [];
        for (const suit of this.config.suits) {
            for (const rank of this.config.ranks) {
                this.deck.push({ rank, suit, id: `${rank}${suit}` });
            }
        }
        for (let i = this.deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
        }
    }
    
    drawCardFromDeck() {
        const card = this.deck.pop();
        if(card) this.playedCards.push(card);
        return card;
    }

    dealFaceOff() {
        const numPlayers = this.players.length;
        for (let i = 0; i < 4; i++) {
            for (let j = 0; j < numPlayers; j++) {
                const playerIndex = (this.dealerIndex + 1 + j) % numPlayers;
                const player = this.players[playerIndex];
                const card = this.drawCardFromDeck();
                if (card && player && player.hand) {
                    player.hand.push(card);
                }
            }
            let cardForPot, isValid = false;
            while (!isValid && this.deck.length > 0) {
                cardForPot = this.drawCardFromDeck();
                if (cardForPot.rank !== 'J' && !this.pot.some(c => c.rank === cardForPot.rank)) {
                    isValid = true;
                } else {
                    this.deck.splice(Math.floor(Math.random() * (this.deck.length + 1)), 0, cardForPot);
                    this.playedCards = this.playedCards.filter(c => c.id !== cardForPot.id);
                }
            }
            if(isValid) this.pot.push(cardForPot);
        }
    }

    /**
     * NEW METHOD
     * Determines the best card for an AI to play based on the current game state.
     * @returns {object|null} The card object the AI should play, or null if it's not an AI's turn.
     */
    getAIMove() {
        const player = this.players[this.currentPlayerIndex];
        if (!player || player.isHuman) {
            return null;
        }
    
        const potSize = this.pot.length;
        const topCard = potSize > 0 ? this.pot[potSize - 1] : null;
    
        // AI decision logic (ported from client-side)
        const scoreMove = potSize === 1 ? player.hand.find(c => c.rank === topCard.rank) : null;
        const breakawayMove = potSize >= 2 ? player.hand.find(c => c.rank === topCard.rank) : null;
        const jackMove = player.hand.find(c => c.rank === 'J');
    
        // This simplified logic can be expanded with your difficulty variations
        const selectedCard = scoreMove || breakawayMove || jackMove || player.hand[0];
    
        return selectedCard;
    }

    processMove(playerId, cardId) {
        const player = this.players[this.currentPlayerIndex];
        // For AI moves, the playerId might be the AI's generated ID.
        if (player.isHuman && player.socketId !== playerId) {
            return { error: "Not your turn." };
        }

        const cardIndex = player.hand.findIndex(c => c.id === cardId);
        if (cardIndex === -1) {
            return { error: "Card not in hand." };
        }
        
        const [cardPlayed] = player.hand.splice(cardIndex, 1);
        
        const potSize = this.pot.length;
        const topCard = potSize > 0 ? this.pot[potSize - 1] : null;
        let outcome = 'add';

        if (cardPlayed.rank === 'J') {
            outcome = 'breakaway';
        } else if (potSize === 1 && cardPlayed.rank === topCard.rank) {
            outcome = 'score';
        } else if (potSize >= 2 && cardPlayed.rank === topCard.rank) {
            outcome = 'breakaway';
        }

        this.pot.push(cardPlayed);

        if (outcome === 'score' || outcome === 'breakaway') {
            if (outcome === 'score') {
                this.scores[player.team]++;
                if (this.periodScores.length < this.period) {
                    this.periodScores.push({A: 0, B: 0});
                }
                this.periodScores[this.period - 1][player.team]++;
            }
            this.discardPile.push(...this.pot);
            this.pot = [];
        }

        this.currentPlayerIndex = (this.currentPlayerIndex + 1) % this.players.length;
        
        // This is a placeholder for game-ending logic
        if (this.scores.A >= 5 || this.scores.B >= 5) {
            this.gamePhase = 'gameOver';
            const winnerTeam = this.scores.A > this.scores.B ? 'A' : 'B';
            return { event: 'game-over', winnerTeam: winnerTeam };
        }
        
        return { event: 'move-successful' };
    }
}

module.exports = HockeyGame;
