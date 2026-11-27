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
 * For odd team counts, each match in a round also records that round's `byeTeam`.
 */
export function generateRoundRobinSchedule(teams, rng = Math.random, idGen = defaultIdGenerator) {
    if (!Array.isArray(teams) || teams.length < 2) {
        throw new Error('Need at least 2 teams to generate a round-robin schedule.');
    }

    const shuffled = shuffleFisherYates(teams, rng);
    const hasBye = shuffled.length % 2 !== 0;
    if (hasBye) {
        shuffled.push({ id: 'bye', name: 'BYE' });
    }

    const numTeams = shuffled.length;
    const rounds = numTeams - 1;
    const matchesPerRound = numTeams / 2;
    const matches = [];

    for (let round = 0; round < rounds; round++) {
        let byeTeam = null;
        const roundMatches = [];

        for (let i = 0; i < matchesPerRound; i++) {
            const home = shuffled[i];
            const away = shuffled[numTeams - 1 - i];
            if (home.id === 'bye') {
                byeTeam = { ...away };
            } else if (away.id === 'bye') {
                byeTeam = { ...home };
            } else {
                roundMatches.push({
                    id: idGen('match'),
                    team1: { ...home },
                    team2: { ...away },
                    winnerId: null,
                    completed: false,
                    round: round + 1,
                    byeTeam: null
                });
            }
        }

        if (byeTeam) {
            for (const m of roundMatches) {
                m.byeTeam = { ...byeTeam };
            }
        }

        matches.push(...roundMatches);
        shuffled.splice(1, 0, shuffled.pop());
    }

    return matches;
}

/**
 * Groups matches by round number and computes each round's `byeTeam`
 * (falling back to inferring the resting team for odd team counts if legacy data omitted `byeTeam`).
 */
export function getRoundSchedule(teams, matches) {
    const byRound = new Map();
    for (const m of matches) {
        if (!byRound.has(m.round)) {
            byRound.set(m.round, { round: m.round, matches: [], byeTeam: m.byeTeam || null });
        }
        const entry = byRound.get(m.round);
        entry.matches.push(m);
        if (!entry.byeTeam && m.byeTeam) {
            entry.byeTeam = m.byeTeam;
        }
    }

    const rounds = Array.from(byRound.values()).sort((a, b) => a.round - b.round);

    if (Array.isArray(teams) && teams.length % 2 === 1) {
        for (const r of rounds) {
            if (!r.byeTeam) {
                const playing = new Set();
                for (const m of r.matches) {
                    playing.add(m.team1.id);
                    playing.add(m.team2.id);
                }
                const resting = teams.filter(t => !playing.has(t.id));
                if (resting.length === 1) {
                    r.byeTeam = { ...resting[0] };
                }
            }
        }
    }

    return rounds;
}

/**
 * Recursively resolves a tied group of rows using head-to-head record among the tied teams.
 * Returns an array of groups (each group contains 1 team if cleanly broken, or 2+ genuinely tied teams).
 */
function resolveTiedGroup(group, completedMatches) {
    if (group.length <= 1) return [group];

    const ids = new Set(group.map(r => r.team.id));
    const h2h = new Map();
    for (const r of group) {
        h2h.set(r.team.id, { wins: 0, losses: 0, played: 0 });
    }

    for (const m of completedMatches) {
        if (ids.has(m.team1.id) && ids.has(m.team2.id)) {
            const s1 = h2h.get(m.team1.id);
            const s2 = h2h.get(m.team2.id);
            s1.played++;
            s2.played++;
            if (m.winnerId === m.team1.id) {
                s1.wins++;
                s2.losses++;
            } else if (m.winnerId === m.team2.id) {
                s2.wins++;
                s1.losses++;
            }
        }
    }

    // Group by head-to-head (wins desc, losses asc)
    const buckets = new Map();
    for (const r of group) {
        const rec = h2h.get(r.team.id);
        const key = `${rec.wins}:${rec.losses}`;
        if (!buckets.has(key)) {
            buckets.set(key, { wins: rec.wins, losses: rec.losses, rows: [] });
        }
        buckets.get(key).rows.push(r);
    }

    // No split occurred — this group remains genuinely tied
    if (buckets.size === 1) {
        const sortedStable = [...group].sort((a, b) => a.team.name.localeCompare(b.team.name));
        return [sortedStable];
    }

    const orderedBuckets = Array.from(buckets.values()).sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        return a.losses - b.losses;
    });

    const result = [];
    for (const bucket of orderedBuckets) {
        if (bucket.rows.length > 1) {
            result.push(...resolveTiedGroup(bucket.rows, completedMatches));
        } else {
            result.push(bucket.rows);
        }
    }
    return result;
}

/**
 * Calculates standings sorted by Wins desc -> Losses asc -> Head-to-Head among tied teams.
 * Teams that remain tied after head-to-head share the same `rank` and have `isTied: true`.
 */
export function calculateStandings(teams, matches) {
    const standings = {};
    for (const t of teams) {
        standings[t.id] = { team: t, played: 0, wins: 0, losses: 0, rank: 1, isTied: false };
    }

    const completedMatches = [];
    for (const m of matches) {
        if (m.completed && m.winnerId && standings[m.team1.id] && standings[m.team2.id]) {
            completedMatches.push(m);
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

    // Group by primary record (wins, losses)
    const primaryGroups = new Map();
    for (const row of Object.values(standings)) {
        const key = `${row.wins}:${row.losses}`;
        if (!primaryGroups.has(key)) {
            primaryGroups.set(key, { wins: row.wins, losses: row.losses, rows: [] });
        }
        primaryGroups.get(key).rows.push(row);
    }

    const orderedPrimary = Array.from(primaryGroups.values()).sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        return a.losses - b.losses;
    });

    const ranked = [];
    let currentRank = 1;
    for (const group of orderedPrimary) {
        const subGroups = resolveTiedGroup(group.rows, completedMatches);
        for (const sub of subGroups) {
            const isTied = sub.length > 1;
            for (const row of sub) {
                ranked.push({
                    ...row,
                    rank: currentRank,
                    isTied
                });
            }
            currentRank += sub.length;
        }
    }

    return ranked;
}

function escapeCsvCell(val) {
    const str = String(val ?? '');
    if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

export function formatTournamentCsv(teams, matches) {
    const rounds = getRoundSchedule(teams, matches);
    const standings = calculateStandings(teams, matches);
    const lines = ['Section,Round,Match,Team 1,Team 2,Winner,Status,Round BYE'];
    let matchNum = 1;
    for (const r of rounds) {
        const byeName = r.byeTeam ? r.byeTeam.name : '';
        for (const m of r.matches) {
            const winnerName = m.winnerId === m.team1.id ? m.team1.name : (m.winnerId === m.team2.id ? m.team2.name : '');
            lines.push([
                'Match',
                r.round,
                matchNum++,
                m.team1.name,
                m.team2.name,
                winnerName,
                m.completed ? 'Played' : 'Pending',
                byeName
            ].map(escapeCsvCell).join(','));
        }
    }
    lines.push('');
    lines.push('Section,Rank,Tied,Team,Played,Wins,Losses');
    for (const row of standings) {
        lines.push([
            'Standing',
            row.rank,
            row.isTied ? 'Yes' : 'No',
            row.team.name,
            row.played,
            row.wins,
            row.losses
        ].map(escapeCsvCell).join(','));
    }
    return lines.join('\n');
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

    getRounds() {
        return getRoundSchedule(this.teams, this.matches);
    }

    getStandings() {
        return calculateStandings(this.teams, this.matches);
    }

    isComplete() {
        return this.matches.length > 0 && this.matches.every(m => m.completed);
    }

    getTournamentResult() {
        const standings = this.getStandings();
        const complete = this.isComplete();
        if (!complete || standings.length === 0) {
            return { complete, champion: null, coChampions: [], isTie: false, standings };
        }
        const top = standings.filter(row => row.rank === 1);
        if (top.length === 1) {
            return {
                complete: true,
                champion: top[0].team,
                coChampions: [],
                isTie: false,
                standings
            };
        }
        return {
            complete: true,
            champion: null,
            coChampions: top.map(r => r.team),
            isTie: true,
            standings
        };
    }

    getChampions() {
        const result = this.getTournamentResult();
        if (!result.complete) return [];
        return result.isTie ? result.coChampions : (result.champion ? [result.champion] : []);
    }

    getChampion() {
        return this.getTournamentResult().champion;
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
