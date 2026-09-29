const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreDisplay = document.getElementById('scoreDisplay');
const timerDisplay = document.getElementById('timerDisplay');

// --- Game State & Variables ---
let score = 0;
let gameState = 'IDLE'; // IDLE, CASTING, WAITING_FOR_BITE, FIGHTING_FISH, CAUGHT, LOST

// Rod
let rod = {
    x: canvas.width / 2,
    y: 150, // Position of the rod handle/base
    tipX: canvas.width / 2,
    tipY: 150,
    angle: 0, // Angle for casting animation or fighting
    lineLength: 0,
    maxLineLength: 300,
    castSpeed: 5,
    isCast: false
};

// Hook
let hook = {
    x: rod.tipX,
    y: rod.tipY,
    isInWater: false
};

// Water level
const waterLevelY = canvas.height * 0.6;

// Fish
let currentFish = null; // Object to hold current fish properties
const fishTypes = [
    { name: "Minnow", size: "small", strength: 2, points: 10, sweetSpotWidth: 100, color: 'gray' },
    { name: "Bass", size: "medium", strength: 5, points: 50, sweetSpotWidth: 70, color: 'green' },
    { name: "Tuna", size: "large", strength: 8, points: 100, sweetSpotWidth: 40, color: 'darkblue' }
];

// Fight Mechanics
let fightTimer = 0;
const FIGHT_DURATION = 10; // seconds
let gauge = {
    x: canvas.width / 2 - 100,
    y: 50,
    width: 200,
    height: 30,
    indicatorPos: 100, // Relative to gauge.x (0 to gauge.width)
    indicatorSpeed: 0, // Net speed based on fish pull and player input
    sweetSpotPos: 0, // Relative to gauge.x, calculated based on fish
    sweetSpotWidth: 0 // Based on fish
};
const PLAYER_PULL_STRENGTH = 0.8; // How much player input moves the indicator
let playerPullDirection = 0; // -1 for left, 1 for right, 0 for no input

// --- Input Handling ---
let keysPressed = {};
document.addEventListener('keydown', (e) => {
    keysPressed[e.key] = true;
if (e.key === ' ' && (gameState === 'IDLE' || gameState === 'CAUGHT' || gameState === 'LOST')) {
    startCasting();
}
});
document.addEventListener('keyup', (e) => {
    keysPressed[e.key] = false;
});

function handleInputFighting() {
    playerPullDirection = 0;
    if (keysPressed['ArrowLeft']) {
        playerPullDirection = -1;
        rod.angle = Math.max(-Math.PI / 8, rod.angle - 0.02); // Visual rod bend
    } else if (keysPressed['ArrowRight']) {
        playerPullDirection = 1;
        rod.angle = Math.min(Math.PI / 8, rod.angle + 0.02); // Visual rod bend
    } else {
        // Gradually return rod to center if no input
        if (rod.angle > 0.01) rod.angle -= 0.01;
        else if (rod.angle < -0.01) rod.angle += 0.01;
        else rod.angle = 0;
    }
}

// --- Game Logic Functions ---
function startCasting() {
    gameState = 'CASTING';
    rod.isCast = false;
    rod.lineLength = 0;
    hook.x = rod.tipX;
    hook.y = rod.tipY;
    currentFish = null;
    console.log("Started Casting");
}

function updateCasting() {
    if (!rod.isCast) {
        rod.lineLength += rod.castSpeed;
        hook.x = rod.tipX + rod.lineLength * Math.sin(Math.PI / 4); // Example cast angle
        hook.y = rod.tipY + rod.lineLength * Math.cos(Math.PI / 4);

        if (hook.y >= waterLevelY && rod.lineLength < rod.maxLineLength) {
            // Continue extending a bit into water
        }

        if (rod.lineLength >= rod.maxLineLength || hook.y > waterLevelY + 50) { // Hook landed
            rod.isCast = true;
            hook.isInWater = true;
            gameState = 'WAITING_FOR_BITE';
            console.log("Hook in water, waiting for bite...");
            setTimeout(tryToHookFish, Math.random() * 3000 + 2000); // Wait 2-5 seconds for a bite
        }
    }
}

function tryToHookFish() {
    if (gameState === 'WAITING_FOR_BITE') {
        if (Math.random() < 0.7) { // 70% chance to hook a fish
            const fishIndex = Math.floor(Math.random() * fishTypes.length);
            currentFish = { ...fishTypes[fishIndex] }; // Make a copy
            currentFish.pullDirection = Math.random() < 0.5 ? -1 : 1; // Initial pull direction
            currentFish.pullChangeTimer = Math.random() * 2 + 1; // Time until next pull direction change

            gameState = 'FIGHTING_FISH';
            fightTimer = FIGHT_DURATION;
            gauge.sweetSpotWidth = currentFish.sweetSpotWidth;
            gauge.sweetSpotPos = (gauge.width - gauge.sweetSpotWidth) / 2;
            gauge.indicatorPos = gauge.width / 2; // Start indicator in the middle
            console.log(`Hooked a ${currentFish.name}!`);
        } else {
            console.log("Nothing bit... Reel in and try again.");
            gameState = 'IDLE'; // Or automatically reel in
            rod.isCast = false;
            hook.isInWater = false;
        }
    }
}

function updateFightingFish(deltaTime) { // deltaTime is time since last frame
    if (!currentFish) return;

    fightTimer -= deltaTime;
    timerDisplay.textContent = `Time: ${Math.max(0, Math.ceil(fightTimer))}`;

    // Fish pull logic
    currentFish.pullChangeTimer -= deltaTime;
    if (currentFish.pullChangeTimer <= 0) {
        currentFish.pullDirection *= -1; // Change direction
        currentFish.pullChangeTimer = Math.random() * 1.5 + 0.5; // 0.5 to 2 seconds
    }
    let fishPullEffect = currentFish.strength * currentFish.pullDirection;

    // Player counter-pull
    let playerEffect = playerPullDirection * PLAYER_PULL_STRENGTH * (currentFish.strength * 0.8); // Player is more effective against stronger fish by tapping faster

    // Update gauge indicator position
    // Normalize speeds, perhaps by dividing by a constant or by gauge.width
    // The faster the player taps, the more `playerEffect` should counter `fishPullEffect`
    // This part needs careful balancing:
    let netForce = (fishPullEffect + playerEffect);
    gauge.indicatorPos += netForce * deltaTime * 20; // Multiplier for visibility of movement

    // Keep indicator within gauge bounds
    gauge.indicatorPos = Math.max(0, Math.min(gauge.width, gauge.indicatorPos));

    if (fightTimer <= 0) {
        checkCatchResult();
    }
}

function checkCatchResult() {
    const indicatorCenter = gauge.indicatorPos;
    const sweetSpotStart = gauge.sweetSpotPos;
    const sweetSpotEnd = gauge.sweetSpotPos + gauge.sweetSpotWidth;

    if (indicatorCenter >= sweetSpotStart && indicatorCenter <= sweetSpotEnd) {
        gameState = 'CAUGHT';
        score += currentFish.points;
        scoreDisplay.textContent = `Score: ${score}`;
        console.log(`Caught the ${currentFish.name}!`);
        // Display message, then allow recasting
    } else {
        gameState = 'LOST';
        console.log(`The ${currentFish.name} got away!`);
        // Display message, then allow recasting
    }
    currentFish = null;
    rod.angle = 0; // Reset rod visual
    // After a delay, go back to IDLE or allow immediate recast
    setTimeout(() => { gameState = 'IDLE'; rod.isCast = false; hook.isInWater = false; }, 2000);
}


// --- Drawing Functions ---
function clearCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function drawWater() {
    ctx.fillStyle = '#3498db'; // Blue for water
    ctx.fillRect(0, waterLevelY, canvas.width, canvas.height - waterLevelY);
}

function drawRod() {
    // Simple rod: a line from person (off-screen or a simple shape) to rod tip
    // More complex: draw a person holding the rod
    const personX = rod.x - 30; // Example person position
    const personY = rod.y;

    // Rod handle (can be part of a person sprite later)
    // ctx.fillStyle = "brown";
    // ctx.fillRect(personX, personY - 5, 30, 10);


    // Rod line itself, affected by angle during fight
    // Calculate tip based on a base point and angle
    const rodLength = 100;
    rod.tipX = rod.x + rodLength * Math.cos(rod.angle - Math.PI / 3); // Adjust base angle for aesthetics
    rod.tipY = rod.y + rodLength * Math.sin(rod.angle - Math.PI / 3);


    ctx.strokeStyle = 'black';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(rod.x, rod.y); // Base of the rod
    ctx.lineTo(rod.tipX, rod.tipY);
    ctx.stroke();
}

function drawLine() {
    if (rod.lineLength > 0 || rod.isCast || gameState === 'FIGHTING_FISH') {
        ctx.strokeStyle = '#555';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(rod.tipX, rod.tipY);
        if (gameState === 'CASTING' || gameState === 'WAITING_FOR_BITE') {
            ctx.lineTo(hook.x, hook.y);
        } else if (gameState === 'FIGHTING_FISH' && currentFish) {
            // Line goes towards an approximate fish position below water
            // For simplicity, hook.x could represent the point of tension on water surface
            // Or, if you draw the fish, line goes to fish.
            let fishVisualX = gauge.x + gauge.indicatorPos; // Fish pulls line towards its side of gauge visually
            fishVisualX = Math.max(hook.x-50, Math.min(hook.x+50, fishVisualX)); // Limit horizontal fish visual pos
            ctx.lineTo(fishVisualX, waterLevelY + 20); // Line dips into water towards where fish is
        } else if (hook.isInWater) { // Line just hanging after cast
            ctx.lineTo(hook.x, hook.y);
        }
        ctx.stroke();

        // Draw hook if not fighting (or draw it near fish if fighting)
        if (gameState !== 'FIGHTING_FISH' && (rod.isCast || gameState === 'CASTING')) {
            ctx.fillStyle = 'silver';
            ctx.beginPath();
            ctx.arc(hook.x, hook.y, 5, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

function drawFish() {
    if (gameState === 'FIGHTING_FISH' && currentFish) {
        // Could draw a simple shape representing the fish struggling,
        // its position could be influenced by the gauge indicator for visual feedback.
        // For now, we'll just rely on the gauge.
        // Example:
        // ctx.fillStyle = currentFish.color;
        // let fishVisualX = gauge.x + gauge.indicatorPos - 15; // Center fish on indicator
        // ctx.fillRect(fishVisualX, waterLevelY + 30, 30, 20); // Draw a simple fish
        // ctx.fillText(currentFish.name, fishVisualX, waterLevelY + 60);

        // Show fish when caught
    } else if (gameState === 'CAUGHT' && currentFish) {
        ctx.fillStyle = currentFish.color;
        let displayX = canvas.width/2 - 50;
        let displayY = canvas.height/2 - 25;
        ctx.fillRect(displayX, displayY, 100, 50); // Show bigger fish
        ctx.fillStyle = "black";
        ctx.font = "20px Arial";
        ctx.textAlign = "center";
        ctx.fillText(`You caught a ${currentFish.name}!`, canvas.width / 2, displayY - 10);
        ctx.textAlign = "left"; // Reset
    } else if (gameState === 'LOST' && currentFish) {
        ctx.fillStyle = "black";
        ctx.font = "20px Arial";
        ctx.textAlign = "center";
        ctx.fillText(`The ${currentFish.name} got away...`, canvas.width / 2, canvas.height / 2);
        ctx.textAlign = "left"; // Reset
    }
}


function drawGauge() {
    if (gameState === 'FIGHTING_FISH' && currentFish) {
        // Background
        ctx.fillStyle = '#ccc';
        ctx.fillRect(gauge.x, gauge.y, gauge.width, gauge.height);

        // Sweet Spot
        ctx.fillStyle = '#4CAF50'; // Green
        ctx.fillRect(gauge.x + gauge.sweetSpotPos, gauge.y, gauge.sweetSpotWidth, gauge.height);

        // Indicator
        ctx.fillStyle = '#f44336'; // Red
        // Ensure indicator line has some width for visibility, even if it's just a line
        const indicatorWidth = 5;
        ctx.fillRect(gauge.x + gauge.indicatorPos - indicatorWidth/2 , gauge.y, indicatorWidth, gauge.height);

        // Outline
        ctx.strokeStyle = 'black';
        ctx.strokeRect(gauge.x, gauge.y, gauge.width, gauge.height);
    }
}

function drawUI() {
    // Score and Timer are updated via HTML elements for simplicity here
    // But you can draw them on canvas:
    // ctx.fillStyle = "black";
    // ctx.font = "20px Arial";
    // ctx.fillText(`Score: ${score}`, 10, 30);
    // if (gameState === 'FIGHTING_FISH') {
    //     ctx.fillText(`Time: ${Math.ceil(fightTimer)}`, canvas.width - 100, 30);
    // }

    if (gameState === 'IDLE') {
        ctx.fillStyle = "black";
        ctx.font = "24px Arial";
        ctx.textAlign = "center";
        ctx.fillText("Press SPACE to Cast", canvas.width / 2, canvas.height - 50);
        ctx.textAlign = "left"; // Reset
    }
}

// --- Main Game Loop ---
let lastTime = 0;
function gameLoop(timestamp) {
    const deltaTime = (timestamp - lastTime) / 1000; // Time in seconds
    lastTime = timestamp;

    clearCanvas();

    // Update game state
    if (keysPressed['ArrowLeft'] || keysPressed['ArrowRight']) {
        if(gameState === 'FIGHTING_FISH') handleInputFighting();
    } else {
        playerPullDirection = 0; // Reset if keys are released
        // Optionally, make rod visually return to center slowly if not fighting
        if (gameState !== 'FIGHTING_FISH') {
            if (rod.angle > 0.01) rod.angle -= 0.01;
            else if (rod.angle < -0.01) rod.angle += 0.01;
            else rod.angle = 0;
        }
    }


    switch (gameState) {
        case 'CASTING':
            updateCasting();
            break;
        case 'FIGHTING_FISH':
            updateFightingFish(deltaTime);
            break;
        // Other states might have updates too
    }

    // Draw everything
    drawWater();
    drawRod();
    drawLine();
    drawFish(); // Draw the hooked/caught fish
    drawGauge();
    drawUI();


    requestAnimationFrame(gameLoop);
}

// --- Initial Setup ---
function init() {
    scoreDisplay.textContent = `Score: ${score}`;
    timerDisplay.textContent = `Time: ${FIGHT_DURATION}`;
    gameState = 'IDLE';
    // Set initial rod position slightly more realistically
    rod.x = canvas.width * 0.3;
    rod.y = waterLevelY - 50;
    rod.tipX = rod.x;
    rod.tipY = rod.y; // Will be updated by drawRod based on angle
    hook.x = rod.tipX;
    hook.y = rod.tipY;

    gameLoop(0); // Start the game loop
}

init();