/**
 * @file Match/match-engine.js
 * @description Pure headless Round-Robin Tournament Scheduler & Standings Engine.
 * Zero DOM dependencies — runnable in browsers (ES modules) and Node.js tests.
 */

export const MAX_TEAMS = 10;
export const STORAGE_KEY = 'badminton_scheduler_v1';

export function createSeededRng(seed = 1) {
    let s = (seed >>> 0) || 1;
    return () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function shuffleFisherYates(items, rng = Math.random) {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function defaultIdGenerator(prefix = 'id') {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * Generates a single round-robin schedule using the Circle Method.
 * Every team plays every other team exactly once.
 */
export function generateRoundRobinSchedule(teams, rng = Math.random, idGen = defaultIdGenerator) {
    if (!Array.isArray(teams) || teams.length < 2) {
        throw new Error('Need at least 2 teams to generate a round-robin schedule.');
    }

    const shuffled = shuffleFisherYates(teams, rng);
    if (shuffled.length % 2 !== 0) {
        shuffled.push({ id: 'bye', name: 'BYE' });
    }

    const numTeams = shuffled.length;
    const rounds = numTeams - 1;
    const matchesPerRound = numTeams / 2;
    const matches = [];

    for (let round = 0; round < rounds; round++) {
        for (let i = 0; i < matchesPerRound; i++) {
            const home = shuffled[i];
            const away = shuffled[numTeams - 1 - i];
            if (home.id !== 'bye' && away.id !== 'bye') {
                matches.push({
                    id: idGen('match'),
                    team1: { ...home },
                    team2: { ...away },
                    winnerId: null,
                    completed: false,
                    round: round + 1
                });
            }
        }
        shuffled.splice(1, 0, shuffled.pop());
    }

    return matches;
}

export function calculateStandings(teams, matches) {
    const standings = {};
    for (const t of teams) {
        standings[t.id] = { team: t, played: 0, wins: 0, losses: 0 };
    }

    for (const m of matches) {
        if (m.completed && m.winnerId && standings[m.team1.id] && standings[m.team2.id]) {
            standings[m.team1.id].played++;
            standings[m.team2.id].played++;
            if (m.winnerId === m.team1.id) {
                standings[m.team1.id].wins++;
                standings[m.team2.id].losses++;
            } else if (m.winnerId === m.team2.id) {
                standings[m.team2.id].wins++;
                standings[m.team1.id].losses++;
            }
        }
    }

    return Object.values(standings).sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        if (a.losses !== b.losses) return a.losses - b.losses;
        return a.team.name.localeCompare(b.team.name);
    });
}

export class TournamentState {
    constructor(rng = Math.random, idGen = defaultIdGenerator) {
        this.rng = rng;
        this.idGen = idGen;
        this.teams = [];
        this.matches = [];
        this.phase = 'setup'; // 'setup' | 'active'
    }

    addTeam(rawName) {
        if (this.teams.length >= MAX_TEAMS) {
            return { ok: false, error: 'limit', message: `You can only add up to ${MAX_TEAMS} teams.` };
        }
        const name = (rawName || '').trim();
        if (!name) {
            return { ok: false, error: 'empty', message: 'Team name cannot be empty.' };
        }
        if (this.teams.some(t => t.name.toLowerCase() === name.toLowerCase())) {
            return { ok: false, error: 'duplicate', message: 'A team with this name already exists.' };
        }
        const team = { id: this.idGen('team'), name };
        this.teams.push(team);
        return { ok: true, team };
    }

    removeTeam(id) {
        const before = this.teams.length;
        this.teams = this.teams.filter(t => t.id !== id);
        return this.teams.length < before;
    }

    renameTeam(id, rawName) {
        const name = (rawName || '').trim();
        if (!name) {
            return { ok: false, error: 'empty', message: 'Team name cannot be empty.' };
        }
        if (this.teams.some(t => t.id !== id && t.name.toLowerCase() === name.toLowerCase())) {
            return { ok: false, error: 'duplicate', message: 'Another team with this name already exists.' };
        }
        const team = this.teams.find(t => t.id === id);
        if (!team) return { ok: false, error: 'not_found', message: 'Team not found.' };
        team.name = name;
        return { ok: true, team };
    }

    startTournament() {
        if (this.teams.length < 2) {
            return { ok: false, error: 'min_teams', message: 'Need at least 2 teams to play.' };
        }
        this.matches = generateRoundRobinSchedule(this.teams, this.rng, this.idGen);
        this.phase = 'active';
        return { ok: true, matches: this.matches };
    }

    toggleMatchWinner(matchId, winnerId) {
        const match = this.matches.find(m => m.id === matchId);
        if (!match) return false;
        if (winnerId !== match.team1.id && winnerId !== match.team2.id) return false;

        if (match.winnerId === winnerId) {
            match.winnerId = null;
            match.completed = false;
        } else {
            match.winnerId = winnerId;
            match.completed = true;
        }
        return true;
    }

    resetTournament() {
        this.matches = [];
        this.phase = 'setup';
    }

    getStandings() {
        return calculateStandings(this.teams, this.matches);
    }

    isComplete() {
        return this.matches.length > 0 && this.matches.every(m => m.completed);
    }

    getChampion() {
        if (!this.isComplete()) return null;
        const standings = this.getStandings();
        return standings.length > 0 ? standings[0].team : null;
    }

    serialize() {
        return JSON.stringify({
            teams: this.teams,
            matches: this.matches,
            phase: this.phase
        });
    }

    hydrate(jsonOrObj) {
        const data = typeof jsonOrObj === 'string' ? JSON.parse(jsonOrObj) : jsonOrObj;
        if (!data || typeof data !== 'object') return;
        if (Array.isArray(data.teams)) this.teams = data.teams;
        if (Array.isArray(data.matches)) this.matches = data.matches;
        if (data.phase === 'setup' || data.phase === 'active') this.phase = data.phase;
    }
}
