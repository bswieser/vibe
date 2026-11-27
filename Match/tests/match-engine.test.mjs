import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    MAX_TEAMS,
    TournamentState,
    calculateStandings,
    createSeededRng,
    formatTournamentCsv,
    generateRoundRobinSchedule,
    getRoundSchedule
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

    it('generates exact N*(N-1)/2 unique pairings and exposes per-round byeTeam for odd team counts', () => {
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

            const rounds = getRoundSchedule(teams, matches);
            if (n % 2 === 1) {
                assert.equal(rounds.length, n, `Expected ${n} rounds for odd count ${n}`);
                const byeIds = new Set();
                for (const r of rounds) {
                    assert.ok(r.byeTeam && r.byeTeam.id, `Round ${r.round} should expose byeTeam for ${n} teams`);
                    // Verify byeTeam is not playing in this round
                    for (const m of r.matches) {
                        assert.notEqual(m.team1.id, r.byeTeam.id);
                        assert.notEqual(m.team2.id, r.byeTeam.id);
                        assert.equal(m.byeTeam.id, r.byeTeam.id);
                    }
                    byeIds.add(r.byeTeam.id);
                }
                assert.equal(byeIds.size, n, `Every team should receive exactly 1 BYE across ${n} rounds`);
            } else {
                for (const r of rounds) {
                    assert.equal(r.byeTeam, null, `Even count ${n} should have null byeTeam`);
                }
            }
        }
    });

    it('breaks equal win/loss ties using head-to-head record instead of alphabetical order', () => {
        const teams = [
            { id: 'a', name: 'Alpha' },
            { id: 'z', name: 'Zeta' },
            { id: 'b', name: 'Beta' },
            { id: 'g', name: 'Gamma' }
        ];
        // Alpha and Zeta both finish 2W-1L, but Zeta beat Alpha head-to-head!
        // Beta and Gamma both finish 1W-2L, and Gamma beat Beta head-to-head!
        const matches = [
            { id: 'm1', round: 1, team1: teams[0], team2: teams[1], winnerId: 'z', completed: true }, // Zeta > Alpha
            { id: 'm2', round: 1, team1: teams[2], team2: teams[3], winnerId: 'g', completed: true }, // Gamma > Beta
            { id: 'm3', round: 2, team1: teams[0], team2: teams[2], winnerId: 'a', completed: true }, // Alpha > Beta
            { id: 'm4', round: 2, team1: teams[1], team2: teams[3], winnerId: 'z', completed: true }, // Zeta > Gamma
            { id: 'm5', round: 3, team1: teams[0], team2: teams[3], winnerId: 'a', completed: true }, // Alpha > Gamma
            { id: 'm6', round: 3, team1: teams[1], team2: teams[2], winnerId: 'b', completed: true }  // Beta > Zeta
        ];

        const standings = calculateStandings(teams, matches);
        assert.equal(standings[0].team.name, 'Zeta', 'Zeta beat Alpha head-to-head and should rank #1');
        assert.equal(standings[0].rank, 1);
        assert.equal(standings[0].isTied, false);
        assert.equal(standings[1].team.name, 'Alpha');
        assert.equal(standings[1].rank, 2);
        assert.equal(standings[1].isTied, false);
        assert.equal(standings[2].team.name, 'Gamma', 'Gamma beat Beta head-to-head and should rank #3');
        assert.equal(standings[2].rank, 3);
        assert.equal(standings[3].team.name, 'Beta');
        assert.equal(standings[3].rank, 4);

        const state = new TournamentState();
        state.hydrate({ teams, matches, phase: 'active' });
        assert.equal(state.getChampion().name, 'Zeta');
        assert.equal(state.getTournamentResult().isTie, false);
    });

    it('reports co-champions and shared rank on a 3-way circular tie instead of crowning Alpha alphabetically', () => {
        const teams = [
            { id: 'a', name: 'Alpha' },
            { id: 'b', name: 'Beta' },
            { id: 'c', name: 'Gamma' }
        ];
        // Circular 1W-1L each: Alpha > Beta, Beta > Gamma, Gamma > Alpha
        const matches = [
            { id: 'm1', round: 1, team1: teams[0], team2: teams[1], winnerId: 'a', completed: true },
            { id: 'm2', round: 2, team1: teams[1], team2: teams[2], winnerId: 'b', completed: true },
            { id: 'm3', round: 3, team1: teams[2], team2: teams[0], winnerId: 'c', completed: true }
        ];

        const state = new TournamentState();
        state.hydrate({ teams, matches, phase: 'active' });

        const standings = state.getStandings();
        for (const row of standings) {
            assert.equal(row.rank, 1, `All 3 teams should share rank 1, got ${row.rank} for ${row.team.name}`);
            assert.equal(row.isTied, true, `All 3 teams should have isTied=true`);
        }

        assert.equal(state.getChampion(), null, 'getChampion() must not crown Alpha alphabetically in a 3-way tie');
        assert.equal(state.getChampions().length, 3);

        const result = state.getTournamentResult();
        assert.equal(result.complete, true);
        assert.equal(result.isTie, true);
        assert.equal(result.champion, null);
        assert.deepEqual(result.coChampions.map(t => t.name).sort(), ['Alpha', 'Beta', 'Gamma']);
    });

    it('tracks winners, toggle undo, standings, champion, serialization, CSV export, and reset', () => {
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

        const csv = formatTournamentCsv(state.teams, state.matches);
        assert.ok(csv.includes('Round BYE'));
        assert.ok(csv.includes('Alpha'));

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
