const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// --- Game Variables ---
let playerShip;
let aiShip;
let projectiles = [];
let wind = { direction: 0, speed: 5 }; // Wind direction in radians, speed arbitrary unit
let keysPressed = {};

// --- Ship Class (Highly Simplified) ---
class Ship {
    constructor(x, y, angle, color, isPlayer = false) {
        this.x = x;
        this.y = y;
        this.angle = angle; // Radians
        this.speed = 0;
        this.maxSpeed = 2; // Base max speed
        this.sailHealth = 100;
        this.hullHealth = 100;
        this.color = color;
        this.width = 20;
        this.height = 40;
        this.cannons = { reloadTime: 2000, lastFired: 0 }; // milliseconds
        this.isPlayer = isPlayer;
        this.currentSailSetting = 3; // e.g., 0 (stopped) to 5 (full sail)
        this.rudder = 0; // -1 (left), 0 (straight), 1 (right)
    }

    calculateEffectiveMaxSpeed() {
        // Factor in sail damage
        let sailFactor = this.sailHealth / 100;
        // Factor in angle to wind (highly simplified)
        // angleDifference is the smallest angle between ship's direction and wind direction
        let angleDifference = Math.abs((this.angle - wind.direction + Math.PI) % (2 * Math.PI) - Math.PI);

        let windEffectiveness = 0;
        if (angleDifference < Math.PI / 4) { // Sailing with the wind (approx 45 deg cone)
            windEffectiveness = 1.0;
        } else if (angleDifference < Math.PI / 2) { // Reaching
            windEffectiveness = 0.7;
        } else if (angleDifference < 3 * Math.PI / 4) { // Sailing somewhat against wind
            windEffectiveness = 0.3;
        } else { // In irons (directly against wind)
            windEffectiveness = 0.05; // Minimal movement or just drift
        }
        // Map currentSailSetting (0-5) to a fraction of max possible speed
        let desiredSpeedFraction = this.currentSailSetting / 5;
        return this.maxSpeed * sailFactor * windEffectiveness * desiredSpeedFraction * wind.speed;
    }

    update() {
        // --- Movement ---
        // Turning
        const turnRate = 0.03 * (this.speed / this.maxSpeed); // Slower turns at low speed
        if (this.rudder === -1) this.angle -= turnRate;
        if (this.rudder === 1) this.angle += turnRate;

        // Speed based on sail setting and wind
        let effectiveMaxSpeed = this.calculateEffectiveMaxSpeed();

        // For simplicity, let's say speed directly tries to reach what currentSailSetting dictates,
        // capped by effectiveMaxSpeed from wind and sail health.
        // A more realistic model would have acceleration.
        let targetSpeed = (this.currentSailSetting / 5) * effectiveMaxSpeed;

        // Simple acceleration/deceleration toward targetSpeed
        if (this.speed < targetSpeed) {
            this.speed += 0.02;
            if (this.speed > targetSpeed) this.speed = targetSpeed;
        } else if (this.speed > targetSpeed) {
            this.speed -= 0.02;
            if (this.speed < targetSpeed) this.speed = targetSpeed;
        }
        if (this.speed < 0) this.speed = 0;


        this.x += this.speed * Math.sin(this.angle); // Note: sin for x if 0 rad is North
        this.y -= this.speed * Math.cos(this.angle); // Note: cos for y, and minus if y is down

        // Keep ship on screen (simple wrap or bounce)
        if (this.x > canvas.width) this.x = 0;
        if (this.x < 0) this.x = canvas.width;
        if (this.y > canvas.height) this.y = 0;
        if (this.y < 0) this.y = canvas.height;

        // Update appearance based on damage (conceptual)
        if (this.hullHealth < 50) { /* change color or add visual damage */ }
        if (this.sailHealth < 50) { /* tatter sails */ }
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.fillStyle = this.color;
        // Simple rectangle for ship body
        ctx.fillRect(-this.width / 2, -this.height / 2, this.width, this.height);
        // Simple triangle for bow
        ctx.beginPath();
        ctx.moveTo(0, -this.height / 2 - 10); // Point of the bow
        ctx.lineTo(this.width / 2, -this.height / 2);
        ctx.lineTo(-this.width / 2, -this.height / 2);
        ctx.closePath();
        ctx.fill();

        // Simple representation of sails (could be another rectangle)
        if (this.sailHealth > 0) {
            ctx.fillStyle = "white";
            let sailWidth = this.width * 0.8 * (this.sailHealth / 100);
            let sailHeight = this.height * 0.6;
            ctx.fillRect(-sailWidth / 2, -sailHeight/3, sailWidth, sailHeight); // Centered mast
        }
        ctx.restore();
    }

    fire() {
        const now = Date.now();
        if (now - this.cannons.lastFired > this.cannons.reloadTime) {
            console.log((this.isPlayer ? "Player" : "AI") + " fires!");
            this.cannons.lastFired = now;
            // Create two cannonballs, one from each side (broadside)
            // For simplicity, just one for now, perpendicular to ship's angle
            const cannonballSpeed = 5;
            // Left side
            projectiles.push(new Projectile(
                this.x - (this.width / 2 + 5) * Math.cos(this.angle), // Offset to side
                this.y - (this.width / 2 + 5) * Math.sin(this.angle),
                this.angle - Math.PI / 2, // Perpendicular left
                cannonballSpeed,
                this.isPlayer ? 'player' : 'ai'
            ));
            // Right side
            projectiles.push(new Projectile(
                this.x + (this.width / 2 + 5) * Math.cos(this.angle), // Offset to side
                this.y + (this.width / 2 + 5) * Math.sin(this.angle),
                this.angle + Math.PI / 2, // Perpendicular right
                cannonballSpeed,
                this.isPlayer ? 'player' : 'ai'
            ));
        }
    }

    takeDamage(amount, type = 'hull') {
        if (type === 'hull') {
            this.hullHealth -= amount;
            if (this.hullHealth < 0) this.hullHealth = 0;
            console.log((this.isPlayer ? "Player" : "AI") + " hull: " + this.hullHealth);
            if (this.hullHealth === 0) {
                console.log((this.isPlayer ? "Player" : "AI") + " Ship Sunk!");
                // Handle game over or ship destruction
            }
        } else if (type === 'sails') {
            this.sailHealth -= amount;
            if (this.sailHealth < 0) this.sailHealth = 0;
            console.log((this.isPlayer ? "Player" : "AI") + " sails: " + this.sailHealth);
        }
    }
}

// --- Projectile Class ---
class Projectile {
    constructor(x, y, angle, speed, owner) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.speed = speed;
        this.radius = 3;
        this.owner = owner; // 'player' or 'ai' to prevent self-damage
        this.lifeSpan = 200; // Remove after some time/distance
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


// --- AI Logic (Very Basic) ---
function updateAI(ai, player) {
    // Rudimentary AI: try to face the player and fire, or flee if damaged
    const dx = player.x - ai.x;
    const dy = player.y - ai.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const angleToPlayer = Math.atan2(dy, dx) + Math.PI/2; // Adjust based on coordinate system

    ai.rudder = 0; // Default to straight

    if (ai.hullHealth < 30 && distance < 300) { // Flee state
        // Turn away from player
        let fleeAngle = angleToPlayer + Math.PI;
        if (Math.abs(ai.angle - fleeAngle) > 0.1) {
            ai.rudder = (ai.angle - fleeAngle < 0 && ai.angle - fleeAngle > -Math.PI || ai.angle - fleeAngle > Math.PI) ? 1 : -1;
        }
        ai.currentSailSetting = 5; // Full speed to escape
    } else { // Fight state
        // Turn towards player
        if (Math.abs(ai.angle - angleToPlayer) > 0.2) { // If not roughly facing player
            // Determine shortest turn direction
            let diff = angleToPlayer - ai.angle;
            while (diff < -Math.PI) diff += 2 * Math.PI;
            while (diff > Math.PI) diff -= 2 * Math.PI;

            if (diff > 0.1) ai.rudder = 1; // Turn right
            else if (diff < -0.1) ai.rudder = -1; // Turn left
        } else {
            ai.rudder = 0; // Straighten up
        }

        ai.currentSailSetting = 3; // Moderate speed for combat

        // Firing logic (if facing somewhat towards player and cannons ready)
        // This needs to check if the player is to the AI's broadside
        // For simplicity, let's say if roughly facing and in range
        if (distance < 300 && Math.abs(ai.angle - angleToPlayer) < Math.PI / 4) { // within 45deg
            ai.fire();
        }
    }
    ai.update();
}


// --- Input Handling ---
window.addEventListener('keydown', (e) => { keysPressed[e.key.toLowerCase()] = true; });
window.addEventListener('keyup', (e) => { keysPressed[e.key.toLowerCase()] = false; });

function handleInput() {
    playerShip.rudder = 0; // Reset rudder unless a key is pressed
    if (keysPressed['a'] || keysPressed['arrowleft']) playerShip.rudder = -1; // Turn Left
    if (keysPressed['d'] || keysPressed['arrowright']) playerShip.rudder = 1; // Turn Right

    // Sail settings: 0-5 (e.g. '0' to '5' keys)
    if (keysPressed['w'] || keysPressed['arrowup']) { // Increase sail
        if (!keysPressed.processedW) { // Process once per press
            playerShip.currentSailSetting = Math.min(5, playerShip.currentSailSetting + 1);
            keysPressed.processedW = true;
            console.log("Sail: " + playerShip.currentSailSetting);
        }
    } else {
        keysPressed.processedW = false;
    }
    if (keysPressed['s'] || keysPressed['arrowdown']) { // Decrease sail
        if (!keysPressed.processedS) {
            playerShip.currentSailSetting = Math.max(0, playerShip.currentSailSetting - 1);
            keysPressed.processedS = true;
            console.log("Sail: " + playerShip.currentSailSetting);
        }
    } else {
        keysPressed.processedS = false;
    }

    if (keysPressed[' ']) { // Space to fire
        playerShip.fire();
    }
}

// --- Collision Detection ---
function checkCollisions() {
    projectiles.forEach((p, pIndex) => {
        let targetShip = p.owner === 'player' ? aiShip : playerShip;
    const dx = p.x - targetShip.x;
    const dy = p.y - targetShip.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    // Simple circular collision for ship body for now
    if (distance < targetShip.height / 2) { // Hit!
        console.log("HIT!");
        // Simplification: 50/50 chance hull or sail damage
        if (Math.random() < 0.7) {
            targetShip.takeDamage(10, 'hull');
        } else {
            targetShip.takeDamage(15, 'sails');
        }
        projectiles.splice(pIndex, 1); // Remove projectile
    }

    // Remove old projectiles
    if (p.lifeSpan <= 0) {
        projectiles.splice(pIndex, 1);
    }
});
}

// --- Game Loop ---
function gameLoop() {
    // Clear canvas
    ctx.fillStyle = 'lightblue'; // Water
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Handle Input
    handleInput();

    // Update objects
    playerShip.update();
    updateAI(aiShip, playerShip); // Pass player ship for AI targeting

    projectiles.forEach(p => p.update());

    // Check Collisions
    checkCollisions();

    // Draw objects
    playerShip.draw();
    aiShip.draw();
    projectiles.forEach(p => p.draw());

    // Update UI (conceptual)
    document.getElementById('playerHull').textContent = playerShip.hullHealth;
    document.getElementById('playerSails').textContent = playerShip.sailHealth;
    document.getElementById('aiHull').textContent = aiShip.hullHealth;
    document.getElementById('aiSails').textContent = aiShip.sailHealth;
    // Convert wind direction (radians) to degrees for display
    let windDirDegrees = (wind.direction * 180 / Math.PI).toFixed(0);
    document.getElementById('windDirection').textContent = windDirDegrees + "°";


    // Next frame
    requestAnimationFrame(gameLoop);
}

// --- Initialization ---
function init() {
    playerShip = new Ship(100, canvas.height / 2, -Math.PI / 2, 'blue', true); // Start facing up
    aiShip = new Ship(canvas.width - 100, canvas.height / 2, Math.PI / 2, 'red'); // Start facing down

    // Random initial wind direction
    wind.direction = Math.random() * 2 * Math.PI;

    // Periodically change wind (example)
    setInterval(() => {
        wind.direction = Math.random() * 2 * Math.PI;
    // wind.speed = Math.floor(Math.random() * 5) + 3; // Wind speed 3-7
    console.log(`Wind changed: ${ (wind.direction * 180 / Math.PI).toFixed(0)} deg at ${wind.speed} knots`);
}, 20000); // Change every 20 seconds


    gameLoop();
}

init();