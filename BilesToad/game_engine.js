// --- Game Engine: Core Classes, Utilities, and Drawing ---

// --- Global Constants (used by Player class and other engine functions) ---
// These might be better managed or passed around in a more complex setup,
// but for now, they are assumed to be accessible or defined in the main HTML.
// Consider moving these into a config object if they grow.

// --- Utility Functions ---
function dtor(angle) { return angle * Math.PI / 180.0; }
function rtod(radians) { return radians * 180.0 / Math.PI; }

function normalizeAngle(angleDegrees) {
    let angle = angleDegrees % 360;
    if (angle <= -180) angle += 360;
    if (angle > 180) angle -= 360;
    return angle;
}

function rotatePoint(point, anchor, angle) {
    let rads = dtor(angle);
    let cosAngle = Math.cos(rads);
    let sinAngle = Math.sin(rads);
    let dx = (point.x - anchor.x);
    let dy = (point.y - anchor.y);
    var pt = {};
    pt.x = anchor.x + (dx * cosAngle - dy * sinAngle);
    pt.y = anchor.y - (dx * sinAngle + dy * cosAngle); // Corrected: dy * cosAngle was dy * cosAngle
    return pt;
}

function rotateRect(rect, anchor, angle) {
    for (let i = 0; i < rect.length; i++) {
        rect[i] = rotatePoint(rect[i], anchor, angle);
    }
}

function getRect(width, height, x, y, angle) {
    var rect = [];
    let hw = width / 2;
    let hh = height / 2;
    rect[0] = { x: x - hw, y: y - hh };
    rect[1] = { x: x + hw, y: y - hh };
    rect[2] = { x: x + hw, y: y + hh };
    rect[3] = { x: x - hw, y: y + hh };
    rotateRect(rect, { x: x, y: y }, angle);
    return rect;
}

// --- Collision Detection (SAT) ---
function getAxes(polygon) {
    const axes = [];
    for (let i = 0; i < polygon.length; i++) {
        const p1 = polygon[i];
        const p2 = polygon[(i + 1) % polygon.length];
        const edge = { x: p2.x - p1.x, y: p2.y - p1.y };
        const normal = { x: -edge.y, y: edge.x }; // Perpendicular vector
        axes.push(normal);
    }
    return axes;
}

function projectPolygon(axis, polygon) {
    let min = Infinity;
    let max = -Infinity;
    for (const point of polygon) {
        const dotProduct = point.x * axis.x + point.y * axis.y;
        min = Math.min(min, dotProduct);
        max = Math.max(max, dotProduct);
    }
    return { min, max };
}

function checkPolygonCollision(poly1, poly2) {
    if (!poly1 || !poly2 || poly1.length < 3 || poly2.length < 3) return false; // Basic check

    const axes1 = getAxes(poly1);
    const axes2 = getAxes(poly2);

    for (const axis of axes1.concat(axes2)) {
        const proj1 = projectPolygon(axis, poly1);
        const proj2 = projectPolygon(axis, poly2);

        // If there is any gap, no collision on this axis
        if (proj1.max < proj2.min || proj2.max < proj1.min) {
            return false; // Separating axis found
        }
    }
    return true; // No separating axis found, polygons are colliding
}


// --- Player Class ---
class Player {
    constructor(initialX, initialY, initialAngle, playerId, playerExtents, baseImageSources, basePartVisuals, isAi = false, difficulty = 'easy') {
        this.id = playerId || crypto.randomUUID();
        this.bodyData = { attached: true, x: initialX, y: initialY, angle: normalizeAngle(initialAngle), hp: playerExtents.body.hitPoints, maxHp: playerExtents.body.hitPoints };
        this.rightUpperArmData = { attached: true, angle: normalizeAngle(-45), hp: playerExtents.rightUpperArm.hitPoints, maxHp: playerExtents.rightUpperArm.hitPoints };
        this.rightLowerArmData = { attached: true, angle: normalizeAngle(-30), hp: playerExtents.rightLowerArm.hitPoints, maxHp: playerExtents.rightLowerArm.hitPoints };
        this.rightHandData =     { attached: true, angle: normalizeAngle(-10), hp: playerExtents.rightHand.hitPoints,     maxHp: playerExtents.rightHand.hitPoints };
        this.leftUpperArmData =  { attached: true, angle: normalizeAngle(230),  hp: playerExtents.leftUpperArm.hitPoints,  maxHp: playerExtents.leftUpperArm.hitPoints };
        this.leftLowerArmData =  { attached: true, angle: normalizeAngle(20),  hp: playerExtents.leftLowerArm.hitPoints,  maxHp: playerExtents.leftLowerArm.hitPoints };
        this.leftHandData =      { attached: true, angle: normalizeAngle(10),  hp: playerExtents.leftHand.hitPoints,      maxHp: playerExtents.leftHand.hitPoints };
        this.headData = { attached: true, direction : 5, angle: 0, hp: playerExtents.head.hitPoints, maxHp: playerExtents.head.hitPoints };
        this.shieldData = { hp: playerExtents.shield.hitPoints, maxHp: playerExtents.shield.hitPoints };

        this.body = {}; this.rightUpperArm = {}; this.rightLowerArm = {}; this.rightHand = {}; this.leftUpperArm = {}; this.leftLowerArm = {}; this.leftHand = {}; this.head = {}; this.shield = {}; this.axeShaft = {}; this.axeHead = {};

        this.isAlive = true; this.axeHitCooldown = 0; this.extents = playerExtents; this.imageSources = { ...baseImageSources }; this.images = {}; this.partVisuals = { ...basePartVisuals };
        this.imagesLoadedCount = 0; this.totalImagesToLoad = Object.keys(this.imageSources).length;
        this.allAssetsLoaded = false; this.activePresetData = null; this.walkFrame = 0;

        this.isAi = isAi;
        this.aiDifficulty = difficulty; 
        this.aiMode = 'idle'; 
        this.aiTarget = null; 
        this.aiTargetPos = null; 
        this.aiAttackFrame = 0;
        this.aiButtons = { body: 0, move: 0, rightUpperArm: 0, rightLowerArm: 0, rightHand: 0, leftUpperArm: 0, leftLowerArm: 0, leftHand: 0, button: 0 }; 
        this.aiAvoidanceCooldown = 0; 
        this.avoidanceVector = {x:0, y:0}; 


        this.bloodTrailCooldown = 0;
        this.activeEffects = [];
        this.particleFlameCooldown = 0;
        this.smearFireCooldown = 0;
        this.isBeamingIn = true;
        this.beamInStartTime = performance.now();
        this.isBeamingOut = false;
        this.beamOutStartTime = 0;
        this.calculatePosition();
    }
    getPartData(partName) {
        switch(partName) {
            case 'body': return this.bodyData;
            case 'head': return this.headData;
            case 'leftUpperArm': return this.leftUpperArmData;
            case 'leftLowerArm': return this.leftLowerArmData;
            case 'leftHand': return this.leftHandData;
            case 'rightUpperArm': return this.rightUpperArmData;
            case 'rightLowerArm': return this.rightLowerArmData;
            case 'rightHand': return this.rightHandData;
            case 'shield': return this.shieldData;
            default: return null;
        }
    }
    getPartRelativeAngle(partName) { switch(partName) { case 'leftUpperArm': return this.leftUpperArmData.angle; case 'leftLowerArm': return this.leftLowerArmData.angle; case 'leftHand': return this.leftHandData.angle; case 'rightUpperArm': return this.rightUpperArmData.angle; case 'rightLowerArm': return this.rightLowerArmData.angle; case 'rightHand': return this.rightHandData.angle; default: return null; } }

    takeDamage(partName, amount, attackerPlayerIndex) { 
        if (gameState === "GAME_OVER" || this.isBeamingIn || this.isBeamingOut) return;
        if (!this.isAlive && partName !== 'body' && partName !== 'head') return;

        const partDataObj = this.getPartData(partName);
        if (partDataObj && (partDataObj.attached === undefined || partDataObj.attached) && partDataObj.hp > 0) {
            partDataObj.hp = Math.max(0, partDataObj.hp - amount);

            const splatterX = this[partName] && this[partName].x !== undefined ? this[partName].x : this.body.x;
            const splatterY = this[partName] && this[partName].y !== undefined ? this[partName].y : this.body.y;

            if (partName !== 'shield') {
                createBloodSplatter(splatterX, splatterY); // Assumes createBloodSplatter is global or in this scope
                addBloodPool(splatterX, splatterY, 2 + Math.random() * 3, false); // Assumes addBloodPool is global
            }

            if (partDataObj.hp <= 0) {
                let newlyDetachedPartsInfo = [];
                const currentDefenderPlayerIndex = players.indexOf(this); 

                const addDetachedPart = (name, currentPosObj, imageKeyOverride = null) => {
                    const extentKey = name.includes('Foot') ? 'foot' : name;
                    newlyDetachedPartsInfo.push({
                        name: name,
                        imageKey: imageKeyOverride || name,
                        extentKey: extentKey,
                        visualKey: imageKeyOverride || name,
                        currentPos: currentPosObj,
                        playerIndex: currentDefenderPlayerIndex 
                    });
                    const pdo = this.getPartData(name);
                    if(pdo) pdo.attached = false;
                };

                if (partName === 'leftLowerArm' && this.leftLowerArmData.attached) {
                    this.leftLowerArmData.attached = false; addDetachedPart('leftLowerArm', this.leftLowerArm);
                    if (this.leftHandData.attached) { this.leftHandData.attached = false; addDetachedPart('leftHand', this.leftHand); if (this.shield.bounds && this.shieldData.hp > 0) addDetachedPart('shield', this.shield); }
                } else if (partName === 'rightLowerArm' && this.rightLowerArmData.attached) {
                    this.rightLowerArmData.attached = false; addDetachedPart('rightLowerArm', this.rightLowerArm);
                    if (this.rightHandData.attached) { this.rightHandData.attached = false; addDetachedPart('rightHand', this.rightHand); if (this.axeShaft.bounds) addDetachedPart('axeShaft', this.axeShaft); if (this.axeHead.bounds) addDetachedPart('axeHead', this.axeHead); }
                } else if (partName === 'leftUpperArm' && this.leftUpperArmData.attached) {
                    this.leftUpperArmData.attached = false; addDetachedPart('leftUpperArm', this.leftUpperArm);
                    if (this.leftLowerArmData.attached) { this.leftLowerArmData.attached = false; addDetachedPart('leftLowerArm', this.leftLowerArm); if (this.leftHandData.attached) { this.leftHandData.attached = false; addDetachedPart('leftHand', this.leftHand); if (this.shield.bounds && this.shieldData.hp > 0) addDetachedPart('shield', this.shield); } }
                } else if (partName === 'rightUpperArm' && this.rightUpperArmData.attached) {
                    this.rightUpperArmData.attached = false; addDetachedPart('rightUpperArm', this.rightUpperArm);
                    if (this.rightLowerArmData.attached) { this.rightLowerArmData.attached = false; addDetachedPart('rightLowerArm', this.rightLowerArm); if (this.rightHandData.attached) { this.rightHandData.attached = false; addDetachedPart('rightHand', this.rightHand); if (this.axeShaft.bounds) addDetachedPart('axeShaft', this.axeShaft); if (this.axeHead.bounds) addDetachedPart('axeHead', this.axeHead); } }
                } else if (partName === 'shield') {
                    if (this.shield.bounds) { addDetachedPart('shield', this.shield); }
                }

                if ((partName === 'head' || partName === 'body') && this.isAlive) {
                    this.isAlive = false;
                    addBloodPool(this.body.x, this.body.y, 25, false, true);
                    
                    const allBodyPartsToDetachOnDeath = [
                        { name: 'head', dataObj: this.headData, currentPos: this.head },
                        { name: 'leftUpperArm', dataObj: this.leftUpperArmData, currentPos: this.leftUpperArm },
                        { name: 'leftLowerArm', dataObj: this.leftLowerArmData, currentPos: this.leftLowerArm },
                        { name: 'leftHand', dataObj: this.leftHandData, currentPos: this.leftHand },
                        { name: 'rightUpperArm', dataObj: this.rightUpperArmData, currentPos: this.rightUpperArm },
                        { name: 'rightLowerArm', dataObj: this.rightLowerArmData, currentPos: this.rightLowerArm },
                        { name: 'rightHand', dataObj: this.rightHandData, currentPos: this.rightHand }
                    ];

                    allBodyPartsToDetachOnDeath.forEach(partInfo => {
                        if (partInfo.dataObj && partInfo.dataObj.attached && partInfo.currentPos && partInfo.currentPos.x !== undefined) {
                            partInfo.dataObj.attached = false;
                            addDetachedPart(partInfo.name, partInfo.currentPos, partInfo.name);
                        }
                    });

                    const footYOffsetFromBody = this.extents.body.height / 2 + this.extents.foot.height / 2;
                    const leftFootX = this.body.x - (this.extents.body.width / 4) * Math.cos(this.body.rads);
                    const leftFootY = this.body.y - (this.extents.body.width / 4) * Math.sin(this.body.rads) + footYOffsetFromBody;
                    addDetachedPart('leftFoot', { x: leftFootX, y: leftFootY, rads: this.body.rads + (Math.random() - 0.5) * Math.PI / 3 }, 'leftFoot');

                    const rightFootX = this.body.x + (this.extents.body.width / 4) * Math.cos(this.body.rads);
                    const rightFootY = this.body.y + (this.extents.body.width / 4) * Math.sin(this.body.rads) + footYOffsetFromBody;
                    addDetachedPart('rightFoot', { x: rightFootX, y: rightFootY, rads: this.body.rads + (Math.random() - 0.5) * Math.PI / 3 }, 'rightFoot');

                    if (this.shield.bounds && this.shieldData.hp > 0) { addDetachedPart('shield', this.shield); }
                    if (this.axeShaft.bounds) { addDetachedPart('axeShaft', this.axeShaft); if (this.axeHead.bounds) { addDetachedPart('axeHead', this.axeHead); } }
                    
                    checkWinConditionAfterDeath(); // Assumes checkWinConditionAfterDeath is global
                }

                newlyDetachedPartsInfo.forEach(info => {
                    if (info.currentPos && info.currentPos.x !== undefined) {
                        addBloodPool(info.currentPos.x + (Math.random()-0.5)*15, info.currentPos.y + (Math.random()-0.5)*15, 4 + Math.random() * 5, true);
                        const extentToUse = this.extents[info.extentKey] || this.extents['body'];
                        detachedLimbs.push({ // Assumes detachedLimbs is global
                            x: info.currentPos.x + (Math.random()-0.5)*20,
                            y: info.currentPos.y + (Math.random()-0.5)*20,
                            rads: info.currentPos.rads + (Math.random()-0.5) * Math.PI/2,
                            imageKey: info.imageKey,
                            playerIndex: info.playerIndex,
                            width: extentToUse ? extentToUse.width : 10,
                            height: extentToUse ? extentToUse.height : 10
                        });
                    }
                });
            }
        }
    }

    getTotalHpPercent() {
        if (!this.isAlive) return 0;
        let currentTotalHp = 0;
        let maxTotalHp = 0;
        const criticalPartNames = [
            'body', 'head',
            'leftUpperArm', 'leftLowerArm', 'leftHand',
            'rightUpperArm', 'rightLowerArm', 'rightHand'
        ];

        criticalPartNames.forEach(partName => {
            if (this.extents[partName] && this.extents[partName].hitPoints) {
                maxTotalHp += this.extents[partName].hitPoints;
            }
            const partData = this.getPartData(partName);
            if (partData && (partData.attached === undefined || partData.attached)) {
                currentTotalHp += Math.max(0, partData.hp);
            }
        });
        return maxTotalHp > 0 ? (currentTotalHp / maxTotalHp) * 100 : 0;
    }

    loadAssets(onCompleteCallback) {
        this.imagesLoadedCount = 0;
        this.allAssetsLoaded = false;
        this.totalImagesToLoad = 0;
        const sourcesToLoad = new Set();
        for (const key in this.imageSources) {
            if (this.imageSources.hasOwnProperty(key) && this.imageSources[key]) {
                 sourcesToLoad.add(this.imageSources[key]);
            }
        }
        this.totalImagesToLoad = sourcesToLoad.size;

        if (this.totalImagesToLoad === 0) {
            this.allAssetsLoaded = true;
            if (onCompleteCallback) onCompleteCallback(this.id);
            return;
        }

        const loadedUrls = new Set();

        for (const key in this.imageSources) {
            if (this.imageSources.hasOwnProperty(key) && this.imageSources[key]) {
                const imageUrl = this.imageSources[key];
                this.images[key] = new Image();

                this.images[key].onload = () => {
                    if (!loadedUrls.has(imageUrl)) {
                        loadedUrls.add(imageUrl);
                        this.imagesLoadedCount++;
                    }
                    if (this.imagesLoadedCount >= this.totalImagesToLoad) {
                        this.allAssetsLoaded = true;
                        if (onCompleteCallback) onCompleteCallback(this.id);
                    }
                };
                this.images[key].onerror = (e) => {
                    e.target.failedToLoad = true;
                    console.warn(`Failed to load image: ${key} (${imageUrl}) for player ${this.id}`);
                    if (!loadedUrls.has(imageUrl)) {
                       loadedUrls.add(imageUrl); 
                       this.imagesLoadedCount++;
                    }
                    if (this.imagesLoadedCount >= this.totalImagesToLoad) {
                        this.allAssetsLoaded = true;
                        if (onCompleteCallback) onCompleteCallback(this.id);
                    }
                };
                this.images[key].src = imageUrl;
            }
        }
    }
    calculatePosition() { 
        let p = this; 
        let midBody = p.extents.body.length / 2; 
        let bodyRads = dtor(p.bodyData.angle); 
        let bodyCos = Math.cos(bodyRads); 
        let bodySin = Math.sin(bodyRads); 
        p.body.x = p.bodyData.x; 
        p.body.y = p.bodyData.y; 
        p.body.angle = p.bodyData.angle; 
        p.body.x1 = p.body.x - midBody * bodyCos; 
        p.body.y1 = p.body.y - midBody * bodySin; 
        p.body.x2 = p.body.x + midBody * bodyCos; 
        p.body.y2 = p.body.y + midBody * bodySin; 
        p.body.rads = bodyRads; 
        p.body.bounds = getRect(p.extents.body.width, p.extents.body.height, p.body.x, p.body.y, p.body.angle); 
        
        if (p.rightUpperArmData.attached) { 
            let ruaAngleAbs = p.body.angle + p.rightUpperArmData.angle; 
            let ruaRads = dtor(ruaAngleAbs); 
            let ruaCos = Math.cos(ruaRads); 
            let ruaSin = Math.sin(ruaRads); 
            p.rightUpperArm.x1 = p.body.x2; 
            p.rightUpperArm.y1 = p.body.y2; 
            p.rightUpperArm.x2 = p.body.x2 + p.extents.rightUpperArm.length * ruaCos; 
            p.rightUpperArm.y2 = p.body.y2 + p.extents.rightUpperArm.length * ruaSin; 
            p.rightUpperArm.x = (p.rightUpperArm.x1 + p.rightUpperArm.x2) / 2; 
            p.rightUpperArm.y = (p.rightUpperArm.y1 + p.rightUpperArm.y2) / 2; 
            p.rightUpperArm.rads = ruaRads; 
            p.rightUpperArm.angle = ruaAngleAbs; 
            p.rightUpperArm.bounds = getRect(p.extents.rightUpperArm.width, p.extents.rightUpperArm.height, p.rightUpperArm.x, p.rightUpperArm.y, ruaAngleAbs); 
            if (p.rightLowerArmData.attached) { 
                let rlaAngleAbs = ruaAngleAbs + p.rightLowerArmData.angle; 
                let rlaRads = dtor(rlaAngleAbs); 
                let rlaCos = Math.cos(rlaRads); 
                let rlaSin = Math.sin(rlaRads); 
                p.rightLowerArm.x1 = p.rightUpperArm.x2; 
                p.rightLowerArm.y1 = p.rightUpperArm.y2; 
                p.rightLowerArm.x2 = p.rightUpperArm.x2 + p.extents.rightLowerArm.length * rlaCos; 
                p.rightLowerArm.y2 = p.rightUpperArm.y2 + p.extents.rightLowerArm.length * rlaSin; 
                p.rightLowerArm.x = (p.rightLowerArm.x1 + p.rightLowerArm.x2) / 2; 
                p.rightLowerArm.y = (p.rightLowerArm.y1 + p.rightLowerArm.y2) / 2; 
                p.rightLowerArm.rads = rlaRads; 
                p.rightLowerArm.angle = rlaAngleAbs; 
                p.rightLowerArm.bounds = getRect(p.extents.rightLowerArm.width, p.extents.rightLowerArm.height, p.rightLowerArm.x, p.rightLowerArm.y, rlaAngleAbs); 
                if (p.rightHandData.attached) { 
                    let rhAngleAbs = rlaAngleAbs + p.rightHandData.angle; 
                    let rhRads = dtor(rhAngleAbs); 
                    let rhCos = Math.cos(rhRads); 
                    let rhSin = Math.sin(rhRads); 
                    p.rightHand.x1 = p.rightLowerArm.x2; 
                    p.rightHand.y1 = p.rightLowerArm.y2; 
                    p.rightHand.x2 = p.rightLowerArm.x2 + p.extents.rightHand.length * rhCos; 
                    p.rightHand.y2 = p.rightLowerArm.y2 + p.extents.rightHand.length * rhSin; 
                    p.rightHand.x = (p.rightHand.x1 + p.rightHand.x2) / 2; 
                    p.rightHand.y = (p.rightHand.y1 + p.rightHand.y2) / 2; 
                    p.rightHand.rads = rhRads; 
                    p.rightHand.angle = rhAngleAbs; 
                    p.rightHand.bounds = getRect(p.extents.rightHand.width, p.extents.rightHand.height, p.rightHand.x, p.rightHand.y, rhAngleAbs); 
                    p.axeShaft.x = p.rightHand.x2 + (p.extents.axeShaft.width / 2) * rhCos; 
                    p.axeShaft.y = p.rightHand.y2 + (p.extents.axeShaft.width / 2) * rhSin; 
                    p.axeShaft.rads = rhRads; 
                    p.axeShaft.angle = rhAngleAbs; 
                    p.axeShaft.bounds = getRect(p.extents.axeShaft.width, p.extents.axeShaft.height, p.axeShaft.x, p.axeShaft.y, rhAngleAbs); 
                    let shaftEndX = p.rightHand.x2 + p.extents.axeShaft.width * rhCos; 
                    let shaftEndY = p.rightHand.y2 + p.extents.axeShaft.width * rhSin; 
                    p.axeHead.x = shaftEndX + (p.extents.axeHead.width / 2) * rhCos; 
                    p.axeHead.y = shaftEndY + (p.extents.axeHead.width / 2) * rhSin; 
                    p.axeHead.rads = rhRads; 
                    p.axeHead.angle = rhAngleAbs; 
                    p.axeHead.bounds = getRect(p.extents.axeHead.width, p.extents.axeHead.height, p.axeHead.x, p.axeHead.y, rhAngleAbs); 
                } else { p.axeShaft = {}; p.axeHead = {};} 
            } else { p.rightHand = {}; p.axeShaft = {}; p.axeHead = {}; } 
        } else { p.rightLowerArm = {}; p.rightHand = {}; p.axeShaft = {}; p.axeHead = {};} 
        
        if (p.leftUpperArmData.attached) { 
            let luaAngleAbs = p.body.angle + p.leftUpperArmData.angle; 
            let luaRads = dtor(luaAngleAbs); 
            let luaCos = Math.cos(luaRads); 
            let luaSin = Math.sin(luaRads); 
            p.leftUpperArm.x1 = p.body.x1; 
            p.leftUpperArm.y1 = p.body.y1; 
            p.leftUpperArm.x2 = p.body.x1 + p.extents.leftUpperArm.length * luaCos; 
            p.leftUpperArm.y2 = p.body.y1 + p.extents.leftUpperArm.length * luaSin; 
            p.leftUpperArm.x = (p.leftUpperArm.x1 + p.leftUpperArm.x2) / 2; 
            p.leftUpperArm.y = (p.leftUpperArm.y1 + p.leftUpperArm.y2) / 2; 
            p.leftUpperArm.rads = luaRads; 
            p.leftUpperArm.angle = luaAngleAbs; 
            p.leftUpperArm.bounds = getRect(p.extents.leftUpperArm.width, p.extents.leftUpperArm.height, p.leftUpperArm.x, p.leftUpperArm.y, luaAngleAbs); 
            if (p.leftLowerArmData.attached) { 
                let llaAngleAbs = luaAngleAbs + p.leftLowerArmData.angle; 
                let llaRads = dtor(llaAngleAbs); 
                let llaCos = Math.cos(llaRads); 
                let llaSin = Math.sin(llaRads); 
                p.leftLowerArm.x1 = p.leftUpperArm.x2; 
                p.leftLowerArm.y1 = p.leftUpperArm.y2; 
                p.leftLowerArm.x2 = p.leftUpperArm.x2 + p.extents.leftLowerArm.length * llaCos; 
                p.leftLowerArm.y2 = p.leftUpperArm.y2 + p.extents.leftLowerArm.length * llaSin; 
                p.leftLowerArm.x = (p.leftLowerArm.x1 + p.leftLowerArm.x2) / 2; 
                p.leftLowerArm.y = (p.leftLowerArm.y1 + p.leftLowerArm.y2) / 2; 
                p.leftLowerArm.rads = llaRads; 
                p.leftLowerArm.angle = llaAngleAbs; 
                p.leftLowerArm.bounds = getRect(p.extents.leftLowerArm.width, p.extents.leftLowerArm.height, p.leftLowerArm.x, p.leftLowerArm.y, llaAngleAbs); 
                if (p.leftHandData.attached) { 
                    let lhAngleAbs = llaAngleAbs + p.leftHandData.angle; 
                    let lhRads = dtor(lhAngleAbs); 
                    let lhCos = Math.cos(lhRads); 
                    let lhSin = Math.sin(lhRads); 
                    p.leftHand.x1 = p.leftLowerArm.x2; 
                    p.leftHand.y1 = p.leftLowerArm.y2; 
                    p.leftHand.x2 = p.leftLowerArm.x2 + p.extents.leftHand.length * lhCos; 
                    p.leftHand.y2 = p.leftLowerArm.y2 + p.extents.leftHand.length * lhSin; 
                    p.leftHand.x = (p.leftHand.x1 + p.leftHand.x2) / 2; 
                    p.leftHand.y = (p.leftHand.y1 + p.leftHand.y2) / 2; 
                    p.leftHand.rads = lhRads; 
                    p.leftHand.angle = lhAngleAbs; 
                    p.leftHand.bounds = getRect(p.extents.leftHand.width, p.extents.leftHand.height, p.leftHand.x, p.leftHand.y, lhAngleAbs); 
                    if (p.shieldData.hp > 0) { 
                        p.shield.x = p.leftHand.x2 + (p.extents.shield.width / 2) * lhCos; 
                        p.shield.y = p.leftHand.y2 + (p.extents.shield.width / 2) * lhSin; 
                        p.shield.rads = lhRads; 
                        p.shield.angle = lhAngleAbs; 
                        p.shield.bounds = getRect(p.extents.shield.width, p.extents.shield.height, p.shield.x, p.shield.y, lhAngleAbs); 
                    } else { p.shield = {}; } 
                } else { p.shield = {}; } 
            } else { p.leftHand = {}; p.shield = {}; } 
        } else { p.leftLowerArm = {}; p.leftHand = {}; p.shield = {};} 
        
        if (p.headData.attached) { 
            p.head.x = p.body.x; 
            p.head.y = p.body.y; 
            p.head.angle = p.body.angle + p.headData.angle; 
            p.head.rads = dtor(p.head.angle); 
            p.head.bounds = getRect(p.extents.head.width, p.extents.head.height, p.head.x, p.head.y, p.head.angle); 
        } else { p.head = {}; } 
    }

    updateState(inputButtons, globalPresetsArray, globalWalkAnimation) {
        // This function relies on global variables: gameState, BEAM_ANIMATION_DURATION,
        // constraintsEnabled, extents, WORLD_MIN_X, WORLD_MAX_X, WORLD_MIN_Y, WORLD_MAX_Y, exitDoor.
        // It also calls global functions: getPresetData, normalizeAngle, addBloodPool.
        // These dependencies should be managed if this class is to be fully self-contained.

        if (!this.isAlive || gameState === "GAME_OVER" || this.isBeamingIn || this.isBeamingOut) return false;
        let speedFactor = Math.max(0.3, this.getTotalHpPercent() / 100);
        let manualInputDetected = inputButtons.leftUpperArm !== 0 || inputButtons.leftLowerArm !== 0 || inputButtons.leftHand !== 0 ||
                              inputButtons.rightUpperArm !== 0 || inputButtons.rightLowerArm !== 0 || inputButtons.rightHand !== 0;

        if (manualInputDetected && this.activePresetData) {
            this.activePresetData = null;
            this.currentActivePresetNumberForLogging = 0;
            this.framesWithNoSignificantPresetChange = 0;
        }

        if (inputButtons.button > 0) {
            if (this.activePresetData && this.currentActivePresetNumberForLogging !== inputButtons.button) {
                this.activePresetData = null;
                this.framesWithNoSignificantPresetChange = 0;
            }
            if (!this.activePresetData) {
                this.activePresetData = getPresetData(inputButtons.button, globalPresetsArray); // getPresetData needs to be accessible
                if (this.activePresetData) {
                    this.currentActivePresetNumberForLogging = inputButtons.button;
                    this.framesWithNoSignificantPresetChange = 0;
                } else {
                     inputButtons.button = 0;
                }
            }
        }

        if (this.activePresetData != null) {
            let speed = 5;
            let allLimbsReachedTargetForPreset = true;
            let totalAngleChangeThisFrame = 0;
            let presetMovementHaltedByConstraint = false;

            const limbAdjustments = [
                { limbData: this.leftHandData,      targetAngle: this.activePresetData[0], ext: this.extents.leftHand, name: "Left Hand" },
                { limbData: this.leftLowerArmData,  targetAngle: this.activePresetData[1], ext: this.extents.leftLowerArm, name: "Left Lower Arm" },
                { limbData: this.leftUpperArmData,  targetAngle: this.activePresetData[2], ext: this.extents.leftUpperArm, name: "Left Upper Arm" },
                { limbData: this.rightUpperArmData, targetAngle: this.activePresetData[4], ext: this.extents.rightUpperArm, name: "Right Upper Arm" },
                { limbData: this.rightLowerArmData, targetAngle: this.activePresetData[5], ext: this.extents.rightLowerArm, name: "Right Lower Arm" },
                { limbData: this.rightHandData,     targetAngle: this.activePresetData[6], ext: this.extents.rightHand, name: "Right Hand" }
            ];

            function adjustAngle(current, target, maxDelta) { // This helper can stay local or be moved if used elsewhere
                let currentNorm = normalizeAngle(current);
                let targetNorm = normalizeAngle(target);
                let delta = targetNorm - currentNorm;
                if (delta > 180) delta -= 360;
                if (delta < -180) delta += 360;
                if (Math.abs(delta) < 0.1) { return { angle: targetNorm, reached: true, actualChange: 0 }; }
                let actualChange; let newAngle;
                if (Math.abs(delta) < maxDelta) { actualChange = delta; newAngle = targetNorm;  }
                else { actualChange = Math.sign(delta) * maxDelta; newAngle = currentNorm + actualChange; }
                return { angle: normalizeAngle(newAngle), reached: false, actualChange: actualChange };
            }

            limbAdjustments.forEach(adj => {
                if (adj.limbData.attached && !presetMovementHaltedByConstraint) {
                    let adjustmentResult = adjustAngle(adj.limbData.angle, adj.targetAngle, speed);
                    let angleAfterAdjustment = adjustmentResult.angle;
                    let angleAfterConstraint = angleAfterAdjustment;
                    if (constraintsEnabled && adj.ext && adj.ext.limitA !== undefined && adj.ext.limitB !== undefined) {
                        let angleToClamp = normalizeAngle(angleAfterAdjustment);
                        const limitA_norm = normalizeAngle(adj.ext.limitA);
                        const limitB_norm = normalizeAngle(adj.ext.limitB);
                        let clampedValue = angleToClamp;
                        if (limitA_norm <= limitB_norm) {
                            if (angleToClamp < limitA_norm) clampedValue = limitA_norm;
                            else if (angleToClamp > limitB_norm) clampedValue = limitB_norm;
                        } else {
                            if (angleToClamp > limitB_norm && angleToClamp < limitA_norm) {
                                let distToLimitA = Math.abs(normalizeAngle(angleToClamp - limitA_norm));
                                let distToLimitB = Math.abs(normalizeAngle(angleToClamp - limitB_norm));
                                if (distToLimitA <= distToLimitB) { clampedValue = limitA_norm; }
                                else { clampedValue = limitB_norm; }
                            }
                        }
                        angleAfterConstraint = normalizeAngle(clampedValue);
                    }
                    if (constraintsEnabled && Math.abs(normalizeAngle(angleAfterConstraint - angleAfterAdjustment)) > 0.01) {
                        // console.error(`Player ${this.id}: Preset ${this.currentActivePresetNumberForLogging} for ${adj.name} HIT CONSTRAINT. Target: ${normalizeAngle(adj.targetAngle).toFixed(1)}, AdjustAngle Proposed: ${normalizeAngle(angleAfterAdjustment).toFixed(1)}, Clamped to: ${angleAfterConstraint.toFixed(1)}. Halting preset.`);
                        presetMovementHaltedByConstraint = true;
                    }
                    adj.limbData.angle = angleAfterConstraint;
                    if (!adjustmentResult.reached) { allLimbsReachedTargetForPreset = false; }
                    totalAngleChangeThisFrame += Math.abs(adjustmentResult.actualChange);
                }
            });

            if (presetMovementHaltedByConstraint) {
                this.activePresetData = null; this.currentActivePresetNumberForLogging = 0; this.framesWithNoSignificantPresetChange = 0;
            } else {
                if (totalAngleChangeThisFrame < 0.5) { this.framesWithNoSignificantPresetChange++; }
                else { this.framesWithNoSignificantPresetChange = 0; }
                if (allLimbsReachedTargetForPreset || this.framesWithNoSignificantPresetChange >= 10) {
                    if (!allLimbsReachedTargetForPreset && this.framesWithNoSignificantPresetChange >= 10) {
                        // console.log(`Player ${this.id}: Preset ${this.currentActivePresetNumberForLogging} movement stopped due to STAGNATION after ${this.framesWithNoSignificantPresetChange} frames. Total change: ${totalAngleChangeThisFrame.toFixed(2)}`);
                    }
                    this.activePresetData = null; this.currentActivePresetNumberForLogging = 0; this.framesWithNoSignificantPresetChange = 0;
                }
            }
        } else {
            let angleChangeSpeed = 5;
            if(this.rightUpperArmData.attached) this.rightUpperArmData.angle = normalizeAngle(this.rightUpperArmData.angle + angleChangeSpeed * inputButtons.rightUpperArm);
            if(this.rightLowerArmData.attached) this.rightLowerArmData.angle = normalizeAngle(this.rightLowerArmData.angle + angleChangeSpeed * inputButtons.rightLowerArm);
            if(this.rightHandData.attached) this.rightHandData.angle = normalizeAngle(this.rightHandData.angle + angleChangeSpeed * inputButtons.rightHand);
            if(this.leftUpperArmData.attached) this.leftUpperArmData.angle = normalizeAngle(this.leftUpperArmData.angle + angleChangeSpeed * inputButtons.leftUpperArm);
            if(this.leftLowerArmData.attached) this.leftLowerArmData.angle = normalizeAngle(this.leftLowerArmData.angle + angleChangeSpeed * inputButtons.leftLowerArm);
            if(this.leftHandData.attached) this.leftHandData.angle = normalizeAngle(this.leftHandData.angle + angleChangeSpeed * inputButtons.leftHand);
        }

        if (!this.activePresetData && constraintsEnabled) {
             const partsToConstrain = [
                { data: this.rightUpperArmData, ext: this.extents.rightUpperArm }, { data: this.rightLowerArmData, ext: this.extents.rightLowerArm }, { data: this.rightHandData, ext: this.extents.rightHand },
                { data: this.leftUpperArmData,  ext: this.extents.leftUpperArm },  { data: this.leftLowerArmData,  ext: this.extents.leftLowerArm },  { data: this.leftHandData, ext: this.extents.leftHand }
            ];
            partsToConstrain.forEach(item => {
                if (item.data.attached && item.ext && item.ext.limitA !== undefined && item.ext.limitB !== undefined) {
                    let angleToClamp = normalizeAngle(item.data.angle);
                    const limitA_norm = normalizeAngle(item.ext.limitA); const limitB_norm = normalizeAngle(item.ext.limitB);
                    let finalClampedAngle = angleToClamp;
                    if (limitA_norm <= limitB_norm) {
                        if (angleToClamp < limitA_norm) finalClampedAngle = limitA_norm;
                        else if (angleToClamp > limitB_norm) finalClampedAngle = limitB_norm;
                    } else {
                        if (angleToClamp > limitB_norm && angleToClamp < limitA_norm) {
                            if (Math.abs(normalizeAngle(angleToClamp - limitA_norm)) <= Math.abs(normalizeAngle(angleToClamp - limitB_norm))) { finalClampedAngle = limitA_norm; }
                            else { finalClampedAngle = limitB_norm; }
                        }
                    }
                    item.data.angle = normalizeAngle(finalClampedAngle);
                }
            });
        }

        this.bodyData.angle = normalizeAngle(this.bodyData.angle + 5 * inputButtons.body);
        let moved = false;
        if (inputButtons.move !== 0) {
            let dist = inputButtons.move * 10 * speedFactor;
            let moveRads = dtor(this.bodyData.angle); let dx = dist * Math.sin(moveRads); let dy = -dist * Math.cos(moveRads);
            let newx = this.bodyData.x + dx; let newy = this.bodyData.y + dy;
            let playerHalfWidth = this.extents.body.width / 2; let playerHalfHeight = this.extents.body.height / 2;
            if (gameState === "ESCAPE_PHASE" && exitDoor) {
                let canPassWallX = false; let canPassWallY = false;
                if (exitDoor.wall === 'top' && newy - playerHalfHeight < WORLD_MIN_Y && newx + playerHalfWidth > exitDoor.x && newx - playerHalfWidth < exitDoor.x + exitDoor.width) { canPassWallY = true; }
                if (exitDoor.wall === 'bottom' && newy + playerHalfHeight > WORLD_MAX_Y && newx + playerHalfWidth > exitDoor.x && newx - playerHalfWidth < exitDoor.x + exitDoor.width) { canPassWallY = true; }
                if (exitDoor.wall === 'left' && newx - playerHalfWidth < WORLD_MIN_X && newy + playerHalfHeight > exitDoor.y && newy - playerHalfHeight < exitDoor.y + exitDoor.height) { canPassWallX = true; }
                if (exitDoor.wall === 'right' && newx + playerHalfWidth > WORLD_MAX_X && newy + playerHalfHeight > exitDoor.y && newy - playerHalfHeight < exitDoor.y + exitDoor.height) { canPassWallX = true; }
                if (!canPassWallX) {
                    if (newx - playerHalfWidth < WORLD_MIN_X) newx = WORLD_MIN_X + playerHalfWidth;
                    else if (newx + playerHalfWidth > WORLD_MAX_X) newx = WORLD_MAX_X - playerHalfWidth;
                }
                if (!canPassWallY) {
                    if (newy - playerHalfHeight < WORLD_MIN_Y) newy = WORLD_MIN_Y + playerHalfHeight;
                    else if (newy + playerHalfHeight > WORLD_MAX_Y) newy = WORLD_MAX_Y - playerHalfHeight;
                }
            } else {
                if (newx - playerHalfWidth < WORLD_MIN_X) newx = WORLD_MIN_X + playerHalfWidth;
                else if (newx + playerHalfWidth > WORLD_MAX_X) newx = WORLD_MAX_X - playerHalfWidth;
                if (newy - playerHalfHeight < WORLD_MIN_Y) newy = WORLD_MIN_Y + playerHalfHeight;
                else if (newy + playerHalfHeight > WORLD_MAX_Y) newy = WORLD_MAX_Y - playerHalfHeight;
            }
            if (Math.abs(this.bodyData.x - newx) > 0.01) { this.bodyData.x = newx; moved = true; }
            if (Math.abs(this.bodyData.y - newy) > 0.01) { this.bodyData.y = newy; moved = true; }
        }

        if (moved) {
            this.walkFrame = (this.walkFrame + 1) % globalWalkAnimation.length; // globalWalkAnimation
            const currentHpPercent = this.getTotalHpPercent();
            if (this.isAlive && currentHpPercent < 75) {
                if (this.bloodTrailCooldown <= 0) {
                    let dropChance = 0.2 + (0.5 * ((75 - Math.max(currentHpPercent, 10)) / 65));
                    if (Math.random() < dropChance) {
                       addBloodPool(this.bodyData.x + (Math.random()-0.5)*10, this.bodyData.y + (Math.random()-0.5)*10, 2, false, false, true);
                    }
                    this.bloodTrailCooldown = Math.max(1, Math.floor(1 + (currentHpPercent / 35)));
                }
            }
        } else if (this.walkFrame !== 0 && this.walkFrame !== globalWalkAnimation.length / 2) {
             this.walkFrame = (this.walkFrame + 1) % globalWalkAnimation.length;
        }

        if (this.bloodTrailCooldown > 0) {
            this.bloodTrailCooldown--;
        }
         if (this.aiAvoidanceCooldown > 0) { 
            this.aiAvoidanceCooldown--;
        }

        if (this.headData.attached) { this.headData.angle += this.headData.direction; if (this.headData.angle < -45 || this.headData.angle > 45) this.headData.direction *= -1; this.headData.angle = normalizeAngle(this.headData.angle); }
        this.calculatePosition(); return moved;
    }

    draw(ctx, passedViewX_is_0, passedViewY_is_0, debugRects, animWalk, drawPartFunc, txtColor, txtFont) {
        // This function relies on global variables: BEAM_ANIMATION_DURATION, EFFECT_DURATION, gameScale,
        // and global functions: createBeamParticle, createParticleFlameEffect, createSmearFireParticle.
        // It also relies on `useRectanglesDebugging` being global.

        if (!this.isAlive && !this.isBeamingOut && !this.isBeamingIn) { return; } 

        const currentTime = performance.now();
        let playerOpacity = 1.0;

        if (this.isBeamingIn) {
            const beamElapsedTime = currentTime - this.beamInStartTime;
            playerOpacity = Math.min(1, beamElapsedTime / BEAM_ANIMATION_DURATION);
            if (Math.random() < 0.5) {
                createBeamParticle(this.body.x, this.body.y, 'in', gameScale);
            }
            if (beamElapsedTime >= BEAM_ANIMATION_DURATION) {
                this.isBeamingIn = false;
                playerOpacity = 1.0;
            }
        } else if (this.isBeamingOut) {
            const beamElapsedTime = currentTime - this.beamOutStartTime;
            playerOpacity = Math.max(0, 1 - (beamElapsedTime / BEAM_ANIMATION_DURATION));
             if (Math.random() < 0.7) {
                createBeamParticle(this.body.x, this.body.y, 'out', gameScale);
            }
            if (beamElapsedTime >= BEAM_ANIMATION_DURATION) {
                playerOpacity = 0.0;
            }
        }

        ctx.globalAlpha = playerOpacity;


        this.activeEffects = this.activeEffects.filter(effect => {
            return currentTime - effect.startTime < effect.duration; // EFFECT_DURATION
        });

        let hasBlur = this.activeEffects.some(e => e.type === 'blur');
        let hasNeonPulse = this.activeEffects.some(e => e.type === 'neon_pulse');
        let hasParticleFlame = this.activeEffects.some(e => e.type === 'particle_flame');
        let hasSmearFire = this.activeEffects.some(e => e.type === 'smear_fire');

        ctx.save(); 

        if (hasBlur) { ctx.filter = `blur(${2 + Math.sin(currentTime / 200) * 1}px)`; }
        if (hasNeonPulse) {
            const neonEffect = this.activeEffects.find(e => e.type === 'neon_pulse');
            if (neonEffect) {
                const elapsed = currentTime - neonEffect.startTime; const pulseCycle = Math.sin(elapsed / 250);
                const hue = (elapsed / 20) % 360;
                ctx.shadowColor = `hsl(${hue}, 100%, 60%)`; ctx.shadowBlur = 10 + pulseCycle * 6;
                ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
            }
        }

        if (playerOpacity > 0.01 || this.isBeamingIn) { 

            if (this.isAlive && this.bodyData.attached && !this.isBeamingIn && !this.isBeamingOut) {
                ctx.save();
                ctx.translate(this.body.x, this.body.y);
                ctx.rotate(this.body.rads);

                const barWidth = this.extents.body.width * 0.8; 
                const barHeight = 5; 
                const barYOffset = (this.extents.body.height / 2) + (this.extents.leg.height / 2) + barHeight + 2;


                const totalBarX = -barWidth / 2;

                ctx.fillStyle = 'rgba(80, 80, 80, 0.7)';
                ctx.fillRect(totalBarX, barYOffset, barWidth, barHeight);

                const healthPercent = this.getTotalHpPercent() / 100;
                const filledWidth = barWidth * healthPercent;
                const filledBarX = totalBarX + (barWidth - filledWidth) / 2;


                ctx.fillStyle = 'rgba(0, 220, 0, 0.8)';
                ctx.fillRect(filledBarX, barYOffset, filledWidth, barHeight);

                ctx.strokeStyle = 'rgba(220, 220, 220, 0.7)';
                ctx.lineWidth = 1 / gameScale;
                ctx.strokeRect(totalBarX, barYOffset, barWidth, barHeight);

                ctx.restore();
            }


            let legAnimData = animWalk[this.walkFrame];
            if (this.isAlive && this.bodyData.attached && !this.isBeamingOut) {
                ctx.save();
                ctx.translate(this.body.x, this.body.y);
                ctx.rotate(this.body.rads);
                const bodyScaledWidth = this.extents.body.width;

                const genericLegSprite = this.images['leg'];
                const leftFootSprite = this.images['leftFoot'];
                const rightFootSprite = this.images['rightFoot'];

                const legSpriteNatWidth = genericLegSprite ? genericLegSprite.naturalWidth : this.extents.leg.width;
                const leftFootSpriteNatWidth = leftFootSprite ? leftFootSprite.naturalWidth : this.extents.foot.width;
                const rightFootSpriteNatWidth = rightFootSprite ? rightFootSprite.naturalWidth : this.extents.foot.width;


                let leftAnchorX = -bodyScaledWidth * 0.25;
                let rightAnchorX = bodyScaledWidth * 0.25;

                let xLLegDraw = leftAnchorX - legSpriteNatWidth / 2;
                let xRLegDraw = rightAnchorX - legSpriteNatWidth / 2;
                let xLFootDraw = leftAnchorX - leftFootSpriteNatWidth / 2;
                let xRFootDraw = rightAnchorX - rightFootSpriteNatWidth / 2;

                const leftLegYOffset = legAnimData[0];
                const leftFootYOffset = legAnimData[1];
                if (useRectanglesDebugging) {
                    if (leftFootYOffset !== 0) {
                       drawPartFunc(ctx, 'leftFoot', {x: leftAnchorX, y: leftFootYOffset}, 0, 0,0, true, this.images, this.extents, this.partVisuals, txtColor, txtFont, false, 'leftFoot');
                    }
                    if (leftLegYOffset !== 0) {
                       drawPartFunc(ctx, 'leg', {x: leftAnchorX, y: leftLegYOffset}, 0, 0,0, true, this.images, this.extents, this.partVisuals, txtColor, txtFont, false, 'leg');
                    }
                } else {
                    if (leftFootYOffset !== 0 && leftFootSprite && leftFootSprite.complete && !leftFootSprite.failedToLoad) {
                        ctx.drawImage(leftFootSprite, xLFootDraw, leftFootYOffset);
                    }
                    if (leftLegYOffset !== 0 && genericLegSprite && genericLegSprite.complete && !genericLegSprite.failedToLoad) {
                        ctx.drawImage(genericLegSprite, xLLegDraw, leftLegYOffset);
                    }
                }

                const rightLegYOffset = legAnimData[2];
                const rightFootYOffset = legAnimData[3];
                 if (useRectanglesDebugging) {
                    if (rightFootYOffset !== 0) {
                        drawPartFunc(ctx, 'rightFoot', {x: rightAnchorX, y: rightFootYOffset}, 0, 0,0, true, this.images, this.extents, this.partVisuals, txtColor, txtFont, false, 'rightFoot');
                    }
                    if (rightLegYOffset !== 0) {
                        drawPartFunc(ctx, 'leg', {x: rightAnchorX, y: rightLegYOffset}, 0, 0,0, true, this.images, this.extents, this.partVisuals, txtColor, txtFont, false, 'leg');
                    }
                } else {
                    if (rightFootYOffset !== 0 && rightFootSprite && rightFootSprite.complete && !rightFootSprite.failedToLoad) {
                        ctx.drawImage(rightFootSprite, xRFootDraw, rightFootYOffset);
                    }
                    if (rightLegYOffset !== 0 && genericLegSprite && genericLegSprite.complete && !genericLegSprite.failedToLoad) {
                        ctx.drawImage(genericLegSprite, xRLegDraw, rightLegYOffset);
                    }
                }
                ctx.restore();
            }

            if (this.bodyData.attached && this.bodyData.hp > 0) { drawPartFunc(ctx, 'body', this.body, this.body.rads, 0, 0, debugRects, this.images, this.extents, this.partVisuals, txtColor, txtFont, true); }
            if(this.leftUpperArmData.attached) drawPartFunc(ctx, 'leftUpperArm', this.leftUpperArm, this.leftUpperArm.rads, 0, 0, debugRects, this.images, this.extents, this.partVisuals, txtColor, txtFont, true);
            if(this.leftLowerArmData.attached) drawPartFunc(ctx, 'leftLowerArm', this.leftLowerArm, this.leftLowerArm.rads, 0, 0, debugRects, this.images, this.extents, this.partVisuals, txtColor, txtFont, true);
            if(this.leftHandData.attached) { drawPartFunc(ctx, 'leftHand', this.leftHand, this.leftHand.rads, 0, 0, debugRects, this.images, this.extents, this.partVisuals, txtColor, txtFont, true); if (this.shieldData.hp > 0 && this.shield.bounds) { drawPartFunc(ctx, 'shield', this.shield, this.leftHand.rads, 0, 0, debugRects, this.images, this.extents, this.partVisuals, txtColor, txtFont, true); } }
            if(this.rightUpperArmData.attached) drawPartFunc(ctx, 'rightUpperArm', this.rightUpperArm, this.rightUpperArm.rads, 0, 0, debugRects, this.images, this.extents, this.partVisuals, txtColor, txtFont, true);
            if(this.rightLowerArmData.attached) drawPartFunc(ctx, 'rightLowerArm', this.rightLowerArm, this.rightLowerArm.rads, 0, 0, debugRects, this.images, this.extents, this.partVisuals, txtColor, txtFont, true);
            if(this.rightHandData.attached) { drawPartFunc(ctx, 'rightHand', this.rightHand, this.rightHand.rads, 0, 0, debugRects, this.images, this.extents, this.partVisuals, txtColor, txtFont, true); if (this.axeShaft.bounds) drawPartFunc(ctx, 'axeShaft', this.axeShaft, this.rightHand.rads, 0, 0, debugRects, this.images, this.extents, this.partVisuals, txtColor, txtFont, true); if (this.axeHead.bounds) drawPartFunc(ctx, 'axeHead', this.axeHead, this.rightHand.rads, 0, 0, debugRects, this.images, this.extents, this.partVisuals, txtColor, txtFont, true); }
            if (this.headData.attached && this.headData.hp > 0) { let totalHeadRads = dtor(this.body.angle + this.headData.angle); let headDrawData = this.head.bounds ? this.head : { x: this.body.x, y: this.body.y, rads: totalHeadRads }; drawPartFunc(ctx, 'head', headDrawData, totalHeadRads, 0, 0, debugRects, this.images, this.extents, this.partVisuals, txtColor, txtFont, true); }
        }

        if (showProjectionLineFor && players[showProjectionLineFor.playerIndex] === this) { 
            const partName = showProjectionLineFor.partName; 
            let partToProject = null; 
            let jointPos = null; 
            switch(partName) { 
                case 'leftUpperArm': partToProject = this.leftUpperArm; jointPos = this.body; break; 
                case 'leftLowerArm': partToProject = this.leftLowerArm; jointPos = this.leftUpperArm; break; 
                case 'leftHand': partToProject = this.leftHand; jointPos = this.leftLowerArm; break; 
                case 'rightUpperArm': partToProject = this.rightUpperArm; jointPos = this.body; break; 
                case 'rightLowerArm': partToProject = this.rightLowerArm; jointPos = this.rightUpperArm; break; 
                case 'rightHand': partToProject = this.rightHand; jointPos = this.rightLowerArm; break; 
            } 
            if (partToProject && partToProject.rads !== undefined && jointPos ) { 
                ctx.save(); 
                ctx.strokeStyle = 'lime'; 
                ctx.lineWidth = 2 / gameScale; 
                ctx.beginPath(); 
                let startX, startY; 
                if (partName === 'leftUpperArm') { startX = this.body.x1; startY = this.body.y1; } 
                else if (partName === 'rightUpperArm') { startX = this.body.x2; startY = this.body.y2; } 
                else if (jointPos.x2 !== undefined && jointPos.y2 !== undefined) { startX = jointPos.x2; startY = jointPos.y2; } 
                else { startX = jointPos.x; startY = jointPos.y; } 
                ctx.moveTo(startX, startY); 
                const endX = startX + PROJECTION_LINE_LENGTH * Math.cos(partToProject.rads); 
                const endY = startY + PROJECTION_LINE_LENGTH * Math.sin(partToProject.rads); 
                ctx.lineTo(endX, endY); 
                ctx.stroke(); 
                ctx.restore(); 
            } 
        }

        if (hasParticleFlame) { this.particleFlameCooldown--; if (this.particleFlameCooldown <= 0) { const mainEmissionPoint = this.body; if (mainEmissionPoint && mainEmissionPoint.x !== undefined) { createParticleFlameEffect(mainEmissionPoint.x, mainEmissionPoint.y, 3, gameScale); } if (Math.random() < 0.5) { const burnableParts = [this.leftUpperArm, this.leftLowerArm, this.rightUpperArm, this.rightLowerArm, this.head]; const randomPart = burnableParts[Math.floor(Math.random() * burnableParts.length)]; if (randomPart && randomPart.x !== undefined && randomPart.bounds) { createParticleFlameEffect(randomPart.x + (Math.random()-0.5)*randomPart.bounds[2].x*0.3, randomPart.y + (Math.random()-0.5)*randomPart.bounds[2].y*0.3, 2, gameScale); } } this.particleFlameCooldown = 2 + Math.floor(Math.random() * 3); } }
        if (hasSmearFire) { this.smearFireCooldown--; if (this.smearFireCooldown <= 0) { const bodyCenter = this.body; if (bodyCenter && bodyCenter.x !== undefined) { createSmearFireParticle(bodyCenter.x + (Math.random() - 0.5) * this.extents.body.width * 0.3, bodyCenter.y + (Math.random() - 0.5) * this.extents.body.height * 0.3, 2, gameScale); if(Math.random() < 0.6) createSmearFireParticle(bodyCenter.x + (Math.random() - 0.5) * this.extents.body.width * 0.4, bodyCenter.y + (Math.random() - 0.5) * this.extents.body.height * 0.4, 1, gameScale); } if (Math.random() < 0.7) { const fireParts = [this.leftUpperArm, this.rightUpperArm, this.leftLowerArm, this.rightLowerArm, this.head]; const randomPart = fireParts[Math.floor(Math.random() * fireParts.length)]; if (randomPart && randomPart.x !== undefined && randomPart.bounds) { createSmearFireParticle(randomPart.x, randomPart.y, 1, gameScale); } } this.smearFireCooldown = 0 + Math.floor(Math.random() * 2); } }
        ctx.restore(); 
        ctx.globalAlpha = 1.0;
    }
}

// --- Particle Effects Functions ---
// These functions currently use global arrays (particles, bloodPools, etc.)
// For better encapsulation, these could be part of an "EffectsManager" class or similar.

function createBloodSplatter(x, y) { for (let i = 0; i < 10; i++) { particles.push({ x: x, y: y, vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.5) * 4, radius: Math.random() * 3 + 1, color: `rgba(200, 0, 0, ${Math.random() * 0.5 + 0.5})`, life: 20 + Math.random() * 20 }); } }
function updateAndDrawParticles(ctx) { for (let i = particles.length - 1; i >= 0; i--) { const p = particles[i]; p.x += p.vx; p.y += p.vy; p.life--; if (p.life <= 0) { particles.splice(i, 1); } else { ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * (p.life / 30), 0, Math.PI * 2); ctx.fillStyle = p.color.replace(/,\s*\d?\.?\d*\)$/, `, ${p.life / 40})`); ctx.fill(); } } }

function addBloodPool(x, y, radius = 5, isLimbLoss = false, isDeathExplosion = false, isTrail = false) {
    const numPools = isTrail ? 1 : (isDeathExplosion ? (Math.floor(Math.random() * 5) + 8) : (isLimbLoss ? (Math.floor(Math.random() * 3) + 3) : (Math.floor(Math.random() * 2) + 1)));
    for (let i = 0; i < numPools; i++) {
        let poolX = x + (Math.random() - 0.5) * (isTrail ? 5 : (isDeathExplosion ? 40 : (isLimbLoss ? 20 : 10)));
        let poolY = y + (Math.random() - 0.5) * (isTrail ? 5 : (isDeathExplosion ? 40 : (isLimbLoss ? 20 : 10)));
        bloodPools.push({
            x: poolX, y: poolY,
            radius: isTrail ? 3 + Math.random() * 2.5 : (isDeathExplosion ? radius * (Math.random() * 0.5 + 0.5) : (isLimbLoss ? radius * (Math.random() * 0.4 + 0.3) : radius + Math.random() * 2)),
            maxRadius: isTrail ? 4.5 + Math.random() * 1.5 : (isDeathExplosion ? radius + Math.random() * 25 : (isLimbLoss ? radius + Math.random() * 8 : radius + Math.random() * 15)) ,
            growth: isTrail ? 0 : (0.03 + Math.random() * (isDeathExplosion ? 0.1 : 0.07)),
            opacity: isTrail ? 0.35 + Math.random() * 0.2 : (isDeathExplosion ? 0.5 + Math.random() * 0.3 : (isLimbLoss ? 0.25 + Math.random() * 0.25 : 0.4 + Math.random() * 0.2))
        });
    }
}
function updateAndDrawBloodPools(ctx) { bloodPools.forEach(pool => { if (pool.radius < pool.maxRadius) { pool.radius += pool.growth; } ctx.beginPath(); ctx.arc(pool.x, pool.y, pool.radius, 0, Math.PI * 2); ctx.fillStyle = `rgba(139, 0, 0, ${pool.opacity})`; ctx.fill(); }); }

function createSparkleEffect(x, y) { for (let i = 0; i < 15; i++) { sparkleParticles.push({ x: x, y: y, vx: (Math.random() - 0.5) * 5, vy: (Math.random() - 0.5) * 5, radius: Math.random() * 2 + 1, color: Math.random() > 0.5 ? 'rgba(255, 255, 100, 0.9)' : 'rgba(173, 216, 230, 0.9)', life: 10 + Math.random() * 10, type: 'sparkle' }); } }
function updateAndDrawSparkleParticles(ctx) { for (let i = sparkleParticles.length - 1; i >= 0; i--) { const p = sparkleParticles[i]; p.x += p.vx; p.y += p.vy; p.life--; p.vx *= 0.95; p.vy *= 0.95; if (p.life <= 0) { sparkleParticles.splice(i, 1); } else { ctx.beginPath(); const length = p.radius * (p.life / 15); ctx.moveTo(p.x - length, p.y); ctx.lineTo(p.x + length, p.y); ctx.moveTo(p.x, p.y - length); ctx.lineTo(p.x, p.y + length); ctx.strokeStyle = p.color.replace(/,\s*\d?\.?\d*\)$/, `, ${p.life / 15})`); ctx.lineWidth = p.radius * 0.5; ctx.stroke(); } } }

function createParticleFlameEffect(x, y, count = 3, playerScale = 1) {
    for (let i = 0; i < count; i++) {
        const p = {
            x: x + (Math.random() - 0.5) * 15 * playerScale,
            y: y + (Math.random() - 0.5) * 10 * playerScale,
            vx: (Math.random() - 0.5) * 0.8,
            vy: -Math.random() * 1.2 - 0.9,
            radius: (Math.random() * 3 + 2) * playerScale,
            colorStops: [
                { t: 0, r: 255, g: 50, b: 0 },
                { t: 0.6, r: 255, g: 150, b: 0 },
                { t: 1, r: 255, g: 255, b: 50 }
            ],
            life: 30 + Math.random() * 20,
            initialLife: 0
        };
        p.initialLife = p.life;
        particleFlameParticles.push(p);
    }
}
function updateAndDrawParticleFlameEffect(ctx) {
    for (let i = particleFlameParticles.length - 1; i >= 0; i--) {
        const p = particleFlameParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy *= 0.96;
        p.vx *= 0.98;
        p.life--;
        p.radius *= 0.97;

        if (p.life <= 0 || p.radius < 0.2) {
            particleFlameParticles.splice(i, 1);
        } else {
            const lifeRatio = p.life / p.initialLife;
            let r, g, b;
            if (lifeRatio > 0.6) {
                const t = (lifeRatio - 0.6) / 0.4;
                r = p.colorStops[1].r * (1-t) + p.colorStops[2].r * t;
                g = p.colorStops[1].g * (1-t) + p.colorStops[2].g * t;
                b = p.colorStops[1].b * (1-t) + p.colorStops[2].b * t;
            } else {
                const t = lifeRatio / 0.6;
                r = p.colorStops[0].r * (1-t) + p.colorStops[1].r * t;
                g = p.colorStops[0].g * (1-t) + p.colorStops[1].g * t;
                b = p.colorStops[0].b * (1-t) + p.colorStops[1].b * t;
            }
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${Math.floor(r)}, ${Math.floor(g)}, ${Math.floor(b)}, ${Math.max(0, lifeRatio - 0.1) * 0.9})`;
            ctx.fill();
        }
    }
}

function createSmearFireParticle(x, y, playerScale = 1) {
    const p = {
        x: x + (Math.random() - 0.5) * 10 * playerScale,
        y: y + (Math.random() - 0.5) * 5 * playerScale,
        vx: (Math.random() - 0.5) * 0.4,
        vy: -Math.random() * 0.9 - 0.6,
        width: (Math.random() * 5 + 3) * playerScale,
        height: (Math.random() * 5 + 3.5) * playerScale,
        colorHue: Math.random() * 40 + 0,
        saturation: 100,
        lightness: 50 + Math.random() * 15,
        opacity: 0.6 + Math.random() * 0.3,
        life: 35 + Math.random() * 25,
        initialLife: 0,
        smearFactor: 1.0 + Math.random() * 0.6,
        smearDecay: 0.975
    };
    p.initialLife = p.life;
    smearFireParticles.push(p);
}
function updateAndDrawSmearFireEffect(ctx) {
    for (let i = smearFireParticles.length - 1; i >= 0; i--) {
        const p = smearFireParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy *= 0.92;
        p.life--;
        p.opacity -= (1 / p.initialLife) * 0.7;
        p.height *= p.smearFactor;
        p.smearFactor *= p.smearDecay;
        if (p.smearFactor < 1) p.smearFactor = 1;

        if (p.life <= 0 || p.opacity <= 0 || p.height < 1) {
            smearFireParticles.splice(i, 1);
        } else {
            ctx.fillStyle = `hsla(${p.colorHue}, ${p.saturation}%, ${p.lightness}%, ${p.opacity})`;
            ctx.beginPath();
            ctx.moveTo(p.x - p.width / 2, p.y);
            ctx.lineTo(p.x + p.width / 2, p.y);
            ctx.lineTo(p.x, p.y - p.height);
            ctx.closePath();
            ctx.fill();
        }
    }
}

function createBeamParticle(x, y, type = 'in', playerScale = 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = type === 'in' ? 2 + Math.random() * 2 : 3 + Math.random() * 3;
    const dist = type === 'in' ? 40 + Math.random() * 20 : 0;

    beamParticles.push({
        x: x + Math.cos(angle) * dist * playerScale,
        y: y + Math.sin(angle) * dist * playerScale,
        vx: type === 'in' ? -Math.cos(angle) * speed : Math.cos(angle) * speed * (Math.random() * 0.5 + 0.5),
        vy: type === 'in' ? -Math.sin(angle) * speed : Math.sin(angle) * speed * (Math.random() * 0.5 + 0.5) + (type === 'out' ? -1 : 0),
        radius: (Math.random() * 1.5 + 1) * playerScale,
        color: `rgba(100, 200, 255, ${0.5 + Math.random() * 0.4})`,
        life: 15 + Math.random() * 15,
        type: type
    });
}
function updateAndDrawBeamParticles(ctx) {
    for (let i = beamParticles.length - 1; i >= 0; i--) {
        const p = beamParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        if (p.type === 'in') {
            p.vx *= 0.9;
            p.vy *= 0.9;
        } else {
            p.vy += 0.05;
        }

        if (p.life <= 0) {
            beamParticles.splice(i, 1);
        } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius * (p.life / 20), 0, Math.PI * 2);
            ctx.fillStyle = p.color.replace(/,\s*\d?\.?\d*\)$/, `, ${Math.max(0, (p.life / 20) * 0.8 )})`);
            ctx.fill();
        }
    }
}

// --- Drawing Functions ---
function drawPart(context, partNameKey, partData, rotationRads, viewX_is_now_0, viewY_is_now_0, useRects, currentImages, currentExtents, currentPartVisuals, textColor, textFont, isWorldSpace = true, imageKeyOverride = null) {
    // This function relies on global variables: defaultTextColor, defaultTextFont if not provided.
    if (!partData || Object.keys(partData).length === 0 || partData.x === undefined) return;
    const actualImageKey = imageKeyOverride || partNameKey;
    let actualMetaKey = partNameKey;
    if (partNameKey === 'leftFoot' || partNameKey === 'rightFoot') actualMetaKey = 'foot';
    else if (partNameKey === 'leftLeg' || partNameKey === 'rightLeg') actualMetaKey = 'leg';


    const visual = currentPartVisuals[actualImageKey] || currentPartVisuals[actualMetaKey];
    const extent = currentExtents[actualMetaKey] || currentExtents[partNameKey]; 
    const image = currentImages[actualImageKey];

    if (!extent) { console.warn(`Extent undefined for ${partNameKey} (tried ${actualMetaKey})`); return; }
    context.save();
    if (isWorldSpace) { context.translate(partData.x, partData.y);  }
    else { context.translate(partData.x, partData.y); } // This else branch seems redundant, x/y are always world for parts
    context.rotate(rotationRads);

    if (!useRects && (partNameKey === 'leg' || partNameKey === 'leftFoot' || partNameKey === 'rightFoot') && image && image.complete && !image.failedToLoad && image.naturalWidth > 0) {
        context.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2); 
    } else if (!useRects && image && image.complete && !image.failedToLoad && image.naturalWidth > 0) {
        context.drawImage(image, -extent.width / 2, -extent.height / 2, extent.width, extent.height); 
    } else { 
        if (!visual) {
            context.fillStyle = 'magenta'; context.fillRect(-extent.width / 2, -extent.height / 2, extent.width, extent.height);
            context.fillStyle = 'white'; context.font = 'bold 8px Arial'; context.textAlign = 'center'; context.textBaseline = 'middle';
            context.fillText(partNameKey.substring(0,4) + '!', 0, 0);
        } else {
            context.fillStyle = visual.color; context.fillRect(-extent.width / 2, -extent.height / 2, extent.width, extent.height);
            context.fillStyle = textColor || defaultTextColor; // Use provided or default
            context.font = textFont || defaultTextFont;     // Use provided or default
            context.textAlign = 'center'; context.textBaseline = 'middle';
            context.fillText(visual.label, 0, 0);
        }
    }
    context.restore();
}

function drawDetachedLimbs(ctx) {
    // Relies on global `players` array for images/extents and `useRectanglesDebugging`, `defaultTextColor`, `defaultTextFont`
    detachedLimbs.forEach(limb => {
        ctx.save();
        ctx.translate(limb.x, limb.y);
        ctx.rotate(limb.rads);
        // Ensure playerIndex is valid and player exists
        if (players[limb.playerIndex] && players[limb.playerIndex].images && players[limb.playerIndex].extents) {
            const extentKeyToUse = limb.imageKey.includes('Foot') ? 'foot' : limb.imageKey;
            const image = players[limb.playerIndex].images[limb.imageKey]; 
            const extent = players[limb.playerIndex].extents[extentKeyToUse];
            const visual = globalPartVisuals[limb.imageKey]; // globalPartVisuals

            if (!extent) { console.warn("Detached limb missing extent:", limb.imageKey, "Tried extentKey:", extentKeyToUse); ctx.restore(); return; }

            if (!useRectanglesDebugging && image && image.complete && !image.failedToLoad) {
                ctx.drawImage(image, -extent.width / 2, -extent.height / 2, extent.width, extent.height);
            } else if (useRectanglesDebugging && visual) {
                ctx.fillStyle = visual.color;
                ctx.fillRect(-extent.width / 2, -extent.height / 2, extent.width, extent.height);
                ctx.fillStyle = defaultTextColor;
                ctx.font = defaultTextFont;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(visual.label, 0, 0);
            }
        } else {
            console.warn("Detached limb references invalid playerIndex or player data:", limb.playerIndex);
        }
        ctx.restore();
    });
}
