/**
 * @file StigmergySwarm/swarm-engine.js
 * @description Headless 450-ant heterogeneous Scout vs Recruit Liquid Time-Constant (LTC)
 * ODE stigmergy swarm simulation with BFS Queen's Concentric Aura and directional pheromone grids.
 * Zero DOM dependencies.
 */

export const WIDTH = 800;
export const HEIGHT = 600;
export const GRID_SIZE = 4;
export const COLS = Math.floor(WIDTH / GRID_SIZE);
export const ROWS = Math.floor(HEIGHT / GRID_SIZE);

export const NUM_ANTS = 450;
export const SENSOR_DIST = 15;
export const SENSOR_ANGLE = Math.PI / 5;
export const SPEED = 2.0;

export const SEARCH_DECAY = 0.996;
export const FOOD_DECAY = 0.994;
export const DEAD_DECAY = 0.985;
export const MAX_SIGNAL = 2500;
export const MAX_AURA = 10000;
export const SCOUT_RATIO = 0.20;

export const DEFAULT_OBSTACLES = Object.freeze([
    Object.freeze({ x: 250, y: 0, width: 30, height: 350 }),
    Object.freeze({ x: 520, y: 250, width: 30, height: 350 })
]);

export const DEFAULT_FOOD_SOURCES = Object.freeze([
    Object.freeze({ x: 120, y: 120, radius: 25, amount: 8000 }),
    Object.freeze({ x: 680, y: 480, radius: 20, amount: 6000 })
]);

export function getGridIndex(x, y, cols = COLS, rows = ROWS, gridSize = GRID_SIZE) {
    const col = Math.floor(x / gridSize);
    const row = Math.floor(y / gridSize);
    if (col < 0 || col >= cols || row < 0 || row >= rows) return -1;
    return row * cols + col;
}

export function dropTrail(grid, dirXGrid, dirYGrid, cx, cy, val, dirX, dirY, cols = COLS, rows = ROWS) {
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            if (Math.abs(dx) + Math.abs(dy) > 1) continue;
            const c = cx + dx;
            const r = cy + dy;
            if (c >= 0 && c < cols && r >= 0 && r < rows) {
                const i = r * cols + c;
                if (val > grid[i]) {
                    grid[i] = val;
                    if (dirXGrid && dirYGrid) {
                        dirXGrid[i] = dirX;
                        dirYGrid[i] = dirY;
                    }
                }
            }
        }
    }
}

export class StigmergySwarmSimulation {
    constructor({ rng = Math.random, numAnts = NUM_ANTS } = {}) {
        this.rng = rng;
        this.width = WIDTH;
        this.height = HEIGHT;
        this.gridSize = GRID_SIZE;
        this.cols = COLS;
        this.rows = ROWS;
        this.numAnts = numAnts;

        this.obstacles = DEFAULT_OBSTACLES.map(o => ({ ...o }));
        this.nest = { x: WIDTH / 2, y: HEIGHT / 2, radius: 30 };

        const cellCount = COLS * ROWS;
        this.homePheromones = new Float32Array(cellCount);
        this.foodPheromones = new Float32Array(cellCount);
        this.deadPheromones = new Float32Array(cellCount);
        this.nestAura = new Float32Array(cellCount);
        this.homeDirX = new Float32Array(cellCount);
        this.homeDirY = new Float32Array(cellCount);
        this.foodDirX = new Float32Array(cellCount);
        this.foodDirY = new Float32Array(cellCount);

        this.ants = [];
        this.foodSources = [];
        this.foodCollected = 0;
        this.activeCount = 0;
        this.frameCount = 0;

        this.reset();
    }

    /** Compute BFS Queen's Concentric Aura flooding outward around obstacles. */
    calculateNestAura() {
        this.nestAura.fill(0);
        const q = [];
        const nestCol = Math.floor(this.nest.x / this.gridSize);
        const nestRow = Math.floor(this.nest.y / this.gridSize);

        if (nestCol < 0 || nestCol >= this.cols || nestRow < 0 || nestRow >= this.rows) return;

        const startIdx = nestRow * this.cols + nestCol;
        this.nestAura[startIdx] = MAX_AURA;
        q.push({ c: nestCol, r: nestRow, val: MAX_AURA });

        const isWall = new Uint8Array(this.cols * this.rows);
        for (let o = 0; o < this.obstacles.length; o++) {
            const obs = this.obstacles[o];
            const sc = Math.max(0, Math.floor(obs.x / this.gridSize));
            const ec = Math.min(this.cols, Math.floor((obs.x + obs.width) / this.gridSize));
            const sr = Math.max(0, Math.floor(obs.y / this.gridSize));
            const er = Math.min(this.rows, Math.floor((obs.y + obs.height) / this.gridSize));
            for (let r = sr; r < er; r++) {
                for (let c = sc; c < ec; c++) {
                    isWall[r * this.cols + c] = 1;
                }
            }
        }

        let head = 0;
        while (head < q.length) {
            const curr = q[head++];
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (dx === 0 && dy === 0) continue;
                    const nc = curr.c + dx;
                    const nr = curr.r + dy;
                    if (nc >= 0 && nc < this.cols && nr >= 0 && nr < this.rows) {
                        const nIdx = nr * this.cols + nc;
                        if (isWall[nIdx]) continue;

                        const distDrop = (dx === 0 || dy === 0) ? 10 : 14;
                        const newVal = curr.val - distDrop;
                        if (newVal > this.nestAura[nIdx]) {
                            this.nestAura[nIdx] = newVal;
                            q.push({ c: nc, r: nr, val: newVal });
                        }
                    }
                }
            }
        }
    }

    reset() {
        const rng = this.rng;
        this.ants = Array.from({ length: this.numAnts }, (_, i) => ({
            id: i,
            x: this.nest.x + (rng() - 0.5) * 10,
            y: this.nest.y + (rng() - 0.5) * 10,
            angle: rng() * Math.PI * 2,
            steer: 0,
            mode: 'FORAGING',
            role: rng() < SCOUT_RATIO ? 'SCOUT' : 'RECRUIT',
            energy: 100,
            hasFood: false,
            stepsFromNest: 0,
            stepsFromFood: 0,
            sharingEnergy: 0,
            communicating: 0,
            lastHomePhero: 0,
            lastFoodPhero: 0,
            spawnDelay: i * 2
        }));

        this.foodSources = DEFAULT_FOOD_SOURCES.map(f => ({ ...f }));
        this.homePheromones.fill(0);
        this.foodPheromones.fill(0);
        this.deadPheromones.fill(0);
        this.homeDirX.fill(0);
        this.homeDirY.fill(0);
        this.foodDirX.fill(0);
        this.foodDirY.fill(0);
        this.foodCollected = 0;
        this.activeCount = 0;
        this.frameCount = 0;

        this.calculateNestAura();
    }

    addFoodSource(x, y, radius = 25, amount = 5000) {
        const clampedX = Math.max(0, Math.min(this.width, x));
        const clampedY = Math.max(0, Math.min(this.height, y));
        const food = { x: clampedX, y: clampedY, radius, amount };
        this.foodSources.push(food);
        return food;
    }

    /** Advance the entire swarm and pheromone grids by one simulation tick. */
    step() {
        const rng = this.rng;

        // 1. PHEROMONE EVAPORATION
        for (let i = 0; i < this.homePheromones.length; i++) {
            this.homePheromones[i] *= SEARCH_DECAY;
            this.foodPheromones[i] *= FOOD_DECAY;
            this.deadPheromones[i] *= DEAD_DECAY;
        }

        // Clear pheromones inside solid obstacles
        for (let o = 0; o < this.obstacles.length; o++) {
            const obs = this.obstacles[o];
            const startCol = Math.max(0, Math.floor(obs.x / this.gridSize));
            const endCol = Math.min(this.cols, Math.floor((obs.x + obs.width) / this.gridSize));
            const startRow = Math.max(0, Math.floor(obs.y / this.gridSize));
            const endRow = Math.min(this.rows, Math.floor((obs.y + obs.height) / this.gridSize));
            for (let r = startRow; r < endRow; r++) {
                for (let c = startCol; c < endCol; c++) {
                    const idx = r * this.cols + c;
                    this.homePheromones[idx] = 0;
                    this.foodPheromones[idx] = 0;
                    this.deadPheromones[idx] = 0;
                }
            }
        }

        const nestIdx = getGridIndex(this.nest.x, this.nest.y);
        if (nestIdx !== -1) this.homePheromones[nestIdx] = MAX_SIGNAL;

        let activeCount = 0;

        for (let i = 0; i < this.ants.length; i++) {
            const ant = this.ants[i];

            if (ant.spawnDelay > 0) {
                ant.spawnDelay--;
                continue;
            }

            if (ant.energy <= 0) continue;
            activeCount++;

            ant.energy -= 0.03;
            ant.stepsFromNest++;
            if (ant.hasFood) ant.stepsFromFood++;

            if (ant.sharingEnergy > 0) ant.sharingEnergy--;
            if (ant.communicating > 0) ant.communicating--;

            if (ant.energy < 15 && ant.mode === 'FORAGING') {
                ant.mode = 'RETURNING';
            }

            const idx = getGridIndex(ant.x, ant.y);
            const col = Math.floor(ant.x / this.gridSize);
            const row = Math.floor(ant.y / this.gridSize);

            // 2. PHEROMONE DEPOSITION & FOOD/NEST INTERACTION
            if (idx !== -1) {
                if (ant.mode === 'FORAGING') {
                    const hSignal = Math.max(0, MAX_SIGNAL - ant.stepsFromNest);
                    if (hSignal > this.homePheromones[idx]) {
                        dropTrail(
                            this.homePheromones,
                            this.homeDirX,
                            this.homeDirY,
                            col,
                            row,
                            hSignal,
                            Math.cos(ant.angle),
                            Math.sin(ant.angle)
                        );
                    }

                    for (let j = 0; j < this.foodSources.length; j++) {
                        const food = this.foodSources[j];
                        if (food.amount > 0 && Math.hypot(ant.x - food.x, ant.y - food.y) < food.radius) {
                            ant.hasFood = true;
                            ant.mode = 'RETURNING';
                            ant.stepsFromFood = 0;
                            ant.angle += Math.PI;
                            food.amount -= 25;
                            break;
                        }
                    }
                } else if (ant.mode === 'RETURNING') {
                    if (ant.hasFood) {
                        const fSignal = Math.max(0, MAX_SIGNAL - ant.stepsFromFood);
                        if (fSignal > this.foodPheromones[idx]) {
                            dropTrail(
                                this.foodPheromones,
                                this.foodDirX,
                                this.foodDirY,
                                col,
                                row,
                                fSignal,
                                Math.cos(ant.angle),
                                Math.sin(ant.angle)
                            );
                        }
                    }

                    if (Math.hypot(ant.x - this.nest.x, ant.y - this.nest.y) < this.nest.radius) {
                        if (ant.hasFood) {
                            this.foodCollected++;
                            ant.hasFood = false;
                            ant.role = 'RECRUIT';
                        }
                        ant.mode = 'FORAGING';
                        ant.energy = 100;
                        ant.stepsFromNest = 0;
                        ant.angle += Math.PI;
                    }
                }
            }

            // 3. LIQUID TIME-CONSTANT (LTC) SENSING & COMMUNICATION
            if ((this.frameCount + ant.id) % 2 === 0) {
                for (let j = 0; j < this.ants.length; j++) {
                    if (i === j) continue;
                    const other = this.ants[j];
                    if (other.spawnDelay > 0 || other.energy <= 0) continue;

                    const distSq = (ant.x - other.x) ** 2 + (ant.y - other.y) ** 2;
                    if (distSq < 144) {
                        if (other.stepsFromNest < ant.stepsFromNest - 30) {
                            ant.stepsFromNest = other.stepsFromNest + 20;
                            ant.communicating = 8;
                        }
                        if (ant.energy < 20 && other.energy > 60) {
                            other.energy -= 15;
                            ant.energy += 15;
                            ant.sharingEnergy = 10;
                            other.sharingEnergy = 10;
                        }
                    }
                }

                const sense = (type, angleOffset) => {
                    const targetAngle = ant.angle + angleOffset;
                    const sx = ant.x + Math.cos(targetAngle) * SENSOR_DIST;
                    const sy = ant.y + Math.sin(targetAngle) * SENSOR_DIST;
                    const idx2 = getGridIndex(sx, sy);
                    if (idx2 === -1) return 0;
                    if (type === 'dead') return this.deadPheromones[idx2];
                    if (type === 'aura') return this.nestAura[idx2];
                    return type === 'food' ? this.foodPheromones[idx2] : this.homePheromones[idx2];
                };

                const dL = sense('dead', -SENSOR_ANGLE);
                const dC = sense('dead', 0);
                const dR = sense('dead', SENSOR_ANGLE);

                const fL = sense('food', -SENSOR_ANGLE);
                const fC = sense('food', 0);
                const fR = sense('food', SENSOR_ANGLE);

                const hL = sense('home', -SENSOR_ANGLE);
                const hC = sense('home', 0);
                const hR = sense('home', SENSOR_ANGLE);

                const aL = sense('aura', -SENSOR_ANGLE);
                const aC = sense('aura', 0);
                const aR = sense('aura', SENSOR_ANGLE);

                let desiredSteer = 0;
                let sensoryInflux = 0;

                // A. REPELLENT
                if (dL > 5 || dC > 5 || dR > 5) {
                    sensoryInflux += dL + dC + dR;
                    if (dC >= dL && dC >= dR) desiredSteer = (rng() < 0.5 ? 1 : -1) * SENSOR_ANGLE * 1.5;
                    else if (dL > dR) desiredSteer = SENSOR_ANGLE * 1.5;
                    else desiredSteer = -SENSOR_ANGLE * 1.5;
                }
                // B. FORAGING (Heterogeneous Scout vs Recruit sensitivity)
                else if (ant.mode === 'FORAGING') {
                    const foodSens = ant.role === 'SCOUT' ? 0.05 : 1.0;
                    const fSum = (fL + fC + fR) * foodSens;

                    if (fSum > 5) {
                        sensoryInflux += fSum;
                        if (fC >= fL && fC >= fR) desiredSteer = (rng() - 0.5) * 0.1;
                        else if (fL > fR) desiredSteer = -SENSOR_ANGLE;
                        else desiredSteer = SENSOR_ANGLE;

                        const idx2 = getGridIndex(ant.x, ant.y);
                        if (idx2 !== -1 && this.foodPheromones[idx2] > 5) {
                            const trailAngle = Math.atan2(-this.foodDirY[idx2], -this.foodDirX[idx2]);
                            let diff = trailAngle - ant.angle;
                            while (diff > Math.PI) diff -= Math.PI * 2;
                            while (diff < -Math.PI) diff += Math.PI * 2;
                            desiredSteer = diff;
                        }
                    } else {
                        const avoidL = hL + (aL * 0.25);
                        const avoidC = hC + (aC * 0.25);
                        const avoidR = hR + (aR * 0.25);

                        sensoryInflux += (avoidL + avoidC + avoidR) * 0.01;

                        if (avoidC <= avoidL && avoidC <= avoidR) desiredSteer = (rng() - 0.5) * 0.6;
                        else if (avoidL < avoidR) desiredSteer = -SENSOR_ANGLE;
                        else desiredSteer = SENSOR_ANGLE;
                    }
                }
                // C. RETURNING (Follow Concentric Queen's Aura)
                else if (ant.mode === 'RETURNING') {
                    sensoryInflux += aL + aC + aR;
                    if (aL > 0 || aC > 0 || aR > 0) {
                        if (aC >= aL && aC >= aR) desiredSteer = 0;
                        else if (aL > aR) desiredSteer = -SENSOR_ANGLE;
                        else desiredSteer = SENSOR_ANGLE;
                    } else {
                        desiredSteer = rng() - 0.5;
                    }
                }

                // LNN Continuous-Time ODE Update
                const tauI = 15.0;
                const tauEff = tauI / (1.0 + sensoryInflux * 0.05);
                ant.steer += (desiredSteer - ant.steer) / tauEff;
                ant.steer = Math.max(-0.4, Math.min(0.4, ant.steer));
            }

            // 4. KINEMATICS & OBSTACLE COLLISIONS
            ant.angle += ant.steer;

            let nextX = ant.x + Math.cos(ant.angle) * SPEED;
            let nextY = ant.y + Math.sin(ant.angle) * SPEED;

            let hitWall = false;
            for (let o = 0; o < this.obstacles.length; o++) {
                const obs = this.obstacles[o];
                if (
                    nextX + 2 > obs.x &&
                    nextX - 2 < obs.x + obs.width &&
                    nextY + 2 > obs.y &&
                    nextY - 2 < obs.y + obs.height
                ) {
                    hitWall = true;
                    break;
                }
            }

            if (hitWall || nextX < 5 || nextX >= this.width - 5 || nextY < 5 || nextY >= this.height - 5) {
                const c = Math.floor(ant.x / this.gridSize);
                const r = Math.floor(ant.y / this.gridSize);
                dropTrail(this.deadPheromones, null, null, c, r, MAX_SIGNAL, 0, 0);

                const direction = rng() < 0.5 ? 1 : -1;
                ant.angle += (SENSOR_ANGLE * direction) + (rng() - 0.5) * 0.5;
                ant.steer = 0;
                nextX = ant.x;
                nextY = ant.y;
            }

            ant.x = nextX;
            ant.y = nextY;
        }

        // Prune depleted food piles
        this.foodSources = this.foodSources.filter(f => f.amount > 0);

        this.activeCount = activeCount;
        this.frameCount++;

        return {
            activeCount: this.activeCount,
            foodCollected: this.foodCollected,
            frameCount: this.frameCount
        };
    }

    /** Populate an RGBA buffer (COLS * ROWS * 4) representing the pheromone & aura fields. */
    fillPheromoneRGBA(rgbaData) {
        const total = this.cols * this.rows;
        for (let i = 0; i < total; i++) {
            const pIdx = i * 4;
            const hVal = Math.min(255, this.homePheromones[i] / (MAX_SIGNAL / 200));
            const fVal = Math.min(255, this.foodPheromones[i] / (MAX_SIGNAL / 250));
            const dVal = Math.min(255, this.deadPheromones[i] / (MAX_SIGNAL / 300));
            const auraVal = Math.min(255, this.nestAura[i] / (MAX_AURA / 120));

            rgbaData[pIdx] = Math.min(255, dVal * 1.5);
            rgbaData[pIdx + 1] = Math.min(255, fVal * 1.5);
            rgbaData[pIdx + 2] = Math.max(auraVal, Math.min(255, hVal));
            rgbaData[pIdx + 3] = Math.max(auraVal * 0.5, Math.min(255, hVal * 0.8 + fVal + dVal));
        }
    }

    getStats() {
        let scoutCount = 0;
        let recruitCount = 0;
        for (let i = 0; i < this.ants.length; i++) {
            if (this.ants[i].role === 'SCOUT') scoutCount++;
            else recruitCount++;
        }
        return {
            foodCollected: this.foodCollected,
            activeCount: this.activeCount,
            totalAnts: this.ants.length,
            scoutCount,
            recruitCount,
            foodSourceCount: this.foodSources.length,
            frameCount: this.frameCount
        };
    }
}
