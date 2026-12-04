/**
 * @file choplifter3d-engine.js
 * @description Pure zero-DOM 3D simulation engine for Choplifter 3D.
 * Extracted and expanded from turf/cl3d-original.htm with deterministic seeded PRNG,
 * Home Helipad base drop-off loop (plus Instant Rescue toggle), and WASD + Classic controls.
 */

export const WORLD_SIZE = 200;
export const WORLD_HALF_SIZE = WORLD_SIZE / 2;
export const FLIGHT_BOUND = 95;
export const GROUND_LEVEL = 0;

export const BASE_HELICOPTER_SPEED = 0.2;
export const VERTICAL_SPEED = 0.1;
export const ROTOR_SPIN_SPEED = 0.3;
export const PERSON_SPEED = 0.05;
export const PICKUP_RADIUS = 2.5;
export const PERSON_DETECTION_RADIUS = 15;
export const LANDING_ALTITUDE_THRESHOLD = 0.5;
export const HELICOPTER_SCALE = 0.7;
export const HELICOPTER_BASE_HEIGHT_SCALED = (1.5 / 2) * HELICOPTER_SCALE; // 0.525
export const EFFECTIVE_MIN_ALTITUDE = GROUND_LEVEL + HELICOPTER_BASE_HEIGHT_SCALED;
export const INITIAL_ALTITUDE = 10;
export const MAX_ALTITUDE = 32;

export const ROTATION_LERP_FACTOR = 0.07;
export const TURNING_SPEED_PENALTY_FACTOR = 0.4;
export const SHARP_TURN_ANGLE_THRESHOLD = Math.PI / 4;

export const CAMERA_LERP_FACTOR = 0.1;
export const FIXED_CAMERA_OFFSET = Object.freeze({ x: 0, y: 35, z: 30 });

export const MAX_ONBOARD_CAPACITY = 8;
export const HELIPAD_POS = Object.freeze({ x: 0, z: 0 });
export const HELIPAD_RADIUS = 7.0;

export const INITIAL_PEOPLE_COUNT = 10;
export const INITIAL_TREE_COUNT = 30;
export const MIN_PEOPLE_BEFORE_RESPAWN = 5;
export const RESPAWN_CHANCE_PER_TICK = 0.01;

export const CAMERA_MODES = Object.freeze(['tactical', 'chase', 'pov']);
export const MAX_HELICOPTER_HEALTH = 100;
export const HELIPAD_REPAIR_RATE = 0.35;
export const PLAYER_FIRE_COOLDOWN = 9;
export const PLAYER_BULLET_SPEED = 1.45;
export const PLAYER_BULLET_LIFETIME = 48;
export const ENEMY_BULLET_SPEED = 0.55;
export const ENEMY_BULLET_LIFETIME = 78;
export const ENEMY_KILL_PERSON_RADIUS = 2.0;
export const TANK_BASE_SPEED = 0.044;
export const ENEMY_CHOPPER_SPEED = 0.135;
export const POV_TURN_SPEED = 0.048;

/**
 * Deterministic Mulberry32 PRNG factory.
 * @param {number} seed
 * @returns {() => number}
 */
export function createSeededRng(seed = 0xC4091F73) {
    let a = (seed >>> 0) || 1;
    return function nextRandom() {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Normalizes an angle to [-PI, PI].
 * @param {number} angle
 * @returns {number}
 */
export function normalizeAngle(angle) {
    let a = angle;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
}

/**
 * Linear interpolation helper.
 * @param {number} a
 * @param {number} b
 * @param {number} t
 * @returns {number}
 */
export function lerp(a, b, t) {
    return a + (b - a) * t;
}

/**
 * Clamps a numeric value between min and max.
 */
export function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

export class Choplifter3DGame {
    /**
     * @param {object} [options]
     * @param {number} [options.seed] - Seed for deterministic PRNG.
     * @param {() => number} [options.rng] - Custom RNG function returning [0, 1).
     * @param {boolean} [options.instantRescue=false] - If true, picking up a person immediately counts as rescued.
     * @param {boolean} [options.wasdMode=false] - If true, W/A/S/D controls 8-way flight and Q/E/PageUp/PageDown/Z control altitude.
     * @param {number} [options.initialPeople=10]
     * @param {number} [options.initialTrees=30]
     */
    constructor(options = {}) {
        this.seed = options.seed ?? 1337;
        this._customRng = typeof options.rng === 'function' ? options.rng : null;
        this.initialPeopleCount = options.initialPeople ?? INITIAL_PEOPLE_COUNT;
        this.initialTreeCount = options.initialTrees ?? INITIAL_TREE_COUNT;
        this.initialEnemiesOverride = typeof options.initialEnemies === 'number' ? options.initialEnemies : null;
        this.instantRescue = Boolean(options.instantRescue ?? false);
        this.wasdMode = Boolean(options.wasdMode ?? false);
        this.cameraMode = CAMERA_MODES.includes(options.cameraMode) ? options.cameraMode : 'tactical';
        this.wireframe = false;

        this.reset(this.seed);
    }

    /**
     * Resets the entire 3D world to its initial state.
     * @param {number} [newSeed]
     */
    reset(newSeed = this.seed) {
        this.seed = newSeed;
        this.rng = this._customRng || createSeededRng(this.seed);

        this.tick = 0;
        this.level = 1;
        this.rescued = 0;
        this.killed = 0;
        this.levelRescued = 0;
        this.levelKilled = 0;
        this.levelTotalPeople = this.initialPeopleCount;
        this.enemiesDestroyed = 0;
        this.missionScore = 0;
        this.onboard = 0;
        this.maxCapacity = MAX_ONBOARD_CAPACITY;
        this.personUIDCounter = 0;
        this.treeUIDCounter = 0;
        this.enemyUIDCounter = 0;
        this.projectileUIDCounter = 0;
        this.lastEvent = null;
        this.eventTimer = 0;
        this.padPulseTimer = 0;
        this.levelBannerTimer = 0;
        this.gameOver = false;
        this.gameOverReason = null; // 'crashed' | 'all_lost' | null
        this.fireCooldown = 0;
        this.lockedTargetId = null;

        this.helipad = {
            x: HELIPAD_POS.x,
            z: HELIPAD_POS.z,
            radius: HELIPAD_RADIUS
        };

        this.helicopter = {
            x: HELIPAD_POS.x,
            y: INITIAL_ALTITUDE,
            z: HELIPAD_POS.z,
            yaw: 0,
            pitch: 0,
            roll: 0,
            vx: 0,
            vz: 0,
            mainRotorAngle: 0,
            tailRotorAngle: 0,
            isOnGround: false,
            isLanded: false,
            isOnHelipad: true,
            isTurningSharply: false,
            currentSpeed: 0,
            health: MAX_HELICOPTER_HEALTH,
            maxHealth: MAX_HELICOPTER_HEALTH,
            hitFlash: 0
        };

        this._cameraYaw = this.helicopter.yaw;
        this.camera = {
            x: this.helicopter.x + FIXED_CAMERA_OFFSET.x,
            y: this.helicopter.y + FIXED_CAMERA_OFFSET.y,
            z: this.helicopter.z + FIXED_CAMERA_OFFSET.z,
            lookAtX: this.helicopter.x,
            lookAtY: this.helicopter.y + 1.0,
            lookAtZ: this.helicopter.z
        };

        this.light = {
            x: this.helicopter.x + 15,
            y: this.helicopter.y + 25,
            z: this.helicopter.z + 20,
            targetX: this.helicopter.x,
            targetY: this.helicopter.y,
            targetZ: this.helicopter.z
        };

        this.people = [];
        this.trees = [];
        this.enemies = [];
        this.projectiles = [];
        this.explosions = [];

        this.spawnPeople(this.initialPeopleCount);
        this.spawnTrees(this.initialTreeCount);

        // Spawn Level 1 hostiles (skip auto-spawn when initialPeople=0 unless explicitly requested)
        const level1Tanks = this.initialEnemiesOverride !== null
            ? this.initialEnemiesOverride
            : (this.initialPeopleCount > 0 ? 3 : 0);
        if (level1Tanks > 0) {
            this.spawnGroundRaiders(level1Tanks);
        }

        this._snapCameraToMode();
    }

    /**
     * Altitude above ground clearance (0.0 when skids touch ground).
     * @returns {number}
     */
    getAltitudeAGL() {
        return Math.max(0, this.helicopter.y - EFFECTIVE_MIN_ALTITUDE);
    }

    /**
     * Toggles wireframe rendering mode.
     * @returns {boolean} New wireframe state.
     */
    toggleWireframe() {
        this.wireframe = !this.wireframe;
        return this.wireframe;
    }

    /**
     * Toggles between Home Helipad Base Drop-Off and Instant Rescue mode.
     * If switching to Instant Rescue while carrying people onboard, banks them immediately.
     * @returns {boolean} New instantRescue state.
     */
    toggleInstantRescue() {
        this.instantRescue = !this.instantRescue;
        if (this.instantRescue && this.onboard > 0) {
            const banked = this.onboard;
            this.rescued += banked;
            this.levelRescued += banked;
            this.missionScore += banked * 100;
            this.onboard = 0;
            this._emitEvent(`+${banked} rescued (Instant Mode)`);
            this._checkLevelOrEndGame();
        }
        return this.instantRescue;
    }

    /**
     * Toggles between Classic (A/Z Ascend/Descend) and WASD flight controls.
     * @returns {boolean} New wasdMode state.
     */
    toggleWasdMode() {
        this.wasdMode = !this.wasdMode;
        return this.wasdMode;
    }

    /**
     * Switches between 'tactical', 'chase', and 'pov' 3D cameras.
     * @param {'tactical'|'chase'|'pov'} mode
     * @returns {string} Active camera mode.
     */
    setCameraMode(mode) {
        if (!CAMERA_MODES.includes(mode)) return this.cameraMode;
        this.cameraMode = mode;
        this._snapCameraToMode();
        const label = mode === 'pov' ? '1st-Person POV Cockpit' : (mode === 'chase' ? '3rd-Person Chase Cam' : 'Tactical Overview');
        this._emitEvent(`Camera: ${label}`);
        return this.cameraMode;
    }

    /**
     * Cycles camera mode Tactical -> Chase -> POV -> Tactical.
     * @returns {string} Active camera mode.
     */
    cycleCameraMode() {
        const idx = CAMERA_MODES.indexOf(this.cameraMode);
        const next = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
        return this.setCameraMode(next);
    }

    /**
     * Spawns hostile Ground Raider tanks that actively hunt survivors and fire AA shells.
     * @param {number} count
     * @returns {Array<object>}
     */
    spawnGroundRaiders(count) {
        const spawned = [];
        for (let i = 0; i < count; i++) {
            let ex = 40;
            let ez = 40;
            for (let attempt = 0; attempt < 35; attempt++) {
                ex = (this.rng() - 0.5) * 145;
                ez = (this.rng() - 0.5) * 145;
                const distPad = Math.hypot(ex - this.helipad.x, ez - this.helipad.z);
                if (distPad < 28) continue;
                let tooCloseToPerson = false;
                for (const p of this.people) {
                    if (Math.hypot(ex - p.x, ez - p.z) < 16) {
                        tooCloseToPerson = true;
                        break;
                    }
                }
                if (!tooCloseToPerson) break;
            }
            const tank = {
                uid: this.enemyUIDCounter++,
                type: 'tank',
                x: ex,
                y: GROUND_LEVEL + 0.55,
                z: ez,
                yaw: this.rng() * Math.PI * 2,
                turretYaw: 0,
                pitch: 0,
                roll: 0,
                hp: 2,
                maxHp: 2,
                fireCooldown: 45 + Math.floor(this.rng() * 55),
                hitFlash: 0,
                radius: 1.85
            };
            this.enemies.push(tank);
            spawned.push(tank);
        }
        return spawned;
    }

    /**
     * Spawns hostile Enemy Attack Choppers (Level 2+ aerial threat).
     * @param {number} count
     * @returns {Array<object>}
     */
    spawnEnemyChopper(count = 1) {
        const spawned = [];
        for (let i = 0; i < count; i++) {
            const angle = this.rng() * Math.PI * 2;
            const dist = 52 + this.rng() * 24;
            const cx = clamp(Math.cos(angle) * dist, -FLIGHT_BOUND + 10, FLIGHT_BOUND - 10);
            const cz = clamp(Math.sin(angle) * dist, -FLIGHT_BOUND + 10, FLIGHT_BOUND - 10);
            const chopper = {
                uid: this.enemyUIDCounter++,
                type: 'chopper',
                x: cx,
                y: 11 + this.rng() * 4,
                z: cz,
                yaw: Math.atan2(-cx, -cz),
                pitch: 0,
                roll: 0,
                mainRotorAngle: this.rng() * Math.PI * 2,
                tailRotorAngle: this.rng() * Math.PI * 2,
                hp: 4,
                maxHp: 4,
                fireCooldown: 55 + Math.floor(this.rng() * 40),
                orbitDir: this.rng() < 0.5 ? 1 : -1,
                hitFlash: 0,
                radius: 2.3
            };
            this.enemies.push(chopper);
            spawned.push(chopper);
        }
        return spawned;
    }

    /**
     * Spawns `count` ground people outside the Home Helipad zone.
     * @param {number} count
     * @returns {Array<object>} Spawned people.
     */
    spawnPeople(count) {
        const spawned = [];
        for (let i = 0; i < count; i++) {
            let px = 0;
            let pz = 0;
            for (let attempt = 0; attempt < 25; attempt++) {
                px = (this.rng() - 0.5) * 100;
                pz = (this.rng() - 0.5) * 100;
                const distPad = Math.hypot(px - this.helipad.x, pz - this.helipad.z);
                if (distPad >= this.helipad.radius + 5) break;
            }
            const person = {
                uid: this.personUIDCounter++,
                x: px,
                y: GROUND_LEVEL + 0.32,
                z: pz,
                isPickedUp: false,
                isRunning: false,
                facingYaw: this.rng() * Math.PI * 2,
                runPhase: this.rng() * Math.PI * 2
            };
            this.people.push(person);
            spawned.push(person);
        }
        return spawned;
    }

    /**
     * Spawns trees across the terrain, keeping the Home Helipad unobstructed.
     * Preserves cl3d.htm's central clearing sparsity rule.
     * @param {number} count
     */
    spawnTrees(count) {
        for (let i = 0; i < count; i++) {
            const trunkHeight = this.rng() * 1 + 1;
            const trunkRadius = 0.2 + this.rng() * 0.1;
            const foliageHeight = this.rng() * 2 + 2;
            const foliageRadius = 0.8 + this.rng() * 0.5;
            const x = (this.rng() - 0.5) * 150;
            const z = (this.rng() - 0.5) * 150;

            // Keep Home Helipad clear
            if (Math.hypot(x - this.helipad.x, z - this.helipad.z) < this.helipad.radius + 4) {
                continue;
            }
            // Match cl3d.htm sparse central zone
            if (Math.abs(x) < 50 && Math.abs(z) < 50 && this.rng() < 0.5) {
                continue;
            }

            this.trees.push({
                uid: this.treeUIDCounter++,
                x,
                y: GROUND_LEVEL,
                z,
                trunkHeight,
                trunkRadius,
                foliageHeight,
                foliageRadius
            });
        }
    }

    /**
     * Normalizes a raw keyboard state dictionary into lowercased keys.
     * @param {Record<string, boolean>} input
     * @returns {Record<string, boolean>}
     */
    _normalizeInput(input) {
        const out = {};
        if (!input) return out;
        for (const [k, v] of Object.entries(input)) {
            if (v) out[k.toLowerCase()] = true;
        }
        return out;
    }

    /**
     * Computes movement & vertical intent from normalized keys.
     * Supports Arrow keys, Numpad 1-9 (with pure diagonal overrides), WASD,
     * and A/Z, Q/E, PageUp/PageDown for Ascend/Descend.
     * @param {Record<string, boolean>} keys
     */
    parseControls(keys) {
        let moveX = 0;
        let moveZ = 0;

        // Cardinal Arrow & Numpad controls
        if (keys['arrowup'] || keys['8'] || keys['numpad8'] || keys['w'] || keys['keyw']) moveZ -= 1;
        if (keys['arrowdown'] || keys['2'] || keys['numpad2'] || keys['s'] || keys['keys']) moveZ += 1;
        if (keys['arrowleft'] || keys['4'] || keys['numpad4'] || (this.wasdMode && (keys['a'] || keys['keya']))) moveX -= 1;
        if (keys['arrowright'] || keys['6'] || keys['numpad6'] || keys['d'] || keys['keyd']) moveX += 1;

        // Diagonal Numpad keys (pure diagonal override, faithful to cl3d.htm)
        if (keys['7'] || keys['numpad7']) { moveZ = -1; moveX = -1; }
        if (keys['9'] || keys['numpad9']) { moveZ = -1; moveX = 1; }
        if (keys['1'] || keys['numpad1']) { moveZ = 1; moveX = -1; }
        if (keys['3'] || keys['numpad3']) { moveZ = 1; moveX = 1; }

        const ascend = Boolean(
            (!this.wasdMode && (keys['a'] || keys['keya'])) ||
            keys['q'] || keys['keyq'] ||
            keys['pageup']
        );
        const descend = Boolean(
            keys['z'] || keys['keyz'] ||
            keys['e'] || keys['keye'] ||
            keys['pagedown']
        );
        const fire = Boolean(
            keys[' '] || keys['space'] || keys['spacebar'] || keys['f'] || keys['keyf']
        );

        return { moveX, moveZ, ascend, descend, fire };
    }

    /**
     * Fires the helicopter's twin nose autocannon along current heading with gentle vertical aim assist.
     * @returns {object|null} Spawned projectile, or null if cooling down / game over.
     */
    firePlayerWeapon() {
        if (this.gameOver || this.fireCooldown > 0) return null;
        const h = this.helicopter;
        this.fireCooldown = PLAYER_FIRE_COOLDOWN;

        const fwdX = Math.sin(h.yaw);
        const fwdZ = Math.cos(h.yaw);
        let dirX = fwdX;
        let dirY = -0.14; // slight downward nose gun depression for ground raiders
        let dirZ = fwdZ;

        // Gentle forward-cone elevation assist toward nearest enemy so strafing tanks & dogfighting feels crisp
        const target = this._findBestForwardTarget();
        if (target) {
            const dx = target.x - h.x;
            const dy = (target.type === 'tank' ? target.y + 0.5 : target.y) - h.y;
            const dz = target.z - h.z;
            const dist = Math.hypot(dx, dy, dz) || 1;
            dirX = dx / dist;
            dirY = clamp(dy / dist, -0.55, 0.35);
            dirZ = dz / dist;
        }
        const norm = Math.hypot(dirX, dirY, dirZ) || 1;
        dirX /= norm;
        dirY /= norm;
        dirZ /= norm;

        const proj = {
            uid: this.projectileUIDCounter++,
            owner: 'player',
            x: h.x + fwdX * (2.1 * HELICOPTER_SCALE),
            y: h.y - 0.12,
            z: h.z + fwdZ * (2.1 * HELICOPTER_SCALE),
            vx: dirX * PLAYER_BULLET_SPEED,
            vy: dirY * PLAYER_BULLET_SPEED,
            vz: dirZ * PLAYER_BULLET_SPEED,
            life: PLAYER_BULLET_LIFETIME,
            damage: 1
        };
        this.projectiles.push(proj);
        return proj;
    }

    _findBestForwardTarget() {
        const h = this.helicopter;
        const fwdX = Math.sin(h.yaw);
        const fwdZ = Math.cos(h.yaw);
        let best = null;
        let bestScore = Infinity;

        for (const e of this.enemies) {
            const dx = e.x - h.x;
            const dz = e.z - h.z;
            const horizDist = Math.hypot(dx, dz);
            if (horizDist < 1 || horizDist > 68) continue;
            const dot = (dx * fwdX + dz * fwdZ) / horizDist;
            if (dot < 0.86) continue; // ~30 degree cone
            const score = horizDist * (1.25 - dot);
            if (score < bestScore) {
                bestScore = score;
                best = e;
            }
        }
        return best;
    }

    /**
     * Advances the simulation by one fixed step.
     * @param {Record<string, boolean>} [rawKeys={}]
     */
    step(rawKeys = {}) {
        const keys = this._normalizeInput(rawKeys);
        this.tick += 1;
        if (this.eventTimer > 0) {
            this.eventTimer -= 1;
            if (this.eventTimer === 0) this.lastEvent = null;
        }
        if (this.padPulseTimer > 0) {
            this.padPulseTimer -= 1;
        }
        if (this.levelBannerTimer > 0) {
            this.levelBannerTimer -= 1;
        }
        if (this.fireCooldown > 0) {
            this.fireCooldown -= 1;
        }
        if (this.helicopter.hitFlash > 0) {
            this.helicopter.hitFlash -= 1;
        }

        if (this.gameOver) {
            this._updateExplosions();
            this._updateLightAndCamera();
            return;
        }

        this._updateHelicopter(keys);
        const target = this._findBestForwardTarget();
        this.lockedTargetId = target ? target.uid : null;

        this._updatePeople();
        this._updateEnemies();
        this._updateProjectiles();
        this._updateExplosions();
        this._updateHelipadDropoff();
        this._checkLevelOrEndGame();
        this._updateLightAndCamera();
    }

    _updateHelicopter(keys) {
        const h = this.helicopter;
        const { moveX, moveZ, ascend, descend, fire } = this.parseControls(keys);

        const isOnGround = h.y <= EFFECTIVE_MIN_ALTITUDE + 0.01;
        h.isOnGround = isOnGround;
        h.isTurningSharply = false;
        h.vx = 0;
        h.vz = 0;
        h.currentSpeed = 0;

        let targetPitch = 0;
        let targetRoll = 0;

        if (this.cameraMode === 'chase' || this.cameraMode === 'pov') {
            // Cockpit / Chase steering: Left/Right turns yaw, Up/Down flies forward/backward along nose!
            if (!isOnGround) {
                if (moveX !== 0) {
                    // moveX = -1 (Left) turns counter-clockwise (+yaw in our sin/cos basis), +1 (Right) turns -yaw
                    h.yaw = normalizeAngle(h.yaw - moveX * POV_TURN_SPEED);
                    targetRoll = clamp(moveX * 0.28, -0.32, 0.32);
                }
                if (moveZ !== 0) {
                    const fwdSpeed = moveZ < 0 ? BASE_HELICOPTER_SPEED * 1.15 : -BASE_HELICOPTER_SPEED * 0.55;
                    h.vx = Math.sin(h.yaw) * fwdSpeed;
                    h.vz = Math.cos(h.yaw) * fwdSpeed;
                    h.x = clamp(h.x + h.vx, -FLIGHT_BOUND, FLIGHT_BOUND);
                    h.z = clamp(h.z + h.vz, -FLIGHT_BOUND, FLIGHT_BOUND);
                    h.currentSpeed = Math.abs(fwdSpeed);
                    targetPitch = moveZ < 0 ? 0.14 : -0.08;
                }
            }
        } else {
            // Classic Tactical 8-way compass flight (exact original physics)
            const lenSq = moveX * moveX + moveZ * moveZ;
            if (lenSq > 0) {
                const len = Math.sqrt(lenSq);
                const dirX = moveX / len;
                const dirZ = moveZ / len;

                if (!isOnGround) {
                    const targetAngle = Math.atan2(dirX, dirZ);
                    let currentAngle = h.yaw;
                    while (targetAngle - currentAngle > Math.PI) currentAngle += Math.PI * 2;
                    while (targetAngle - currentAngle < -Math.PI) currentAngle -= Math.PI * 2;
                    const prevYaw = currentAngle;
                    h.yaw = lerp(currentAngle, targetAngle, ROTATION_LERP_FACTOR);

                    let angleDifference = Math.abs(targetAngle - h.yaw);
                    if (angleDifference > Math.PI) angleDifference = Math.PI * 2 - angleDifference;

                    let currentSpeed = BASE_HELICOPTER_SPEED;
                    if (angleDifference > SHARP_TURN_ANGLE_THRESHOLD) {
                        currentSpeed *= TURNING_SPEED_PENALTY_FACTOR;
                        h.isTurningSharply = true;
                    }

                    h.vx = dirX * currentSpeed;
                    h.vz = dirZ * currentSpeed;
                    h.x = clamp(h.x + h.vx, -FLIGHT_BOUND, FLIGHT_BOUND);
                    h.z = clamp(h.z + h.vz, -FLIGHT_BOUND, FLIGHT_BOUND);
                    h.currentSpeed = currentSpeed;

                    // Normalize stored yaw to [-PI, PI]
                    h.yaw = normalizeAngle(h.yaw);

                    // Visual tilt feedback
                    targetPitch = 0.14 * (currentSpeed / BASE_HELICOPTER_SPEED);
                    const turnDelta = normalizeAngle(targetAngle - prevYaw);
                    targetRoll = clamp(-turnDelta * 0.25, -0.28, 0.28);
                }
            }
        }

        h.pitch = lerp(h.pitch, targetPitch, 0.15);
        h.roll = lerp(h.roll, targetRoll, 0.15);

        // Vertical control (Ascend / Descend)
        let altitude = h.y;
        if (ascend) {
            altitude += VERTICAL_SPEED;
        }
        if (descend && !isOnGround) {
            altitude -= VERTICAL_SPEED;
        }
        altitude = clamp(altitude, EFFECTIVE_MIN_ALTITUDE, MAX_ALTITUDE);
        h.y = altitude;

        // Recompute ground/landed status after altitude update
        h.isOnGround = h.y <= EFFECTIVE_MIN_ALTITUDE + 0.01;
        h.isLanded = h.y <= EFFECTIVE_MIN_ALTITUDE + LANDING_ALTITUDE_THRESHOLD;
        h.isOnHelipad = Math.hypot(h.x - this.helipad.x, h.z - this.helipad.z) <= this.helipad.radius;

        // Spin rotors continuously
        h.mainRotorAngle = (h.mainRotorAngle + ROTOR_SPIN_SPEED) % (Math.PI * 2);
        h.tailRotorAngle = (h.tailRotorAngle + ROTOR_SPIN_SPEED) % (Math.PI * 2);

        if (fire) {
            this.firePlayerWeapon();
        }
    }

    _updatePeople() {
        const h = this.helicopter;
        const isLanded = h.isLanded;
        const canBoardMore = this.instantRescue || this.onboard < this.maxCapacity;

        for (const person of this.people) {
            if (person.isPickedUp) continue;

            const dx = h.x - person.x;
            const dy = h.y - person.y;
            const dz = h.z - person.z;
            const distToCopter = Math.hypot(dx, dy, dz);

            if (isLanded && canBoardMore && distToCopter < PERSON_DETECTION_RADIUS && !person.isRunning) {
                person.isRunning = true;
            } else if (!isLanded || !canBoardMore || distToCopter >= PERSON_DETECTION_RADIUS * 1.2) {
                person.isRunning = false;
            }

            if (person.isRunning) {
                const horizDist = Math.hypot(dx, dz);
                if (horizDist > 0.001) {
                    const ndx = dx / horizDist;
                    const ndz = dz / horizDist;
                    person.x += ndx * PERSON_SPEED;
                    person.z += ndz * PERSON_SPEED;
                    person.facingYaw = Math.atan2(ndx, ndz);
                }
                person.runPhase += 0.35;
                person.y = GROUND_LEVEL + 0.32 + Math.sin(this.tick * 0.32 + person.uid) * 0.05;
            } else {
                person.y = GROUND_LEVEL + 0.32;
            }

            const newDist = Math.hypot(h.x - person.x, h.y - person.y, h.z - person.z);
            if (isLanded && newDist < PICKUP_RADIUS) {
                if (this.instantRescue) {
                    person.isPickedUp = true;
                    this.rescued += 1;
                    this.levelRescued += 1;
                    this.missionScore += 100;
                    this._emitEvent(`Person rescued! Total: ${this.rescued}`);
                } else if (this.onboard < this.maxCapacity) {
                    person.isPickedUp = true;
                    this.onboard += 1;
                    if (this.onboard >= this.maxCapacity) {
                        this._emitEvent(`Cabin full (${this.onboard}/${this.maxCapacity}) — Return to Helipad!`);
                    } else {
                        this._emitEvent(`Boarded! Onboard: ${this.onboard}/${this.maxCapacity}`);
                    }
                }
            }
        }

        this.people = this.people.filter(p => !p.isPickedUp);
    }

    _spawnExplosion(x, y, z, color = 'orange', radius = 2.6, life = 26) {
        this.explosions.push({ x, y, z, color, radius, life, maxLife: life });
    }

    _damageHelicopter(amount, reason = 'crashed') {
        if (this.gameOver) return;
        this.helicopter.health = Math.max(0, this.helicopter.health - amount);
        this.helicopter.hitFlash = 14;
        if (this.helicopter.health <= 0) {
            this._spawnExplosion(this.helicopter.x, this.helicopter.y, this.helicopter.z, 'fire', 5.2, 48);
            this.gameOver = true;
            this.gameOverReason = reason;
            this._emitEvent('HELICOPTER DESTROYED — MISSION FAILED!');
        }
    }

    _updateEnemies() {
        const h = this.helicopter;
        const tankSpeed = TANK_BASE_SPEED + (this.level - 1) * 0.005;

        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            if (e.hitFlash > 0) e.hitFlash--;
            if (e.fireCooldown > 0) e.fireCooldown--;

            if (e.type === 'tank') {
                // Ground Raider actively hunts the nearest stranded survivor!
                let targetPerson = null;
                let nearestDist = Infinity;
                for (const p of this.people) {
                    if (p.isPickedUp) continue;
                    const d = Math.hypot(p.x - e.x, p.z - e.z);
                    if (d < nearestDist) {
                        nearestDist = d;
                        targetPerson = p;
                    }
                }

                if (targetPerson) {
                    const dx = targetPerson.x - e.x;
                    const dz = targetPerson.z - e.z;
                    const dist = Math.hypot(dx, dz) || 1;
                    const desiredYaw = Math.atan2(dx, dz);
                    const deltaYaw = normalizeAngle(desiredYaw - e.yaw);
                    e.yaw = normalizeAngle(e.yaw + clamp(deltaYaw, -0.05, 0.05));

                    const nextX = e.x + (dx / dist) * tankSpeed;
                    const nextZ = e.z + (dz / dist) * tankSpeed;
                    // Respect Home Helipad safe perimeter
                    if (Math.hypot(nextX - this.helipad.x, nextZ - this.helipad.z) > this.helipad.radius + 4) {
                        e.x = clamp(nextX, -FLIGHT_BOUND, FLIGHT_BOUND);
                        e.z = clamp(nextZ, -FLIGHT_BOUND, FLIGHT_BOUND);
                    }

                    // Eliminate survivor if Raider reaches them!
                    if (Math.hypot(targetPerson.x - e.x, targetPerson.z - e.z) <= ENEMY_KILL_PERSON_RADIUS) {
                        targetPerson.isPickedUp = true;
                        this.killed += 1;
                        this.levelKilled += 1;
                        this._spawnExplosion(targetPerson.x, GROUND_LEVEL + 0.8, targetPerson.z, 'red', 2.2, 24);
                        this._emitEvent(`⚠ Survivor lost to Raider! (${this.people.length - 1} left)`);
                    }
                } else {
                    // No ground survivors left: stalk toward player's ground projection outside helipad
                    const dx = h.x - e.x;
                    const dz = h.z - e.z;
                    const dist = Math.hypot(dx, dz) || 1;
                    if (dist > 16) {
                        const nx = e.x + (dx / dist) * tankSpeed * 0.8;
                        const nz = e.z + (dz / dist) * tankSpeed * 0.8;
                        if (Math.hypot(nx - this.helipad.x, nz - this.helipad.z) > this.helipad.radius + 6) {
                            e.x = clamp(nx, -FLIGHT_BOUND, FLIGHT_BOUND);
                            e.z = clamp(nz, -FLIGHT_BOUND, FLIGHT_BOUND);
                        }
                        e.yaw = Math.atan2(dx, dz);
                    }
                }

                // Turret tracks player chopper and fires anti-air tracer shells when in range
                const dxH = h.x - e.x;
                const dyH = h.y - (e.y + 0.7);
                const dzH = h.z - e.z;
                const distH = Math.hypot(dxH, dyH, dzH);
                e.turretYaw = Math.atan2(dxH, dzH);

                if (distH < 38 && e.fireCooldown <= 0 && !h.isOnHelipad) {
                    const aimNorm = distH || 1;
                    this.projectiles.push({
                        uid: this.projectileUIDCounter++,
                        owner: 'enemy',
                        x: e.x + Math.sin(e.turretYaw) * 1.3,
                        y: e.y + 0.95,
                        z: e.z + Math.cos(e.turretYaw) * 1.3,
                        vx: (dxH / aimNorm) * ENEMY_BULLET_SPEED,
                        vy: (dyH / aimNorm) * ENEMY_BULLET_SPEED,
                        vz: (dzH / aimNorm) * ENEMY_BULLET_SPEED,
                        life: ENEMY_BULLET_LIFETIME,
                        damage: 12
                    });
                    e.fireCooldown = Math.max(65, 118 - this.level * 7);
                }
            } else if (e.type === 'chopper') {
                // Enemy Attack Chopper (Level 2+): hunts the player helicopter & fires air-to-air bursts!
                e.mainRotorAngle = (e.mainRotorAngle + ROTOR_SPIN_SPEED * 1.15) % (Math.PI * 2);
                e.tailRotorAngle = (e.tailRotorAngle + ROTOR_SPIN_SPEED * 1.15) % (Math.PI * 2);

                const dxH = h.x - e.x;
                const dzH = h.z - e.z;
                const horizH = Math.hypot(dxH, dzH) || 1;
                const desiredAlt = clamp(Math.max(7.5, h.y + 1.5), 7.5, 22);
                e.y = lerp(e.y, desiredAlt, 0.03);

                let moveX = dxH / horizH;
                let moveZ = dzH / horizH;
                if (horizH < 20) {
                    // Strafe/orbit menacingly around the player at close range
                    const perpX = -moveZ * e.orbitDir;
                    const perpZ = moveX * e.orbitDir;
                    moveX = perpX * 0.85 - moveX * 0.25;
                    moveZ = perpZ * 0.85 - moveZ * 0.25;
                }
                const mLen = Math.hypot(moveX, moveZ) || 1;
                moveX /= mLen;
                moveZ /= mLen;

                const speed = ENEMY_CHOPPER_SPEED + Math.min(0.04, (this.level - 2) * 0.012);
                e.x = clamp(e.x + moveX * speed, -FLIGHT_BOUND, FLIGHT_BOUND);
                e.z = clamp(e.z + moveZ * speed, -FLIGHT_BOUND, FLIGHT_BOUND);

                const aimYaw = Math.atan2(dxH, dzH);
                const turnDelta = normalizeAngle(aimYaw - e.yaw);
                e.yaw = normalizeAngle(e.yaw + clamp(turnDelta, -0.055, 0.055));
                e.pitch = 0.12;
                e.roll = clamp(-turnDelta * 0.35, -0.3, 0.3);

                // Mid-air collision check with player helicopter
                const dist3D = Math.hypot(dxH, h.y - e.y, dzH);
                if (dist3D < 3.0) {
                    this._damageHelicopter(24, 'crashed');
                    e.hp -= 1;
                    e.hitFlash = 10;
                    // Push apart so they don't stick together
                    const pushX = (e.x - h.x) / (horizH || 1);
                    const pushZ = (e.z - h.z) / (horizH || 1);
                    e.x = clamp(e.x + pushX * 5, -FLIGHT_BOUND, FLIGHT_BOUND);
                    e.z = clamp(e.z + pushZ * 5, -FLIGHT_BOUND, FLIGHT_BOUND);
                    if (e.hp <= 0) {
                        this._destroyEnemy(i);
                        continue;
                    }
                }

                // Air-to-air plasma cannon
                if (dist3D < 48 && e.fireCooldown <= 0 && !h.isOnHelipad) {
                    const dyH = h.y - e.y;
                    const d = dist3D || 1;
                    this.projectiles.push({
                        uid: this.projectileUIDCounter++,
                        owner: 'enemy',
                        x: e.x + Math.sin(e.yaw) * 1.9,
                        y: e.y - 0.1,
                        z: e.z + Math.cos(e.yaw) * 1.9,
                        vx: (dxH / d) * (ENEMY_BULLET_SPEED * 1.2),
                        vy: (dyH / d) * (ENEMY_BULLET_SPEED * 1.2),
                        vz: (dzH / d) * (ENEMY_BULLET_SPEED * 1.2),
                        life: ENEMY_BULLET_LIFETIME,
                        damage: 14
                    });
                    e.fireCooldown = Math.max(52, 92 - this.level * 6);
                }
            }
        }

        // Remove any survivors killed by Raiders this tick
        this.people = this.people.filter(p => !p.isPickedUp);
    }

    _destroyEnemy(index) {
        const e = this.enemies[index];
        const isChopper = e.type === 'chopper';
        this.enemies.splice(index, 1);
        this.enemiesDestroyed += 1;
        this.missionScore += isChopper ? 400 : 150;
        this._spawnExplosion(e.x, e.y + 0.5, e.z, 'fire', isChopper ? 4.4 : 3.2, isChopper ? 38 : 28);
        this._emitEvent(isChopper ? 'Enemy Gunship destroyed! (+400)' : 'Raider Tank destroyed! (+150)');
    }

    _updateProjectiles() {
        const h = this.helicopter;
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.z += p.vz;
            p.life -= 1;

            if (
                p.life <= 0 ||
                p.y < GROUND_LEVEL - 0.2 ||
                Math.abs(p.x) > WORLD_HALF_SIZE ||
                Math.abs(p.z) > WORLD_HALF_SIZE
            ) {
                this.projectiles.splice(i, 1);
                continue;
            }

            if (p.owner === 'player') {
                let hit = false;
                for (let j = this.enemies.length - 1; j >= 0; j--) {
                    const e = this.enemies[j];
                    const hitY = e.type === 'tank' ? e.y + 0.5 : e.y;
                    const d = Math.hypot(p.x - e.x, p.y - hitY, p.z - e.z);
                    if (d <= e.radius + 0.9) {
                        e.hp -= p.damage;
                        e.hitFlash = 8;
                        this._spawnExplosion(p.x, p.y, p.z, 'spark', 1.3, 12);
                        if (e.hp <= 0) {
                            this._destroyEnemy(j);
                        }
                        hit = true;
                        break;
                    }
                }
                if (hit) {
                    this.projectiles.splice(i, 1);
                }
            } else if (p.owner === 'enemy') {
                const d = Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z);
                if (d <= 2.15) {
                    this.projectiles.splice(i, 1);
                    this._spawnExplosion(p.x, p.y, p.z, 'red', 1.6, 16);
                    this._damageHelicopter(p.damage, 'crashed');
                }
            }
        }
    }

    _updateExplosions() {
        for (let i = this.explosions.length - 1; i >= 0; i--) {
            this.explosions[i].life -= 1;
            if (this.explosions[i].life <= 0) {
                this.explosions.splice(i, 1);
            }
        }
    }

    _updateHelipadDropoff() {
        const h = this.helicopter;
        if (h.isLanded && h.isOnHelipad) {
            // Repair helicopter hull gently while safely landed on Home Helipad
            if (h.health < h.maxHealth) {
                h.health = Math.min(h.maxHealth, h.health + HELIPAD_REPAIR_RATE);
            }
            if (!this.instantRescue && this.onboard > 0) {
                const dropped = this.onboard;
                this.rescued += dropped;
                this.levelRescued += dropped;
                this.missionScore += dropped * 100;
                this.onboard = 0;
                this.padPulseTimer = 90;
                this._emitEvent(`+${dropped} Rescued at Home Helipad!`);
            }
        }
    }

    /**
     * Checks level completion (all living survivors saved) or mission failure (all survivors lost).
     */
    _checkLevelOrEndGame() {
        if (this.gameOver) return;
        if (this.people.length > 0 || this.onboard > 0) return;

        if (this.levelRescued > 0) {
            this._advanceLevel();
        } else if (this.levelKilled > 0) {
            this.gameOver = true;
            this.gameOverReason = 'all_lost';
            this._emitEvent('ALL SURVIVORS LOST — MISSION FAILED!');
        }
    }

    _advanceLevel() {
        this.level += 1;
        this.missionScore += 500 * (this.level - 1);
        this.levelRescued = 0;
        this.levelKilled = 0;
        this.helicopter.health = Math.min(this.helicopter.maxHealth, this.helicopter.health + 40);
        this.projectiles = [];
        this.enemies = [];

        const nextPeopleCount = Math.min(18, INITIAL_PEOPLE_COUNT + (this.level - 1) * 2);
        this.levelTotalPeople = nextPeopleCount;
        this.spawnPeople(nextPeopleCount);

        const nextTanks = Math.min(8, 2 + this.level);
        this.spawnGroundRaiders(nextTanks);

        const nextChoppers = this.level >= 4 ? 2 : (this.level >= 2 ? 1 : 0);
        if (nextChoppers > 0) {
            this.spawnEnemyChopper(nextChoppers);
        }

        this.levelBannerTimer = 180;
        const chopperNote = nextChoppers > 0
            ? ` — ${nextChoppers === 1 ? 'ENEMY CHOPPER' : `${nextChoppers} ENEMY CHOPPERS`} INBOUND!`
            : '';
        this._emitEvent(`★ LEVEL ${this.level}${chopperNote} (${nextPeopleCount} Survivors)`);
    }

    _snapCameraToMode() {
        const h = this.helicopter;
        this._cameraYaw = h.yaw;
        if (this.cameraMode === 'pov') {
            const fwdX = Math.sin(h.yaw);
            const fwdZ = Math.cos(h.yaw);
            this.camera.x = h.x + fwdX * (1.45 * HELICOPTER_SCALE);
            this.camera.y = h.y + 0.25 * HELICOPTER_SCALE;
            this.camera.z = h.z + fwdZ * (1.45 * HELICOPTER_SCALE);
            this.camera.lookAtX = this.camera.x + fwdX * 26;
            this.camera.lookAtY = this.camera.y - 3.6;
            this.camera.lookAtZ = this.camera.z + fwdZ * 26;
        } else if (this.cameraMode === 'chase') {
            const fwdX = Math.sin(h.yaw);
            const fwdZ = Math.cos(h.yaw);
            this.camera.x = h.x - fwdX * 16.5;
            this.camera.y = Math.max(2.6, h.y + 6.4);
            this.camera.z = h.z - fwdZ * 16.5;
            this.camera.lookAtX = h.x + fwdX * 10;
            this.camera.lookAtY = Math.max(0.8, h.y - 0.5);
            this.camera.lookAtZ = h.z + fwdZ * 10;
        } else {
            this.camera.x = h.x + FIXED_CAMERA_OFFSET.x;
            this.camera.y = h.y + FIXED_CAMERA_OFFSET.y;
            this.camera.z = h.z + FIXED_CAMERA_OFFSET.z;
            this.camera.lookAtX = h.x;
            this.camera.lookAtY = h.y + 1.0;
            this.camera.lookAtZ = h.z;
        }
    }

    _updateLightAndCamera() {
        const h = this.helicopter;

        this.light.x = h.x + 15;
        this.light.y = h.y + 25;
        this.light.z = h.z + 20;
        this.light.targetX = h.x;
        this.light.targetY = h.y;
        this.light.targetZ = h.z;

        if (this.cameraMode === 'pov') {
            // Crisp zero-lag 1st-person cockpit camera inside nose canopy
            const fwdX = Math.sin(h.yaw);
            const fwdZ = Math.cos(h.yaw);
            this.camera.x = h.x + fwdX * (1.45 * HELICOPTER_SCALE);
            this.camera.y = h.y + 0.25 * HELICOPTER_SCALE;
            this.camera.z = h.z + fwdZ * (1.45 * HELICOPTER_SCALE);
            this.camera.lookAtX = this.camera.x + fwdX * 26;
            this.camera.lookAtY = this.camera.y - 3.6 - h.pitch * 6;
            this.camera.lookAtZ = this.camera.z + fwdZ * 26;
        } else if (this.cameraMode === 'chase') {
            // Smooth 3rd-person follow cam behind the tail rotor
            const yawDiff = normalizeAngle(h.yaw - this._cameraYaw);
            this._cameraYaw = normalizeAngle(this._cameraYaw + yawDiff * 0.14);
            const fwdX = Math.sin(this._cameraYaw);
            const fwdZ = Math.cos(this._cameraYaw);
            const desiredCamX = h.x - fwdX * 16.5;
            const desiredCamY = Math.max(2.6, h.y + 6.4);
            const desiredCamZ = h.z - fwdZ * 16.5;

            this.camera.x = lerp(this.camera.x, desiredCamX, 0.16);
            this.camera.y = lerp(this.camera.y, desiredCamY, 0.16);
            this.camera.z = lerp(this.camera.z, desiredCamZ, 0.16);

            this.camera.lookAtX = h.x + fwdX * 10;
            this.camera.lookAtY = Math.max(0.8, h.y - 0.5);
            this.camera.lookAtZ = h.z + fwdZ * 10;
        } else {
            const desiredCamX = h.x + FIXED_CAMERA_OFFSET.x;
            const desiredCamY = h.y + FIXED_CAMERA_OFFSET.y;
            const desiredCamZ = h.z + FIXED_CAMERA_OFFSET.z;

            this.camera.x = lerp(this.camera.x, desiredCamX, CAMERA_LERP_FACTOR);
            this.camera.y = lerp(this.camera.y, desiredCamY, CAMERA_LERP_FACTOR);
            this.camera.z = lerp(this.camera.z, desiredCamZ, CAMERA_LERP_FACTOR);

            this.camera.lookAtX = h.x;
            this.camera.lookAtY = h.y + 1.0;
            this.camera.lookAtZ = h.z;
        }
    }

    _emitEvent(message) {
        this.lastEvent = message;
        this.eventTimer = 155;
    }

    /**
     * Returns a compact read-only snapshot for HUD/tests.
     */
    getSnapshot() {
        return {
            tick: this.tick,
            level: this.level,
            rescued: this.rescued,
            killed: this.killed,
            onboard: this.onboard,
            maxCapacity: this.maxCapacity,
            peopleOnGround: this.people.length,
            enemyCount: this.enemies.length,
            enemyChoppers: this.enemies.filter(e => e.type === 'chopper').length,
            enemiesDestroyed: this.enemiesDestroyed,
            missionScore: this.missionScore,
            health: Math.round(this.helicopter.health),
            maxHealth: this.helicopter.maxHealth,
            gameOver: this.gameOver,
            gameOverReason: this.gameOverReason,
            cameraMode: this.cameraMode,
            treeCount: this.trees.length,
            altitudeAGL: this.getAltitudeAGL(),
            wireframe: this.wireframe,
            instantRescue: this.instantRescue,
            wasdMode: this.wasdMode,
            isLanded: this.helicopter.isLanded,
            isOnHelipad: this.helicopter.isOnHelipad,
            lastEvent: this.lastEvent
        };
    }
}
