import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { VelocityState, buildPrompt } from '../velocity-engine.js';

describe('Project Velocity Engine', () => {
    it('merges raw market data into selected prompt templates', () => {
        const prompt = buildPrompt('deep-dive', 'AAPL +3.2% vol 2x');
        assert.ok(prompt.includes('trade strategist'));
        assert.ok(prompt.includes('AAPL +3.2% vol 2x'));
    });

    it('supports watchlist add, BUY/SELL status toggle, remove, and serialization', () => {
        const state = new VelocityState();
        const initialCount = state.watchlist.length;
        assert.equal(state.addTicker({ ticker: '  ' }).ok, false);

        const added = state.addTicker({ ticker: 'nvda', status: 'WATCHING', entry: '$120', target: '$140' });
        assert.equal(added.ok, true);
        assert.equal(added.item.ticker, 'NVDA');
        assert.equal(state.watchlist.length, initialCount + 1);

        const toggled = state.togglePosition(added.item.id);
        assert.equal(toggled.status, 'ACTIVE');
        assert.equal(state.togglePosition(added.item.id).status, 'WATCHING');

        const restored = new VelocityState();
        restored.hydrate(state.serialize());
        assert.equal(restored.watchlist.length, initialCount + 1);
        assert.equal(restored.removeTicker(added.item.id), true);
        assert.equal(restored.watchlist.length, initialCount);
    });
});
