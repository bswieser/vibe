/**
 * @file multisnake-engine.js
 * @description Pure headless ES module engine for Multi-Snake Showdown.
 * 40x40 arena, 1 Human vs 3-5 intelligent AI snakes competing for fruits and
 * dead-snake carrion segments, safe spawn placement, 2-deep input buffer preventing
 * 180-degree self-reversal, win/lose detection, deterministic RNG, and sound events.
 */

export const GRID_SIZE = 40;
export const INITIAL_SNAKE_LENGTH = 3;
export const MIN_AI_SNAKES = 3;
export const MAX_AI_SNAKES = 5;

export const SPEED_PRESETS = Object.freeze({
    normal: { id: 'normal', label: 'Normal', tickMs: 100 },
    fast: { id: 'fast', label: 'Fast', tickMs: 65 }
});

export const DIRECTIONS = Object.freeze(['up', 'down', 'left', 'right']);

export const OPPOSITE_DIR = Object.freeze({
    up: 'down',
    down: 'up',
    left: 'right',
    right: 'left'
});

export const DIR_DELTA = Object.freeze({
    up: { dx: 0, dy: -1 },
    down: { dx: 0, dy: 1 },
    left: { dx: -1, dy: 0 },
    right: { dx: 1, dy: 0 }
});

export const SNAKE_ROSTER = Object.freeze({
    human: Object.freeze({ id: 'human', name: 'YOU', color: '#22ff88', glow: 'rgba(34,255,136,0.55)' }),
    ai: Object.freeze([
        Object.freeze({ id: 'ai-1', name: 'Viper', color: '#ff3b5c', glow: 'rgba(255,59,92,0.5)' }),
        Object.freeze({ id: 'ai-2', name: 'Cobalt', color: '#38bdf8', glow: 'rgba(56,189,248,0.5)' }),
        Object.freeze({ id: 'ai-3', name: 'Solar', color: '#facc15', glow: 'rgba(250,204,21,0.5)' }),
        Object.freeze({ id: 'ai-4', name: 'Orchid', color: '#d946ef', glow: 'rgba(217,70,239,0.5)' }),
        Object.freeze({ id: 'ai-5', name: 'Tangerine', color: '#fb923c', glow: 'rgba(251,146,60,0.5)' })
    ])
});

function cellKey(x, y) {
    return `${x},${y}`;
}

function inBounds(x, y) {
    return x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE;
}

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

export class MultiSnakeEngine {
    constructor({ aiCount = 3, speed = 'normal', rng = Math.random } = {}) {
        this.rng = rng;
        this.aiCount = clamp(Number(aiCount) || 3, MIN_AI_SNAKES, MAX_AI_SNAKES);
        this.speed = SPEED_PRESETS[speed] ? speed : 'normal';
        this.events = [];
        this.reset({ startPaused: false });
    }

    get maxFruits() {
        return 5 + Math.max(0, this.aiCount - 3);
    }

    get tickMs() {
        return SPEED_PRESETS[this.speed].tickMs;
    }

    setAiCount(count) {
        this.aiCount = clamp(Number(count) || 3, MIN_AI_SNAKES, MAX_AI_SNAKES);
        return this.aiCount;
    }

    setSpeed(speedKey) {
        if (SPEED_PRESETS[speedKey]) {
            this.speed = speedKey;
        }
        return this.speed;
    }

    emit(type, payload = {}) {
        this.events.push({ type, tick: this.tick, ...payload });
    }

    consumeEvents() {
        const out = this.events;
        this.events = [];
        return out;
    }

    togglePause() {
        if (this.status !== 'PLAYING') return this.paused;
        this.paused = !this.paused;
        return this.paused;
    }

    reset({ aiCount, speed, status = 'READY' } = {}) {
        if (aiCount !== undefined) this.setAiCount(aiCount);
        if (speed !== undefined) this.setSpeed(speed);

        this.status = status; // 'READY' | 'PLAYING' | 'WON' | 'LOST'
        this.paused = false;
        this.tick = 0;
        this.snakes = [];
        this.fruits = [];
        this.deadFood = [];
        this.inputQueue = [];
        this.endMessage = '';
        this.events = [];

        // 1. Spawn Human Snake safely on left-mid facing right
        const humanStartX = Math.floor(GRID_SIZE / 4);
        const humanStartY = Math.floor(GRID_SIZE / 2);
        this.humanSnake = this._createSnake(
            SNAKE_ROSTER.human,
            true,
            [
                { x: humanStartX, y: humanStartY },
                { x: humanStartX - 1, y: humanStartY },
                { x: humanStartX - 2, y: humanStartY }
            ],
            'right'
        );
        this.snakes.push(this.humanSnake);

        // 2. Spawn 3-5 AI Snakes with guaranteed safe in-bounds body & clear runway
        for (let i = 0; i < this.aiCount; i++) {
            const profile = SNAKE_ROSTER.ai[i % SNAKE_ROSTER.ai.length];
            const spawn = this._findSafeAiSpawn(i);
            const aiSnake = this._createSnake(profile, false, spawn.segments, spawn.direction);
            this.snakes.push(aiSnake);
        }

        // 3. Populate initial fruits
        for (let i = 0; i < this.maxFruits; i++) {
            this.spawnFruit();
        }
    }

    startGame() {
        if (this.status === 'READY') {
            this.status = 'PLAYING';
            this.paused = false;
            return;
        }
        this.reset({ status: 'PLAYING' });
    }

    _createSnake(profile, isHuman, segments, direction) {
        return {
            id: profile.id,
            name: profile.name,
            color: profile.color,
            glow: profile.glow,
            isHuman,
            segments: segments.map(s => ({ x: s.x, y: s.y })),
            direction,
            isDead: false,
            growPending: 0,
            score: INITIAL_SNAKE_LENGTH * 10,
            kills: 0,
            peakLength: segments.length
        };
    }

    _buildOccupiedSet() {
        const occ = new Set();
        for (const s of this.snakes) {
            if (s.isDead) continue;
            for (const seg of s.segments) {
                occ.add(cellKey(seg.x, seg.y));
            }
        }
        return occ;
    }

    _findSafeAiSpawn(slotIndex) {
        const occ = this._buildOccupiedSet();
        const margin = 4;

        // Randomized search with runway + non-overlap guarantee
        for (let attempt = 0; attempt < 220; attempt++) {
            const dir = DIRECTIONS[Math.floor(this.rng() * DIRECTIONS.length)];
            const delta = DIR_DELTA[dir];
            const x = margin + Math.floor(this.rng() * (GRID_SIZE - margin * 2));
            const y = margin + Math.floor(this.rng() * (GRID_SIZE - margin * 2));

            const segments = [];
            let valid = true;

            // Body extends opposite to initial direction
            for (let k = 0; k < INITIAL_SNAKE_LENGTH; k++) {
                const sx = x - delta.dx * k;
                const sy = y - delta.dy * k;
                if (!inBounds(sx, sy) || occ.has(cellKey(sx, sy))) {
                    valid = false;
                    break;
                }
                segments.push({ x: sx, y: sy });
            }
            if (!valid) continue;

            // Check 4-cell forward runway & 1-cell breathing buffer around head
            for (let step = 1; step <= 4; step++) {
                const rx = x + delta.dx * step;
                const ry = y + delta.dy * step;
                if (!inBounds(rx, ry) || occ.has(cellKey(rx, ry))) {
                    valid = false;
                    break;
                }
            }
            if (!valid) continue;

            // Keep distance from existing snake heads
            for (const existing of this.snakes) {
                const eh = existing.segments[0];
                if (Math.abs(eh.x - x) + Math.abs(eh.y - y) < 6) {
                    valid = false;
                    break;
                }
            }
            if (valid) {
                return { segments, direction: dir };
            }
        }

        // Deterministic fallback anchors guaranteed in-bounds and separated
        const anchors = [
            { x: 30, y: 10, dir: 'left' },
            { x: 30, y: 30, dir: 'up' },
            { x: 10, y: 8, dir: 'down' },
            { x: 10, y: 32, dir: 'right' },
            { x: 24, y: 20, dir: 'up' }
        ];
        const a = anchors[slotIndex % anchors.length];
        const d = DIR_DELTA[a.dir];
        return {
            direction: a.dir,
            segments: [
                { x: a.x, y: a.y },
                { x: a.x - d.dx, y: a.y - d.dy },
                { x: a.x - d.dx * 2, y: a.y - d.dy * 2 }
            ]
        };
    }

    /**
     * Buffers up to 2 directional turns for the human snake, strictly preventing
     * 180-degree self-reversal even on rapid multi-key inputs within a single tick.
     */
    queueDirection(dir) {
        if (!DIR_DELTA[dir]) return false;
        if (this.humanSnake.isDead) return false;

        const refDir = this.inputQueue.length > 0
            ? this.inputQueue[this.inputQueue.length - 1]
            : this.humanSnake.direction;

        if (dir === refDir || dir === OPPOSITE_DIR[refDir]) {
            return false;
        }
        if (this.inputQueue.length >= 2) {
            // Replace second buffered turn if still non-reversing against first queued turn
            const firstDir = this.inputQueue[0];
            if (dir === firstDir || dir === OPPOSITE_DIR[firstDir]) return false;
            this.inputQueue[1] = dir;
        } else {
            this.inputQueue.push(dir);
        }
        return true;
    }

    spawnFruit() {
        const blocked = this._buildOccupiedSet();
        for (const f of this.fruits) blocked.add(cellKey(f.x, f.y));
        for (const df of this.deadFood) blocked.add(cellKey(df.x, df.y));

        for (let attempt = 0; attempt < 160; attempt++) {
            const x = Math.floor(this.rng() * GRID_SIZE);
            const y = Math.floor(this.rng() * GRID_SIZE);
            if (!blocked.has(cellKey(x, y))) {
                const fruit = { x, y };
                this.fruits.push(fruit);
                return fruit;
            }
        }
        return null;
    }

    _buildHazardLookup(excludeSnakeId = null) {
        const bodyCells = new Set();
        const tailOwnerByCell = new Map();
        const headByCell = new Map();

        for (const s of this.snakes) {
            if (s.isDead) continue;
            const len = s.segments.length;
            headByCell.set(cellKey(s.segments[0].x, s.segments[0].y), s);

            for (let i = 0; i < len; i++) {
                const seg = s.segments[i];
                const key = cellKey(seg.x, seg.y);
                const isTail = i === len - 1;
                if (s.id === excludeSnakeId && isTail && s.growPending === 0) {
                    // Own tail vacates on next tick if not growing
                    continue;
                }
                if (isTail && s.id !== excludeSnakeId) {
                    tailOwnerByCell.set(key, s);
                } else {
                    bodyCells.add(key);
                }
            }
        }
        return { bodyCells, tailOwnerByCell, headByCell };
    }

    _measureOpenSpace(startX, startY, blockedSet, limit = 24) {
        const visited = new Set([cellKey(startX, startY)]);
        const queue = [{ x: startX, y: startY }];
        let count = 0;

        while (queue.length > 0 && count < limit) {
            const cur = queue.shift();
            count++;
            for (const dir of DIRECTIONS) {
                const nx = cur.x + DIR_DELTA[dir].dx;
                const ny = cur.y + DIR_DELTA[dir].dy;
                if (!inBounds(nx, ny)) continue;
                const k = cellKey(nx, ny);
                if (visited.has(k) || blockedSet.has(k)) continue;
                visited.add(k);
                queue.push({ x: nx, y: ny });
            }
        }
        return count;
    }

    chooseAiDirection(aiSnake) {
        if (aiSnake.isDead) return aiSnake.direction;

        const head = aiSnake.segments[0];
        const opp = OPPOSITE_DIR[aiSnake.direction];
        const candidates = DIRECTIONS.filter(d => d !== opp);
        const { bodyCells, tailOwnerByCell } = this._buildHazardLookup(aiSnake.id);

        // Precompute cells adjacent to equal-or-larger opponent heads to avoid reckless head-ons
        const contestedCells = new Set();
        for (const other of this.snakes) {
            if (other.isDead || other.id === aiSnake.id) continue;
            const oh = other.segments[0];
            for (const d of DIRECTIONS) {
                contestedCells.add(cellKey(oh.x + DIR_DELTA[d].dx, oh.y + DIR_DELTA[d].dy));
            }
        }

        // Choose best target (fruit or carrion)
        let target = null;
        let bestTargetScore = Infinity;
        for (const f of this.fruits) {
            const dist = Math.abs(head.x - f.x) + Math.abs(head.y - f.y);
            if (dist < bestTargetScore) {
                bestTargetScore = dist;
                target = f;
            }
        }
        for (const df of this.deadFood) {
            // Slight preference (-1.5) for rich carrion clusters
            const dist = Math.abs(head.x - df.x) + Math.abs(head.y - df.y) - 1.5;
            if (dist < bestTargetScore) {
                bestTargetScore = dist;
                target = df;
            }
        }

        let bestDir = aiSnake.direction;
        let bestScore = -Infinity;

        for (const dir of candidates) {
            const nx = head.x + DIR_DELTA[dir].dx;
            const ny = head.y + DIR_DELTA[dir].dy;
            if (!inBounds(nx, ny)) continue;

            const k = cellKey(nx, ny);
            let tailBiteBonus = 0;
            if (bodyCells.has(k)) continue;

            const tailOwner = tailOwnerByCell.get(k);
            if (tailOwner) {
                if (aiSnake.segments.length > tailOwner.segments.length) {
                    tailBiteBonus = 22; // Valid predatory tail-bite!
                } else {
                    continue;
                }
            }

            // Evaluate open space to avoid trapping in narrow dead ends
            const openSpace = this._measureOpenSpace(nx, ny, bodyCells, 24);
            let score = openSpace * 3.5 + tailBiteBonus;

            // Penalize cells an opponent head could step onto simultaneously
            if (contestedCells.has(k)) {
                score -= 18;
            }

            // Mild wall hugging penalty to keep AI fluid in center
            if (nx === 0 || nx === GRID_SIZE - 1 || ny === 0 || ny === GRID_SIZE - 1) {
                score -= 2.5;
            }

            // Reward moving closer to chosen food/carrion target
            if (target) {
                const nextDist = Math.abs(nx - target.x) + Math.abs(ny - target.y);
                score += Math.max(0, 45 - nextDist * 1.4);
            }

            // Tiny deterministic jitter via injectable rng to break ties naturally
            score += this.rng() * 0.6;

            if (score > bestScore) {
                bestScore = score;
                bestDir = dir;
            }
        }

        return bestDir;
    }

    step() {
        if (this.status !== 'PLAYING' || this.paused) return;
        this.tick++;

        // 1. Apply buffered human direction (1 turn per tick)
        if (!this.humanSnake.isDead && this.inputQueue.length > 0) {
            const nextDir = this.inputQueue.shift();
            if (nextDir !== OPPOSITE_DIR[this.humanSnake.direction]) {
                this.humanSnake.direction = nextDir;
                this.emit('turn', { snakeId: this.humanSnake.id, direction: nextDir });
            }
        }

        // 2. AI snakes choose their directions BEFORE moving
        for (const snake of this.snakes) {
            if (!snake.isHuman && !snake.isDead) {
                snake.direction = this.chooseAiDirection(snake);
            }
        }

        // 3. Move all alive snakes simultaneously
        for (const snake of this.snakes) {
            if (snake.isDead) continue;
            const head = snake.segments[0];
            const delta = DIR_DELTA[snake.direction];
            snake.segments.unshift({ x: head.x + delta.dx, y: head.y + delta.dy });
            if (snake.growPending > 0) {
                snake.growPending--;
            } else {
                snake.segments.pop();
            }
            if (snake.segments.length > snake.peakLength) {
                snake.peakLength = snake.segments.length;
            }
        }

        // 4. Evaluate collisions across all alive snakes simultaneously
        const aliveSnakes = this.snakes.filter(s => !s.isDead);
        const toKill = new Set();
        const tailBiteGrowers = [];

        for (const snake of aliveSnakes) {
            const head = snake.segments[0];

            // 4a. Wall collision
            if (!inBounds(head.x, head.y)) {
                toKill.add(snake.id);
                continue;
            }

            // 4b. Self collision
            let selfHit = false;
            for (let i = 1; i < snake.segments.length; i++) {
                if (head.x === snake.segments[i].x && head.y === snake.segments[i].y) {
                    selfHit = true;
                    break;
                }
            }
            if (selfHit) {
                toKill.add(snake.id);
                continue;
            }

            // 4c. Collisions with other alive snakes
            for (const other of aliveSnakes) {
                if (other.id === snake.id) continue;

                // Head-on-head: mutual elimination
                const otherHead = other.segments[0];
                if (head.x === otherHead.x && head.y === otherHead.y) {
                    toKill.add(snake.id);
                    toKill.add(other.id);
                    continue;
                }

                // Head vs other body (indices 1 .. length - 2)
                let hitBody = false;
                for (let i = 1; i < other.segments.length - 1; i++) {
                    if (head.x === other.segments[i].x && head.y === other.segments[i].y) {
                        hitBody = true;
                        break;
                    }
                }
                if (hitBody) {
                    toKill.add(snake.id);
                    other.kills++;
                    continue;
                }

                // Head vs other tail tip (index length - 1)
                const otherTail = other.segments[other.segments.length - 1];
                if (head.x === otherTail.x && head.y === otherTail.y) {
                    if (snake.segments.length > other.segments.length) {
                        // Larger snake bites tail and eliminates smaller snake!
                        toKill.add(other.id);
                        tailBiteGrowers.push(snake);
                        snake.kills++;
                    } else {
                        toKill.add(snake.id);
                        other.kills++;
                    }
                }
            }
        }

        // Apply tail-bite rewards to surviving predators
        for (const predator of tailBiteGrowers) {
            if (!toKill.has(predator.id)) {
                predator.growPending += 1;
                predator.score += 30;
                this.emit('kill', { snakeId: predator.id, isHuman: predator.isHuman });
            }
        }

        // 5. Convert newly dead snakes into carrion food segments
        const existingCarrion = new Set(this.deadFood.map(df => cellKey(df.x, df.y)));
        for (const snake of aliveSnakes) {
            if (!toKill.has(snake.id)) continue;
            snake.isDead = true;
            const deathHead = snake.segments[0];
            this.emit('ai_death', {
                snakeId: snake.id,
                isHuman: snake.isHuman,
                color: snake.color,
                x: clamp(deathHead.x, 0, GRID_SIZE - 1),
                y: clamp(deathHead.y, 0, GRID_SIZE - 1)
            });

            for (const seg of snake.segments) {
                if (!inBounds(seg.x, seg.y)) continue;
                const k = cellKey(seg.x, seg.y);
                if (!existingCarrion.has(k)) {
                    existingCarrion.add(k);
                    this.deadFood.push({ x: seg.x, y: seg.y, color: snake.color });
                }
            }
            snake.segments = [];
        }

        // 6. Food & Carrion pickup for surviving snakes
        for (const snake of this.snakes) {
            if (snake.isDead) continue;
            const head = snake.segments[0];

            // Fruits (reverse loop for safe removal)
            for (let fi = this.fruits.length - 1; fi >= 0; fi--) {
                if (this.fruits[fi].x === head.x && this.fruits[fi].y === head.y) {
                    this.fruits.splice(fi, 1);
                    snake.growPending += 1;
                    snake.score += 10;
                    this.emit('eat', { snakeId: snake.id, isHuman: snake.isHuman, x: head.x, y: head.y });
                    break;
                }
            }

            // Dead-snake carrion segments
            for (let di = this.deadFood.length - 1; di >= 0; di--) {
                if (this.deadFood[di].x === head.x && this.deadFood[di].y === head.y) {
                    this.deadFood.splice(di, 1);
                    snake.growPending += 1;
                    snake.score += 15;
                    this.emit('carrion', { snakeId: snake.id, isHuman: snake.isHuman, x: head.x, y: head.y });
                    break;
                }
            }
        }

        // 7. Replenish fruits up to maxFruits
        while (this.fruits.length < this.maxFruits) {
            if (!this.spawnFruit()) break;
        }

        // 8. Win / Lose Detection
        const aliveAfter = this.snakes.filter(s => !s.isDead);
        if (this.humanSnake.isDead) {
            this.status = 'LOST';
            this.endMessage = `Eliminated! Final Score: ${this.humanSnake.score} (Peak Length ${this.humanSnake.peakLength})`;
            this.emit('lose', { score: this.humanSnake.score });
        } else if (aliveAfter.length === 1 && aliveAfter[0].isHuman) {
            this.status = 'WON';
            this.humanSnake.score += 100;
            this.endMessage = `Victory! Last Snake Standing — Score: ${this.humanSnake.score}`;
            this.emit('win', { score: this.humanSnake.score });
        }
    }

    getStandings() {
        return this.snakes
            .map(s => ({
                id: s.id,
                name: s.name,
                color: s.color,
                isHuman: s.isHuman,
                alive: !s.isDead,
                length: s.isDead ? s.peakLength : s.segments.length,
                score: s.score,
                kills: s.kills
            }))
            .sort((a, b) => {
                if (a.alive !== b.alive) return a.alive ? -1 : 1;
                if (b.length !== a.length) return b.length - a.length;
                if (b.score !== a.score) return b.score - a.score;
                return a.isHuman ? -1 : 1;
            });
    }

    getSnapshot() {
        const aliveSnakes = this.snakes.filter(s => !s.isDead);
        return {
            status: this.status,
            paused: this.paused,
            tick: this.tick,
            gridSize: GRID_SIZE,
            aiCount: this.aiCount,
            speed: this.speed,
            tickMs: this.tickMs,
            score: this.humanSnake.score,
            humanLength: this.humanSnake.isDead ? 0 : this.humanSnake.segments.length,
            humanPeakLength: this.humanSnake.peakLength,
            humanKills: this.humanSnake.kills,
            humanDirection: this.humanSnake.direction,
            aliveCount: aliveSnakes.length,
            totalSnakes: this.snakes.length,
            fruitCount: this.fruits.length,
            carrionCount: this.deadFood.length,
            endMessage: this.endMessage,
            standings: this.getStandings()
        };
    }
}
