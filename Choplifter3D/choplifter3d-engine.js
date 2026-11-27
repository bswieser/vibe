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
        this.instantRescue = Boolean(options.instantRescue ?? false);
        this.wasdMode = Boolean(options.wasdMode ?? false);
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
        this.rescued = 0;
        this.onboard = 0;
        this.maxCapacity = MAX_ONBOARD_CAPACITY;
        this.personUIDCounter = 0;
        this.treeUIDCounter = 0;
        this.lastEvent = null;
        this.eventTimer = 0;
        this.padPulseTimer = 0;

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
            currentSpeed: 0
        };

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

        this.spawnPeople(this.initialPeopleCount);
        this.spawnTrees(this.initialTreeCount);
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
            this.onboard = 0;
            this._emitEvent(`+${banked} rescued (Instant Mode)`);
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

        return { moveX, moveZ, ascend, descend };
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

        this._updateHelicopter(keys);
        this._updatePeople();
        this._updateHelipadDropoff();
        this._updateLightAndCamera();
    }

    _updateHelicopter(keys) {
        const h = this.helicopter;
        const { moveX, moveZ, ascend, descend } = this.parseControls(keys);

        const isOnGround = h.y <= EFFECTIVE_MIN_ALTITUDE + 0.01;
        h.isOnGround = isOnGround;
        h.isTurningSharply = false;
        h.vx = 0;
        h.vz = 0;
        h.currentSpeed = 0;

        let targetPitch = 0;
        let targetRoll = 0;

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

        // Respawn people so the rescue loop stays active
        if (this.people.length === 0 && this.onboard === 0) {
            this.spawnPeople(5);
            this._emitEvent('New survivors spotted on radar!');
        } else if (this.people.length < MIN_PEOPLE_BEFORE_RESPAWN && this.rng() < RESPAWN_CHANCE_PER_TICK) {
            this.spawnPeople(1);
        }
    }

    _updateHelipadDropoff() {
        if (this.instantRescue) return;
        const h = this.helicopter;
        if (h.isLanded && h.isOnHelipad && this.onboard > 0) {
            const dropped = this.onboard;
            this.rescued += dropped;
            this.onboard = 0;
            this.padPulseTimer = 90;
            this._emitEvent(`+${dropped} Rescued at Home Helipad!`);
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

    _emitEvent(message) {
        this.lastEvent = message;
        this.eventTimer = 140;
    }

    /**
     * Returns a compact read-only snapshot for HUD/tests.
     */
    getSnapshot() {
        return {
            tick: this.tick,
            rescued: this.rescued,
            onboard: this.onboard,
            maxCapacity: this.maxCapacity,
            peopleOnGround: this.people.length,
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
