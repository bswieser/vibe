// /**
//  * @file ai-controller.js
//  * @description Manages the AI's state, background processing, and turn execution.
//  */
//
// export class AIController {
//     constructor() {
//         this.taskQueue = [];
//         this.strategicPlan = null; // Will be populated by background tasks
//         this.isThinking = false;
//         console.log("AI Controller initialized.");
//     }
//
//     /**
//      * Executes the next task in the queue.
//      * Called by the main game loop during idle time.
//      * @returns {boolean} - True if a task was processed, false otherwise.
//      */
//     processNextTask() {
//         if (this.taskQueue.length > 0) {
//             const task = this.taskQueue.shift();
//             task(); // Execute one unit of work
//             if (this.taskQueue.length === 0) {
//                 this.isThinking = false;
//                 console.log("AI has finished thinking.");
//             }
//             return true;
//         }
//         return false;
//     }
//
//     /**
//      * The main entry point when it becomes the AI's turn.
//      * This function now contains the more robust logic from the RC7 implementation.
//      * @param {object} gameState - The current state of the game.
//      * @returns {object} An object containing lists of commands for the main loop to execute.
//      */
//     executeTurn(gameState) {
//         console.log("AI executing turn using RC7 logic.");
//         const moveCommands = [];
//         const productionCommands = [];
//
//         // 1. Decide on city production (logic from RC7)
//         const aiCities = Object.values(gameState.cities).filter(c => c.owner === 'ai');
//         for (const city of aiCities) {
//             if (!city.productionQueue) {
//                 const choices = ['ARMY', 'FIGHTER'];
//                 if (city.isPort) choices.push('TRANSPORT', 'DESTROYER', 'SUBMARINE', 'BATTLESHIP');
//                 const choice = choices[Math.floor(Math.random() * choices.length)];
//                 productionCommands.push({ cityId: city.id, unitType: choice });
//             }
//         }
//
//         // 2. Generate move commands for each unit (logic from RC7)
//         const aiUnits = Object.values(gameState.units).filter(u => u.owner === 'ai' && u.movesRemaining > 0 && u.status !== 'sleeping');
//         const playerTargets = [
//             ...Object.values(gameState.units).filter(u => u.owner === 'player'),
//             ...Object.values(gameState.cities).filter(c => c.owner !== 'ai') // Target player and neutral cities
//         ];
//
//         if (playerTargets.length > 0) {
//             for (const unit of aiUnits) {
//                 // Find the closest target to this specific unit
//                 playerTargets.sort((a, b) => {
//                     const distA = Math.hypot(a.x - unit.x, a.y - unit.y);
//                     const distB = Math.hypot(b.x - unit.x, b.y - unit.y);
//                     return distA - distB;
//                 });
//                 const target = playerTargets[0];
//
//                 if (target) {
//                     // Check if already at target or adjacent to attack
//                     const distanceToTarget = Math.max(Math.abs(unit.x - target.x), Math.abs(unit.y - target.y));
//                     if (distanceToTarget > 1) {
//                         moveCommands.push({ unitId: unit.id, destination: { x: target.x, y: target.y } });
//                     } else {
//                         // If adjacent to a unit, the main move loop will handle combat.
//                         // If adjacent to a city, move onto it to capture.
//                         moveCommands.push({ unitId: unit.id, destination: { x: target.x, y: target.y } });
//                     }
//                 }
//             }
//         }
//
//         // 3. Schedule the next set of background calculations for the player's turn.
//         this.planNextStrategy(gameState);
//
//         return { moveCommands, productionCommands };
//     }
//
//     /**
//      * Breaks a complex task into smaller chunks and adds them to the queue.
//      * This is how the AI "thinks" in the background.
//      * @param {object} gameState - The current state of the game to analyze.
//      */
//     planNextStrategy(gameState) {
//         if (this.isThinking) return; // Don't start a new plan if already working on one.
//
//         this.isThinking = true;
//         this.strategicPlan = null; // Invalidate the old plan
//         console.log("AI is starting to think about its next strategy...");
//
//         // This background processing remains for future, more advanced AI.
//         const generations = 50;
//         let currentGeneration = 0;
//
//         const runGeneration = () => {
//             currentGeneration++;
//             if (currentGeneration < generations) {
//                 this.taskQueue.push(runGeneration);
//             } else {
//                 this.strategicPlan = {
//                     targetType: 'city',
//                     targetId: 'city_0', // Placeholder for a real calculated target
//                     requiredForce: ['ARMY', 'ARMY', 'FIGHTER']
//                 };
//             }
//         };
//         this.taskQueue.push(runGeneration);
//     }
// }

/**
 * @file ai-controller.js
 * @description Manages the AI's state, background processing, and turn execution.
 * This version uses the more robust turn logic from the RC7 base.
 */
export class AIController {
    constructor() {
        this.taskQueue = [];
        this.strategicPlan = null; // For future, more complex AI
        this.isThinking = false;
        console.log("AI Controller initialized.");
    }

    /**
     * Executes the AI's turn, generating commands for production and movement.
     * @param {object} gameState - A snapshot of the current game state (units, cities, etc.).
     * @returns {object} An object containing lists of commands for the main loop to execute.
     */
    executeTurn(gameState) {
        console.log("AI executing turn using RC7 logic.");
        const moveCommands = [];
        const productionCommands = [];

        // 1. Decide on city production.
        const aiCities = Object.values(gameState.cities).filter(c => c.owner === 'ai');
        for (const city of aiCities) {
            if (!city.productionQueue) {
                const choices = ['ARMY', 'FIGHTER'];
                if (city.isPort) choices.push('TRANSPORT', 'DESTROYER', 'SUBMARINE', 'BATTLESHIP');
                const choice = choices[Math.floor(Math.random() * choices.length)];
                productionCommands.push({ cityId: city.id, unitType: choice });
            }
        }

        // 2. Generate move commands for each unit.
        const aiUnits = Object.values(gameState.units).filter(u => u.owner === 'ai' && u.movesRemaining > 0 && u.status !== 'sleeping' && u.status !== 'transported');
        const playerTargets = [
            ...Object.values(gameState.units).filter(u => u.owner === 'player'),
            ...Object.values(gameState.cities).filter(c => c.owner !== 'ai') // Target player and neutral cities
        ];

        if (playerTargets.length > 0) {
            for (const unit of aiUnits) {
                if (!gameState.units[unit.id]) continue; // Check if unit still exists

                // Find the closest target to this specific unit
                playerTargets.sort((a, b) =>
                    (Math.hypot(a.x - unit.x, a.y - unit.y)) - (Math.hypot(b.x - unit.x, b.y - unit.y))
                );
                const target = playerTargets[0];

                if (target) {
                    // Issue a move command towards the target. The game engine will handle the pathfinding and execution.
                    moveCommands.push({ unitId: unit.id, destination: { x: target.x, y: target.y } });
                }
            }
        }

        // 3. (Future) Schedule background thinking tasks.
        this.planNextStrategy(gameState);

        return { moveCommands, productionCommands };
    }

    /**
     * Placeholder for future asynchronous, complex AI planning that can occur during the player's turn.
     * @param {object} gameState - The current state of the game to analyze.
     */
    planNextStrategy(gameState) {
        if (this.isThinking) return;
        this.isThinking = true;
        this.strategicPlan = null;

        // This is a stub for future implementation. It simulates thinking without blocking the game.
        setTimeout(() => {
            this.strategicPlan = { targetType: 'city', targetId: 'city_0', requiredForce: ['ARMY', 'FIGHTER'] };
            this.isThinking = false;
        }, 1000);
    }
}
