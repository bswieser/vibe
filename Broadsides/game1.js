const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const gameOverMessageDiv = document.getElementById('gameOverMessage');

// --- Game Variables ---
let playerShip;
let aiShip;
let projectiles = [];
let wind = { direction: Math.random() * 2 * Math.PI, speed: 5 }; // Wind direction in radians, speed arbitrary unit
let keysPressed = {};
let gameOver = false;
let gameWinner = null; // 'player' or 'ai'
let rammingCooldown = 0; // To prevent constant damage sound/log spam if ships are stuck

const RAMMING_DAMAGE_AMOUNT = 0.2;
const RAMMING_COOLDOWN_FRAMES = 10; // Apply ramming damage every X frames if still in contact

// --- Ship Class ---
class Ship {
    constructor(x, y, angle, color, isPlayer = false) {
        this.x = x;
        this.y = y;
        this.angle = angle; // Radians (0 is North/Up)
        this.speed = 0;
        this.baseMaxSpeed = 2.5; // Max speed with full sails and optimal wind
        this.sailHealth = 100;
        this.hullHealth = 100;
        this.color = color;
        this.width = 22; // Main hull width
        this.height = 50; // Main hull length
        this.mastHeight = this.height * 0.9;
        this.maxSailHeight = this.mastHeight * 0.8;

        this.cannons = {
            reloadTime: 3000, // milliseconds
            lastFired: 0,
            numCannonsPerSide: 3, // Visual, not impacting fire rate here
            cannonLength: 8,
            cannonWidth: 4
        };
        this.isPlayer = isPlayer;
        this.currentSailSetting = 0; // 0 (furled) to 5 (full sail)
        this.rudder = 0; // -1 (left), 0 (straight), 1 (right)
    }

    calculateEffectiveMaxSpeed() {
        let sailFactor = this.sailHealth / 100;
        let angleToWind = (this.angle - wind.direction + 2 * Math.PI) % (2 * Math.PI); // Angle of ship relative to wind direction

        let windEffectiveness;
        // Sailing directly into wind (e.g., within +/- 45 degrees, so PI/4)
        if (angleToWind > Math.PI - Math.PI/4 && angleToWind < Math.PI + Math.PI/4) { // Ship pointing into wind
            windEffectiveness = 0.05; // In irons or very slow
        }
        // Sailing with the wind (e.g., within +/- 60 degrees of wind direction, so PI/3)
        else if (angleToWind < Math.PI / 3 || angleToWind > 2 * Math.PI - Math.PI / 3) {
            windEffectiveness = 1.0; // Full effect
        }
        // Reaching (across the wind)
        else {
            windEffectiveness = 0.7;
        }

        let desiredSpeedFraction = this.currentSailSetting / 5;
        return this.baseMaxSpeed * sailFactor * windEffectiveness * (wind.speed / 5) * desiredSpeedFraction; // Normalize wind speed effect
    }

    update() {
        if (gameOver) return;

        const turnRateBase = 0.035;
        const speedFactorForTurn = Math.max(0.2, this.speed / (this.baseMaxSpeed * (this.sailHealth / 100))); // More maneuverable at some speed, less if too slow/damaged
        const turnRate = turnRateBase * speedFactorForTurn;

        if (this.rudder === -1) this.angle -= turnRate;
        if (this.rudder === 1) this.angle += turnRate;
        this.angle = (this.angle + 2 * Math.PI) % (2 * Math.PI); // Normalize angle

        let effectiveMaxSpeedForSetting = this.calculateEffectiveMaxSpeed();

        // Acceleration/Deceleration towards target speed for current sail setting
        const acceleration = 0.015;
        if (this.speed < effectiveMaxSpeedForSetting) {
            this.speed += acceleration;
            if (this.speed > effectiveMaxSpeedForSetting) this.speed = effectiveMaxSpeedForSetting;
        } else if (this.speed > effectiveMaxSpeedForSetting) {
            this.speed -= acceleration;
            if (this.speed < effectiveMaxSpeedForSetting) this.speed = effectiveMaxSpeedForSetting;
        }
        if (this.speed < 0) this.speed = 0;

        this.x += this.speed * Math.sin(this.angle);
        this.y -= this.speed * Math.cos(this.angle);

        // Keep ship on screen (simple wrap)
        if (this.x > canvas.width + this.width) this.x = -this.width;
        if (this.x < -this.width) this.x = canvas.width + this.width;
        if (this.y > canvas.height + this.height) this.y = -this.height;
        if (this.y < -this.height) this.y = canvas.height + this.height;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);

        // Hull
        ctx.fillStyle = this.color;
        ctx.fillRect(-this.width / 2, -this.height / 2, this.width, this.height);

        // Bow (Triangle)
        ctx.beginPath();
        ctx.moveTo(0, -this.height / 2 - this.width / 1.5); // Point of the bow, further out
        ctx.lineTo(this.width / 2, -this.height / 2);
        ctx.lineTo(-this.width / 2, -this.height / 2);
        ctx.closePath();
        ctx.fill();

        // Stern (optional simple stern)
        ctx.fillStyle = this.color; // darken(this.color, -20); // Slightly darker
        ctx.fillRect(-this.width/2, this.height/2, this.width, this.height * 0.1);


        // Mast
        const mastX = 0;
        const mastYOffset = -this.height * 0.1; // Mast slightly towards the front from center
        ctx.fillStyle = 'saddlebrown';
        ctx.fillRect(mastX - 2, mastYOffset - this.mastHeight / 2, 4, this.mastHeight);

        // Sails
        if (this.sailHealth > 0 && this.currentSailSetting > 0) {
            const sailColorBase = this.isPlayer ? 'lightgray' : 'ivory';
            // Apply damage effect to sail color (e.g., make it dirtier/darker)
            const healthPercent = this.sailHealth / 100;
            const grayness = Math.floor((1 - healthPercent) * 100); // More damage = more gray
            const damagedSailColor = `rgb(${240-grayness}, ${240-grayness}, ${230-grayness})`;
            ctx.fillStyle = damagedSailColor;


            let currentSailVisualHeight = this.maxSailHeight * (this.currentSailSetting / 5) * (this.sailHealth / 100);
            let sailWidth = this.width * 2.5 * (this.sailHealth / 100); // Sails are wider than hull
            sailWidth = Math.max(this.width*0.5, sailWidth); // Ensure minimum sail width if heavily damaged

            // Main sail, positioned on the mast
            ctx.fillRect(mastX - sailWidth / 2, mastYOffset - currentSailVisualHeight / 2, sailWidth, currentSailVisualHeight);

            // Add tatter effect (simple example)
            if (this.sailHealth < 70) {
                ctx.fillStyle = 'rgba(0,0,0,0.2)'; // Tears
                for (let i = 0; i < 3; i++) {
                    if (currentSailVisualHeight > 10 && sailWidth > 5) { // only if sail is somewhat visible
                        ctx.beginPath();
                        ctx.arc(
                            mastX - sailWidth / 2 + Math.random() * sailWidth,
                            mastYOffset - currentSailVisualHeight / 2 + Math.random() * currentSailVisualHeight,
                            Math.random() * 5 + 2, 0, Math.PI *2
                        );
                        ctx.fill();
                    }
                }
            }
        } else if (this.sailHealth > 0) { // Sails furled
            ctx.fillStyle = 'rgb(200,200,190)';
            ctx.fillRect(mastX - this.width*0.8, mastYOffset - 3, this.width*1.6, 6); // Furled sail on yardarm
        }


        // Cannons (visual only for now)
        ctx.fillStyle = 'dimgray';
        const cannonOffsetY = -this.height * 0.1; // Position cannons along mid-section
        for (let i = 0; i < this.cannons.numCannonsPerSide; i++) {
            const yPos = cannonOffsetY + (i - (this.cannons.numCannonsPerSide -1)/2) * (this.height * 0.6 / this.cannons.numCannonsPerSide);
            ctx.fillRect(-this.width / 2 - this.cannons.cannonLength, yPos - this.cannons.cannonWidth / 2, this.cannons.cannonLength, this.cannons.cannonWidth); // Left
            ctx.fillRect(this.width / 2, yPos - this.cannons.cannonWidth / 2, this.cannons.cannonLength, this.cannons.cannonWidth);    // Right
        }


        // Hull damage visual (simple cracks)
        if (this.hullHealth < 80) {
            ctx.strokeStyle = 'rgba(0,0,0,0.5)';
            ctx.lineWidth = 1;
            const numCracks = Math.floor((100 - this.hullHealth) / 20);
            for(let i=0; i < numCracks; i++) {
                ctx.beginPath();
                ctx.moveTo( (Math.random()-0.5) * this.width, (Math.random()-0.5) * this.height);
                ctx.lineTo( (Math.random()-0.5) * this.width, (Math.random()-0.5) * this.height);
                ctx.stroke();
            }
        }


        ctx.restore();
    }

    fire() {
        if (gameOver) return;
        const now = Date.now();
        if (now - this.cannons.lastFired > this.cannons.reloadTime && this.hullHealth > 0) {
            this.cannons.lastFired = now;
            const cannonballSpeed = 6;
            const cannonballDamage = 10; // Base damage
            const cannonballSailDamage = 15;

            // Fire from both sides
            for (let side = -1; side <= 1; side += 2) { // -1 for left, 1 for right
                for (let i = 0; i < this.cannons.numCannonsPerSide; i++) {
                    // Stagger shots slightly for visual effect rather than one blob
                    // Origin point of cannonballs from the side of the ship
                    // Angle perpendicular to ship's current angle
                    const fireAngle = this.angle + (Math.PI / 2 * side);
                    const spread = (Math.random() - 0.5) * 0.1; // Small random spread for cannonballs

                    // Position cannonballs along the side of the ship
                    const yOffsetInShipCoords = (-this.height/2 + this.height*0.25) + i * (this.height * 0.5 / this.cannons.numCannonsPerSide);

                    const muzzleGlobalPos = {
                        x: this.x + (this.width / 2 * side) * Math.cos(this.angle) - yOffsetInShipCoords * Math.sin(this.angle),
                        y: this.y + (this.width / 2 * side) * Math.sin(this.angle) + yOffsetInShipCoords * Math.cos(this.angle)
                    };

                    projectiles.push(new Projectile(
                        muzzleGlobalPos.x,
                        muzzleGlobalPos.y,
                        fireAngle + spread,
                        cannonballSpeed + (Math.random()-0.5),
                        this.isPlayer ? 'player' : 'ai',
                        cannonballDamage,
                        cannonballSailDamage
                    ));
                }
            }
            // console.log((this.isPlayer ? "Player" : "AI") + " fires broadside!");
        }
    }

    takeDamage(amount, type = 'hull') {
        if (this.hullHealth <= 0) return; // Already sunk

        if (type === 'hull') {
            this.hullHealth -= amount;
            if (this.hullHealth < 0) this.hullHealth = 0;
            // console.log((this.isPlayer ? "Player" : "AI") + " hull: " + this.hullHealth);
            if (this.hullHealth === 0) {
                console.log((this.isPlayer ? "Player" : "AI") + " Ship Sunk!");
                gameOver = true;
                gameWinner = this.isPlayer ? 'ai' : 'player'; // If this ship sunk, the other one is the winner
                displayGameOverMessage();
            }
        } else if (type === 'sails') {
            this.sailHealth -= amount;
            if (this.sailHealth < 0) this.sailHealth = 0;
            // console.log((this.isPlayer ? "Player" : "AI") + " sails: " + this.sailHealth);
        }
    }
}

// --- Projectile Class ---
class Projectile {
    constructor(x, y, angle, speed, owner, damage, sailDamage) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.speed = speed;
        this.radius = 3;
        this.owner = owner; // 'player' or 'ai'
        this.lifeSpan = 120; // Frames, e.g. 2 seconds at 60fps
        this.damage = damage;
        this.sailDamage = sailDamage;
    }

    update() {
        this.x += this.speed * Math.sin(this.angle);
        this.y -= this.speed * Math.cos(this.angle);
        this.lifeSpan--;
    }

    draw() {
        ctx.fillStyle = 'black';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
    }
}


// --- AI Logic ---
function updateAI(ai, player) {
    if (gameOver || ai.hullHealth <= 0) return;

    const dx = player.x - ai.x;
    const dy = player.y - ai.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    let angleToPlayer = Math.atan2(dx, -dy); // atan2(dx, -dy) for 0 rad = North
    angleToPlayer = (angleToPlayer + 2 * Math.PI) % (2 * Math.PI);


    ai.rudder = 0;

    // Determine if player is in AI's broadside arc
    const broadsideAngleError = Math.PI / 6; // e.g., 30 degree tolerance for broadside
    const angleDiffToPlayerLeft = Math.abs(normalizeAngle(ai.angle + Math.PI / 2) - angleToPlayer);
    const angleDiffToPlayerRight = Math.abs(normalizeAngle(ai.angle - Math.PI / 2) - angleToPlayer);


    if (ai.hullHealth < 35 && distance < 400) { // Flee state
        let fleeAngle = angleToPlayer + Math.PI; // Turn directly away
        fleeAngle = normalizeAngle(fleeAngle);
        ai.rudder = determineTurnDirection(ai.angle, fleeAngle);
        ai.currentSailSetting = 5;
    } else { // Fight state
        // Try to get broadside to player
        // Ideal orientation: AI's side faces player
        const idealAngleLeftBroadside = normalizeAngle(angleToPlayer - Math.PI / 2);
        const idealAngleRightBroadside = normalizeAngle(angleToPlayer + Math.PI / 2);

        // Which ideal angle is closer to current AI angle?
        const diffLeft = Math.abs(normalizeAngle(ai.angle - idealAngleLeftBroadside));
        const diffRight = Math.abs(normalizeAngle(ai.angle - idealAngleRightBroadside));

        if (diffLeft < diffRight) {
            ai.rudder = determineTurnDirection(ai.angle, idealAngleLeftBroadside);
        } else {
            ai.rudder = determineTurnDirection(ai.angle, idealAngleRightBroadside);
        }

        if (distance > 250) {
            ai.currentSailSetting = 4; // Close distance
        } else if (distance < 150) {
            ai.currentSailSetting = 2; // Maintain or slightly increase distance
        } else {
            ai.currentSailSetting = 3; // Optimal combat speed
        }

        // Firing logic
        if (distance < 350 && (angleDiffToPlayerLeft < broadsideAngleError || angleDiffToPlayerRight < broadsideAngleError)) {
            ai.fire();
        }
    }
    ai.update();
}

function normalizeAngle(angle) {
    let a = angle % (2 * Math.PI);
    return a < 0 ? a + 2 * Math.PI : a;
}

function determineTurnDirection(currentAngle, targetAngle) {
    let diff = targetAngle - currentAngle;
    diff = normalizeAngle(diff); // Normalize to 0 - 2PI range

    if (Math.abs(diff) < 0.05) return 0; // Almost there

    if (diff > Math.PI) { // Should turn left (negative rudder)
        return -1;
    } else if (diff > 0) { // Should turn right (positive rudder)
        return 1;
    } else { // Should turn left (negative rudder)
        return -1;
    }
}


// --- Input Handling ---
window.addEventListener('keydown', (e) => { keysPressed[e.key.toLowerCase()] = true; });
window.addEventListener('keyup', (e) => {
    keysPressed[e.key.toLowerCase()] = false;
if (e.key.toLowerCase() === 'w' || e.key.toLowerCase() === 'arrowup') keysPressed.processedW = false;
if (e.key.toLowerCase() === 's' || e.key.toLowerCase() === 'arrowdown') keysPressed.processedS = false;
});

function handleInput() {
    if (gameOver || playerShip.hullHealth <= 0) return;

    playerShip.rudder = 0;
    if (keysPressed['a'] || keysPressed['arrowleft']) playerShip.rudder = -1;
    if (keysPressed['d'] || keysPressed['arrowright']) playerShip.rudder = 1;

    if (keysPressed['w'] || keysPressed['arrowup']) {
        if (!keysPressed.processedW) {
            playerShip.currentSailSetting = Math.min(5, playerShip.currentSailSetting + 1);
            keysPressed.processedW = true;
        }
    }
    if (keysPressed['s'] || keysPressed['arrowdown']) {
        if (!keysPressed.processedS) {
            playerShip.currentSailSetting = Math.max(0, playerShip.currentSailSetting - 1);
            keysPressed.processedS = true;
        }
    }

    if (keysPressed[' ']) {
        playerShip.fire();
    }
}

// --- Collision Detection ---
function checkCollisions() {
    if (gameOver) return;

    // Projectile collisions
    projectiles.forEach((p, pIndex) => {
        if (p.lifeSpan <= 0) {
        projectiles.splice(pIndex, 1);
        return; // Use return to skip to next projectile after splice
    }

    let targetShip = p.owner === 'player' ? aiShip : playerShip;
    if (targetShip.hullHealth <= 0) return; // Don't hit already sunk ships

    // Simple AABB collision for projectiles (more accurate would be OBB)
    // For simplicity, check distance from projectile to ship center
    const dx = p.x - targetShip.x;
    const dy = p.y - targetShip.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    // Consider ship as a rough circle for hit detection against cannonballs
    const hitRadius = Math.max(targetShip.width, targetShip.height) / 2 * 0.8; // Effective hit radius

    if (distance < hitRadius) {
        // More nuanced damage: check if it hit sails or hull based on projectile trajectory and impact point
        // This is complex. For now, random chance or prioritize hull.
        if (Math.random() < 0.3 * (targetShip.currentSailSetting / 5)) { // Higher chance to hit sails if they are up
            targetShip.takeDamage(p.sailDamage, 'sails');
        } else {
            targetShip.takeDamage(p.damage, 'hull');
        }
        projectiles.splice(pIndex, 1);
    }
});

    // Ship-to-ship ramming collision
    if (playerShip.hullHealth > 0 && aiShip.hullHealth > 0) {
        const dxRam = playerShip.x - aiShip.x;
        const dyRam = playerShip.y - aiShip.y;
        const distanceRam = Math.sqrt(dxRam * dxRam + dyRam * dyRam);
        const collisionThreshold = (playerShip.width / 2 + aiShip.width / 2) * 1.2; // A bit forgiving

        if (distanceRam < collisionThreshold) {
            if (rammingCooldown <= 0) {
                // console.log("RAMMING!");
                playerShip.takeDamage(RAMMING_DAMAGE_AMOUNT, 'hull');
                aiShip.takeDamage(RAMMING_DAMAGE_AMOUNT, 'hull');

                // Simple knockback/separation effect (optional)
                const overlap = collisionThreshold - distanceRam;
                const knockbackX = (dxRam / distanceRam) * overlap * 0.1; // Push apart slightly
                const knockbackY = (dyRam / distanceRam) * overlap * 0.1;

                playerShip.x += knockbackX;
                playerShip.y += knockbackY;
                aiShip.x -= knockbackX;
                aiShip.y -= knockbackY;

                // Slightly reduce speed due to impact
                playerShip.speed *= 0.95;
                aiShip.speed *= 0.95;

                rammingCooldown = RAMMING_COOLDOWN_FRAMES;
            }
        }
    }
    if (rammingCooldown > 0) rammingCooldown--;
}


// --- Wind Indicator Drawing ---
function drawWindIndicator() {
    const indicatorX = 50;
    const indicatorY = canvas.height - 50;
    const arrowLengthBase = 20;
    const arrowLength = arrowLengthBase + wind.speed * 2; // Length varies with speed

    ctx.save();
    ctx.translate(indicatorX, indicatorY);
    ctx.rotate(wind.direction); // Wind direction in radians

    // Arrow line
    ctx.beginPath();
    ctx.moveTo(0, arrowLength / 2);
    ctx.lineTo(0, -arrowLength / 2);
    ctx.strokeStyle = 'black';
    ctx.lineWidth = 3 + wind.speed / 2; // Thickness varies with speed
    ctx.stroke();

    // Arrow head
    ctx.beginPath();
    ctx.moveTo(0, -arrowLength / 2);
    ctx.lineTo(-arrowLength/4, -arrowLength/2 + arrowLength/4);
    ctx.lineTo(arrowLength/4, -arrowLength/2 + arrowLength/4);
    ctx.closePath();
    ctx.fillStyle = 'black';
    ctx.fill();

    ctx.restore();

    // Compass rose background (optional simple one)
    ctx.beginPath();
    ctx.arc(indicatorX, indicatorY, arrowLengthBase * 1.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = "10px Arial";
    ctx.fillStyle = "black";
    ctx.textAlign = "center";
    ctx.fillText("N", indicatorX, indicatorY - arrowLengthBase *1.5 - 5 );
    ctx.fillText("S", indicatorX, indicatorY + arrowLengthBase*1.5 + 10 );
    ctx.fillText("W", indicatorX - arrowLengthBase*1.5 - 5, indicatorY +3 );
    ctx.fillText("E", indicatorX + arrowLengthBase*1.5 + 5, indicatorY +3);


}

// --- UI Update ---
function updateUI() {
    document.getElementById('playerHull').textContent = playerShip.hullHealth.toFixed(0);
    document.getElementById('playerSails').textContent = playerShip.sailHealth.toFixed(0);
    document.getElementById('playerSailSetting').textContent = `${playerShip.currentSailSetting}/5`;
    document.getElementById('aiHull').textContent = aiShip.hullHealth.toFixed(0);
    document.getElementById('aiSails').textContent = aiShip.sailHealth.toFixed(0);

    let windDirDegrees = Math.round((wind.direction * 180 / Math.PI)) % 360;
    const directions = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
    const windCardinal = directions[Math.round(windDirDegrees / 22.5) % 16];

    document.getElementById('windInfo').textContent = `${windCardinal} (${windDirDegrees}°)`;
    document.getElementById('windSpeedInfo').textContent = wind.speed.toFixed(1);
}

function displayGameOverMessage() {
    if (gameWinner === 'player') {
        gameOverMessageDiv.textContent = "YOU WIN! Enemy ship sunk!";
        gameOverMessageDiv.style.color = 'green';
    } else if (gameWinner === 'ai') {
        gameOverMessageDiv.textContent = "GAME OVER. Your ship has been sunk!";
        gameOverMessageDiv.style.color = 'darkred';
    } else {
        gameOverMessageDiv.textContent = "GAME OVER!"; // Should not happen if winner is set
    }
    gameOverMessageDiv.style.display = 'block';
}


// --- Game Loop ---
let lastTime = 0;
function gameLoop(timestamp) {
    const deltaTime = timestamp - lastTime;
    lastTime = timestamp;

    if (!gameOver) {
        handleInput();
        playerShip.update();
        updateAI(aiShip, playerShip);
        projectiles.forEach(p => p.update());
        checkCollisions();
    }

    // Drawing
    ctx.clearRect(0, 0, canvas.width, canvas.height); // Clear canvas
    // ctx.fillStyle = 'rgba(173, 216, 230, 0.5)'; // Lighter blue, slightly transparent to show trails if any
    // ctx.fillRect(0, 0, canvas.width, canvas.height);


    playerShip.draw();
    aiShip.draw();
    projectiles.forEach(p => p.draw());
    drawWindIndicator();
    updateUI();

    if (!gameOver) {
        requestAnimationFrame(gameLoop);
    } else {
        // Optional: add a "Play Again?" button or similar here
    }
}

// --- Initialization ---
function init() {
    playerShip = new Ship(150, canvas.height / 2, 0, 'royalblue', true); // Start facing North
    aiShip = new Ship(canvas.width - 150, canvas.height / 2, Math.PI, 'crimson'); // Start facing South
    aiShip.currentSailSetting = 2; // AI starts with some sails

    projectiles = [];
    keysPressed = {};
    gameOver = false;
    gameWinner = null;
    gameOverMessageDiv.style.display = 'none';

    // Periodically change wind
    setInterval(() => {
        if (gameOver) return;
    wind.direction = Math.random() * 2 * Math.PI;
    wind.speed = Math.floor(Math.random() * 6) + 2; // Wind speed 2-7
    // console.log(`Wind changed: ${ (wind.direction * 180 / Math.PI).toFixed(0)} deg at ${wind.speed.toFixed(1)} knots`);
}, 15000); // Change every 15 seconds

    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
}

init();