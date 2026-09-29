// Constants
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;
const CITY_RADIUS = 10;
const PLAYER_COLOR = 'blue';
const AI_COLOR = 'red';
const NEUTRAL_COLOR = 'gray';
const PLAYER_SPEED = 2; // Pixels per frame
const AI_SPEED = 1.5; // Pixels per frame (slightly slower AI)
const INITIAL_CITIES = 5;
const CITIES_PER_LEVEL = 2;
const LINE_WIDTH = 3;

// Game State Variables
let canvas, ctx;
let cities = [];
let player;
let ai;
let gameLevel = 1;
let gameRunning = false;
let playerLines = []; // Array of line segments {x1, y1, x2, y2}
let aiLines = [];     // Array of line segments {x1, y1, x2, y2}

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

class Player {
    constructor(x, y, color, speed) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.speed = speed;
        this.targetCity = null;
        this.path = []; // Array of points [x, y]
        this.ownedCities = 0;
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, CITY_RADIUS / 2, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
    }

    update(lines) {
        if (this.targetCity) {
            const dx = this.targetCity.x - this.x;
            const dy = this.targetCity.y - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < this.speed) {
                // Reached the city
                this.x = this.targetCity.x;
                this.y = this.targetCity.y;
                this.path.push({ x: this.x, y: this.y });
                this.handleCityArrival();
            } else {
                const ratio = this.speed / distance;
                const newX = this.x + dx * ratio;
                const newY = this.y + dy * ratio;

                // Add line segment
                if (this.path.length > 0) {
                    const lastPoint = this.path[this.path.length - 1];
                    lines.push({ x1: lastPoint.x, y1: lastPoint.y, x2: newX, y2: newY });
                }
                this.path.push({ x: newX, y: newY });
                this.x = newX;
                this.y = newY;
            }
        }
    }

    handleCityArrival() {
        if (this.targetCity.owner === null) {
            this.targetCity.owner = (this === player) ? 'player' : 'ai';
            this.targetCity.color = this.color;
            this.ownedCities++;
            updateGameInfo();
            // AI will re-run GA here
            if (this === ai) {
                console.log("AI reached city, re-evaluating path.");
                ai.findNextCity();
            }
        } else if (this.targetCity.owner === (this === player ? 'ai' : 'player')) {
            // Reached an opponent's city - this is a loss condition in some interpretations
            // For now, let's just say they can't capture it.
            // If the objective is to "not visit a city owned by another player" then this is a loss.
            console.log(`${(this === player ? 'Player' : 'AI')} entered opponent's city - Game Over?`);
            setMessage("You entered an opponent's city! Game Over!");
            endGame(false); // Player loses
            return; // Stop further processing
        }

        this.targetCity = null; // Clear target
        // Trim the path to just the line segments connecting owned cities for area calculation
        // This part needs to be fleshed out later for the polygon logic
    }

    setTarget(city) {
        this.targetCity = city;
        this.path = [{ x: this.x, y: this.y }]; // Start new path segment
    }
}

// AI Player specific extension
class AIPlayer extends Player {
    constructor(x, y, color, speed) {
        super(x, y, color, speed);
        this.populationSize = 50;
        this.mutationRate = 0.1;
        this.generations = 20; // Number of GA iterations per decision
    }

    // Main AI decision making
    findNextCity() {
        const neutralCities = cities.filter(city => city.owner === null);
        if (neutralCities.length === 0) {
            console.log("No neutral cities left for AI.");
            return;
        }

        if (neutralCities.length === 1) {
            this.setTarget(neutralCities[0]);
            return;
        }

        // Genetic Algorithm logic to find the best next city
        const bestPath = this.runGeneticAlgorithm(neutralCities);
        if (bestPath && bestPath.length > 0) {
            this.setTarget(bestPath[0]); // Set the first city in the optimal path as target
        }
    }

    runGeneticAlgorithm(availableCities) {
        let population = this.initializePopulation(availableCities);

        for (let gen = 0; gen < this.generations; gen++) {
            // Evaluate fitness of each chromosome
            const fitnessScores = population.map(chromosome => this.calculateFitness(chromosome));

            // Selection (e.g., tournament selection, roulette wheel)
            const selected = this.selectParents(population, fitnessScores);

            // Crossover and Mutation to create next generation
            const newPopulation = [];
            for (let i = 0; i < this.populationSize; i += 2) {
                if (selected[i] && selected[i + 1]) {
                    const [child1, child2] = this.crossover(selected[i], selected[i + 1]);
                    newPopulation.push(this.mutate(child1, availableCities));
                    newPopulation.push(this.mutate(child2, availableCities));
                }
            }
            population = newPopulation.slice(0, this.populationSize); // Ensure population size
        }

        // Find the best chromosome (path)
        let bestChromosome = null;
        let bestFitness = Infinity;
        for (const chromosome of population) {
            const fitness = this.calculateFitness(chromosome);
            if (fitness < bestFitness) {
                bestFitness = fitness;
                bestChromosome = chromosome;
            }
        }

        // Convert the chromosome (city indices) back to city objects
        return bestChromosome ? bestChromosome.map(index => availableCities[index]) : null;
    }

    initializePopulation(availableCities) {
        const population = [];
        for (let i = 0; i < this.populationSize; i++) {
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

    calculateFitness(chromosome) {
        let totalDistance = 0;
        let currentX = this.x;
        let currentY = this.y;

        // Simulate the path to calculate distance and check for line collisions
        // This is a simplified check. A more robust GA would need to check
        // for collisions with *all* existing lines (player and AI) at each step.
        // For now, we'll just calculate distance and assume the path is valid
        // until a real collision is detected during game update.
        // A more accurate fitness would involve checking against a *simulated* game state.

        for (const cityIndex of chromosome) {
            const targetCity = cities.find(c => c.owner === null && c.x === cities[cityIndex].x && c.y === cities[cityIndex].y); // Ensure we target an available city
            if (targetCity) {
                const dist = Math.sqrt(Math.pow(targetCity.x - currentX, 2) + Math.pow(targetCity.y - currentY, 2));
                totalDistance += dist;
                currentX = targetCity.x;
                currentY = targetCity.y;

                // Check for line crossing penalty (simplified for GA)
                // This is difficult to do accurately without a full game simulation.
                // A simpler penalty might be a very large number if a line *would* be crossed.
                // For now, we'll rely on the game loop to detect the actual loss.
                // If we want to integrate it here, we'd need to simulate line segments.
            }
        }
        return totalDistance;
    }

    selectParents(population, fitnessScores) {
        const selected = [];
        // Example: Tournament selection
        const tournamentSize = 5;
        for (let i = 0; i < this.populationSize; i++) {
            let bestIndex = -1;
            let bestFitness = Infinity;
            for (let j = 0; j < tournamentSize; j++) {
                const randomIndex = Math.floor(Math.random() * population.length);
                if (fitnessScores[randomIndex] < bestFitness) {
                    bestFitness = fitnessScores[randomIndex];
                    bestIndex = randomIndex;
                }
            }
            selected.push(population[bestIndex]);
        }
        return selected;
    }

    crossover(parent1, parent2) {
        // Example: Order Crossover (OX1) for permutations
        const start = Math.floor(Math.random() * parent1.length);
        const end = Math.floor(Math.random() * parent1.length);
        const [s, e] = [Math.min(start, end), Math.max(start, end)];

        const child1 = new Array(parent1.length).fill(null);
        const child2 = new Array(parent2.length).fill(null);

        // Copy segment from parents
        for (let i = s; i <= e; i++) {
            child1[i] = parent1[i];
            child2[i] = parent2[i];
        }

        // Fill remaining genes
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

    mutate(chromosome, availableCities) {
        if (Math.random() < this.mutationRate) {
            // Swap two cities in the path
            const index1 = Math.floor(Math.random() * chromosome.length);
            const index2 = Math.floor(Math.random() * chromosome.length);
            [chromosome[index1], chromosome[index2]] = [chromosome[index2], chromosome[index1]];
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

    canvas.addEventListener('click', handleCanvasClick);

    resetGame();
    gameRunning = true;
    gameLoop();
}

function resetGame() {
    cities = [];
    playerLines = [];
    aiLines = [];
    gameLevel = 1;

    generateCities(INITIAL_CITIES);
    placePlayers();
    updateGameInfo();
    setMessage("Click on a city to move!");

    // Initial AI decision
    ai.findNextCity();
}

function generateCities(numCities) {
    for (let i = 0; i < numCities; i++) {
        let x, y;
        let validPosition = false;
        while (!validPosition) {
            x = Math.random() * (CANVAS_WIDTH - CITY_RADIUS * 4) + CITY_RADIUS * 2;
            y = Math.random() * (CANVAS_HEIGHT - CITY_RADIUS * 4) + CITY_RADIUS * 2;
            validPosition = true;
            // Ensure cities don't overlap too much
            for (const city of cities) {
                const dist = Math.sqrt(Math.pow(city.x - x, 2) + Math.pow(city.y - y, 2));
                if (dist < CITY_RADIUS * 4) { // Minimum distance between cities
                    validPosition = false;
                    break;
                }
            }
        }
        cities.push(new City(x, y));
    }
}

function placePlayers() {
    // Randomly select two distinct neutral cities for player and AI start
    const neutralCities = cities.filter(city => city.owner === null);
    if (neutralCities.length < 2) {
        console.error("Not enough neutral cities to place players!");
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
    document.getElementById('level').textContent = gameLevel;
    document.getElementById('playerCities').textContent = player.ownedCities;
    document.getElementById('aiCities').textContent = ai.ownedCities;
}

function setMessage(msg) {
    document.getElementById('message').textContent = msg;
}

function handleCanvasClick(event) {
    if (!gameRunning) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;

    for (const city of cities) {
        const dist = Math.sqrt(Math.pow(city.x - mouseX, 2) + Math.pow(city.y - mouseY, 2));
        if (dist < CITY_RADIUS) {
            // Clicked on a city
            if (city.owner === null) {
                player.setTarget(city);
                setMessage("Moving to city...");
            } else if (city.owner === 'player') {
                setMessage("You already own this city!");
            } else if (city.owner === 'ai') {
                // Losing condition if player tries to go to an AI owned city
                setMessage("You cannot enter an opponent's city! Game Over!");
                endGame(false);
            }
            break;
        }
    }
}

function update() {
    if (!gameRunning) return;

    player.update(playerLines);
    ai.update(aiLines);

    checkLineCollisions();
    checkGameEnd();
}

// Basic line segment intersection check (adapted from Stack Overflow)
function lineIntersect(x1, y1, x2, y2, x3, y3, x4, y4) {
    const denominator = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (denominator === 0) return false; // Lines are parallel or collinear

    const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denominator;
    const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denominator;

    return t > 0 && t < 1 && u > 0 && u < 1;
}

function checkLineCollisions() {
    // Player collision with AI lines
    const playerCurrentLine = player.path.length > 1 ? {
        x1: player.path[player.path.length - 2].x,
        y1: player.path[player.path.length - 2].y,
        x2: player.path[player.path.length - 1].x,
        y2: player.path[player.path.length - 1].y
    } : null;

    if (playerCurrentLine) {
        for (const line of aiLines) {
            if (lineIntersect(playerCurrentLine.x1, playerCurrentLine.y1, playerCurrentLine.x2, playerCurrentLine.y2,
                              line.x1, line.y1, line.x2, line.y2)) {
                setMessage("Player crossed AI's line! Game Over!");
                endGame(false); // Player loses
                return;
            }
        }
    }

    // AI collision with Player lines
    const aiCurrentLine = ai.path.length > 1 ? {
        x1: ai.path[ai.path.length - 2].x,
        y1: ai.path[ai.path.length - 2].y,
        x2: ai.path[ai.path.length - 1].x,
        y2: ai.path[ai.path.length - 1].y
    } : null;

    if (aiCurrentLine) {
        for (const line of playerLines) {
            if (lineIntersect(aiCurrentLine.x1, aiCurrentLine.y1, aiCurrentLine.x2, aiCurrentLine.y2,
                              line.x1, line.y1, line.x2, line.y2)) {
                setMessage("AI crossed player's line! You Win!");
                endGame(true); // Player wins
                return;
            }
        }
    }

    // Self-collision check (more complex: player path with its *earlier* path segments, similarly for AI)
    // This needs to be careful not to detect collision with the immediately preceding segment.
    // For player self-collision
    if (player.path.length > 2) {
        const lastSegment = {
            x1: player.path[player.path.length - 2].x,
            y1: player.path[player.path.length - 2].y,
            x2: player.path[player.path.length - 1].x,
            y2: player.path[player.path.length - 1].y
        };
        for (let i = 0; i < player.path.length - 3; i++) { // Avoid checking last two segments
            const segment = {
                x1: player.path[i].x,
                y1: player.path[i].y,
                x2: player.path[i+1].x,
                y2: player.path[i+1].y
            };
            if (lineIntersect(lastSegment.x1, lastSegment.y1, lastSegment.x2, lastSegment.y2,
                              segment.x1, segment.y1, segment.x2, segment.y2)) {
                setMessage("Player crossed their own line! Game Over!");
                endGame(false);
                return;
            }
        }
    }

    // For AI self-collision
    if (ai.path.length > 2) {
        const lastSegment = {
            x1: ai.path[ai.path.length - 2].x,
            y1: ai.path[ai.path.length - 2].y,
            x2: ai.path[ai.path.length - 1].x,
            y2: ai.path[ai.path.length - 1].y
        };
        for (let i = 0; i < ai.path.length - 3; i++) {
            const segment = {
                x1: ai.path[i].x,
                y1: ai.path[i].y,
                x2: ai.path[i+1].x,
                y2: ai.path[i+1].y
            };
            if (lineIntersect(lastSegment.x1, lastSegment.y1, lastSegment.x2, lastSegment.y2,
                              segment.x1, segment.y1, segment.x2, segment.y2)) {
                setMessage("AI crossed its own line! You Win!");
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
        calculateAndCompareAreas(); // Determine winner based on area
        endGame();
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
    if (player.ownedCities > ai.ownedCities) {
        setMessage("You captured more cities! You Win!");
    } else if (ai.ownedCities > player.ownedCities) {
        setMessage("AI captured more cities! Game Over!");
    } else {
        setMessage("It's a draw! (Based on city count)");
    }
}

function endGame(playerWins = null) {
    gameRunning = false;
    if (playerWins === true) {
        setMessage("Game Over: Player Wins!");
    } else if (playerWins === false) {
        setMessage("Game Over: Player Loses!");
    } else {
        // Case where all cities are captured, handled by calculateAndCompareAreas
    }
    // Optionally, add a "Play Again" button
}


function draw() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Draw lines
    ctx.lineWidth = LINE_WIDTH;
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

    // Draw cities
    for (const city of cities) {
        city.draw(ctx);
    }

    // Draw players
    player.draw(ctx);
    ai.draw(ctx);
}

function gameLoop() {
    update();
    draw();
    if (gameRunning) {
        requestAnimationFrame(gameLoop);
    }
}

// Initialize the game when the DOM is loaded
window.onload = initGame;