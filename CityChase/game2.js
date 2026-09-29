// Constants
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;
const CITY_RADIUS = 10;
const PLAYER_COLOR = 'blue';
const AI_COLOR = 'red';
const NEUTRAL_COLOR = 'gray';
const PLAYER_SPEED = 2; // Pixels per frame
const AI_SPEED = 1.5; // Pixels per frame (slightly slower AI)
const INITIAL_CITIES = 6; // Start with 6 cities
const CITIES_PER_LEVEL_ADDITION = 2; // Add 2 more each level (total)
const LINE_WIDTH = 3;
const GAME_START_COUNTDOWN_SECONDS = 5; // Countdown before players move

// Genetic Algorithm Tuning (for AI)
const GA_POPULATION_SIZE = 150;
const GA_MUTATION_RATE = 0.2;
const GA_MAX_GENERATIONS = 70;
const GA_COMPUTE_BATCH_SIZE = 5; // Number of GA generations to run per setTimeout tick

// Game State Variables
let canvas, ctx;
let cities = [];
let player;
let ai;
let gameLevel = 1;
let gameRunning = false;
let gamePaused = false; // For countdown
let countdownTime = 0;
let playerLines = []; // Array of line segments {x1, y1, x2, y2, ownerColor}
let aiLines = [];     // Array of line segments {x1, y1, x2, y2, ownerColor}
let allLines = [];    // Combined for collision detection

// DOM Elements
let levelSpan, playerCitiesSpan, aiCitiesSpan, messageSpan, restartButton;

// Classes
class City {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.owner = null; // null, 'player', 'ai'
        this.color = NEUTRAL_COLOR;
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, CITY_RADIUS, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 1;
        ctx.stroke();
    }
}

class Character { // Base class for Player and AI
    constructor(x, y, color, speed) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.speed = speed;
        this.targetCity = null;
        this.path = []; // Array of points [x, y] for current segment (used for drawing the moving line)
        this.ownedCities = 0;
        this.currentLineSegments = []; // Stores segments for the current movement
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, CITY_RADIUS / 2, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
    }

    update() {
        if (this.targetCity) {
            const dx = this.targetCity.x - this.x;
            const dy = this.targetCity.y - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            const oldX = this.x;
            const oldY = this.y;

            if (distance < this.speed) {
                // Reached the city
                this.x = this.targetCity.x;
                this.y = this.targetCity.y;
                // Ensure the final point is added to the path for accurate drawing of the last segment
                if (this.path.length === 0 || this.path[this.path.length - 1].x !== this.x || this.path[this.path.length - 1].y !== this.y) {
                     this.path.push({ x: this.x, y: this.y });
                }
                // Add the final segment leading to the city
                this.currentLineSegments.push({ x1: oldX, y1: oldY, x2: this.x, y2: this.y, ownerColor: this.color });
                this.handleCityArrival();
            } else {
                const ratio = this.speed / distance;
                const newX = this.x + dx * ratio;
                const newY = this.y + dy * ratio;

                // Add line segment only if moved
                // Only add if character has actually moved to avoid duplicate segments on init/pause
                if (this.path.length === 0 || newX !== oldX || newY !== oldY) {
                    this.currentLineSegments.push({ x1: oldX, y1: oldY, x2: newX, y2: newY, ownerColor: this.color });
                }

                this.x = newX;
                this.y = newY;
                this.path.push({ x: this.x, y: this.y }); // Track path for drawing the full current line
            }
        }
    }

    handleCityArrival() {
        if (this.targetCity.owner === null) {
            this.targetCity.owner = (this instanceof Player) ? 'player' : 'ai';
            this.targetCity.color = this.color;
            this.ownedCities++;
            updateGameInfo();

            // Lock in the drawn line
            // Add all currentLineSegments to the global allLines array
            // and to playerLines or aiLines
            for (const segment of this.currentLineSegments) {
                allLines.push(segment);
                if (this instanceof Player) {
                    playerLines.push(segment);
                } else {
                    aiLines.push(segment);
                }
            }
            this.currentLineSegments = []; // Clear current segments for next movement
            this.path = []; // Clear the current moving path after reaching a city

            // AI will re-run GA here (non-blocking call)
            if (this instanceof AIPlayer) {
                console.log("AI reached city, requesting new plan.");
                this.requestNewPlan(); // Asynchronous call
            }

        } else if (this.targetCity.owner === ((this instanceof Player) ? 'ai' : 'player')) {
            // Reached an opponent's city - this is a loss condition.
            setMessage(`${(this instanceof Player) ? 'Player' : 'AI'} entered opponent's city! Game Over!`);
            endGame((this instanceof Player) ? false : true); // Player loses if they enter AI's city, AI loses if it enters player's
            return; // Stop further processing
        }
        this.targetCity = null; // Clear target after arrival and processing
    }

    setTarget(city) {
        this.targetCity = city;
        this.path = [{ x: this.x, y: this.y }]; // Start new path segment from current position for drawing
        this.currentLineSegments = []; // Reset current segments for collision detection
    }
}

class Player extends Character {
    constructor(x, y, color, speed) {
        super(x, y, color, speed);
    }
}

// AI Player specific extension
class AIPlayer extends Character {
    constructor(x, y, color, speed) {
        super(x, y, color, speed);
        this.isPlanning = false; // New flag to indicate AI is currently calculating a plan
    }

    // Asynchronous request for a new AI plan
    requestNewPlan() {
        if (this.isPlanning) {
            console.log("AI already planning, skipping new request.");
            return;
        }

        this.isPlanning = true;
        console.log("AI planning started (non-blocking).");

        // Wrap the GA in a Promise to allow async/await
        this.executeGeneticAlgorithm()
            .then(bestPathChromosome => {
                this.isPlanning = false; // Planning is complete
                if (!gameRunning || gamePaused) { // Check game state after planning
                    this.targetCity = null;
                    return;
                }
                
                const neutralCities = cities.filter(city => city.owner === null);
                if (neutralCities.length === 0) {
                    console.log("AI: No neutral cities left after planning.");
                    this.targetCity = null;
                    return;
                }

                if (bestPathChromosome && bestPathChromosome.length > 0) {
                    this.setTarget(neutralCities[bestPathChromosome[0]]);
                    console.log("AI: Found optimal path, moving to next target.");
                } else {
                    // Fallback: If GA couldn't find an optimal path, try closest valid
                    console.warn("AI: Genetic Algorithm failed to find an optimal path. Trying fallback.");
                    this.findClosestValidTarget(neutralCities);
                }
            })
            .catch(error => {
                this.isPlanning = false;
                console.error("AI planning error:", error);
                // Fallback on error
                const neutralCities = cities.filter(city => city.owner === null);
                if (neutralCities.length > 0) {
                    this.findClosestValidTarget(neutralCities);
                } else {
                    this.targetCity = null;
                }
            });
    }

    // Helper to find the closest valid target (fallback)
    findClosestValidTarget(neutralCities) {
        let closestCity = null;
        let minDistance = Infinity;

        for (const city of neutralCities) {
            const dist = Math.sqrt(Math.pow(city.x - this.x, 2) + Math.pow(city.y - this.y, 2));
            
            // Check if direct path to this city is valid
            const startPoint = { x: this.x, y: this.y };
            const endPoint = { x: city.x, y: city.y };
            let collisionDetected = false;
            for (const line of allLines) {
                if (lineIntersect(startPoint.x, startPoint.y, endPoint.x, endPoint.y,
                                  line.x1, line.y1, line.x2, line.y2)) {
                    collisionDetected = true;
                    break;
                }
            }

            if (!collisionDetected && dist < minDistance) {
                minDistance = dist;
                closestCity = city;
            }
        }

        if (closestCity) {
            this.setTarget(closestCity);
            console.log("AI: Fallback - moving to closest valid city.");
        } else {
            console.warn("AI: No valid path found even with fallback. AI is effectively trapped.");
            this.targetCity = null; // AI is trapped, no valid moves
        }
    }

    // Genetic Algorithm execution, broken into batches for non-blocking calculation
    executeGeneticAlgorithm() {
        return new Promise(resolve => {
            const neutralCities = cities.filter(city => city.owner === null);
            if (neutralCities.length === 0) {
                resolve(null); // No cities to plan for
                return;
            }
            if (neutralCities.length === 1) {
                // If only one city, just return it as the "path" (index)
                resolve([cities.indexOf(neutralCities[0])]); // Return index of the single city
                return;
            }

            let population = this.initializePopulation(neutralCities);
            let currentGeneration = 0;
            let bestOverallChromosome = null;
            let bestOverallFitness = Infinity;

            const runBatch = () => {
                if (!gameRunning || gamePaused || currentGeneration >= GA_MAX_GENERATIONS) {
                    resolve(bestOverallChromosome); // Resolve with best found so far
                    return;
                }

                for (let i = 0; i < GA_COMPUTE_BATCH_SIZE; i++) {
                    if (currentGeneration >= GA_MAX_GENERATIONS) break;

                    const fitnessScores = population.map(chromosome => this.calculateFitness(chromosome, neutralCities));
                    
                    // Update overall best
                    for (let j = 0; j < population.length; j++) {
                        if (fitnessScores[j] < bestOverallFitness) {
                            bestOverallFitness = fitnessScores[j];
                            bestOverallChromosome = population[j];
                        }
                    }

                    const selected = this.selectParents(population, fitnessScores);
                    const newPopulation = [];
                    for (let k = 0; k < GA_POPULATION_SIZE; k += 2) {
                        if (selected[k] && selected[k + 1]) {
                            const [child1, child2] = this.crossover(selected[k], selected[k + 1]);
                            newPopulation.push(this.mutate(child1));
                            newPopulation.push(this.mutate(child2));
                        } else {
                            // If not enough selected parents for pair, add single parent if available
                            if (selected[k]) newPopulation.push(selected[k]);
                        }
                    }
                    population = newPopulation.slice(0, GA_POPULATION_SIZE);
                    // Re-initialize if population significantly shrinks (can happen with very strict fitness)
                    if (population.length < GA_POPULATION_SIZE / 2 && currentGeneration < GA_MAX_GENERATIONS - 1) {
                        population = this.initializePopulation(neutralCities);
                    }

                    currentGeneration++;
                }
                // Yield control back to browser
                setTimeout(runBatch, 0); // Run next batch in next microtask queue
            };

            runBatch(); // Start the first batch
        });
    }

    initializePopulation(availableCities) {
        const population = [];
        if (availableCities.length === 0) {
            return population;
        }
        for (let i = 0; i < GA_POPULATION_SIZE; i++) {
            const chromosome = Array.from({ length: availableCities.length }, (_, j) => j); // Indices of cities
            // Shuffle to get a random permutation (path)
            for (let k = chromosome.length - 1; k > 0; k--) {
                const j = Math.floor(Math.random() * (k + 1));
                [chromosome[k], chromosome[j]] = [chromosome[j], chromosome[k]];
            }
            population.push(chromosome);
        }
        return population;
    }

    calculateFitness(chromosome, availableCities) {
        let totalDistance = 0;
        let currentX = this.x;
        let currentY = this.y;
        let pathSegments = []; // Simulate the path for collision checking

        for (let i = 0; i < chromosome.length; i++) {
            const targetCityIndex = chromosome[i];
            const targetCity = availableCities[targetCityIndex];
            if (!targetCity) {
                return Infinity; // Invalid path
            }

            const dist = Math.sqrt(Math.pow(targetCity.x - currentX, 2) + Math.pow(targetCity.y - currentY, 2));
            if (dist === 0 && i > 0) {
                continue;
            }
            totalDistance += dist;

            const numSubSegments = Math.max(1, Math.ceil(dist / (CITY_RADIUS / 2))); // At least 1 segment
            for (let s = 0; s < numSubSegments; s++) {
                const nextX = currentX + (targetCity.x - currentX) * ((s + 1) / numSubSegments);
                const nextY = currentY + (targetCity.y - currentY) * ((s + 1) / numSubSegments);
                
                const segment = { x1: currentX, y1: currentY, x2: nextX, y2: nextY };

                for (const existingLine of allLines) {
                    if (lineIntersect(segment.x1, segment.y1, segment.x2, segment.y2,
                                      existingLine.x1, existingLine.y1, existingLine.x2, existingLine.y2)) {
                        return Infinity; // High penalty for crossing a line
                    }
                }
                for (let j = 0; j < pathSegments.length; j++) {
                    if (lineIntersect(segment.x1, segment.y1, segment.x2, segment.y2,
                                      pathSegments[j].x1, pathSegments[j].y1, pathSegments[j].x2, pathSegments[j].y2)) {
                        return Infinity; // High penalty for self-intersection
                    }
                }

                pathSegments.push(segment);
                currentX = nextX;
                currentY = nextY;
            }
            currentX = targetCity.x;
            currentY = targetCity.y;
        }
        return totalDistance;
    }

    selectParents(population, fitnessScores) {
        const selected = [];
        const tournamentSize = 5;
        if (population.length === 0 || fitnessScores.length === 0) {
            return [];
        }
        for (let i = 0; i < GA_POPULATION_SIZE; i++) { // Select GA_POPULATION_SIZE parents
            let bestIndex = -1;
            let bestFitness = Infinity;
            for (let j = 0; j < tournamentSize; j++) {
                const randomIndex = Math.floor(Math.random() * population.length);
                if (randomIndex < population.length && fitnessScores[randomIndex] < bestFitness) {
                    bestFitness = fitnessScores[randomIndex];
                    bestIndex = randomIndex;
                }
            }
            if (bestIndex !== -1) {
                 selected.push(population[bestIndex]);
            }
        }
        return selected;
    }

    crossover(parent1, parent2) {
        if (parent1.length === 0 || parent2.length === 0) {
            return [[], []];
        }

        const start = Math.floor(Math.random() * parent1.length);
        const end = Math.floor(Math.random() * parent1.length);
        const [s, e] = [Math.min(start, end), Math.max(start, end)];

        const child1 = new Array(parent1.length).fill(null);
        const child2 = new Array(parent2.length).fill(null);

        for (let i = s; i <= e; i++) {
            child1[i] = parent1[i];
            child2[i] = parent2[i];
        }

        let currentChild1Index = (e + 1) % parent1.length;
        let currentChild2Index = (e + 1) % parent2.length;

        for (let i = 0; i < parent2.length; i++) {
            const gene = parent2[(e + 1 + i) % parent2.length];
            if (!child1.includes(gene)) {
                while (child1[currentChild1Index] !== null) {
                    currentChild1Index = (currentChild1Index + 1) % parent1.length;
                }
                child1[currentChild1Index] = gene;
            }
        }

        for (let i = 0; i < parent1.length; i++) {
            const gene = parent1[(e + 1 + i) % parent1.length];
            if (!child2.includes(gene)) {
                while (child2[currentChild2Index] !== null) {
                    currentChild2Index = (currentChild2Index + 1) % parent2.length;
                }
                child2[currentChild2Index] = gene;
            }
        }

        return [child1, child2];
    }

    mutate(chromosome) {
        if (Math.random() < GA_MUTATION_RATE) {
            if (chromosome.length > 1) {
                const index1 = Math.floor(Math.random() * chromosome.length);
                let index2 = Math.floor(Math.random() * chromosome.length);
                while (index2 === index1) {
                    index2 = Math.floor(Math.random() * chromosome.length);
                }
                [chromosome[index1], chromosome[index2]] = [chromosome[index2], chromosome[index1]];
            }
        }
        return chromosome;
    }
}


// Game Functions
function initGame() {
    canvas = document.getElementById('gameCanvas');
    ctx = canvas.getContext('2d');
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;

    levelSpan = document.getElementById('level');
    playerCitiesSpan = document.getElementById('playerCities');
    aiCitiesSpan = document.getElementById('aiCities');
    messageSpan = document.getElementById('message');
    restartButton = document.getElementById('restartButton');

    canvas.addEventListener('click', handleCanvasClick);
    restartButton.addEventListener('click', resetGame);

    resetGame();
}

function resetGame() {
    cities = [];
    playerLines = [];
    aiLines = [];
    allLines = []; // Reset all lines
    gameLevel = 1;

    restartButton.style.display = 'none'; // Hide restart button initially

    generateCities(INITIAL_CITIES); // Start with INITIAL_CITIES
    placePlayers();
    updateGameInfo();
    setMessage("Prepare for Level 1!");

    draw(); // Draw the initial state before countdown

    startGameCountdown();
}

function startGameCountdown() {
    gameRunning = false;
    gamePaused = true;
    countdownTime = GAME_START_COUNTDOWN_SECONDS;
    setMessage(`Game starts in ${countdownTime}...`);

    const countdownInterval = setInterval(() => {
        countdownTime--;
        if (countdownTime > 0) {
            setMessage(`Game starts in ${countdownTime}...`);
        } else {
            clearInterval(countdownInterval);
            setMessage("GO!");
            gamePaused = false;
            gameRunning = true;
            requestAnimationFrame(gameLoop); // Start the game loop
            
            // Initial AI plan request (non-blocking)
            ai.requestNewPlan();
        }
    }, 1000);
}

function generateCities(numCities) {
    for (let i = 0; i < numCities; i++) {
        let x, y;
        let validPosition = false;
        let attempts = 0;
        const MAX_ATTEMPTS = 1000; // Increased attempts for more cities
        const MIN_CITY_DISTANCE = CITY_RADIUS * 6; // Increased minimum distance between cities to prevent clumping

        while (!validPosition && attempts < MAX_ATTEMPTS) {
            x = Math.random() * (CANVAS_WIDTH - CITY_RADIUS * 4) + CITY_RADIUS * 2;
            y = Math.random() * (CANVAS_HEIGHT - CITY_RADIUS * 4) + CITY_RADIUS * 2;
            validPosition = true;
            // Ensure cities don't overlap too much
            for (const city of cities) {
                const dist = Math.sqrt(Math.pow(city.x - x, 2) + Math.pow(city.y - y, 2));
                if (dist < MIN_CITY_DISTANCE) {
                    validPosition = false;
                    break;
                }
            }
            attempts++;
        }
        if (validPosition) {
            cities.push(new City(x, y));
        } else {
            console.warn(`Could not find a valid position for city ${i + 1} after ${MAX_ATTEMPTS} attempts.`);
        }
    }
}

function placePlayers() {
    // Randomly select two distinct neutral cities for player and AI start
    const neutralCities = cities.filter(city => city.owner === null);
    if (neutralCities.length < 2) {
        console.error("Not enough neutral cities to place players! Need at least 2.");
        setMessage("Not enough cities to start. Try refreshing.");
        endGame(null); // Indicate an unplayable state
        return;
    }

    const playerStartCityIndex = Math.floor(Math.random() * neutralCities.length);
    let aiStartCityIndex = Math.floor(Math.random() * neutralCities.length);
    while (aiStartCityIndex === playerStartCityIndex) {
        aiStartCityIndex = Math.floor(Math.random() * neutralCities.length);
    }

    const playerStartCity = neutralCities[playerStartCityIndex];
    const aiStartCity = neutralCities[aiStartCityIndex];

    player = new Player(playerStartCity.x, playerStartCity.y, PLAYER_COLOR, PLAYER_SPEED);
    playerStartCity.owner = 'player';
    playerStartCity.color = PLAYER_COLOR;
    player.ownedCities = 1;

    ai = new AIPlayer(aiStartCity.x, aiStartCity.y, AI_COLOR, AI_SPEED);
    aiStartCity.owner = 'ai';
    aiStartCity.color = AI_COLOR;
    ai.ownedCities = 1;
}

function updateGameInfo() {
    levelSpan.textContent = gameLevel;
    playerCitiesSpan.textContent = player.ownedCities;
    aiCitiesSpan.textContent = ai.ownedCities;
}

function setMessage(msg) {
    messageSpan.textContent = msg;
}

function handleCanvasClick(event) {
    if (!gameRunning || gamePaused || player.targetCity) return; // Prevent clicks if game not running, paused or player is already moving

    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;

    for (const city of cities) {
        const dist = Math.sqrt(Math.pow(city.x - mouseX, 2) + Math.pow(city.y - mouseY, 2));
        if (dist < CITY_RADIUS) {
            // Clicked on a city
            if (city.owner === null) {
                // Before setting target, check if path to this city would cross any lines
                const startPoint = { x: player.x, y: player.y };
                const endPoint = { x: city.x, y: city.y };
                let collisionDetected = false;
                for (const line of allLines) {
                    // A path from current position to target should not cross ANY existing permanent line
                    if (lineIntersect(startPoint.x, startPoint.y, endPoint.x, endPoint.y,
                                      line.x1, line.y1, line.x2, line.y2)) {
                        collisionDetected = true;
                        break;
                    }
                }

                if (!collisionDetected) {
                    player.setTarget(city);
                    setMessage("Moving to city...");
                } else {
                    setMessage("Cannot move there! Path would cross a line.");
                }

            } else if (city.owner === 'player') {
                setMessage("You already own this city!");
            } else if (city.owner === 'ai') {
                setMessage("You cannot enter an opponent's city! Game Over!");
                endGame(false);
            }
            break;
        }
    }
}

function update() {
    if (!gameRunning || gamePaused) return;

    player.update(); // Player update will add currentLineSegments
    ai.update();     // AI update will add currentLineSegments

    checkLineCollisions(); // This is where the real-time moving line collision will be handled
    checkGameEnd();
}

// Basic line segment intersection check (adapted from Stack Overflow)
function lineIntersect(x1, y1, x2, y2, x3, y3, x4, y4) {
    const dx1 = x2 - x1;
    const dy1 = y2 - y1;
    const dx2 = x4 - x3;
    const dy2 = y4 - y3;

    const EPSILON = 0.001;

    if (Math.abs(dx1) < EPSILON && Math.abs(dy1) < EPSILON) return false; // Degenerate segment 1
    if (Math.abs(dx2) < EPSILON && Math.abs(dy2) < EPSILON) return false; // Degenerate segment 2


    const denominator = dx1 * dy2 - dy1 * dx2;
    if (denominator === 0) return false; // Lines are parallel or collinear

    const t = ((x1 - x3) * dy2 - (y1 - y3) * dx2) / denominator;
    const u = ((x1 - x3) * dy1 - (y1 - y3) * dx1) / denominator;

    // Intersection point must lie within both segments (exclusive of endpoints for strict crossing)
    return t > EPSILON && t < (1 - EPSILON) && u > EPSILON && u < (1 - EPSILON);
}


function checkLineCollisions() {
    // Get the last segment laid down by each player/AI this frame
    const playerLastSegment = player.currentLineSegments.length > 0 ? player.currentLineSegments[player.currentLineSegments.length - 1] : null;
    const aiLastSegment = ai.currentLineSegments.length > 0 ? ai.currentLineSegments[ai.currentLineSegments.length - 1] : null;

    // --- 1. Check player's current moving line against all permanent lines ---
    if (playerLastSegment) {
        for (const permanentLine of allLines) {
            if (permanentLine !== playerLastSegment &&
                lineIntersect(playerLastSegment.x1, playerLastSegment.y1, playerLastSegment.x2, playerLastSegment.y2,
                              permanentLine.x1, permanentLine.y1, permanentLine.x2, permanentLine.y2)) {
                setMessage("Player crossed a permanent line! Game Over!");
                endGame(false); // Player loses
                return;
            }
        }
    }

    // --- 2. Check AI's current moving line against all permanent lines ---
    if (aiLastSegment) {
        for (const permanentLine of allLines) {
            if (permanentLine !== aiLastSegment &&
                lineIntersect(aiLastSegment.x1, aiLastSegment.y1, aiLastSegment.x2, aiLastSegment.y2,
                              permanentLine.x1, permanentLine.y1, permanentLine.x2, permanentLine.y2)) {
                setMessage("AI crossed a permanent line! You Win!");
                endGame(true); // Player wins
                return;
            }
        }
    }

    // --- 3. Check player's current moving line against AI's *entire* current moving path ---
    // The 'late player loses' implies that if a player's segment newly intersects, that player loses.
    // We'll check player's last segment against all of AI's *current* path segments.
    if (playerLastSegment && ai.path.length > 1) { // AI needs at least two points to have a path
        for (let i = 0; i < ai.path.length - 1; i++) { // Iterate through all previous segments of AI's path
            const aiPathSegment = { x1: ai.path[i].x, y1: ai.path[i].y, x2: ai.path[i+1].x, y2: ai.path[i+1].y };
            
            // Ensure we're not checking against a line that's about to become permanent or is the very last one just placed
            // This check for aiPathSegment === aiLastSegment is crucial to avoid self-intersection at the last point of the AI's current move.
            if (aiPathSegment !== aiLastSegment &&
                lineIntersect(playerLastSegment.x1, playerLastSegment.y1, playerLastSegment.x2, playerLastSegment.y2,
                              aiPathSegment.x1, aiPathSegment.y1, aiPathSegment.x2, aiPathSegment.y2)) {
                setMessage("Player crossed AI's moving line! Game Over!");
                endGame(false); // Player loses
                return;
            }
        }
    }

    // --- 4. Check AI's current moving line against player's *entire* current moving path ---
    // Similarly, check AI's last segment against all of player's *current* path segments.
    if (aiLastSegment && player.path.length > 1) { // Player needs at least two points to have a path
        for (let i = 0; i < player.path.length - 1; i++) { // Iterate through all previous segments of Player's path
            const playerPathSegment = { x1: player.path[i].x, y1: player.path[i].y, x2: player.path[i+1].x, y2: player.path[i+1].y };
            
            // Ensure we're not checking against a line that's about to become permanent or is the very last one just placed
            if (playerPathSegment !== playerLastSegment &&
                lineIntersect(aiLastSegment.x1, aiLastSegment.y1, aiLastSegment.x2, aiLastSegment.y2,
                              playerPathSegment.x1, playerPathSegment.y1, playerPathSegment.x2, playerPathSegment.y2)) {
                setMessage("AI crossed Player's moving line! You Win!");
                endGame(true); // Player wins
                return;
            }
        }
    }
}


function checkGameEnd() {
    const neutralCities = cities.filter(city => city.owner === null);
    if (neutralCities.length === 0) {
        setMessage("All cities captured!");
        calculateAndCompareAreas(); // Determine winner based on area
    } else if (player.ownedCities === 0 && ai.ownedCities > 0) {
        setMessage("You lost all your cities! Game Over!");
        endGame(false);
    } else if (ai.ownedCities === 0 && player.ownedCities > 0) {
        setMessage("AI lost all its cities! You Win!");
        endGame(true);
    }
}

function calculateAndCompareAreas() {
    // This is a complex part and requires a robust polygon area calculation.
    // We need to identify the set of connected cities for each player.
    // A pathfinding algorithm (like Breadth-First Search or Depth-First Search)
    // could be used to find all cities connected by the player's or AI's lines.
    // Then, for each connected component, use a polygon area formula (e.g., Shoelace formula).

    // Placeholder for now: Simply compare owned cities count
    // If player has more, player wins. If AI has more, AI wins. Else, draw.
    if (player.ownedCities > ai.ownedCities) {
        setMessage("You captured more cities! You Win!");
        endGame(true);
    } else if (ai.ownedCities > player.ownedCities) {
        setMessage("AI captured more cities! Game Over!");
        endGame(false);
    } else {
        setMessage("It's a draw! (Based on city count)");
        endGame(null); // Indicate a draw
    }
}

function endGame(playerWins = null) {
    gameRunning = false;
    gamePaused = true; // Pause the game loop
    if (playerWins === true) {
        setMessage("Game Over: Player Wins!");
    } else if (playerWins === false) {
        setMessage("Game Over: Player Loses!");
    } else {
        // Message set by calculateAndCompareAreas for draw/total capture scenarios
    }
    restartButton.style.display = 'block'; // Show restart button
}


function draw() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Draw all permanent lines
    ctx.lineWidth = LINE_WIDTH;
    for (const line of allLines) {
        ctx.strokeStyle = line.ownerColor;
        ctx.beginPath(); // Start a new path for each line segment
        ctx.moveTo(line.x1, line.y1);
        ctx.lineTo(line.x2, line.y2);
        ctx.stroke();
    }

    // Draw player's current moving line
    ctx.strokeStyle = PLAYER_COLOR;
    ctx.beginPath();
    if (player.path.length > 0) {
        ctx.moveTo(player.path[0].x, player.path[0].y);
        for (let i = 1; i < player.path.length; i++) {
            ctx.lineTo(player.path[i].x, player.path[i].y);
        }
    }
    ctx.stroke();

    // Draw AI's current moving line
    ctx.strokeStyle = AI_COLOR;
    ctx.beginPath();
    if (ai.path.length > 0) {
        ctx.moveTo(ai.path[0].x, ai.path[0].y);
        for (let i = 1; i < ai.path.length; i++) {
            ctx.lineTo(ai.path[i].x, ai.path[i].y);
        }
    }
    ctx.stroke();


    // Draw cities
    for (const city of cities) {
        city.draw(ctx);
    }

    // Draw characters (player and AI)
    player.draw(ctx);
    ai.draw(ctx);
}

function gameLoop() {
    // Only update game state if not paused
    if (gameRunning && !gamePaused) {
        update();
    }
    // Always draw, even when paused (e.g., during countdown)
    draw();
    // Continue loop using requestAnimationFrame
    requestAnimationFrame(gameLoop);
}

// Initialize the game when the DOM is loaded
window.onload = initGame;