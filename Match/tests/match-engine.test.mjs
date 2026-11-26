import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    MAX_TEAMS,
    TournamentState,
    createSeededRng,
    generateRoundRobinSchedule
} from '../match-engine.js';

describe('Match Scheduler Engine', () => {
    it('enforces team validation, duplicate prevention, rename, remove, and max 10 teams', () => {
        const state = new TournamentState(createSeededRng(1));
        assert.equal(state.addTeam('   ').ok, false);
        assert.equal(state.addTeam('Shuttlecocks').ok, true);
        assert.equal(state.addTeam('shuttlecocks').error, 'duplicate');

        const t1 = state.teams[0];
        assert.equal(state.renameTeam(t1.id, 'Smashers').ok, true);
        assert.equal(state.teams[0].name, 'Smashers');

        for (let i = 2; i <= MAX_TEAMS; i++) {
            assert.equal(state.addTeam(`Team ${i}`).ok, true);
        }
        assert.equal(state.addTeam('Team 11').error, 'limit');

        assert.equal(state.removeTeam(t1.id), true);
        assert.equal(state.teams.length, MAX_TEAMS - 1);
    });

    it('generates exact N*(N-1)/2 unique pairings for both even and odd counts (2..10)', () => {
        for (let n = 2; n <= MAX_TEAMS; n++) {
            const teams = Array.from({ length: n }, (_, i) => ({ id: `t${i}`, name: `Team ${i}` }));
            const matches = generateRoundRobinSchedule(teams, createSeededRng(n * 17));
            const expected = (n * (n - 1)) / 2;
            assert.equal(matches.length, expected, `Expected ${expected} matches for ${n} teams`);

            const seenPairs = new Set();
            for (const m of matches) {
                assert.notEqual(m.team1.id, m.team2.id);
                assert.notEqual(m.team1.id, 'bye');
                assert.notEqual(m.team2.id, 'bye');
                const key = [m.team1.id, m.team2.id].sort().join('::');
                assert.equal(seenPairs.has(key), false, `Duplicate pairing ${key} for ${n} teams`);
                seenPairs.add(key);
            }
        }
    });

    it('tracks winners, toggle undo, standings, champion, serialization, and reset', () => {
        let seq = 1;
        const state = new TournamentState(createSeededRng(42), p => `${p}_${seq++}`);
        state.addTeam('Alpha');
        state.addTeam('Beta');
        state.addTeam('Gamma');

        assert.equal(state.startTournament().ok, true);
        assert.equal(state.phase, 'active');
        assert.equal(state.matches.length, 3);
        assert.equal(state.isComplete(), false);

        // Toggle winner ON then OFF
        const m0 = state.matches[0];
        assert.equal(state.toggleMatchWinner(m0.id, m0.team1.id), true);
        assert.equal(m0.completed, true);
        assert.equal(state.toggleMatchWinner(m0.id, m0.team1.id), true);
        assert.equal(m0.completed, false);

        // Make Alpha win all its matches
        const alphaId = state.teams.find(t => t.name === 'Alpha').id;
        for (const m of state.matches) {
            const winner = (m.team1.id === alphaId || m.team2.id === alphaId) ? alphaId : m.team1.id;
            state.toggleMatchWinner(m.id, winner);
        }

        assert.equal(state.isComplete(), true);
        assert.equal(state.getChampion().name, 'Alpha');

        const standings = state.getStandings();
        assert.equal(standings[0].team.name, 'Alpha');
        assert.equal(standings[0].wins, 2);
        assert.equal(standings[0].losses, 0);

        // Serialize & Hydrate roundtrip
        const restored = new TournamentState();
        restored.hydrate(state.serialize());
        assert.equal(restored.isComplete(), true);
        assert.equal(restored.getChampion().name, 'Alpha');

        // Reset returns to setup while keeping teams
        state.resetTournament();
        assert.equal(state.phase, 'setup');
        assert.equal(state.matches.length, 0);
        assert.equal(state.teams.length, 3);
    });
});
