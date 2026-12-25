/**
 * @file BadSanta/badsanta-engine.js
 * @description Pure zero-DOM simulation engine for Bad Santa — an endless festive holiday
 * loop & arcade comic animation where Bad Santa and his bobbing reindeer fly over a snowy
 * Christmas village, tossing presents with a 50/50 chance of a sweet chimney delivery or a
 * chaotic rooftop crash, complete with NORAD fighter jet, news chopper, biplane, UFO, and
 * honking goose flybys.
 */

export const WORLD_WIDTH = 960;
export const WORLD_HEIGHT = 540;
export const GROUND_Y = 478;
export const SCROLL_SPEED = 122; // px/sec village scroll speed
export const GRAVITY = 460;      // px/sec^2 present fall gravity

export const SLEIGH_X = 248;
export const SLEIGH_BASE_Y = 148;
export const SLEIGH_MIN_Y = 82;
export const SLEIGH_MAX_Y = 236;
export const REINDEER_COUNT = 4;

export const FLYBY_TYPES = Object.freeze(['jet', 'chopper', 'biplane', 'ufo', 'geese']);

export const HOUSE_STYLES = Object.freeze([
    'cottage',
    'colonial',
    'chalet',
    'victorian',
    'cabin'
]);

const DELIVERY_QUIPS = [
    'SWISH!!',
    'HO HO NAILED IT!',
    'NOTHING BUT BRICK!',
    'NICE LIST VIP!',
    'MERRY CHRISTMAS!',
    'SANTA STILL GOT IT!',
    'PRIME DELIVERY!',
    'DOWN THE HATCH!'
];

const ROOF_ANGRY_QUIPS = [
    'MY SHINGLES!!',
    'CALLING THE HOA!!',
    'I ASKED FOR A PS5!',
    'NOT THE ROOF AGAIN!',
    'WHO PAYS FOR THIS?!',
    'THAT WAS MY TV!!',
    'LUMP OF COAL?!',
    'MY GUTTERS!!'
];

const SANTA_OOPS_QUIPS = [
    'OOPS... CLOSE ENOUGH!',
    'SHIPPING DAMAGE!',
    'BLAME RUDOLPH!',
    'NO REFUNDS!',
    'LEFT IT ON THE ROOF!',
    'MY BAD, TIMMY!',
    'HEAVY TURBULENCE!',
    'MARKED AS DELIVERED!'
];

const FLYBY_QUIPS = {
    jet: [
        'NORAD: BOGEY IS JOLLY & RED!',
        'MACH 2 HO-HO-HO!',
        'TOWER, SLEIGH VIOLATING AIRSPACE!',
        'INTERCEPTING FAT MAN!'
    ],
    chopper: [
        'CHOPPER 4 LIVE: ROOF DAMAGE UP 400%!',
        'BREAKING: SANTA CHUCKING GIFTS!',
        'LIVE: LOCAL ROOFS UNDER SIEGE!',
        'TRAFFIC CAM: FLYING REINDEER?!'
    ],
    biplane: [
        'BAD SANTA EXPRESS — NO REFUNDS!',
        'HO-HO-HOLD ONTO YOUR SHINGLES!',
        '50% CHIMNEY GUARANTEE*',
        'MERRY XMAS FROM VIBE HUB!'
    ],
    ufo: [
        'WRONG PLANET, EARTHLING!',
        'SCANNING: HIGH EGGNOG LEVELS!',
        'NICE SLEIGH, PRIMITIVE TECH!',
        'ABDUCTING SNOWMAN...'
    ],
    geese: [
        'HONK! WATCH THE NOSE!',
        'MIGRATING SOUTH, PAL!',
        'HONK HONK! USE BLINKERS!'
    ]
};

const PRESENT_PALETTES = [
    { box: '#ef4444', ribbon: '#fde047' },
    { box: '#22c55e', ribbon: '#ef4444' },
    { box: '#3b82f6', ribbon: '#f8fafc' },
    { box: '#a855f7', ribbon: '#facc15' },
    { box: '#ec4899', ribbon: '#67e8f9' },
    { box: '#f59e0b', ribbon: '#dc2626' }
];

const DEBRIS_TOYS = ['duck', 'coal', 'sock', 'train', 'shingle', 'ribbon'];

export function createSeededRng(seed = 12252026) {
    let a = (seed >>> 0) || 1;
    return function nextRandom() {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
}

export class BadSantaEngine {
    /**
     * @param {object} [options]
     * @param {number} [options.seed]
     * @param {() => number} [options.rng]
     * @param {boolean} [options.autoDrop=true]
     * @param {boolean} [options.blizzard=false]
     */
    constructor(options = {}) {
        this.seed = options.seed ?? 12252026;
        this._customRng = typeof options.rng === 'function' ? options.rng : null;
        this.autoDropDefault = options.autoDrop !== undefined ? Boolean(options.autoDrop) : true;
        this.blizzardDefault = Boolean(options.blizzard ?? false);
        this.reset(this.seed);
    }

    reset(newSeed = this.seed) {
        this.seed = newSeed;
        this.rng = this._customRng || createSeededRng(this.seed);

        this.time = 0;
        this.scrollDistance = 0;
        this.autoDrop = this.autoDropDefault;
        this.blizzard = this.blizzardDefault;
        this.paused = false;

        // Score & delivery telemetry
        this.delivered = 0;
        this.smashed = 0;
        this.yardDrops = 0;
        this.totalDropped = 0;
        this.streak = 0;
        this.bestStreak = 0;
        this.flybysCount = 0;
        this.score = 0;

        this._uid = 1;
        this.sleigh = {
            x: SLEIGH_X,
            y: SLEIGH_BASE_Y,
            targetY: SLEIGH_BASE_Y,
            vy: 0,
            bobPhase: 0,
            throwAnim: 0,      // >0 when Santa is mid-throw
            turbulence: 0,     // shakes sleigh during jet flybys!
            manualCooldown: 0,
            santaMood: 'jolly' // 'jolly' | 'oops' | 'shocked'
        };

        this.houses = [];
        this.presents = [];
        this.flybys = [];
        this.bubbles = [];
        this.particles = [];
        this.debris = [];
        this.smoke = [];
        this.stars = [];
        this.snowflakes = [];
        this.trees = [];

        this.nextFlybyTimer = 4.2;
        this.lastEvents = [];

        this._initSkyAndScenery();
        this._populateInitialHouses();
    }

    _pick(arr) {
        return arr[Math.floor(this.rng() * arr.length) % arr.length];
    }

    _initSkyAndScenery() {
        const starColors = ['#ffffff', '#e0f2fe', '#fef08a', '#ddd6fe'];
        for (let i = 0; i < 95; i++) {
            this.stars.push({
                x: this.rng() * WORLD_WIDTH,
                y: 12 + this.rng() * 230,
                size: 0.9 + this.rng() * 1.8,
                phase: this.rng() * Math.PI * 2,
                color: this._pick(starColors)
            });
        }

        // Multi-depth parallax snowflakes
        for (let i = 0; i < 130; i++) {
            const depth = 0.35 + this.rng() * 0.95;
            this.snowflakes.push({
                x: this.rng() * WORLD_WIDTH,
                y: this.rng() * WORLD_HEIGHT,
                r: 1.0 + depth * 2.1,
                speedY: 26 + depth * 46,
                driftX: -20 - depth * 35,
                wobblePhase: this.rng() * Math.PI * 2,
                depth
            });
        }

        // Background snowy evergreen pine trees along the horizon
        for (let x = -40; x < WORLD_WIDTH + 160; x += 58 + Math.floor(this.rng() * 44)) {
            this.trees.push({
                x,
                h: 34 + this.rng() * 38,
                w: 22 + this.rng() * 18,
                decorated: this.rng() < 0.35
            });
        }
    }

    _populateInitialHouses() {
        let cursorX = 110;
        while (cursorX < WORLD_WIDTH + 340) {
            const house = this._createHouse(cursorX);
            // Don't auto-drop on houses already behind Santa at t=0
            if (cursorX < SLEIGH_X + 180) {
                house.autoHandled = true;
            }
            this.houses.push(house);
            cursorX += house.width + 44 + Math.floor(this.rng() * 68);
        }
    }

    _createHouse(x) {
        const style = this._pick(HOUSE_STYLES);
        const width = 118 + Math.floor(this.rng() * 48);
        const wallH = 66 + Math.floor(this.rng() * 26);
        const roofH = 44 + Math.floor(this.rng() * 20);
        const baseY = GROUND_Y;
        const wallTopY = baseY - wallH;
        const roofPeakY = wallTopY - roofH;

        // Place chimney cleanly on left or right slope of roof (away from exact peak so roof has room to splat!)
        const onRightSlope = this.rng() < 0.55;
        const chimneyOffsetX = onRightSlope
            ? Math.round(width * (0.64 + this.rng() * 0.14))
            : Math.round(width * (0.20 + this.rng() * 0.14));
        const chimneyW = 24;
        const chimneyH = 26;
        // Surface Y on pitched roof at chimneyOffsetX
        const roofSlopeY = this._getRoofSurfaceYAtLocal(chimneyOffsetX, width, wallTopY, roofPeakY);
        const chimneyTopY = Math.min(roofPeakY + 4, roofSlopeY - chimneyH + 8);

        const wallPalettes = [
            { wall: '#8c3b32', trim: '#f1e4d1', roof: '#334155', brick: '#7c2d12' },
            { wall: '#3b5978', trim: '#e2e8f0', roof: '#1e293b', brick: '#991b1b' },
            { wall: '#785a3c', trim: '#fef3c7', roof: '#3f3f46', brick: '#9a3412' },
            { wall: '#4d6b53', trim: '#f8fafc', roof: '#27303f', brick: '#7f1d1d' },
            { wall: '#6b4c70', trim: '#f3e8ff', roof: '#312e81', brick: '#92400e' }
        ];
        const pal = this._pick(wallPalettes);
        const hasSnowman = this.rng() < 0.42;

        return {
            uid: this._uid++,
            style,
            x,
            width,
            wallH,
            roofH,
            baseY,
            wallTopY,
            roofPeakY,
            chimneyOffsetX,
            chimneyW,
            chimneyH,
            chimneyTopY,
            palette: pal,
            lightPhase: this.rng() * Math.PI * 2,
            hasSnowman,
            snowmanOffset: width + 18 + Math.floor(this.rng() * 14),
            autoHandled: false,
            outcome: null,     // 'delivered' | 'smashed' | null
            reactionTimer: 0,  // >0 flashes windows or shows angry neighbor!
            roofDentX: null,
            smokeCooldown: this.rng() * 0.6
        };
    }

    _getRoofSurfaceYAtLocal(localX, width, wallTopY, roofPeakY) {
        const half = width / 2;
        const distFromCenter = Math.abs(localX - half);
        const t = clamp(distFromCenter / half, 0, 1);
        return roofPeakY + (wallTopY - roofPeakY) * t;
    }

    getHouseRoofSurfaceY(house, worldX) {
        const localX = clamp(worldX - house.x, 0, house.width);
        return this._getRoofSurfaceYAtLocal(localX, house.width, house.wallTopY, house.roofPeakY);
    }

    getHouseChimneyMouth(house) {
        return {
            x: house.x + house.chimneyOffsetX,
            y: house.chimneyTopY,
            width: house.chimneyW
        };
    }

    /**
     * Computes live bobbing & galloping poses for all 4 reindeer ahead of Santa's sleigh.
     */
    getReindeerPositions() {
        const out = [];
        const s = this.sleigh;
        const turb = Math.sin(this.time * 28) * s.turbulence * 7;

        for (let i = 0; i < REINDEER_COUNT; i++) {
            // i = 0 is rear pair near sleigh, i = REINDEER_COUNT-1 is Rudolph in front!
            const spacing = 48;
            const rx = s.x + 68 + i * spacing;
            const phase = this.time * 5.8 - i * 0.95;
            const bobY = Math.sin(phase) * 11.5;
            const stride = Math.sin(phase * 1.35);
            const tilt = Math.cos(phase) * 0.14;
            const isRudolph = i === REINDEER_COUNT - 1;
            const duck = this.flybys.some(f => f.type === 'jet' && Math.abs(f.x - rx) < 150) ? 14 : 0;

            out.push({
                index: i,
                x: rx,
                y: s.y - 6 + bobY + turb * (0.6 + i * 0.15) + duck,
                bobPhase: phase,
                stride,
                tilt,
                isRudolph,
                noseGlow: isRudolph ? (0.65 + 0.35 * Math.sin(this.time * 9.5)) : 0
            });
        }
        return out;
    }

    toggleAutoDrop() {
        this.autoDrop = !this.autoDrop;
        return this.autoDrop;
    }

    toggleBlizzard() {
        this.blizzard = !this.blizzard;
        return this.blizzard;
    }

    togglePause() {
        this.paused = !this.paused;
        return this.paused;
    }

    /**
     * Tossing a present from Santa's sleigh.
     * - When `targetHouse` & `intendedOutcome` ('delivered' | 'smashed') are provided (Auto-Loop),
     *   calculates exact ballistic horizontal velocity to achieve the fair 50/50 physical outcome.
     * - When called manually (Spacebar / click), launches forward with authentic gravity arc!
     */
    tossPresent({ manual = true, targetHouse = null, intendedOutcome = null } = {}) {
        const s = this.sleigh;
        if (manual && s.manualCooldown > 0) return null;
        if (manual) s.manualCooldown = 0.24;

        const startX = s.x - 6;
        const startY = s.y + 8;
        const pal = this._pick(PRESENT_PALETTES);

        let vx = 55;
        let vy = -65;

        if (targetHouse && intendedOutcome) {
            const mouth = this.getHouseChimneyMouth(targetHouse);
            let aimWorldX = mouth.x;
            let aimY = mouth.y;

            if (intendedOutcome === 'smashed') {
                // Aim deliberately onto the opposite pitched roof slope so it visibly misses & crashes on shingles!
                const chimneyOnRight = targetHouse.chimneyOffsetX > targetHouse.width * 0.5;
                const roofLocalX = chimneyOnRight
                    ? targetHouse.width * (0.20 + this.rng() * 0.18)
                    : targetHouse.width * (0.64 + this.rng() * 0.18);
                aimWorldX = targetHouse.x + roofLocalX;
                aimY = this._getRoofSurfaceYAtLocal(roofLocalX, targetHouse.width, targetHouse.wallTopY, targetHouse.roofPeakY);
            }

            // Solve y(t) = startY + vy*t + 0.5*G*t^2 = aimY for positive flight time t
            const dy = Math.max(40, aimY - startY);
            vy = -52 - this.rng() * 26;
            const disc = vy * vy + 2 * GRAVITY * dy;
            const tFlight = (-vy + Math.sqrt(disc)) / GRAVITY;

            // House scrolls left by SCROLL_SPEED * tFlight while present is airborne
            const futureTargetX = aimWorldX - SCROLL_SPEED * tFlight;
            vx = (futureTargetX - startX) / Math.max(0.25, tFlight);
        } else {
            // Manual throw: lively arc ahead of sleigh
            vx = 48 + (this.rng() - 0.5) * 20;
            vy = -78;
        }

        const present = {
            uid: this._uid++,
            x: startX,
            y: startY,
            vx,
            vy,
            size: 15 + Math.floor(this.rng() * 5),
            angle: (this.rng() - 0.5) * 0.4,
            spin: (this.rng() < 0.5 ? -1 : 1) * (2.8 + this.rng() * 3.2),
            boxColor: pal.box,
            ribbonColor: pal.ribbon,
            intendedOutcome, // null for manual throws, 'delivered' | 'smashed' for fair 50/50 auto-loop
            targetHouseUid: targetHouse ? targetHouse.uid : null
        };

        this.presents.push(present);
        this.totalDropped += 1;
        s.throwAnim = 0.34;
        this.lastEvents.push({ type: 'present_tossed', x: startX, y: startY });
        return present;
    }

    /**
     * Spawns a comic airspace flyby (NORAD fighter jet, News Helicopter, Banner Biplane, UFO, or Geese).
     */
    spawnFlyby(requestedType = null) {
        const type = requestedType && FLYBY_TYPES.includes(requestedType)
            ? requestedType
            : this._pick(FLYBY_TYPES);

        const fromRight = type === 'jet' ? true : (type === 'biplane' ? false : this.rng() < 0.65);
        const dir = fromRight ? -1 : 1;
        const startX = fromRight ? WORLD_WIDTH + 130 : -150;

        let y = 74 + this.rng() * 90;
        let speed = 260;
        if (type === 'jet') {
            y = clamp(this.sleigh.y - 34 + (this.rng() - 0.5) * 30, 48, 175);
            speed = 540;
        } else if (type === 'chopper') {
            y = 78 + this.rng() * 64;
            speed = 165;
        } else if (type === 'biplane') {
            y = 66 + this.rng() * 44;
            speed = 128;
        } else if (type === 'ufo') {
            y = 70 + this.rng() * 55;
            speed = 155;
        } else if (type === 'geese') {
            y = clamp(this.sleigh.y + (this.rng() - 0.5) * 55, 65, 225);
            speed = 210;
        }

        const flyby = {
            uid: this._uid++,
            type,
            x: startX,
            y,
            baseY: y,
            vx: dir * speed,
            dir,
            age: 0,
            rotorPhase: 0,
            quip: this._pick(FLYBY_QUIPS[type]),
            shookSleigh: false
        };

        this.flybys.push(flyby);
        this.flybysCount += 1;
        this.lastEvents.push({ type: `flyby_${type}`, x: startX, y });
        return flyby;
    }

    _spawnBubble(x, y, text, style = 'santa', life = 2.0) {
        // Replace any previous Santa quip so Santa's speech bubbles never stack on top of each other
        if (style === 'santa') {
            this.bubbles = this.bubbles.filter(b => b.style !== 'santa');
        }
        // Prevent crowding too many bubbles simultaneously
        if (this.bubbles.length >= 6) this.bubbles.shift();
        this.bubbles.push({
            uid: this._uid++,
            x,
            y,
            text,
            style, // 'delivery' | 'angry' | 'santa' | 'radio'
            life,
            maxLife: life
        });
    }

    _spawnDeliveryBurst(x, y) {
        const colors = ['#fde047', '#ffffff', '#4ade80', '#38bdf8', '#f472b6'];
        for (let i = 0; i < 20; i++) {
            const ang = -Math.PI * (0.1 + this.rng() * 0.8);
            const spd = 45 + this.rng() * 115;
            this.particles.push({
                x,
                y,
                vx: Math.cos(ang) * spd - SCROLL_SPEED * 0.3,
                vy: Math.sin(ang) * spd,
                size: 2.5 + this.rng() * 3.5,
                color: this._pick(colors),
                life: 0.65 + this.rng() * 0.55,
                maxLife: 1.2,
                gravity: 160
            });
        }
    }

    _spawnRoofCrashDebris(x, y, present) {
        // Wrapping paper & snow explosion particles
        const colors = [present.boxColor, present.ribbonColor, '#ffffff', '#94a3b8', '#78350f'];
        for (let i = 0; i < 22; i++) {
            const ang = -Math.PI * (0.08 + this.rng() * 0.84);
            const spd = 60 + this.rng() * 145;
            this.particles.push({
                x,
                y,
                vx: Math.cos(ang) * spd - SCROLL_SPEED * 0.4,
                vy: Math.sin(ang) * spd - 20,
                size: 3 + this.rng() * 4.5,
                color: this._pick(colors),
                life: 0.75 + this.rng() * 0.65,
                maxLife: 1.4,
                gravity: 340
            });
        }

        // Comedic tumbling debris pieces (rubber duck, coal, sock, shingle, toy train!)
        const count = 4;
        for (let i = 0; i < count; i++) {
            this.debris.push({
                x,
                y: y - 4,
                vx: (this.rng() - 0.5) * 165 - SCROLL_SPEED * 0.45,
                vy: -95 - this.rng() * 110,
                angle: this.rng() * Math.PI * 2,
                spin: (this.rng() < 0.5 ? -1 : 1) * (5 + this.rng() * 7),
                kind: this._pick(DEBRIS_TOYS),
                color: i === 0 ? present.boxColor : present.ribbonColor,
                life: 1.35 + this.rng() * 0.55,
                maxLife: 1.9
            });
        }
    }

    /**
     * Advances simulation by `dt` seconds.
     * @param {number} dt
     * @param {{ up?: boolean, down?: boolean, toss?: boolean }} [input]
     */
    step(dt, input = {}) {
        this.lastEvents = [];
        if (this.paused) return this.lastEvents;

        const safeDt = clamp(dt, 0.001, 0.05);
        this.time += safeDt;
        this.scrollDistance += SCROLL_SPEED * safeDt;

        // 1. Sleigh bobbing, altitude steering & turbulence decay
        const s = this.sleigh;
        s.bobPhase += safeDt * 2.9;
        if (s.throwAnim > 0) s.throwAnim = Math.max(0, s.throwAnim - safeDt);
        if (s.manualCooldown > 0) s.manualCooldown = Math.max(0, s.manualCooldown - safeDt);
        if (s.turbulence > 0) s.turbulence = Math.max(0, s.turbulence - safeDt * 1.4);

        if (input.up) s.targetY -= 140 * safeDt;
        if (input.down) s.targetY += 140 * safeDt;
        s.targetY = clamp(s.targetY, SLEIGH_MIN_Y, SLEIGH_MAX_Y);
        const bobOffset = Math.sin(s.bobPhase) * 8.5 + Math.sin(this.time * 24) * s.turbulence * 8;
        s.y += (s.targetY + bobOffset - s.y) * Math.min(1, safeDt * 7.5);

        // Sleigh stardust trail
        if (this.rng() < safeDt * 28) {
            this.particles.push({
                x: s.x - 42,
                y: s.y + 18 + (this.rng() - 0.5) * 10,
                vx: -95 - this.rng() * 40,
                vy: (this.rng() - 0.5) * 22,
                size: 2 + this.rng() * 2.2,
                color: this.rng() < 0.55 ? '#fde047' : '#bae6fd',
                life: 0.45 + this.rng() * 0.35,
                maxLife: 0.8,
                gravity: 10
            });
        }

        if (input.toss) {
            this.tossPresent({ manual: true });
        }

        // 2. Scroll trees & houses + trigger 50/50 Auto-Drop over approaching houses
        for (const tree of this.trees) {
            tree.x -= SCROLL_SPEED * 0.45 * safeDt;
            if (tree.x < -60) {
                tree.x = WORLD_WIDTH + 40 + this.rng() * 70;
            }
        }

        for (let i = this.houses.length - 1; i >= 0; i--) {
            const h = this.houses[i];
            h.x -= SCROLL_SPEED * safeDt;
            if (h.reactionTimer > 0) h.reactionTimer = Math.max(0, h.reactionTimer - safeDt);

            // Cozy puffing chimney smoke
            h.smokeCooldown -= safeDt;
            if (h.smokeCooldown <= 0) {
                h.smokeCooldown = 0.42 + this.rng() * 0.38;
                const mouth = this.getHouseChimneyMouth(h);
                this.smoke.push({
                    x: mouth.x + (this.rng() - 0.5) * 5,
                    y: mouth.y - 3,
                    vx: -SCROLL_SPEED * 0.32 - 14,
                    vy: -22 - this.rng() * 14,
                    r: 4 + this.rng() * 3.5,
                    life: 1.5,
                    maxLife: 1.5
                });
            }

            // Fair 50-50 Auto-Loop present drop as house glides into Santa's drop window!
            if (this.autoDrop && !h.autoHandled) {
                const mouth = this.getHouseChimneyMouth(h);
                const leadDist = mouth.x - s.x;
                if (leadDist <= 185 && leadDist >= 70) {
                    h.autoHandled = true;
                    const outcome = this.rng() < 0.5 ? 'delivered' : 'smashed';
                    this.tossPresent({ manual: false, targetHouse: h, intendedOutcome: outcome });
                }
            }

            if (h.x + h.width < -90) {
                this.houses.splice(i, 1);
            }
        }

        // Keep neighborhood endlessly populated on the right edge
        let rightmost = 0;
        for (const h of this.houses) {
            rightmost = Math.max(rightmost, h.x + h.width);
        }
        while (rightmost < WORLD_WIDTH + 320) {
            const gap = 46 + Math.floor(this.rng() * 68);
            const nextH = this._createHouse(rightmost + gap);
            this.houses.push(nextH);
            rightmost = nextH.x + nextH.width;
        }

        // 3. Update falling presents & resolve Chimney Deliveries vs Roof Crashes!
        for (let i = this.presents.length - 1; i >= 0; i--) {
            const p = this.presents[i];
            p.x += p.vx * safeDt;
            p.vy += GRAVITY * safeDt;
            p.y += p.vy * safeDt;
            p.angle += p.spin * safeDt;

            let resolved = false;
            if (p.vy > 0) {
                for (const h of this.houses) {
                    if (p.x < h.x - 10 || p.x > h.x + h.width + 10) continue;

                    const mouth = this.getHouseChimneyMouth(h);
                    const chimneyHitHalfW = p.intendedOutcome === 'delivered' ? mouth.width * 0.95 : mouth.width * 0.65;

                    // Check Chimney Mouth Delivery first!
                    if (
                        p.intendedOutcome !== 'smashed' &&
                        Math.abs(p.x - mouth.x) <= chimneyHitHalfW &&
                        p.y + p.size * 0.45 >= mouth.y - 4 &&
                        p.y <= mouth.y + 26
                    ) {
                        this._handleChimneyDelivery(h, mouth.x, mouth.y);
                        resolved = true;
                        break;
                    }

                    // Check Roof Shingles Impact -> SPLAT / BREAK!
                    const roofY = this.getHouseRoofSurfaceY(h, p.x);
                    if (p.x >= h.x + 2 && p.x <= h.x + h.width - 2 && p.y + p.size * 0.45 >= roofY) {
                        this._handleRoofCrash(h, p, roofY);
                        resolved = true;
                        break;
                    }
                }
            }

            if (!resolved && p.y >= GROUND_Y - 4) {
                // Missed the house entirely -> snowy lawn plop!
                this.yardDrops += 1;
                this.streak = 0;
                this._spawnRoofCrashDebris(p.x, GROUND_Y - 4, p);
                this._spawnBubble(p.x, GROUND_Y - 34, 'YARD DELIVERY!', 'angry', 1.4);
                this.lastEvents.push({ type: 'yard_drop', x: p.x, y: GROUND_Y - 4 });
                resolved = true;
            }

            if (resolved || p.x < -80 || p.x > WORLD_WIDTH + 120) {
                this.presents.splice(i, 1);
            }
        }

        // 4. Airspace Comic Flybys (NORAD Jet, News Chopper, Banner Biplane, UFO, Geese)
        this.nextFlybyTimer -= safeDt;
        if (this.nextFlybyTimer <= 0 && this.flybys.length < 2) {
            this.spawnFlyby();
            this.nextFlybyTimer = 7.0 + this.rng() * 5.5;
        }

        for (let i = this.flybys.length - 1; i >= 0; i--) {
            const f = this.flybys[i];
            f.age += safeDt;
            f.x += f.vx * safeDt;
            f.rotorPhase += safeDt * 34;

            if (f.type === 'ufo') {
                f.y = f.baseY + Math.sin(f.age * 3.8) * 14;
            } else if (f.type === 'chopper') {
                f.y = f.baseY + Math.sin(f.age * 2.5) * 6;
            } else if (f.type === 'geese') {
                f.y = f.baseY + Math.sin(f.age * 4.2) * 10;
            }

            // Supersonic NORAD jet shakes Santa's sleigh as it blasts past!
            if (f.type === 'jet' && !f.shookSleigh && Math.abs(f.x - s.x) < 120) {
                f.shookSleigh = true;
                s.turbulence = 1.0;
                s.santaMood = 'shocked';
                this._spawnBubble(s.x - 10, s.y - 44, 'WHOA! WATCH THE PAINT!', 'santa', 1.8);
                this.lastEvents.push({ type: 'sonic_boom', x: f.x, y: f.y });
            }

            if (f.x < -380 || f.x > WORLD_WIDTH + 380) {
                this.flybys.splice(i, 1);
            }
        }

        // 5. Update snow, smoke, particles, debris, bubbles
        const windMult = this.blizzard ? 2.4 : 1.0;
        for (const sf of this.snowflakes) {
            sf.x += (sf.driftX * windMult + Math.sin(this.time * 2 + sf.wobblePhase) * 14) * safeDt;
            sf.y += sf.speedY * (this.blizzard ? 1.55 : 1.0) * safeDt;
            if (sf.y > WORLD_HEIGHT + 6) {
                sf.y = -6;
                sf.x = this.rng() * WORLD_WIDTH;
            }
            if (sf.x < -10) sf.x = WORLD_WIDTH + 8;
            if (sf.x > WORLD_WIDTH + 10) sf.x = -8;
        }

        for (let i = this.smoke.length - 1; i >= 0; i--) {
            const sm = this.smoke[i];
            sm.x += sm.vx * safeDt;
            sm.y += sm.vy * safeDt;
            sm.r += safeDt * 7.5;
            sm.life -= safeDt;
            if (sm.life <= 0) this.smoke.splice(i, 1);
        }

        for (let i = this.particles.length - 1; i >= 0; i--) {
            const pt = this.particles[i];
            pt.x += pt.vx * safeDt;
            pt.vy += pt.gravity * safeDt;
            pt.y += pt.vy * safeDt;
            pt.life -= safeDt;
            if (pt.life <= 0) this.particles.splice(i, 1);
        }

        for (let i = this.debris.length - 1; i >= 0; i--) {
            const d = this.debris[i];
            d.x += d.vx * safeDt;
            d.vy += 380 * safeDt;
            d.y += d.vy * safeDt;
            d.angle += d.spin * safeDt;
            d.life -= safeDt;
            if (d.life <= 0 || d.y > WORLD_HEIGHT + 24) this.debris.splice(i, 1);
        }

        for (let i = this.bubbles.length - 1; i >= 0; i--) {
            const b = this.bubbles[i];
            b.y -= 14 * safeDt;
            if (b.style !== 'santa') b.x -= SCROLL_SPEED * 0.45 * safeDt;
            b.life -= safeDt;
            if (b.life <= 0) this.bubbles.splice(i, 1);
        }

        return this.lastEvents;
    }

    _handleChimneyDelivery(house, x, y) {
        this.delivered += 1;
        this.streak += 1;
        this.bestStreak = Math.max(this.bestStreak, this.streak);
        this.score += 100 + Math.min(5, this.streak - 1) * 25;
        house.outcome = 'delivered';
        house.reactionTimer = 2.0;
        this.sleigh.santaMood = 'jolly';

        this._spawnDeliveryBurst(x, y);
        const quip = this.streak >= 3 ? `${this.streak}x STREAK!!` : this._pick(DELIVERY_QUIPS);
        this._spawnBubble(x, y - 24, quip, 'delivery', 1.85);
        this.lastEvents.push({ type: 'chimney_delivered', x, y, streak: this.streak });
    }

    _handleRoofCrash(house, present, roofY) {
        this.smashed += 1;
        this.streak = 0;
        house.outcome = 'smashed';
        house.reactionTimer = 2.4;
        house.roofDentX = present.x - house.x;
        this.sleigh.santaMood = 'oops';

        this._spawnRoofCrashDebris(present.x, roofY, present);
        this._spawnBubble(present.x, roofY - 26, this._pick(ROOF_ANGRY_QUIPS), 'angry', 2.0);
        if (this.rng() < 0.65) {
            this._spawnBubble(this.sleigh.x - 16, this.sleigh.y - 44, this._pick(SANTA_OOPS_QUIPS), 'santa', 1.7);
        }
        this.lastEvents.push({ type: 'roof_smashed', x: present.x, y: roofY });
    }

    getAccuracyPercent() {
        const resolved = this.delivered + this.smashed;
        if (resolved === 0) return 0;
        return Math.round((this.delivered / resolved) * 100);
    }

    getSnapshot() {
        return {
            time: Number(this.time.toFixed(2)),
            delivered: this.delivered,
            smashed: this.smashed,
            yardDrops: this.yardDrops,
            totalDropped: this.totalDropped,
            accuracy: this.getAccuracyPercent(),
            streak: this.streak,
            bestStreak: this.bestStreak,
            score: this.score,
            flybysCount: this.flybysCount,
            activeFlybys: this.flybys.length,
            autoDrop: this.autoDrop,
            blizzard: this.blizzard,
            paused: this.paused
        };
    }
}
