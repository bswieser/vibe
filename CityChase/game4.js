// Constants
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;
const CITY_RADIUS = 14;
const PLAYER_COLOR = 'blue';
const AI_COLOR = 'red';
const NEUTRAL_COLOR = 'gray';
const PLAYER_SPEED = 2; // Pixels per frame
const AI_SPEED = 1.5; // Pixels per frame (slightly slower AI)
const INITIAL_CITIES = 12; // Start with 12 cities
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
let aiLines = [];    // Array of line segments {x1, y1, x1, y2, ownerColor}
let allLines = [];   // Combined for collision detection

// DOM Elements
let levelSpan, playerCitiesSpan, aiCitiesSpan, messageSpan, restartButton;

// Classes
class City {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.owner = null; // null, 'player', 'ai'
        this.color = NEUTRAL_COLOR;
        this.id = Math.random().toString(36).substring(2, 9); // Unique ID for easier debugging
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, CITY_RADIUS, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Optional: Draw city ID for debugging on canvas
        // ctx.fillStyle = 'black';
        // ctx.font = '10px Arial';
        // ctx.textAlign = 'center';
        // ctx.textBaseline = 'middle';
        // ctx.fillText(this.id, this.x, this.y);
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
        const charType = this.color === PLAYER_COLOR ? 'Player' : 'AI';

        // Logging the target city status at the start of update
        // if (!this.targetCity) {
        //     console.log(`${charType} Update - START (NO TARGET). Current Pos: (${this.x.toFixed(2)}, ${this.y.toFixed(2)}).`);
        // } else {
        //     console.log(`${charType} Update - START (Target: ${this.targetCity.id}). Current Pos: (${this.x.toFixed(2)}, ${this.y.toFixed(2)}).`);
        // }

        if (this.targetCity) {
            const dx = this.targetCity.x - this.x;
            const dy = this.targetCity.y - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            // Critical NaN/Infinity checks
            if (isNaN(dx) || isNaN(dy) || isNaN(distance)) {
                console.error(`${charType} Update: NaN detected in movement calculation! dx=${dx}, dy=${dy}, distance=${distance}. Target City:`, this.targetCity ? this.targetCity.id : 'null');
                this.targetCity = null; // Clear target to prevent infinite loop of errors
                return; // Stop updating this character for this frame
            }
            if (!isFinite(distance) && distance !== 0) {
                 console.error(`${charType} Update: Infinite distance detected! distance=${distance}. Target City:`, this.targetCity ? this.targetCity.id : 'null');
                 this.targetCity = null;
                 return;
            }

            const oldX = this.x;
            const oldY = this.y;

            if (distance < this.speed) {
                console.log(`${charType} Update: Reached target city ${this.targetCity.id}. Distance (${distance.toFixed(4)}) < Speed (${this.speed}).`);
                this.x = this.targetCity.x;
                this.y = this.targetCity.y;
                if (this.path.length === 0 || this.path[this.path.length - 1].x !== this.x || this.path[this.path.length - 1].y !== this.y) {
                    this.path.push({ x: this.x, y: this.y });
                }
                this.currentLineSegments.push({ x1: oldX, y1: oldY, x2: this.x, y2: this.y, ownerColor: this.color });
                this.handleCityArrival();
            } else {
                const ratio = this.speed / distance;

                const newX = this.x + dx * ratio;
                const newY = this.y + dy * ratio;

                // Check if actual movement occurs (to avoid endless segments if newX/newY == oldX/oldY)
                if (Math.abs(newX - oldX) < 0.001 && Math.abs(newY - oldY) < 0.001) {
                    console.warn(`${charType} Update: No perceptible movement. Old: (${oldX.toFixed(2)},${oldY.toFixed(2)}) New: (${newX.toFixed(2)},${newY.toFixed(2)}) Distance: ${distance.toFixed(2)} Speed: ${this.speed} Ratio: ${ratio.toFixed(4)}. Forcing arrival.`);
                    this.x = this.targetCity.x;
                    this.y = this.targetCity.y;
                    if (this.path.length === 0 || this.path[this.path.length - 1].x !== this.x || this.path[this.path.length - 1].y !== this.y) {
                         this.path.push({ x: this.x, y: this.y });
                    }
                    this.currentLineSegments.push({ x1: oldX, y1: oldY, x2: this.x, y2: this.y, ownerColor: this.color });
                    this.handleCityArrival();
                    return;
                }


                if (this.path.length === 0 || newX !== oldX || newY !== oldY) {
                    this.currentLineSegments.push({ x1: oldX, y1: oldY, x2: newX, y2: newY, ownerColor: this.color });
                }

                this.x = newX;
                this.y = newY;
                this.path.push({ x: this.x, y: this.y });
            }
        }
    }

    handleCityArrival() {
        const charType = this instanceof Player ? 'Player' : 'AI';

        if (this.targetCity.owner === null) {
            // City was neutral, capture it
            this.targetCity.owner = charType.toLowerCase(); // 'player' or 'ai'
            this.targetCity.color = this.color;
            this.ownedCities++;
            updateGameInfo();

            // Lock in the drawn line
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

            // AI specific logic after capturing a city
            if (this instanceof AIPlayer) {
                console.log("AI reached city:", this.targetCity.id);
                // Check if there are more cities in the current planned path
                if (this.currentPlannedPath.length > 0 && this.pathIndex < this.currentPlannedPath.length - 1) {
                    this.pathIndex++;
                    const nextTargetCity = this.currentPlannedPath[this.pathIndex]; // Directly use the stored City object
                    console.log("AI handleCityArrival: Attempting to move to next city in planned path:", nextTargetCity ? nextTargetCity.id : 'undefined');

                    // Ensure the next city in the path is still valid and neutral
                    if (nextTargetCity && nextTargetCity.owner === null) {
                        this.setTarget(nextTargetCity);
                        console.log(`AI: Moving to next city in path (index ${this.pathIndex + 1}/${this.currentPlannedPath.length}). Target City ID: ${nextTargetCity.id}`);
                        return; // Exit here if AI has a next target, preventing nullification below
                    } else {
                        // Next city in AI's pre-calculated path is no longer neutral
                        console.log("AI handleCityArrival: Next city in path no longer neutral or not found (triggering re-plan).");
                        this.currentPlannedPath = []; // Clear path as it's invalid now
                        this.pathIndex = 0;
                        this.requestNewPlan();
                        return; // Exit here if AI needs to re-plan, preventing nullification below
                    }
                } else {
                    // Path completed or no more cities in the current path, request a new plan
                    console.log("AI handleCityArrival: Current planned path completed or no more cities to follow. Requesting new plan.");
                    this.currentPlannedPath = [];
                    this.pathIndex = 0;
                    this.requestNewPlan();
                    return; // Exit here if AI needs to re-plan, preventing nullification below
                }
            }
            // IMPORTANT: This `else if` correctly handles if a human player enters an AI city.
            // We need to ensure it doesn't prevent the human from getting their target cleared.
        } else if (this.targetCity.owner === ((this instanceof Player) ? 'ai' : 'player')) {
            // Reached an opponent's city - this is a loss condition.
            setMessage(`${charType} entered opponent's city! Game Over!`);
            endGame(this instanceof Player ? false : true); // Player loses if they enter AI's city, AI loses if it enters player's
            // The game ends here, so target doesn't need to be nullified for further moves.
            return; 
        }

        // --- Final Nullification for Player (and AI if no next path was set/re-planned) ---
        // This line is reached by the Player after capturing a neutral city.
        // It is also reached by the AI if its planned path logic above did NOT return early.
        console.log(`${charType} handleCityArrival: Setting targetCity to null. Current target was: ${this.targetCity ? this.targetCity.id : 'null'}`);
        this.targetCity = null; // Clear target after arrival and processing
    }

    setTarget(city) {
        if (!city) {
            console.error(`${this.color === PLAYER_COLOR ? 'Player' : 'AI'} setTarget: Attempted to set null/undefined city as target.`);
            this.targetCity = null;
            return;
        }
        this.targetCity = city;
        this.path = [{ x: this.x, y: this.y }]; // Start new path segment from current position for drawing
        this.currentLineSegments = []; // Reset current segments for collision detection
        console.log(`${this.color === PLAYER_COLOR ? 'Player' : 'AI'} setting target to city ID: ${city.id}`);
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
        this.currentPlannedPath = []; // Will now store actual City objects
        this.pathIndex = 0;           // New index to track current position in the path
    }

    // Asynchronous request for a new AI plan
    requestNewPlan() {
        if (this.isPlanning) {
            console.log("AI requestNewPlan: AI already planning, skipping new request.");
            return;
        }

        this.isPlanning = true;
        console.log("AI requestNewPlan: AI planning started (non-blocking).");

        // Crucial: Filter neutral cities *here* when planning begins.
        const neutralCitiesForPlanning = cities.filter(city => city.owner === null);
        console.log("AI requestNewPlan: Neutral cities available for planning (IDs):", neutralCitiesForPlanning.map(city => city.id));

        this.executeGeneticAlgorithm(neutralCitiesForPlanning) // Pass the filtered list to GA
            .then(bestPathChromosomeIndices => { // GA returns indices relative to `neutralCitiesForPlanning`
                this.isPlanning = false; // Planning is complete
                if (!gameRunning || gamePaused) { // Check game state after planning
                    console.log("AI requestNewPlan: Game state changed during planning. Aborting plan.");
                    this.targetCity = null;
                    return;
                }
                
                if (neutralCitiesForPlanning.length === 0) { // If no neutral cities at all, even after GA ran
                    console.log("AI requestNewPlan: No neutral cities left for planning or during processing.");
                    this.targetCity = null;
                    this.currentPlannedPath = []; // Clear path if no neutral cities left
                    this.pathIndex = 0;
                    return;
                }

                console.log("AI requestNewPlan: GA resolved with bestPathChromosomeIndices:", bestPathChromosomeIndices);

                if (bestPathChromosomeIndices && bestPathChromosomeIndices.length > 0) {
                    this.currentPlannedPath = bestPathChromosomeIndices.map(index => neutralCitiesForPlanning[index]);
                    
                    const mappedPathIDs = this.currentPlannedPath.map(city => city ? city.id : 'null');
                    console.log("AI requestNewPlan: Mapped currentPlannedPath (City IDs):", mappedPathIDs);
                    console.log("AI requestNewPlan: First city in planned path:", this.currentPlannedPath[0] ? this.currentPlannedPath[0].id : 'null');

                    // Safety check: Ensure the first city in the generated path is actually valid and still neutral.
                    if (this.currentPlannedPath.length > 0 && this.currentPlannedPath[0] && this.currentPlannedPath[0].owner === null) {
                        this.pathIndex = 0; // Start at the beginning of the new path
                        this.setTarget(this.currentPlannedPath[this.pathIndex]); // Set the first city as target
                        console.log("AI: Found optimal path, moving to first target in path. Target City ID:", this.currentPlannedPath[0].id);
                    } else {
                         console.warn("AI requestNewPlan: Optimal path derived from GA had an invalid or non-neutral starting city. Trying fallback.");
                         this.currentPlannedPath = []; // Clear path if it's invalid
                         this.pathIndex = 0;
                         this.findClosestValidTarget(neutralCitiesForPlanning); // Fallback using the current neutral cities
                    }

                } else {
                    console.warn("AI requestNewPlan: Genetic Algorithm failed to find an optimal path (bestPathChromosomeIndices was empty/null). Trying fallback.");
                    this.findClosestValidTarget(neutralCitiesForPlanning);
                }
            })
            .catch(error => {
                this.isPlanning = false;
                console.error("AI planning error:", error);
                const currentNeutralCities = cities.filter(city => city.owner === null);
                if (currentNeutralCities.length > 0) {
                    this.findClosestValidTarget(currentNeutralCities);
                } else {
                    this.targetCity = null;
                }
            });
    }

    // Helper to find the closest valid target (fallback)
    findClosestValidTarget(neutralCities) {
        console.log("AI findClosestValidTarget: Running fallback.");
        let closestCity = null;
        let minDistance = Infinity;

        for (const city of neutralCities) {
            const dist = Math.sqrt(Math.pow(city.x - this.x, 2) + Math.pow(city.y - this.y, 2));
            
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
            console.log("AI: Fallback - moving to closest valid city. Target City ID:", closestCity.id);
        } else {
            console.warn("AI: No valid path found even with fallback. AI is effectively trapped.");
            this.targetCity = null;
        }
    }

    // Genetic Algorithm execution, broken into batches for non-blocking calculation
    executeGeneticAlgorithm(availableCities) {
        return new Promise(resolve => {
            if (availableCities.length === 0) {
                console.log("AI executeGeneticAlgorithm: No available cities for planning. Resolving with null.");
                resolve(null);
                return;
            }
            if (availableCities.length === 1) {
                console.log("AI executeGeneticAlgorithm: Only one available city. Resolving with index [0].");
                resolve([0]);
                return;
            }

            let population = this.initializePopulation(availableCities);
            let currentGeneration = 0;
            let bestOverallChromosome = null;
            let bestOverallFitness = Infinity;

            const runBatch = () => {
                if (!gameRunning || gamePaused || currentGeneration >= GA_MAX_GENERATIONS) {
                    console.log(`AI executeGeneticAlgorithm: Stopping. Game state: Running=${gameRunning}, Paused=${gamePaused}, Generations=${currentGeneration}/${GA_MAX_GENERATIONS}.`);
                    resolve(bestOverallChromosome);
                    return;
                }

                for (let i = 0; i < GA_COMPUTE_BATCH_SIZE; i++) {
                    if (currentGeneration >= GA_MAX_GENERATIONS) break;

                    const fitnessScores = population.map(chromosome => this.calculateFitness(chromosome, availableCities));
                    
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
                            if (selected[k]) newPopulation.push(selected[k]);
                        }
                    }
                    population = newPopulation.slice(0, GA_POPULATION_SIZE);
                    
                    if (population.length < GA_POPULATION_SIZE / 2 && currentGeneration < GA_MAX_GENERATIONS - 1) {
                        population = this.initializePopulation(availableCities);
                    }

                    currentGeneration++;
                }
                setTimeout(runBatch, 0);
            };

            runBatch();
        });
    }

    initializePopulation(availableCities) {
        const population = [];
        if (availableCities.length === 0) {
            return population;
        }
        for (let i = 0; i < GA_POPULATION_SIZE; i++) {
            const chromosome = Array.from({ length: availableCities.length }, (_, j) => j);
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
        let pathSegments = [];

        if (chromosome.length === 0) return Infinity;

        for (let i = 0; i < chromosome.length; i++) {
            const targetCityIndex = chromosome[i];
            const targetCity = availableCities[targetCityIndex];
            
            if (!targetCity || typeof targetCity.x === 'undefined' || typeof targetCity.y === 'undefined') {
                console.error("AI calculateFitness: Invalid targetCity at index", targetCityIndex, "in chromosome:", chromosome, "from availableCities:", availableCities.map(c => c ? c.id : 'null'));
                return Infinity;
            }

            const dist = Math.sqrt(Math.pow(targetCity.x - currentX, 2) + Math.pow(targetCity.y - currentY, 2));
            if (dist === 0 && i > 0) {
                return Infinity;
            }
            totalDistance += dist;

            const numSubSegments = Math.max(1, Math.ceil(dist / (CITY_RADIUS / 2)));
            for (let s = 0; s < numSubSegments; s++) {
                const nextX = currentX + (targetCity.x - currentX) * ((s + 1) / numSubSegments);
                const nextY = currentY + (targetCity.y - currentY) * ((s + 1) / numSubSegments);
                
                const segment = { x1: currentX, y1: currentY, x2: nextX, y2: nextY };

                for (const existingLine of allLines) {
                    if (lineIntersect(segment.x1, segment.y1, segment.x2, segment.y2,
                                      existingLine.x1, existingLine.y1, existingLine.x2, existingLine.y2)) {
                        return Infinity;
                    }
                }
                for (let j = 0; j < pathSegments.length; j++) {
                    if (lineIntersect(segment.x1, segment.y1, segment.x2, segment.y2,
                                      pathSegments[j].x1, pathSegments[j].y1, pathSegments[j].x2, pathSegments[j].y2)) {
                        return Infinity;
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
        for (let i = 0; i < GA_POPULATION_SIZE; i++) {
            let bestIndex = -1;
            let bestFitness = Infinity;
            for (let j = 0; j < tournamentSize; j++) {
                const randomIndex = Math.floor(Math.random() * population.length);
                if (randomIndex >= 0 && randomIndex < population.length && fitnessScores[randomIndex] < bestFitness) {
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
                // FIX: Corrected the mutation swap logic. Was: [chromosome[2], chromosome[index1]]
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
    allLines = [];
    gameLevel = 1;

    restartButton.style.display = 'none';

    generateCities(INITIAL_CITIES);
    placePlayers();
    updateGameInfo();
    setMessage("Prepare for Level 1!");

    draw();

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
            requestAnimationFrame(gameLoop);
            
            ai.requestNewPlan();
        }
    }, 1000);
}

function generateCities(numCities) {
    for (let i = 0; i < numCities; i++) {
        let x, y;
        let validPosition = false;
        let attempts = 0;
        const MAX_ATTEMPTS = 1000;
        const MIN_CITY_DISTANCE = CITY_RADIUS * 6;

        while (!validPosition && attempts < MAX_ATTEMPTS) {
            x = Math.random() * (CANVAS_WIDTH - CITY_RADIUS * 4) + CITY_RADIUS * 2;
            y = Math.random() * (CANVAS_HEIGHT - CITY_RADIUS * 4) + CITY_RADIUS * 2;
            validPosition = true;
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
    let availableCitiesForStart = cities.filter(city => city.owner === null);

    if (availableCitiesForStart.length < 2) {
        console.error("Not enough neutral cities to place players! Need at least 2.");
        setMessage("Not enough cities to start. Try refreshing.");
        endGame(null);
        return;
    }

    const playerStartCityIndex = Math.floor(Math.random() * availableCitiesForStart.length);
    let aiStartCityIndex = Math.floor(Math.random() * availableCitiesForStart.length);
    while (aiStartCityIndex === playerStartCityIndex) {
        aiStartCityIndex = Math.floor(Math.random() * availableCitiesForStart.length);
    }

    const playerStartCity = availableCitiesForStart[playerStartCityIndex];
    const aiStartCity = availableCitiesForStart[aiStartCityIndex];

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
    // The crucial check: If player.targetCity is not null, the player is already moving
    // or stuck from a previous move not being cleared.
    if (!gameRunning || gamePaused || player.targetCity) return; 

    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;

    for (const city of cities) {
        const dist = Math.sqrt(Math.pow(city.x - mouseX, 2) + Math.pow(city.y - mouseY, 2));
        if (dist < CITY_RADIUS) {
            if (city.owner === null) {
                player.setTarget(city);
                setMessage("Moving to city...");
            } else if (city.owner === 'player') {
                setMessage("You already own this city!");
            } else if (city.owner === 'ai') {
                player.setTarget(city);
                setMessage("Moving to opponent's city. Be careful!");
            }
            break;
        }
    }
}

function update() {
    if (!gameRunning || gamePaused) {
        return;
    }

    player.update();
    ai.update();

    checkLineCollisions();
    checkGameEnd();
}

function lineIntersect(x1, y1, x2, y2, x3, y3, x4, y4) {
    const dx1 = x2 - x1;
    const dy1 = y2 - y1;
    const dx2 = x4 - x3;
    const dy2 = y4 - y3;

    const EPSILON = 0.001;

    if (Math.abs(dx1) < EPSILON && Math.abs(dy1) < EPSILON) return false;
    if (Math.abs(dx2) < EPSILON && Math.abs(dy2) < EPSILON) return false;

    const denominator = dx1 * dy2 - dy1 * dx2;
    if (denominator === 0) return false;

    const t = ((x1 - x3) * dy2 - (y1 - y3) * dx2) / denominator;
    const u = ((x1 - x3) * dy1 - (y1 - y3) * dx1) / denominator;

    return t > EPSILON && t < (1 - EPSILON) && u > EPSILON && u < (1 - EPSILON);
}


function checkLineCollisions() {
    const playerLastSegment = player.currentLineSegments.length > 0 ? player.currentLineSegments[player.currentLineSegments.length - 1] : null;
    const aiLastSegment = ai.currentLineSegments.length > 0 ? ai.currentLineSegments[ai.currentLineSegments.length - 1] : null;

    if (playerLastSegment) {
        for (const permanentLine of allLines) {
            if (permanentLine !== playerLastSegment &&
                lineIntersect(playerLastSegment.x1, playerLastSegment.y1, playerLastSegment.x2, playerLastSegment.y2,
                              permanentLine.x1, permanentLine.y1, permanentLine.x2, permanentLine.y2)) {
                setMessage("Player crossed a permanent line! Game Over!");
                endGame(false);
                return;
            }
        }
    }

    if (aiLastSegment) {
        for (const permanentLine of allLines) {
            if (permanentLine !== aiLastSegment &&
                lineIntersect(aiLastSegment.x1, aiLastSegment.y1, aiLastSegment.x2, aiLastSegment.y2,
                              permanentLine.x1, permanentLine.y1, permanentLine.x2, permanentLine.y2)) {
                setMessage("AI crossed a permanent line! You Win!");
                endGame(true);
                return;
            }
        }
    }

    if (playerLastSegment && ai.path.length > 1) {
        for (let i = 0; i < ai.path.length - 1; i++) {
            const aiPathSegment = { x1: ai.path[i].x, y1: ai.path[i].y, x2: ai.path[i+1].x, y2: ai.path[i+1].y };
            
            if (lineIntersect(playerLastSegment.x1, playerLastSegment.y1, playerLastSegment.x2, playerLastSegment.y2,
                              aiPathSegment.x1, aiPathSegment.y1, aiPathSegment.x2, aiPathSegment.y2)) {
                setMessage("Player crossed AI's moving line! Game Over!");
                endGame(false);
                return;
            }
        }
    }

    if (aiLastSegment && player.path.length > 1) {
        for (let i = 0; i < player.path.length - 1; i++) {
            const playerPathSegment = { x1: player.path[i].x, y1: player.path[i].y, x2: player.path[i+1].x, y2: player.path[i+1].y };
            
            if (lineIntersect(aiLastSegment.x1, aiLastSegment.y1, aiLastSegment.x2, aiLastSegment.y2,
                              playerPathSegment.x1, playerPathSegment.y1, playerPathSegment.x2, playerPathSegment.y2)) {
                setMessage("AI crossed Player's moving line! You Win!");
                endGame(true);
                return;
            }
        }
    }
}


function checkGameEnd() {
    const neutralCities = cities.filter(city => city.owner === null);

    if (neutralCities.length === 0) {
        setMessage("All cities captured!");
        calculateAndCompareAreas();
    } 
    else if (player.ownedCities === 0 && ai.ownedCities > 0) {
        setMessage("You lost all your cities! Game Over!");
        endGame(false);
    } 
    else if (ai.ownedCities === 0 && player.ownedCities > 0) {
        setMessage("AI lost all its cities! You Win!");
        endGame(true);
    }
}

function calculateAndCompareAreas() {
    if (player.ownedCities > ai.ownedCities) {
        setMessage("You captured more cities! You Win!");
        endGame(true);
    } else if (ai.ownedCities > player.ownedCities) {
        setMessage("AI captured more cities! Game Over!");
        endGame(false);
    } else {
        setMessage("It's a draw! (Based on city count)");
        endGame(null);
    }
}

function endGame(playerWins = null) {
    gameRunning = false;
    gamePaused = true;

    if (playerWins === true) {
        setMessage("Game Over: Player Wins!");
    } else if (playerWins === false) {
        setMessage("Game Over: Player Loses!");
    } else {
        // Message typically set by calculateAndCompareAreas for draws or total capture
    }
    restartButton.style.display = 'block';
}


function draw() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.lineWidth = LINE_WIDTH;
    for (const line of allLines) {
        ctx.strokeStyle = line.ownerColor;
        ctx.beginPath();
        ctx.moveTo(line.x1, line.y1);
        ctx.lineTo(line.x2, line.y2);
        ctx.stroke();
    }

    ctx.strokeStyle = PLAYER_COLOR;
    ctx.beginPath();
    if (player.path.length > 0) {
        ctx.moveTo(player.path[0].x, player.path[0].y);
        for (let i = 1; i < player.path.length; i++) {
            ctx.lineTo(player.path[i].x, player.path[i].y);
        }
    }
    ctx.stroke();

    ctx.strokeStyle = AI_COLOR;
    ctx.beginPath();
    if (ai.path.length > 0) {
        ctx.moveTo(ai.path[0].x, ai.path[0].y);
        for (let i = 1; i < ai.path.length; i++) {
            ctx.lineTo(ai.path[i].x, ai.path[i].y);
        }
    }
    ctx.stroke();


    for (const city of cities) {
        city.draw(ctx);
    }

    player.draw(ctx);
    ai.draw(ctx);
}

function gameLoop() {
    if (gameRunning && !gamePaused) {
        update();
    }
    draw();
    requestAnimationFrame(gameLoop);
}

window.onload = initGame;