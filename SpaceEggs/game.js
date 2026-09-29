const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Game State Variables
let score = 0;
let ships = 3;
let gameRunning = false;
let gameOver = false;

// UI Elements
const scoreDisplay = document.getElementById('score');
const shipsDisplay = document.getElementById('ships');
const gameOverScreen = document.getElementById('game-over-screen');
const finalScoreDisplay = document.getElementById('final-score');

// Player Ship Properties
const player = {
    x: canvas.width / 2 - 15,
    y: canvas.height - 40,
    width: 30,
    height: 30,
    speed: 5,
    bullets: []
};

// Egg Properties
let eggs = [];
const EGG_COUNT = 10; // Number of eggs in the first wave
const EGG_WIDTH = 25;
const EGG_HEIGHT = 30;
const EGG_START_Y = 50; // Starting Y position for eggs
const EGG_ROW_SPACING_X = 60; // Horizontal spacing between eggs
const EGG_ROW_SPACING_Y = 40; // Vertical spacing between egg rows
const EGGS_PER_ROW = 5;
const EGG_BOB_SPEED = 0.5;
const EGG_BOB_RANGE = 10; // Max bobbing distance from initialY

// Spider Properties
let spiders = [];
const SPIDER_WIDTH = 30;
const SPIDER_HEIGHT = 20;
const SPIDER_SPEED_MIN = 1; // Minimum random speed
const SPIDER_SPEED_MAX = 3; // Maximum random speed
const SPIDER_POINTS = 15;

// Bullet Properties
const BULLET_WIDTH = 3;
const BULLET_HEIGHT = 10;
const BULLET_SPEED = 7;
const FIRE_RATE = 200; // milliseconds between shots
let lastShotTime = 0;

// Input Handling
const keysPressed = {};

document.addEventListener('keydown', (e) => {
    keysPressed[e.code] = true;
    if (e.code === 'Enter' && gameOver) {
        initGame(); // Restart game
    }
});

document.addEventListener('keyup', (e) => {
    keysPressed[e.code] = false;
});

// --- Game Initialization and Reset ---

function initGame() {
    score = 0;
    ships = 3;
    player.x = canvas.width / 2 - player.width / 2; // Reset player position
    player.bullets = [];
    eggs = [];
    spiders = [];
    gameOver = false;
    gameRunning = true;
    gameOverScreen.style.display = 'none';

    createEggs();
    updateUI();
    if (!requestId) { // Only start the loop if it's not already running
        gameLoop();
    }
}

function createEggs() {
    for (let i = 0; i < EGG_COUNT; i++) {
        const row = Math.floor(i / EGGS_PER_ROW);
        const col = i % EGGS_PER_ROW;
        eggs.push({
            x: 50 + col * EGG_ROW_SPACING_X,
            y: EGG_START_Y + row * EGG_ROW_SPACING_Y,
            width: EGG_WIDTH,
            height: EGG_HEIGHT,
            initialY: EGG_START_Y + row * EGG_ROW_SPACING_Y,
            bobDirection: Math.random() < 0.5 ? 1 : -1
        });
    }
}

function updateUI() {
    scoreDisplay.textContent = score;
    shipsDisplay.textContent = ships;
}

// --- Drawing Functions ---

function drawPlayer() {
    ctx.fillStyle = '#00F'; // Blue
    ctx.beginPath();
    ctx.moveTo(player.x, player.y + player.height); // Bottom-left
    ctx.lineTo(player.x + player.width, player.y + player.height); // Bottom-right
    ctx.lineTo(player.x + player.width / 2, player.y); // Top-center
    ctx.closePath();
    ctx.fill();
}

function drawBullet(bullet) {
    ctx.fillStyle = '#FF0'; // Yellow
    ctx.fillRect(bullet.x, bullet.y, bullet.width, bullet.height);
}

function drawEgg(egg) {
    // Simple multi-colored egg shape
    ctx.beginPath();
    ctx.ellipse(egg.x + egg.width / 2, egg.y + egg.height / 2, egg.width / 2, egg.height / 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#F00'; // Red base
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(egg.x + egg.width / 2, egg.y + egg.height / 2 + 5, egg.width / 2 - 5, egg.height / 2 - 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#0F0'; // Green stripe
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(egg.x + egg.width / 2, egg.y + egg.height / 2 - 5, egg.width / 2 - 8, egg.height / 2 - 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#00F'; // Blue stripe
    ctx.fill();
}

function drawSpider(spider) {
    ctx.fillStyle = '#800080'; // Purple body
    ctx.beginPath();
    ctx.arc(spider.x + spider.width / 2, spider.y + spider.height / 2, spider.width / 2, 0, Math.PI * 2);
    ctx.fill();

    // Legs (simple lines)
    ctx.strokeStyle = '#800080';
    ctx.lineWidth = 2;
    ctx.beginPath();
    // Left legs
    ctx.moveTo(spider.x, spider.y + spider.height / 2);
    ctx.lineTo(spider.x - 10, spider.y + spider.height / 2 - 10);
    ctx.moveTo(spider.x, spider.y + spider.height / 2);
    ctx.lineTo(spider.x - 10, spider.y + spider.height / 2 + 10);

    // Right legs
    ctx.moveTo(spider.x + spider.width, spider.y + spider.height / 2);
    ctx.lineTo(spider.x + spider.width + 10, spider.y + spider.height / 2 - 10);
    ctx.moveTo(spider.x + spider.width, spider.y + spider.height / 2);
    ctx.lineTo(spider.x + spider.width + 10, spider.y + spider.height / 2 + 10);
    ctx.stroke();
}

// --- Update Logic Functions ---

function updatePlayer() {
    if (keysPressed['ArrowLeft']) {
        player.x -= player.speed;
    }
    if (keysPressed['ArrowRight']) {
        player.x += player.speed;
    }
    // Clamp player position
    player.x = Math.max(0, Math.min(canvas.width - player.width, player.x));

    if (keysPressed['Space'] && (performance.now() - lastShotTime > FIRE_RATE)) {
        player.bullets.push({
            x: player.x + player.width / 2 - BULLET_WIDTH / 2,
            y: player.y,
            width: BULLET_WIDTH,
            height: BULLET_HEIGHT
        });
        lastShotTime = performance.now();
    }
}

function updateBullets() {
    for (let i = player.bullets.length - 1; i >= 0; i--) {
        player.bullets[i].y -= BULLET_SPEED;
        if (player.bullets[i].y < 0) {
            player.bullets.splice(i, 1); // Remove if off-screen
        }
    }
}

function updateEggs() {
    eggs.forEach(egg => {
        egg.y += egg.bobDirection * EGG_BOB_SPEED;
        if (egg.y > egg.initialY + EGG_BOB_RANGE || egg.y < egg.initialY - EGG_BOB_RANGE) {
            egg.bobDirection *= -1; // Reverse direction
        }
    });
}

function updateSpiders() {
    spiders.forEach(spider => {
        spider.x += spider.dx;
        spider.y += spider.dy;

        // Bounce off canvas edges
        if (spider.x < 0 || spider.x + spider.width > canvas.width) {
            spider.dx *= -1;
        }
        // Spiders generally shouldn't go below the player's initial y level
        if (spider.y < 0 || spider.y + spider.height > canvas.height - player.height - 20) {
            spider.dy *= -1;
        }
    });
}

// --- Collision Detection ---

function checkCollisions() {
    // Player Bullet - Egg Collision
    for (let i = player.bullets.length - 1; i >= 0; i--) {
        const bullet = player.bullets[i];
        for (let j = eggs.length - 1; j >= 0; j--) {
            const egg = eggs[j];
            if (collision(bullet, egg)) {
                player.bullets.splice(i, 1); // Remove bullet
                eggs.splice(j, 1); // Remove egg

                // Hatch into a spider
                spiders.push({
                    x: egg.x,
                    y: egg.y,
                    width: SPIDER_WIDTH,
                    height: SPIDER_HEIGHT,
                    dx: (Math.random() - 0.5) * (SPIDER_SPEED_MAX - SPIDER_SPEED_MIN) + SPIDER_SPEED_MIN,
                    dy: (Math.random() - 0.5) * (SPIDER_SPEED_MAX - SPIDER_SPEED_MIN) + SPIDER_SPEED_MIN
                });
                break; // A bullet can only hit one egg/spider
            }
        }
    }

    // Player Bullet - Spider Collision
    for (let i = player.bullets.length - 1; i >= 0; i--) {
        const bullet = player.bullets[i];
        for (let j = spiders.length - 1; j >= 0; j--) {
            const spider = spiders[j];
            if (collision(bullet, spider)) {
                player.bullets.splice(i, 1); // Remove bullet
                spiders.splice(j, 1); // Remove spider
                score += SPIDER_POINTS;
                updateUI();
                break;
            }
        }
    }

    // Player Ship - Spider Collision
    for (let i = spiders.length - 1; i >= 0; i--) {
        const spider = spiders[i];
        if (collision(player, spider)) {
            spiders.splice(i, 1); // Remove spider
            ships--;
            updateUI();

            if (ships === 0) {
                endGame();
            } else {
                // Reset wave after losing a ship
                player.x = canvas.width / 2 - player.width / 2;
                player.bullets = [];
                eggs = [];
                spiders = [];
                createEggs();
            }
        }
    }
}

// AABB Collision Detection Helper
function collision(rect1, rect2) {
    return rect1.x < rect2.x + rect2.width &&
           rect1.x + rect1.width > rect2.x &&
           rect1.y < rect2.y + rect2.height &&
           rect1.y + rect1.height > rect2.y;
}

// --- Game Loop and Control ---

let requestId; // To store the requestAnimationFrame ID

function gameLoop() {
    if (!gameRunning) {
        return; // Stop the loop if game is not running
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height); // Clear canvas

    updatePlayer();
    updateBullets();
    updateEggs();
    updateSpiders();
    checkCollisions();

    drawPlayer();
    player.bullets.forEach(drawBullet);
    eggs.forEach(drawEgg);
    spiders.forEach(drawSpider);

    requestId = requestAnimationFrame(gameLoop);
}

function endGame() {
    gameRunning = false;
    gameOver = true;
    cancelAnimationFrame(requestId); // Stop the animation loop
    requestId = undefined; // Clear the ID
    gameOverScreen.style.display = 'flex';
    finalScoreDisplay.textContent = `Final Score: ${score}`;
}

// Start the game when the script loads
initGame();