/**
 * @file Choplifter/choplifter-engine.js
 * @description Pure headless simulation engine for Wireframe Choplifter Enhanced.
 * Zero DOM dependencies; supports deterministic seeded RNG and frame-by-frame stepping.
 */

export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 550;
export const GROUND_LEVEL = CANVAS_HEIGHT - 50;

export const WIREFRAME_COLOR = 'lime';
export const ENEMY_COLOR = 'orangered';
export const SAFE_ZONE_COLOR = 'rgba(0, 255, 0, 0.08)';

export const ORIENTATION_RIGHT = 0;
export const ORIENTATION_LEFT = 1;
export const ORIENTATION_FORWARD = 2;
export const ORIENTATION_TRANSITION_F_R = 10;
export const ORIENTATION_TRANSITION_F_L = 11;

export const HOSTAGES_PER_BUILDING = 8;
export const HOSTAGE_WANDER_RADIUS = 75;
export const HOSTAGE_WANDER_INTERVAL = 100;
export const HOSTAGE_HEIGHT = 18;
export const HOSTAGE_WIDTH = 6;
export const HOSTAGE_PICKUP_RADIUS = 180;

export const DOUBLE_TAP_DELAY = 300;
export const LEVEL_TRANSITION_FRAMES = 180;
export const PLAYER_DEATH_FRAMES = 75;
export const BOMB_SPLASH_RADIUS = 55;

export function degreesToRadians(d) {
    return d * Math.PI / 180;
}

export function createSeededRng(seed = 2025) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Segment-vs-AABB intersection check (Liang-Barsky) so fast bullets/shells
 * never skip through helicopters, tanks, bunkers, or hostages.
 */
function segmentIntersectsRect(x1, y1, x2, y2, left, top, right, bottom) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    let t0 = 0;
    let t1 = 1;
    const checks = [
        [-dx, x1 - left],
        [dx, right - x1],
        [-dy, y1 - top],
        [dy, bottom - y1]
    ];
    for (const [p, q] of checks) {
        if (p === 0) {
            if (q < 0) return false;
        } else {
            const r = q / p;
            if (p < 0) {
                if (r > t1) return false;
                if (r > t0) t0 = r;
            } else {
                if (r < t0) return false;
                if (r < t1) t1 = r;
            }
        }
    }
    return t0 <= t1;
}

export class ChoplifterGame {
    constructor({
        canvasWidth = CANVAS_WIDTH,
        canvasHeight = CANVAS_HEIGHT,
        rng = Math.random
    } = {}) {
        this.canvasWidth = canvasWidth;
        this.canvasHeight = canvasHeight;
        this.groundLevel = canvasHeight - 50;
        this.worldWidth = canvasWidth * 3;
        this.worldHeight = canvasHeight;
        this.rng = rng;

        this.camera = { x: 0, y: 0, width: canvasWidth, height: canvasHeight };
        // BASE building on far left (x = 15..125) + dedicated HELIPAD right next to it (x = 140..250)
        // both enclosed inside the green Safe Zone (x < 280).
        this.base = {
            worldX: 15,
            worldY: this.groundLevel - 80,
            width: 110,
            height: 80,
            helipadX: 140,
            helipadWidth: 110,
            helipadCenterX: 195,
            safeZoneBoundaryX: 280,
            doorX: 70,
            doorY: this.groundLevel,
            isAtBase(chopperWorldX) {
                return chopperWorldX >= 0 && chopperWorldX <= this.helipadX + this.helipadWidth + 15;
            },
            isInSafeZone(objectWorldX) {
                return objectWorldX < this.safeZoneBoundaryX;
            }
        };

        this.score = { rescued: 0, onboard: 0, tanksDestroyed: 0, choppersDestroyed: 0, hostagesLost: 0 };
        this._events = [];
        this.currentLevel = 1;
        this.totalHostagesInLevel = 0;
        this.hostagesRescuedThisLevel = 0;
        this.levelMessage = '';
        this.levelMessageTimer = 0;
        this.gameFrame = 0;
        this.gameOver = false;
        this.gameOverMessage = '';
        this.playerDying = false;
        this.playerDeathTimer = 0;
        this.pendingGameOverMessage = '';
        this.screenShakeTimer = 0;
        this.hitFlashTimer = 0;
        this.levelTransitionActive = false;
        this.levelTransitionTimer = 0;

        this.lastLeftTapTime = 0;
        this.lastRightTapTime = 0;

        this.helicopter = null;
        this.hostageBuildings = [];
        this.hostages = [];
        this.disembarkingHostages = [];
        this.tanks = [];
        this.tankSpawnConfig = null;
        this.enemyBase = null;
        this.enemyChopper = null;
        this.bullets = [];
        this.effects = [];
        this.scenery = [];

        this.initLevel(1);
    }

    get hostagesLost() {
        return this.score.hostagesLost;
    }

    _emitEvent(type, payload = {}) {
        if (this._events.length >= 64) {
            this._events.shift();
        }
        this._events.push({ type, ...payload });
    }

    drainEvents() {
        if (this._events.length === 0) return [];
        const out = this._events;
        this._events = [];
        return out;
    }

    /**
     * Backwards-compatible accessor returning the primary active tank
     * (or the most recently tracked tank object if none are alive).
     */
    get tank() {
        return this.tanks.find(t => t.health > 0) || this.tanks[0] || null;
    }

    set tank(val) {
        this.tanks = val ? [val] : [];
    }

    _makeBaseChopperProps(overrides = {}) {
        const targetRotorSpeed = 0.5;
        return {
            type: 'player',
            // Spawn cleanly centered above the Helipad (clear of the BASE building) facing right
            worldX: this.base.helipadCenterX,
            worldY: this.groundLevel - 95,
            width: 60,
            height: 30,
            strafeSpeedMultiplier: 0.65,
            logicalOrientation: ORIENTATION_RIGHT,
            visualOrientation: ORIENTATION_RIGHT,
            isTurning: false,
            turnTimer: 0,
            turnDuration: 12,
            targetLogicalOrientation: ORIENTATION_RIGHT,
            tiltAngle: 0,
            forwardTiltAngle: 0,
            tiltFactor: 0.04,
            maxTilt: degreesToRadians(25),
            maxForwardTilt: degreesToRadians(35),
            transitionTiltAngle: degreesToRadians(20),
            rotorAngle: 0,
            rotorSpeed: targetRotorSpeed,
            targetRotorSpeed,
            defaultRotorSpeed: targetRotorSpeed,
            rotorAcceleration: 0.008,
            landed: false,
            hostages: [],
            maxHostages: 8,
            health: 100,
            maxHealth: 100,
            fireCooldown: 0,
            fireRate: 12,
            contactCooldown: 0,
            isInSafeZone: true,
            isPlayer: true,
            color: WIREFRAME_COLOR,
            velocityX: 0,
            velocityY: 0,
            thrustForce: 0.16,
            dragFactor: 0.965,
            maxHorizontalSpeed: 3.8,
            maxVerticalSpeed: 2.6,
            ...overrides
        };
    }

    _makeTank(worldX, patrolTargetX) {
        const tankMaxHealth = 75 + (this.currentLevel - 1) * 15;
        return {
            type: 'tank',
            worldX,
            worldY: this.groundLevel - 12,
            width: 52,
            height: 24,
            speed: 0.4 + (this.currentLevel - 1) * 0.07,
            turretAngle: Math.PI,
            targetTurretAngle: Math.PI,
            turretTurnSpeed: 0.025,
            fireCooldown: 45 + Math.floor(this.rng() * 35),
            fireRate: Math.max(55, 105 - (this.currentLevel - 1) * 10),
            health: tankMaxHealth,
            maxHealth: tankMaxHealth,
            engagementRange: 440,
            standoffDistance: 115,
            patrolTargetX,
            isPatrolling: true,
            targetEntity: null
        };
    }

    createScenery() {
        this.scenery = [];
        const numberOfElements = Math.floor(this.worldWidth / 160);
        for (let i = 0; i < numberOfElements; i++) {
            const x = this.base.safeZoneBoundaryX + 30 + this.rng() * (this.worldWidth - this.base.safeZoneBoundaryX - 280);
            this.scenery.push({
                worldX: x,
                worldY: this.groundLevel,
                type: this.rng() < 0.6 ? 'pineTree' : 'deciduousTree',
                size: 20 + this.rng() * 30
            });
        }
        this.scenery.sort((a, b) => a.worldX - b.worldX);
    }

    initLevel(level = this.currentLevel) {
        this.currentLevel = level;
        this.worldWidth = this.canvasWidth * (2 + this.currentLevel);

        this.helicopter = this._makeBaseChopperProps();
        this.hostageBuildings = [];
        this.hostages = [];
        this.disembarkingHostages = [];
        this.bullets = [];
        this.effects = [];
        this.tanks = [];
        this.enemyChopper = null;
        this.score.onboard = 0;
        this.playerDying = false;
        this.playerDeathTimer = 0;
        this.pendingGameOverMessage = '';
        this.screenShakeTimer = 0;
        this.hitFlashTimer = 0;

        this.enemyBase = {
            worldX: this.worldWidth - 240,
            worldY: this.groundLevel - 120,
            width: 225,
            height: 120
        };

        this.totalHostagesInLevel = 0;
        this.hostagesRescuedThisLevel = 0;

        const numberOfBunkers = this.currentLevel;
        const bunkerSpacing = 680;
        const firstBunkerOffset = 460;
        const maxBunkerX = this.enemyBase.worldX - 180;

        for (let i = 0; i < numberOfBunkers; i++) {
            const rawX = this.base.safeZoneBoundaryX + firstBunkerOffset + (i * bunkerSpacing) + (this.rng() * 80 - 40);
            const bldg = {
                id: `bldg-${i}`,
                worldX: Math.max(this.base.safeZoneBoundaryX + 200, Math.min(maxBunkerX, rawX)),
                worldY: this.groundLevel - 70,
                width: 100,
                height: 70,
                hostagesInside: HOSTAGES_PER_BUILDING,
                hostagesReleased: 0,
                health: 75,
                maxHealth: 75,
                isOpen: false
            };
            this.hostageBuildings.push(bldg);
            this.totalHostagesInLevel += bldg.hostagesInside;
        }

        // Level-scaled tank waves: balanced initial count + timed reinforcements from Enemy Base
        const maxActiveTanks = Math.min(3, this.currentLevel);
        const maxTotalTanks = Math.min(8, this.currentLevel * 2);
        const respawnDelayFrames = Math.max(480, 960 - (this.currentLevel - 1) * 120);
        const initialTankX = Math.min(
            this.enemyBase.worldX - 100,
            Math.max(this.base.safeZoneBoundaryX + 650, this.worldWidth - (this.currentLevel * 180 + 480))
        );
        this.tanks.push(this._makeTank(initialTankX, this.base.safeZoneBoundaryX + 180));
        this.tankSpawnConfig = {
            maxActive: maxActiveTanks,
            maxTotal: maxTotalTanks,
            spawnedCount: 1,
            respawnDelayFrames,
            spawnTimer: respawnDelayFrames
        };

        if (this.currentLevel >= 2) {
            const enemyMaxHealth = 75 + (this.currentLevel - 2) * 20;
            this.enemyChopper = this._makeBaseChopperProps({
                type: 'enemyChopper',
                worldX: this.enemyBase.worldX - 100,
                worldY: this.groundLevel - 150,
                logicalOrientation: ORIENTATION_LEFT,
                visualOrientation: ORIENTATION_LEFT,
                targetLogicalOrientation: ORIENTATION_LEFT,
                health: enemyMaxHealth,
                maxHealth: enemyMaxHealth,
                maxHorizontalSpeed: 2.2 + (this.currentLevel - 2) * 0.15,
                maxVerticalSpeed: 2.0 + (this.currentLevel - 2) * 0.15,
                thrustForce: 0.11 + (this.currentLevel - 2) * 0.018,
                dragFactor: 0.965,
                fireRate: Math.max(24, 48 - (this.currentLevel - 2) * 5),
                color: ENEMY_COLOR,
                isPlayer: false,
                isInSafeZone: false,
                hostages: [],
                targetEntity: null,
                aiState: 'patrolling',
                patrolTargetX: this.enemyBase.worldX - 300,
                engagementRange: 480,
                optimalAltitude: this.groundLevel - 220,
                aiActionTimer: 0,
                aiBombingOffsetX: 0
            });
        }

        this.createScenery();
        this.camera.x = 0;
        this.updateCamera();
        this.showLevelMessage(`Level ${this.currentLevel} — Breach Bunkers & Rescue Hostages!`, 150);
    }

    restart() {
        this.score = { rescued: 0, onboard: 0, tanksDestroyed: 0, choppersDestroyed: 0, hostagesLost: 0 };
        this._events = [];
        this.gameFrame = 0;
        this.gameOver = false;
        this.gameOverMessage = '';
        this.playerDying = false;
        this.playerDeathTimer = 0;
        this.pendingGameOverMessage = '';
        this.levelTransitionActive = false;
        this.levelTransitionTimer = 0;
        this.lastLeftTapTime = 0;
        this.lastRightTapTime = 0;
        this.initLevel(1);
    }

    showLevelMessage(msg, duration = 120) {
        this.levelMessage = msg;
        this.levelMessageTimer = duration;
    }

    /**
     * Immediately enters Game Over (used by tests or after player death explosion completes).
     */
    triggerGameOver(message) {
        if (this.gameOver) return;
        this.playerDying = false;
        this.playerDeathTimer = 0;
        this.gameOver = true;
        this.gameOverMessage = message;
    }

    /**
     * Starts a visible destruction explosion sequence before displaying Game Over.
     */
    beginPlayerDeath(message) {
        if (this.gameOver || this.playerDying) return;
        this.playerDying = true;
        this.playerDeathTimer = PLAYER_DEATH_FRAMES;
        this.pendingGameOverMessage = message;
        this.screenShakeTimer = 28;
        this.hitFlashTimer = 18;
        this.createEffect(this.helicopter.worldX, this.helicopter.worldY, 'explosion', 'orange', 65);
        this.createEffect(this.helicopter.worldX - 12, this.helicopter.worldY + 5, 'explosion', 'yellow', 42);
        this.showLevelMessage('MAYDAY! HELICOPTER DESTROYED!', PLAYER_DEATH_FRAMES);
    }

    getMissionHint() {
        if (this.gameOver) return '';
        if (this.playerDying) return 'CHOPPER DESTROYED!';
        if (this.levelTransitionActive) return `LEVEL ${this.currentLevel} CLEARED!`;

        const h = this.helicopter;
        if (h.hostages.length > 0) {
            if (this.base.isAtBase(h.worldX)) {
                return h.landed
                    ? 'HOSTAGES DISEMBARKING TO BASE!'
                    : 'LAND ON HELIPAD [H] (HOLD ↓ OR SPACE) TO DROP OFF!';
            }
            if (h.hostages.length >= h.maxHostages || this.hostages.length === 0) {
                return `CARRYING ${h.hostages.length}/${h.maxHostages} — FLY LEFT TO HELIPAD [H] TO RESCUE!`;
            }
            return `ONBOARD: ${h.hostages.length}/${h.maxHostages} — BOARD MORE OR RETURN TO HELIPAD [H]`;
        }

        const boarding = this.hostages.some(hs => hs.isRunningToChopper);
        if (boarding) return 'HOLD STILL — HOSTAGES BOARDING!';

        if (this.hostages.length > 0) {
            const nearHostage = this.hostages.some(hs => Math.abs(hs.worldX - h.worldX) <= HOSTAGE_PICKUP_RADIUS);
            if (nearHostage && !h.landed) {
                return 'GENTLY DESCEND (↓) OR PRESS SPACE TO LAND & PICK UP!';
            }
            return `${this.hostages.length} HOSTAGES FREE — LAND NEAR THEM TO PICK UP!`;
        }

        const closedBunkers = this.hostageBuildings.filter(b => !b.isOpen).length;
        if (closedBunkers > 0) {
            return 'FLY RIGHT → SHOOT BUNKER (HOLD F) TO FREE HOSTAGES! (R: ROTATE)';
        }
        return 'RETURN TO BASE!';
    }

    updateCamera() {
        if (!this.helicopter) return;
        const targetCamX = this.helicopter.worldX - this.camera.width / 2;
        this.camera.x = Math.max(0, Math.min(this.worldWidth - this.camera.width, targetCamX));
    }

    initiateTurn(chopper, newTargetLogicalOrientation) {
        if (!chopper || chopper.isTurning || newTargetLogicalOrientation === chopper.logicalOrientation || chopper.landed) {
            return false;
        }
        chopper.targetLogicalOrientation = newTargetLogicalOrientation;
        chopper.isTurning = true;
        chopper.turnTimer = chopper.turnDuration;

        if ((chopper.logicalOrientation === ORIENTATION_FORWARD && newTargetLogicalOrientation === ORIENTATION_RIGHT) ||
            (chopper.logicalOrientation === ORIENTATION_RIGHT && newTargetLogicalOrientation === ORIENTATION_FORWARD)) {
            chopper.visualOrientation = ORIENTATION_TRANSITION_F_R;
        } else if ((chopper.logicalOrientation === ORIENTATION_FORWARD && newTargetLogicalOrientation === ORIENTATION_LEFT) ||
            (chopper.logicalOrientation === ORIENTATION_LEFT && newTargetLogicalOrientation === ORIENTATION_FORWARD)) {
            chopper.visualOrientation = ORIENTATION_TRANSITION_F_L;
        } else {
            // Smooth 180-degree flip via intermediate forward frame
            chopper.visualOrientation = ORIENTATION_FORWARD;
        }
        return true;
    }

    handleTapLeft(nowMs) {
        if (this.gameOver || this.playerDying || this.levelTransitionActive || this.helicopter.landed || this.helicopter.isTurning) return false;
        if (this.lastLeftTapTime !== 0 && nowMs - this.lastLeftTapTime < DOUBLE_TAP_DELAY) {
            this.lastLeftTapTime = 0;
            if (this.helicopter.logicalOrientation === ORIENTATION_FORWARD) {
                return this.initiateTurn(this.helicopter, ORIENTATION_LEFT);
            }
            if (this.helicopter.logicalOrientation === ORIENTATION_RIGHT) {
                return this.initiateTurn(this.helicopter, ORIENTATION_FORWARD);
            }
            return false;
        }
        this.lastLeftTapTime = nowMs;
        return false;
    }

    handleTapRight(nowMs) {
        if (this.gameOver || this.playerDying || this.levelTransitionActive || this.helicopter.landed || this.helicopter.isTurning) return false;
        if (this.lastRightTapTime !== 0 && nowMs - this.lastRightTapTime < DOUBLE_TAP_DELAY) {
            this.lastRightTapTime = 0;
            if (this.helicopter.logicalOrientation === ORIENTATION_FORWARD) {
                return this.initiateTurn(this.helicopter, ORIENTATION_RIGHT);
            }
            if (this.helicopter.logicalOrientation === ORIENTATION_LEFT) {
                return this.initiateTurn(this.helicopter, ORIENTATION_FORWARD);
            }
            return false;
        }
        this.lastRightTapTime = nowMs;
        return false;
    }

    /**
     * Convenience single-key rotation cycle (R key / Rotate button).
     * Cycles Right -> Forward -> Left -> Right.
     */
    rotatePlayerOrientation() {
        if (this.gameOver || this.playerDying || this.levelTransitionActive || this.helicopter.landed || this.helicopter.isTurning) return false;
        const cur = this.helicopter.logicalOrientation;
        const next = cur === ORIENTATION_RIGHT
            ? ORIENTATION_FORWARD
            : (cur === ORIENTATION_FORWARD ? ORIENTATION_LEFT : ORIENTATION_RIGHT);
        return this.initiateTurn(this.helicopter, next);
    }

    _landPlayerHelicopter() {
        const h = this.helicopter;
        h.landed = true;
        h.worldY = this.groundLevel - h.height / 2 - 8;
        h.velocityX = 0;
        h.velocityY = 0;
        h.tiltAngle = 0;
        h.forwardTiltAngle = 0;
        h.targetRotorSpeed = 0.08;
        if (this.base.isAtBase(h.worldX) && h.hostages.length > 0) {
            this.releaseHostagesToBase();
        }
    }

    _takeoffPlayerHelicopter() {
        const h = this.helicopter;
        h.landed = false;
        h.targetRotorSpeed = h.defaultRotorSpeed;
        h.velocityY = -0.8;
    }

    toggleLanding() {
        const h = this.helicopter;
        if (!h || this.gameOver || this.playerDying || this.levelTransitionActive) return false;
        // Forgiving 30px ground-clearance window for Space landing
        if (h.worldY + h.height / 2 + 8 >= this.groundLevel - 30 || h.landed) {
            if (!h.landed) {
                this._landPlayerHelicopter();
            } else {
                this._takeoffPlayerHelicopter();
            }
            return true;
        }
        return false;
    }

    releaseHostagesToBase() {
        const h = this.helicopter;
        const count = h.hostages.length;
        for (let i = 0; i < count; i++) {
            this.disembarkingHostages.push({
                worldX: h.worldX + (this.rng() * 14 - 7),
                worldY: this.groundLevel,
                targetWorldX: this.base.doorX,
                targetWorldY: this.base.doorY,
                speed: 1.5 + this.rng() * 0.3,
                animFrame: 0,
                legAngle: 0,
                isRunning: true,
                remove: false
            });
        }
        h.hostages = [];
        this.score.onboard = 0;
        return count;
    }

    fireWeapon(chopper) {
        if (!chopper || chopper.landed || chopper.fireCooldown > 0 || chopper.isTurning) return null;
        chopper.fireCooldown = chopper.fireRate;
        const bulletSpeed = chopper.isPlayer ? 8.5 : 6.5;
        let angle = 0;
        let bulletWorldX = chopper.worldX;
        let bulletWorldY = chopper.worldY;
        const currentVisualAngle = (chopper.logicalOrientation === ORIENTATION_FORWARD)
            ? chopper.forwardTiltAngle
            : chopper.tiltAngle;

        // Slight natural downward gun depression (~9°) for player side cannons so ground targets
        // (bunkers & tanks) are easy to hit from normal hovering altitude.
        const baseDepression = chopper.isPlayer ? degreesToRadians(9) : 0;

        if (chopper.logicalOrientation === ORIENTATION_RIGHT) {
            angle = currentVisualAngle + baseDepression;
            bulletWorldX += (chopper.width / 2) * Math.cos(currentVisualAngle);
            bulletWorldY += (chopper.width / 2) * Math.sin(currentVisualAngle) + 4;
        } else if (chopper.logicalOrientation === ORIENTATION_LEFT) {
            angle = Math.PI + currentVisualAngle - baseDepression;
            bulletWorldX += (-chopper.width / 2) * Math.cos(currentVisualAngle);
            bulletWorldY += (-chopper.width / 2) * Math.sin(currentVisualAngle) + 4;
        } else {
            angle = Math.PI / 2 + currentVisualAngle * 0.45;
            const cannonOffsetX = Math.sin(currentVisualAngle) * (chopper.height / 2 + 8);
            const cannonOffsetY = Math.cos(currentVisualAngle) * (chopper.height / 2 + 8);
            bulletWorldX -= cannonOffsetX;
            bulletWorldY += cannonOffsetY;
        }

        const isBomb = chopper.logicalOrientation === ORIENTATION_FORWARD;
        const bullet = {
            prevWorldX: bulletWorldX,
            prevWorldY: bulletWorldY,
            worldX: bulletWorldX,
            worldY: bulletWorldY,
            width: isBomb ? 8 : 7,
            height: isBomb ? 8 : 3,
            speedX: bulletSpeed * Math.cos(angle),
            speedY: bulletSpeed * Math.sin(angle),
            isPlayerBullet: chopper.isPlayer,
            isBomb,
            color: chopper.color,
            remove: false
        };
        this.bullets.push(bullet);
        this._emitEvent(isBomb ? 'bomb_drop' : 'cannon_fire', { isPlayer: chopper.isPlayer });
        return bullet;
    }

    firePlayerWeapon() {
        if (this.gameOver || this.playerDying || this.levelTransitionActive) return null;
        return this.fireWeapon(this.helicopter);
    }

    damageBuilding(bldg, amount) {
        if (!bldg || bldg.isOpen) return;
        bldg.health -= amount;
        this.createEffect(bldg.worldX + bldg.width / 2, bldg.worldY + bldg.height / 2, 'spark', WIREFRAME_COLOR, 1.2);
        if (bldg.health <= 0) {
            bldg.health = 0;
            bldg.isOpen = true;
            this.releaseHostagesFromBuilding(bldg);
            this.createEffect(bldg.worldX + bldg.width / 2, bldg.worldY + bldg.height / 2, 'explosion', 'orange', 38);
            this.screenShakeTimer = Math.max(this.screenShakeTimer, 10);
            this.showLevelMessage('BUNKER BREACHED! LAND TO RESCUE HOSTAGES!', 120);
            this._emitEvent('bunker_breach');
        } else {
            this._emitEvent('hit_spark');
        }
    }

    releaseHostagesFromBuilding(bldg) {
        for (let j = 0; j < bldg.hostagesInside; j++) {
            if (bldg.hostagesReleased < bldg.hostagesInside) {
                this.hostages.push({
                    type: 'hostage',
                    worldX: bldg.worldX + (bldg.width / 2) + (this.rng() * 28 - 14),
                    worldY: this.groundLevel,
                    targetWorldX: bldg.worldX + (bldg.width / 2) + (this.rng() * HOSTAGE_WANDER_RADIUS * 2 - HOSTAGE_WANDER_RADIUS),
                    speed: 1.0 + this.rng() * 0.25,
                    isBoarded: false,
                    isRunningToChopper: false,
                    isWandering: true,
                    wanderTimer: Math.floor(this.rng() * HOSTAGE_WANDER_INTERVAL),
                    animFrame: Math.floor(this.rng() * 60),
                    legAngle: 0,
                    originatingBuilding: bldg
                });
                bldg.hostagesReleased++;
            }
        }
    }

    damageChopper(chopper, amount, playerDeathReason = 'Your helicopter was destroyed!') {
        if (!chopper || chopper.health <= 0) return;
        chopper.health -= amount;
        this.createEffect(chopper.worldX, chopper.worldY, 'spark', chopper.color, 1.8);
        if (chopper.isPlayer) {
            this.screenShakeTimer = Math.max(this.screenShakeTimer, 10);
            this.hitFlashTimer = Math.max(this.hitFlashTimer, 12);
            this._emitEvent('player_damage', { amount, health: Math.max(0, chopper.health) });
        }
        if (chopper.health <= 0) {
            chopper.health = 0;
            if (chopper.isPlayer) {
                if (chopper.hostages && chopper.hostages.length > 0) {
                    this.score.hostagesLost += chopper.hostages.length;
                    chopper.hostages = [];
                    this.score.onboard = 0;
                }
                this._emitEvent('player_death');
                this.beginPlayerDeath(playerDeathReason);
            } else {
                this.score.choppersDestroyed++;
                this.screenShakeTimer = Math.max(this.screenShakeTimer, 16);
                this.createEffect(chopper.worldX, chopper.worldY, 'explosion', chopper.color, 55);
                this._emitEvent('explosion', { size: 'large', source: 'enemyChopper' });
                this.enemyChopper = null;
            }
        }
    }

    damageTank(amount, targetTank = null) {
        const tank = targetTank || this.tank;
        if (!tank || tank.health <= 0) return;
        tank.health -= amount;
        this.createEffect(tank.worldX, tank.worldY, 'tankHit', ENEMY_COLOR, 1.2);
        if (tank.health <= 0) {
            tank.health = 0;
            this.score.tanksDestroyed++;
            this.screenShakeTimer = Math.max(this.screenShakeTimer, 16);
            this.createEffect(tank.worldX, tank.worldY, 'explosion', ENEMY_COLOR, 55);
            this.showLevelMessage('ENEMY TANK DESTROYED!', 75);
            this._emitEvent('explosion', { size: 'large', source: 'tank' });
        } else {
            this._emitEvent('hit_spark');
        }
    }

    _applyBombSplash(worldX, isPlayerBomb) {
        if (isPlayerBomb) {
            for (const t of this.tanks) {
                if (t.health > 0 && Math.abs(t.worldX - worldX) <= BOMB_SPLASH_RADIUS + t.width / 2) {
                    this.damageTank(45, t);
                }
            }
            for (const bldg of this.hostageBuildings) {
                if (!bldg.isOpen &&
                    worldX >= bldg.worldX - BOMB_SPLASH_RADIUS &&
                    worldX <= bldg.worldX + bldg.width + BOMB_SPLASH_RADIUS) {
                    this.damageBuilding(bldg, 45);
                }
            }
        } else {
            for (let j = this.hostages.length - 1; j >= 0; j--) {
                const obj = this.hostages[j];
                if (!this.base.isInSafeZone(obj.worldX) && Math.abs(obj.worldX - worldX) <= BOMB_SPLASH_RADIUS * 0.65) {
                    this.createEffect(obj.worldX, obj.worldY - 6, 'spark', ENEMY_COLOR, 0.8);
                    this.hostages.splice(j, 1);
                    this.score.hostagesLost++;
                    this._emitEvent('hostage_lost', { cause: 'bomb' });
                }
            }
            const h = this.helicopter;
            if (h.health > 0 && !h.isInSafeZone &&
                Math.hypot(h.worldX - worldX, h.worldY - this.groundLevel) <= BOMB_SPLASH_RADIUS) {
                this.damageChopper(h, 20, 'Your helicopter was destroyed by enemy bomb blast!');
            }
        }
    }

    createEffect(worldX, worldY, type = 'spark', color = WIREFRAME_COLOR, sizeMultiplier = 1) {
        const effect = { worldX, worldY, timer: 0, maxTimer: 0, type, color, sizeMultiplier };
        switch (type) {
            case 'spark': {
                effect.timer = Math.round(16 * Math.min(2, sizeMultiplier));
                effect.maxTimer = effect.timer;
                effect.particles = [];
                const count = Math.floor(8 * Math.max(1, sizeMultiplier));
                for (let i = 0; i < count; i++) {
                    const life = 10 + this.rng() * 12;
                    effect.particles.push({
                        sx: worldX,
                        sy: worldY,
                        vx: (this.rng() - 0.5) * (4.5 * Math.min(2, sizeMultiplier)),
                        vy: (this.rng() - 0.5) * (4.5 * Math.min(2, sizeMultiplier)),
                        life,
                        maxLife: life,
                        color: this.rng() < 0.35 ? 'yellow' : (this.rng() < 0.6 ? 'orange' : color)
                    });
                }
                break;
            }
            case 'groundBullet':
                effect.timer = 18;
                effect.maxTimer = 18;
                effect.radius = 3 * sizeMultiplier;
                effect.maxRadius = 14 * sizeMultiplier;
                break;
            case 'groundBomb':
            case 'enemyGroundBomb':
                effect.timer = 38;
                effect.maxTimer = 38;
                effect.radius = 10 * sizeMultiplier;
                effect.maxRadius = BOMB_SPLASH_RADIUS;
                break;
            case 'tankHit':
                effect.timer = 20;
                effect.maxTimer = 20;
                break;
            case 'explosion': {
                // Fixed: explosion duration is ~55 frames (~0.9s), NOT 70 * radius (which froze shockwaves at 2%!)
                effect.timer = 55;
                effect.maxTimer = 55;
                effect.maxRadius = Math.max(25, sizeMultiplier);
                effect.particles = [];
                const count = Math.min(48, Math.floor(24 + sizeMultiplier * 0.4));
                for (let i = 0; i < count; i++) {
                    const life = 30 + this.rng() * 30;
                    const angle = this.rng() * Math.PI * 2;
                    const speed = 1.5 + this.rng() * 5.0;
                    effect.particles.push({
                        sx: worldX,
                        sy: worldY,
                        vx: Math.cos(angle) * speed,
                        vy: Math.sin(angle) * speed - this.rng() * 2.5,
                        life,
                        maxLife: life,
                        size: 3 + this.rng() * 5,
                        color: this.rng() < 0.4 ? 'orange' : (this.rng() < 0.75 ? 'red' : 'yellow')
                    });
                }
                break;
            }
            default:
                return null;
        }
        this.effects.push(effect);
        return effect;
    }

    _updateChopperCommon(chopper) {
        if (chopper.isTurning) {
            chopper.turnTimer--;
            if (chopper.turnTimer <= 0) {
                chopper.isTurning = false;
                chopper.logicalOrientation = chopper.targetLogicalOrientation;
                chopper.visualOrientation = chopper.logicalOrientation;
            }
        }
        if (chopper.fireCooldown > 0) chopper.fireCooldown--;
        if (chopper.contactCooldown > 0) chopper.contactCooldown--;
        if (chopper.rotorSpeed < chopper.targetRotorSpeed) {
            chopper.rotorSpeed = Math.min(chopper.targetRotorSpeed, chopper.rotorSpeed + chopper.rotorAcceleration);
        } else if (chopper.rotorSpeed > chopper.targetRotorSpeed) {
            chopper.rotorSpeed = Math.max(chopper.targetRotorSpeed, chopper.rotorSpeed - chopper.rotorAcceleration);
        }
        if (chopper.rotorSpeed > 0.01) chopper.rotorAngle += chopper.rotorSpeed;
    }

    _clampChopperBounds(chopper, keys = null) {
        const landedY = this.groundLevel - chopper.height / 2 - 8;
        if (chopper.worldY >= landedY) {
            chopper.worldY = landedY;
            if (!chopper.landed) {
                if (Math.abs(chopper.velocityY) > 2.0) {
                    this.damageChopper(chopper, 15, 'Your helicopter was destroyed by a hard landing!');
                    if (chopper.isPlayer && chopper.health > 0) {
                        this.showLevelMessage('HARD LANDING! (-15 HP)', 60);
                    }
                } else if (chopper.isPlayer && keys && keys['ArrowDown'] && !keys['ArrowUp']) {
                    // Gentle descent while holding Down automatically sets skids down & lands!
                    this._landPlayerHelicopter();
                }
            }
            chopper.velocityY = 0;
            if (chopper.landed) chopper.velocityX *= 0.8;
        }
        chopper.worldX = Math.max(chopper.width / 2, Math.min(this.worldWidth - chopper.width / 2, chopper.worldX));
        chopper.worldY = Math.max(chopper.height / 2 + 5, chopper.worldY);
    }

    _updatePlayerHelicopter(keys) {
        const h = this.helicopter;
        this._updateChopperCommon(h);
        h.isInSafeZone = this.base.isInSafeZone(h.worldX - h.width / 2);

        // Pressing Up while landed smoothly lifts off without requiring Space first
        if (h.landed && keys['ArrowUp']) {
            this._takeoffPlayerHelicopter();
        }

        if (!h.landed) {
            let appliedThrustX = h.thrustForce;
            if (h.logicalOrientation === ORIENTATION_FORWARD) {
                appliedThrustX *= h.strafeSpeedMultiplier;
            }
            if (keys['ArrowLeft'] && !h.isTurning) {
                h.velocityX -= appliedThrustX;
            } else if (keys['ArrowRight'] && !h.isTurning) {
                h.velocityX += appliedThrustX;
            }
            if (keys['ArrowUp']) {
                h.velocityY -= h.thrustForce;
            } else if (keys['ArrowDown']) {
                h.velocityY += h.thrustForce;
            }

            h.velocityX *= h.dragFactor;
            h.velocityY *= h.dragFactor;
            h.velocityX = Math.max(-h.maxHorizontalSpeed, Math.min(h.maxHorizontalSpeed, h.velocityX));
            h.velocityY = Math.max(-h.maxVerticalSpeed, Math.min(h.maxVerticalSpeed, h.velocityY));

            h.worldX += h.velocityX;
            h.worldY += h.velocityY;

            if (h.logicalOrientation === ORIENTATION_FORWARD) {
                let targetForwardTilt = 0;
                if (keys['ArrowLeft'] && !h.isTurning) targetForwardTilt = -h.maxForwardTilt;
                else if (keys['ArrowRight'] && !h.isTurning) targetForwardTilt = h.maxForwardTilt;
                else if (Math.abs(h.velocityX) > 0.2) targetForwardTilt = (h.velocityX / h.maxHorizontalSpeed) * h.maxForwardTilt * 0.6;
                h.forwardTiltAngle += (targetForwardTilt - h.forwardTiltAngle) * 0.15;
                h.tiltAngle = 0;
            } else {
                h.forwardTiltAngle *= 0.9;
                const targetTilt = (h.velocityX / h.maxHorizontalSpeed) * h.maxTilt;
                h.tiltAngle += (targetTilt - h.tiltAngle) * 0.1;
                if (Math.abs(h.velocityX) < 0.1 && !keys['ArrowLeft'] && !keys['ArrowRight']) {
                    h.tiltAngle *= 0.9;
                }
            }

            // Hold F to auto-fire continuously at fireRate
            if (keys['KeyF'] && h.fireCooldown <= 0 && !h.isTurning) {
                this.firePlayerWeapon();
            }
        } else {
            h.velocityX = 0;
            h.velocityY = 0;
            h.tiltAngle = 0;
            h.forwardTiltAngle = 0;
        }

        this.score.onboard = h.hostages.length;
        this._clampChopperBounds(h, keys);
    }

    _updateEnemyChopper() {
        const ec = this.enemyChopper;
        if (!ec || ec.health <= 0) return;

        this._updateChopperCommon(ec);

        const potentialTargets = [];
        if (this.helicopter.health > 0 && !this.helicopter.isInSafeZone) {
            potentialTargets.push({
                entity: this.helicopter,
                dist: Math.hypot(this.helicopter.worldX - ec.worldX, this.helicopter.worldY - ec.worldY),
                priority: 10
            });
        }
        for (const obj of this.hostages) {
            if (!obj.isBoarded && !this.base.isInSafeZone(obj.worldX)) {
                potentialTargets.push({
                    entity: obj,
                    dist: Math.hypot(obj.worldX - ec.worldX, obj.worldY - ec.worldY),
                    priority: 25
                });
            }
        }

        potentialTargets.sort((a, b) => (b.priority / (b.dist + 10)) - (a.priority / (a.dist + 10)));
        ec.targetEntity = potentialTargets.length > 0 ? potentialTargets[0].entity : null;

        if (ec.targetEntity) {
            const isTargetPlayer = ec.targetEntity.type === 'player';
            const isTargetHostage = ec.targetEntity.type === 'hostage';
            ec.aiState = isTargetPlayer ? 'engaging_player' : 'engaging_hostage';
            let dx = ec.targetEntity.worldX - ec.worldX;
            const dy = ec.targetEntity.worldY - ec.worldY;

            let desiredOrientation = ec.logicalOrientation;
            if (isTargetHostage && dy > ec.height * 1.5) {
                desiredOrientation = ORIENTATION_FORWARD;
            } else if (Math.abs(dx) > ec.width / 1.5) {
                desiredOrientation = dx > 0 ? ORIENTATION_RIGHT : ORIENTATION_LEFT;
            } else if (dy > 0 && isTargetPlayer && Math.abs(dx) < ec.width * 2) {
                desiredOrientation = ORIENTATION_FORWARD;
            }

            if (ec.logicalOrientation !== desiredOrientation && !ec.isTurning) {
                this.initiateTurn(ec, desiredOrientation);
            }

            if (!ec.isTurning) {
                const standoffDistance = isTargetHostage ? 60 : 180;
                const approachFactor = 0.9;
                const retreatFactor = 0.6;
                const verticalAdjustFactor = isTargetPlayer ? 2.2 : 1.0;

                if (ec.logicalOrientation === ORIENTATION_FORWARD && isTargetHostage) {
                    ec.aiActionTimer++;
                    const targetXForBombing = ec.targetEntity.worldX + ec.aiBombingOffsetX;
                    if (ec.aiActionTimer > 90 && this.gameFrame % 60 === 0) {
                        ec.aiBombingOffsetX = (this.rng() - 0.5) * 60;
                    }
                    dx = targetXForBombing - ec.worldX;
                    if (Math.abs(dx) > 10) {
                        ec.velocityX += Math.sign(dx) * ec.thrustForce * 0.75;
                    } else {
                        ec.velocityX *= ec.dragFactor * 0.5;
                        if (ec.aiActionTimer > 180) {
                            ec.aiActionTimer = 0;
                            ec.aiBombingOffsetX = 0;
                        }
                    }
                } else {
                    ec.aiActionTimer = 0;
                    ec.aiBombingOffsetX = 0;
                    if (Math.abs(dx) > standoffDistance + 20) {
                        ec.velocityX += Math.sign(dx) * ec.thrustForce * approachFactor;
                    } else if (Math.abs(dx) < standoffDistance - 20) {
                        ec.velocityX -= Math.sign(dx) * ec.thrustForce * retreatFactor;
                    }
                }

                let idealY;
                if (isTargetHostage) {
                    idealY = Math.max(ec.targetEntity.worldY - 100, this.groundLevel - 380);
                    idealY = Math.min(idealY, this.groundLevel - 120);
                } else if (isTargetPlayer) {
                    idealY = Math.max(ec.height / 2 + 10, Math.min(this.groundLevel - ec.height / 2 - 10, ec.targetEntity.worldY));
                } else {
                    idealY = ec.optimalAltitude;
                }

                if (ec.worldY < idealY) ec.velocityY += ec.thrustForce * verticalAdjustFactor;
                else if (ec.worldY > idealY) ec.velocityY -= ec.thrustForce * verticalAdjustFactor;
            }

            const distToTarget = Math.hypot(dx, dy);
            if (distToTarget < ec.engagementRange && !ec.isTurning && ec.fireCooldown <= 0) {
                let canFire = false;
                if (ec.logicalOrientation === ORIENTATION_RIGHT && dx > 0 && Math.abs(dy / (dx + 0.01)) < 0.6) canFire = true;
                else if (ec.logicalOrientation === ORIENTATION_LEFT && dx < 0 && Math.abs(dy / (dx - 0.01)) < 0.6) canFire = true;
                else if (ec.logicalOrientation === ORIENTATION_FORWARD && dy > ec.height && Math.abs(dx) < ec.width * 2.5) canFire = true;
                if (canFire) this.fireWeapon(ec);
            }
        } else {
            ec.aiState = 'patrolling';
            if (Math.abs(ec.worldX - ec.patrolTargetX) < ec.maxHorizontalSpeed * 5) {
                ec.patrolTargetX = ec.patrolTargetX === (this.enemyBase.worldX - 300)
                    ? (this.enemyBase.worldX - this.worldWidth / 3)
                    : (this.enemyBase.worldX - 300);
            }
            if (ec.worldX < ec.patrolTargetX) ec.velocityX += ec.thrustForce * 0.3;
            else ec.velocityX -= ec.thrustForce * 0.3;

            if (ec.logicalOrientation !== ORIENTATION_RIGHT && ec.velocityX > 0.1 && !ec.isTurning) {
                this.initiateTurn(ec, ORIENTATION_RIGHT);
            }
            if (ec.logicalOrientation !== ORIENTATION_LEFT && ec.velocityX < -0.1 && !ec.isTurning) {
                this.initiateTurn(ec, ORIENTATION_LEFT);
            }

            if (ec.worldY < ec.optimalAltitude - 10) ec.velocityY += ec.thrustForce * 0.2;
            else if (ec.worldY > ec.optimalAltitude + 10) ec.velocityY -= ec.thrustForce * 0.2;
        }

        ec.velocityX *= ec.dragFactor;
        ec.velocityY *= ec.dragFactor;
        ec.velocityX = Math.max(-ec.maxHorizontalSpeed, Math.min(ec.maxHorizontalSpeed, ec.velocityX));
        ec.velocityY = Math.max(-ec.maxVerticalSpeed, Math.min(ec.maxVerticalSpeed, ec.velocityY));
        ec.worldX += ec.velocityX;
        ec.worldY += ec.velocityY;

        if (ec.logicalOrientation === ORIENTATION_FORWARD) {
            ec.forwardTiltAngle = ec.velocityX * 0.02;
            ec.tiltAngle = 0;
        } else {
            ec.forwardTiltAngle *= 0.9;
            ec.tiltAngle = (ec.velocityX / ec.maxHorizontalSpeed) * ec.maxTilt * 0.8;
            if (Math.abs(ec.velocityX) < 0.1) ec.tiltAngle *= 0.9;
        }

        if (ec.worldX - ec.width / 2 < this.base.safeZoneBoundaryX) {
            ec.worldX = this.base.safeZoneBoundaryX + ec.width / 2 + 1;
            ec.velocityX = Math.max(0, ec.velocityX);
        }
        this._clampChopperBounds(ec);
    }

    _updateTanks() {
        // Controlled tank reinforcements from Enemy Base up to level caps
        const cfg = this.tankSpawnConfig;
        if (cfg) {
            const aliveCount = this.tanks.filter(t => t.health > 0).length;
            if (aliveCount < cfg.maxActive && cfg.spawnedCount < cfg.maxTotal) {
                cfg.spawnTimer--;
                if (cfg.spawnTimer <= 0) {
                    const spawnX = this.enemyBase.worldX - 35;
                    const blocked = this.tanks.some(t => t.health > 0 && Math.abs(t.worldX - spawnX) < 120);
                    if (!blocked) {
                        this.tanks.push(this._makeTank(spawnX, this.base.safeZoneBoundaryX + 180));
                        cfg.spawnedCount++;
                        cfg.spawnTimer = cfg.respawnDelayFrames;
                        this.showLevelMessage('ENEMY TANK DEPLOYED FROM ENEMY BASE!', 90);
                    }
                }
            }
        }

        for (const t of this.tanks) {
            if (t.health <= 0) continue;

            const turretPivotY = t.worldY - t.height / 4;
            const potentialTargets = [];
            if (this.helicopter.health > 0 && !this.helicopter.isInSafeZone) {
                potentialTargets.push({
                    entity: this.helicopter,
                    dist: Math.hypot(this.helicopter.worldX - t.worldX, this.helicopter.worldY - turretPivotY),
                    priority: 3
                });
            }
            for (const obj of this.hostages) {
                if (!obj.isBoarded && !this.base.isInSafeZone(obj.worldX)) {
                    potentialTargets.push({
                        entity: obj,
                        dist: Math.hypot(obj.worldX - t.worldX, (obj.worldY - HOSTAGE_HEIGHT / 2) - turretPivotY),
                        priority: 5
                    });
                }
            }

            potentialTargets.sort((a, b) => (b.priority / (b.dist + 1)) - (a.priority / (a.dist + 1)));
            t.targetEntity = potentialTargets.length > 0 ? potentialTargets[0].entity : null;

            let distToTarget = Infinity;
            if (t.targetEntity) {
                const aimY = t.targetEntity.type === 'hostage'
                    ? t.targetEntity.worldY - HOSTAGE_HEIGHT / 2
                    : t.targetEntity.worldY;
                const dx = t.targetEntity.worldX - t.worldX;
                const dy = aimY - turretPivotY;
                distToTarget = Math.hypot(dx, dy);
                t.targetTurretAngle = Math.atan2(dy, dx);
            } else {
                t.targetTurretAngle = (this.helicopter.worldX < t.worldX) ? Math.PI : 0;
            }

            let angleDiff = t.targetTurretAngle - t.turretAngle;
            while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
            while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
            t.turretAngle += Math.sign(angleDiff) * Math.min(Math.abs(angleDiff), t.turretTurnSpeed);

            // Movement: maintain standoff distance from player chopper so barrel never shoots over hitbox
            let desiredMoveX = t.worldX;
            const horizToPlayer = this.helicopter.worldX - t.worldX;
            const distToPlayer = Math.hypot(horizToPlayer, this.helicopter.worldY - t.worldY);
            if (this.helicopter.health > 0 && !this.helicopter.isInSafeZone && distToPlayer < t.engagementRange * 1.5) {
                t.isPatrolling = false;
                if (Math.abs(horizToPlayer) > t.standoffDistance) {
                    desiredMoveX = t.worldX + Math.sign(horizToPlayer) * t.speed;
                } else if (Math.abs(horizToPlayer) < t.standoffDistance * 0.55) {
                    // Back up slightly to keep a clean firing angle
                    desiredMoveX = t.worldX - Math.sign(horizToPlayer || 1) * t.speed * 0.65;
                }
            } else {
                t.isPatrolling = true;
                if (Math.abs(t.worldX - t.patrolTargetX) < t.speed * 2) {
                    if (t.patrolTargetX > this.base.safeZoneBoundaryX + 180) {
                        t.patrolTargetX = this.base.safeZoneBoundaryX + 180;
                    } else {
                        t.patrolTargetX = Math.max(t.worldX + 200, this.enemyBase.worldX - 80);
                    }
                }
                if (t.worldX < t.patrolTargetX) desiredMoveX = t.worldX + t.speed * 0.6;
                else if (t.worldX > t.patrolTargetX) desiredMoveX = t.worldX - t.speed * 0.6;
            }

            // Keep separation between multiple living tanks
            for (const other of this.tanks) {
                if (other === t || other.health <= 0) continue;
                const sep = desiredMoveX - other.worldX;
                if (Math.abs(sep) < 90) {
                    desiredMoveX = t.worldX + Math.sign(sep || 1) * t.speed * 0.4;
                }
            }

            if (desiredMoveX - t.width / 2 < this.base.safeZoneBoundaryX) {
                desiredMoveX = this.base.safeZoneBoundaryX + t.width / 2 + 1;
            }
            t.worldX = Math.max(t.width / 2, Math.min(this.worldWidth - t.width / 2, desiredMoveX));

            if (t.fireCooldown > 0) {
                t.fireCooldown--;
            } else if (t.targetEntity && distToTarget < t.engagementRange + 40) {
                if (!(t.targetEntity === this.helicopter && this.helicopter.isInSafeZone) &&
                    Math.abs(angleDiff) < degreesToRadians(18)) {
                    const muzzleOffset = 18;
                    const sx = t.worldX + Math.cos(t.turretAngle) * muzzleOffset;
                    const sy = turretPivotY + Math.sin(t.turretAngle) * muzzleOffset;
                    this.bullets.push({
                        prevWorldX: t.worldX,
                        prevWorldY: turretPivotY,
                        worldX: sx,
                        worldY: sy,
                        width: 6,
                        height: 6,
                        speedX: Math.cos(t.turretAngle) * 4.8,
                        speedY: Math.sin(t.turretAngle) * 4.8,
                        damage: 20,
                        isPlayerBullet: false,
                        isBomb: false,
                        isShell: true,
                        color: ENEMY_COLOR,
                        remove: false
                    });
                    t.fireCooldown = t.fireRate + Math.floor(this.rng() * 30);
                }
            }
        }
    }

    _updateHostages() {
        const h = this.helicopter;
        for (let i = this.hostages.length - 1; i >= 0; i--) {
            const hostage = this.hostages[i];
            if (hostage.isBoarded) {
                this.hostages.splice(i, 1);
                continue;
            }
            hostage.animFrame++;

            const chopperReadyForBoarding = h.health > 0 &&
                h.landed &&
                h.hostages.length < h.maxHostages &&
                Math.abs(h.worldY + h.height / 2 + 8 - this.groundLevel) < 12;

            if (hostage.isRunningToChopper) {
                if (!chopperReadyForBoarding) {
                    hostage.isRunningToChopper = false;
                    hostage.isWandering = true;
                    hostage.wanderTimer = 0;
                } else {
                    hostage.targetWorldX = h.worldX;
                    hostage.legAngle = Math.sin(hostage.animFrame * 0.22) * degreesToRadians(45);
                    if (hostage.worldX < hostage.targetWorldX) {
                        hostage.worldX = Math.min(hostage.targetWorldX, hostage.worldX + hostage.speed * 1.8);
                    } else if (hostage.worldX > hostage.targetWorldX) {
                        hostage.worldX = Math.max(hostage.targetWorldX, hostage.worldX - hostage.speed * 1.8);
                    }
                    if (Math.abs(hostage.worldX - h.worldX) < h.width / 2.2) {
                        hostage.isBoarded = true;
                        h.hostages.push({});
                        this.score.onboard = h.hostages.length;
                        this.hostages.splice(i, 1);
                        this._emitEvent('hostage_boarded', { onboard: h.hostages.length });
                        continue;
                    }
                }
            } else if (hostage.isWandering) {
                hostage.legAngle = Math.sin(hostage.animFrame * 0.12) * degreesToRadians(35);
                if (Math.abs(hostage.worldX - hostage.targetWorldX) < hostage.speed * 1.5) {
                    hostage.wanderTimer = 0;
                }
                if (hostage.wanderTimer <= 0) {
                    const originCenter = hostage.originatingBuilding.worldX + hostage.originatingBuilding.width / 2;
                    hostage.targetWorldX = originCenter + (this.rng() * HOSTAGE_WANDER_RADIUS * 2 - HOSTAGE_WANDER_RADIUS);
                    hostage.wanderTimer = HOSTAGE_WANDER_INTERVAL + this.rng() * 60;
                } else {
                    hostage.wanderTimer--;
                }
                if (hostage.worldX < hostage.targetWorldX) {
                    hostage.worldX = Math.min(hostage.targetWorldX, hostage.worldX + hostage.speed);
                } else if (hostage.worldX > hostage.targetWorldX) {
                    hostage.worldX = Math.max(hostage.targetWorldX, hostage.worldX - hostage.speed);
                }

                if (chopperReadyForBoarding && Math.abs(h.worldX - hostage.worldX) < HOSTAGE_PICKUP_RADIUS) {
                    hostage.isWandering = false;
                    hostage.isRunningToChopper = true;
                    hostage.targetWorldX = h.worldX;
                }
            } else {
                hostage.legAngle = 0;
            }

            hostage.worldX = Math.max(HOSTAGE_WIDTH / 2, Math.min(this.worldWidth - HOSTAGE_WIDTH / 2, hostage.worldX));
        }

        for (let i = this.disembarkingHostages.length - 1; i >= 0; i--) {
            const dh = this.disembarkingHostages[i];
            dh.animFrame++;
            dh.legAngle = Math.sin(dh.animFrame * 0.2) * degreesToRadians(45);
            if (dh.worldX < dh.targetWorldX) dh.worldX = Math.min(dh.targetWorldX, dh.worldX + dh.speed);
            else if (dh.worldX > dh.targetWorldX) dh.worldX = Math.max(dh.targetWorldX, dh.worldX - dh.speed);
            if (Math.abs(dh.worldX - dh.targetWorldX) <= dh.speed) {
                this.score.rescued++;
                this.hostagesRescuedThisLevel++;
                this.disembarkingHostages.splice(i, 1);
                this._emitEvent('hostage_rescued', { rescued: this.score.rescued });
            }
        }
    }

    _updateBullets() {
        for (const bullet of this.bullets) {
            bullet.prevWorldX = bullet.worldX;
            bullet.prevWorldY = bullet.worldY;
            bullet.worldX += bullet.speedX;
            bullet.worldY += bullet.speedY;
            if (bullet.isBomb && bullet.worldY + bullet.height / 2 >= this.groundLevel) {
                bullet.worldY = this.groundLevel - bullet.height / 2;
                bullet.speedX = 0;
                bullet.speedY = 0;
                this.createEffect(bullet.worldX, this.groundLevel, bullet.isPlayerBullet ? 'groundBomb' : 'enemyGroundBomb', bullet.color, 1);
                this._emitEvent('explosion', { size: 'medium', source: 'bomb' });
                this._applyBombSplash(bullet.worldX, bullet.isPlayerBullet);
                bullet.remove = true;
            }
        }
    }

    _updateEffects() {
        for (let i = this.effects.length - 1; i >= 0; i--) {
            const eff = this.effects[i];
            if (eff.particles) {
                const gravity = eff.type === 'explosion' ? 0.12 : 0;
                for (const p of eff.particles) {
                    p.sx += p.vx;
                    p.sy += p.vy;
                    p.vy += gravity;
                    p.life--;
                }
                eff.particles = eff.particles.filter(p => p.life > 0);
            }
            eff.timer--;
            if (eff.timer <= 0) {
                this.effects.splice(i, 1);
            }
        }
    }

    _checkCollisions() {
        const h = this.helicopter;

        // 1. Living tanks vs hostages AND vs player helicopter
        for (const t of this.tanks) {
            if (t.health <= 0) continue;
            const tankLeft = t.worldX - t.width / 2;
            const tankRight = t.worldX + t.width / 2;
            const tankTop = t.worldY - t.height / 2;
            const tankBottom = t.worldY + t.height / 2;

            // Tank running over hostages
            for (let j = this.hostages.length - 1; j >= 0; j--) {
                const obj = this.hostages[j];
                const hostageLeft = obj.worldX - HOSTAGE_WIDTH / 2;
                const hostageRight = obj.worldX + HOSTAGE_WIDTH / 2;
                const hostageTop = obj.worldY - HOSTAGE_HEIGHT;
                const hostageBottom = obj.worldY;
                if (tankLeft < hostageRight && tankRight > hostageLeft &&
                    tankTop < hostageBottom && tankBottom > hostageTop) {
                    this.createEffect(obj.worldX, obj.worldY - 6, 'spark', ENEMY_COLOR, 1.0);
                    this.hostages.splice(j, 1);
                    this.score.hostagesLost++;
                    this._emitEvent('hostage_lost', { cause: 'tank' });
                }
            }

            // Tank colliding directly with player helicopter
            if (h.health > 0 && !h.isInSafeZone && h.contactCooldown <= 0) {
                const hLeft = h.worldX - h.width / 2;
                const hRight = h.worldX + h.width / 2;
                const hTop = h.worldY - h.height / 2;
                const hBottom = h.worldY + h.height / 2 + 6;
                if (tankLeft < hRight && tankRight > hLeft &&
                    tankTop < hBottom && tankBottom > hTop) {
                    h.contactCooldown = 30;
                    if (h.landed) this._takeoffPlayerHelicopter();
                    h.velocityY = -2.2;
                    h.velocityX = (h.worldX < t.worldX ? -2.2 : 2.2);
                    this.damageChopper(h, 25, 'Your helicopter collided with an enemy tank!');
                }
            }
        }

        // 2. Bullets & Bombs (swept segment checks so nothing skips past hitboxes)
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            if (b.remove) {
                this.bullets.splice(i, 1);
                continue;
            }
            const x1 = b.prevWorldX ?? b.worldX;
            const y1 = b.prevWorldY ?? b.worldY;
            const x2 = b.worldX;
            const y2 = b.worldY;
            const padX = (b.width || 6) * 0.5;
            const padY = (b.height || 4) * 0.5;
            let hit = false;

            if (b.isPlayerBullet) {
                for (const t of this.tanks) {
                    if (t.health > 0 && segmentIntersectsRect(
                        x1, y1, x2, y2,
                        t.worldX - t.width / 2 - padX, t.worldY - t.height / 2 - padY,
                        t.worldX + t.width / 2 + padX, t.worldY + t.height / 2 + padY
                    )) {
                        if (b.isBomb) {
                            this.createEffect(b.worldX, b.worldY, 'groundBomb', b.color, 0.9);
                        }
                        this.damageTank(b.isBomb ? 50 : 25, t);
                        hit = true;
                        break;
                    }
                }
                if (!hit) {
                    for (const bldg of this.hostageBuildings) {
                        if (!bldg.isOpen && segmentIntersectsRect(
                            x1, y1, x2, y2,
                            bldg.worldX - padX, bldg.worldY - padY,
                            bldg.worldX + bldg.width + padX, bldg.worldY + bldg.height + padY
                        )) {
                            if (b.isBomb) {
                                this.createEffect(b.worldX, b.worldY, 'groundBomb', b.color, 0.9);
                            }
                            this.damageBuilding(bldg, b.isBomb ? 50 : 25);
                            hit = true;
                            break;
                        }
                    }
                }
                if (!hit && this.enemyChopper && this.enemyChopper.health > 0 && segmentIntersectsRect(
                    x1, y1, x2, y2,
                    this.enemyChopper.worldX - this.enemyChopper.width / 2 - padX,
                    this.enemyChopper.worldY - this.enemyChopper.height / 2 - padY,
                    this.enemyChopper.worldX + this.enemyChopper.width / 2 + padX,
                    this.enemyChopper.worldY + this.enemyChopper.height / 2 + padY
                )) {
                    this.damageChopper(this.enemyChopper, b.isBomb ? 40 : 25);
                    hit = true;
                }
                if (!hit && !b.isBomb && b.worldY + b.height / 2 >= this.groundLevel) {
                    this.createEffect(b.worldX, this.groundLevel, 'groundBullet', b.color, 1);
                    hit = true;
                }
            } else {
                if (h.health > 0 && !h.isInSafeZone && segmentIntersectsRect(
                    x1, y1, x2, y2,
                    h.worldX - h.width / 2 - padX, h.worldY - h.height / 2 - padY,
                    h.worldX + h.width / 2 + padX, h.worldY + h.height / 2 + padY
                )) {
                    const dmg = b.damage || (b.isShell ? 20 : 12);
                    this.damageChopper(h, dmg, 'Your helicopter was shot down!');
                    hit = true;
                }
                if (!hit) {
                    for (let j = this.hostages.length - 1; j >= 0; j--) {
                        const obj = this.hostages[j];
                        if (!this.base.isInSafeZone(obj.worldX) && segmentIntersectsRect(
                            x1, y1, x2, y2,
                            obj.worldX - HOSTAGE_WIDTH / 2 - padX, obj.worldY - HOSTAGE_HEIGHT - padY,
                            obj.worldX + HOSTAGE_WIDTH / 2 + padX, obj.worldY + padY
                        )) {
                            this.createEffect(obj.worldX, obj.worldY - 6, 'spark', WIREFRAME_COLOR, 0.7);
                            this.hostages.splice(j, 1);
                            this.score.hostagesLost++;
                            this._emitEvent('hostage_lost', { cause: 'bullet' });
                            hit = true;
                            break;
                        }
                    }
                }
                if (!hit) {
                    for (let j = this.disembarkingHostages.length - 1; j >= 0; j--) {
                        const dh = this.disembarkingHostages[j];
                        if (!this.base.isInSafeZone(dh.worldX) && segmentIntersectsRect(
                            x1, y1, x2, y2,
                            dh.worldX - HOSTAGE_WIDTH / 2 - padX, dh.worldY - HOSTAGE_HEIGHT - padY,
                            dh.worldX + HOSTAGE_WIDTH / 2 + padX, dh.worldY + padY
                        )) {
                            this.createEffect(dh.worldX, dh.worldY - 6, 'spark', WIREFRAME_COLOR, 0.7);
                            this.disembarkingHostages.splice(j, 1);
                            this.score.hostagesLost++;
                            this._emitEvent('hostage_lost', { cause: 'bullet' });
                            hit = true;
                            break;
                        }
                    }
                }
                if (!hit && !b.isBomb && b.worldY + b.height / 2 >= this.groundLevel) {
                    this.createEffect(b.worldX, this.groundLevel, 'groundBullet', b.color, 0.8);
                    hit = true;
                }
            }

            if (hit || b.remove || b.worldX < -20 || b.worldX > this.worldWidth + 20 || b.worldY < -20 || b.worldY > this.worldHeight + 20) {
                this.bullets.splice(i, 1);
            }
        }
    }

    _checkLevelCompletion() {
        if (this.gameOver || this.playerDying || this.levelTransitionActive) return;
        let hostagesStillInBuildings = 0;
        for (const bldg of this.hostageBuildings) {
            hostagesStillInBuildings += (bldg.hostagesInside - bldg.hostagesReleased);
        }
        const remaining = this.hostages.length +
            this.helicopter.hostages.length +
            this.disembarkingHostages.length +
            hostagesStillInBuildings;

        if (remaining === 0) {
            if (this.hostagesRescuedThisLevel > 0) {
                this.advanceLevel();
            } else {
                this.triggerGameOver('Mission failed: No hostages rescued this level.');
            }
        }
    }

    advanceLevel() {
        if (this.levelTransitionActive) return;
        this.levelTransitionActive = true;
        const completedLevel = this.currentLevel;
        this.showLevelMessage(`Level ${completedLevel} Cleared! Proceeding...`, LEVEL_TRANSITION_FRAMES);
        this.levelTransitionTimer = LEVEL_TRANSITION_FRAMES;
        this._emitEvent('level_cleared', { level: completedLevel });
    }

    step(keys = {}) {
        if (this.gameOver) return;
        this.gameFrame++;
        if (this.screenShakeTimer > 0) this.screenShakeTimer--;
        if (this.hitFlashTimer > 0) this.hitFlashTimer--;

        if (this.playerDying) {
            this.playerDeathTimer--;
            if (this.levelMessageTimer > 0) this.levelMessageTimer--;
            this._updateEffects();
            this._updateBullets();
            if (this.playerDeathTimer <= 0) {
                this.triggerGameOver(this.pendingGameOverMessage || 'Your helicopter was destroyed!');
            }
            return;
        }

        if (this.levelTransitionActive) {
            this.levelTransitionTimer--;
            if (this.levelMessageTimer > 0) this.levelMessageTimer--;
            this._updateEffects();
            if (this.levelTransitionTimer <= 0) {
                this.levelTransitionActive = false;
                this.initLevel(this.currentLevel + 1);
            }
            return;
        }

        this._updatePlayerHelicopter(keys);
        this.updateCamera();
        this._updateTanks();
        this._updateEnemyChopper();
        this._updateHostages();
        this._updateBullets();
        this._checkCollisions();
        this._updateEffects();
        this._checkLevelCompletion();

        if (this.levelMessageTimer > 0) this.levelMessageTimer--;
        if (this.helicopter.health <= 0 && !this.gameOver && !this.playerDying) {
            this.beginPlayerDeath('Your helicopter was destroyed!');
        }
    }
}
