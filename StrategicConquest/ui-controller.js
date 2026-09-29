// This is the main UI Controller. It imports the game engine and connects it to the HTML document.
import {
    gameMap, cities, units, WORLD_WIDTH_TILES, WORLD_HEIGHT_TILES, currentPlayer,
    currentDay, selectedUnitId, selectedCityId, gameRunning, UNIT_TYPES_CONFIG,
    TERRAIN_TYPES, initializeNewGame, endTurn, aiTurn, executeMove,
    setSelectedUnit, setSelectedCity, clearSelection, setUnitDestination,
    setCityProduction, sleepUnit, wakeUnit, cancelUnitDestination, haltProduction,
    loadTransport, unloadTransport, getPath, getDistance, isFriendlyDestroyerAdjacent,
    checkWinCondition, _applyProductionChange as forceProductionChange
} from './game-engine.js';


// --- UI STATE & CONSTANTS ---
let dom = {};
let mapCanvas, mapCtx, minimapCanvas, minimapCtx, viewportContainer;
let loadedSprites = {};
let lastClickedTile = { x: null, y: null };
let lastSelectedIdleUnitIndex = -1;
let pieceInfoModalUnits = [], pieceInfoModalIndex = 0;
let pendingProductionChange = { cityId: null, unitType: null };

let viewportWorldX = 0, viewportWorldY = 0, currentZoomFactor = 1.0;
let isDraggingHScroll = false, isDraggingVScroll = false;
let scrollThumbDragStartX, scrollThumbDragStartY, initialViewportWorldX_scroll, initialViewportWorldY_scroll;
let isMouseDownOnMap = false, isMapPanning = false, isMinimapPanning = false, isActuallyDraggingUnit = false, isDraggingStack = false;
let panStartX, panStartY, initialPanViewportX, initialPanViewportY;
let draggedUnitId = null, unitDragCurrentMouseMapCoords = null;
let offscreenMinimapCanvas, offscreenMinimapCtx;

const TILE_SIZE = 20;
const MIN_ZOOM = 0.5, MAX_ZOOM = 3.0;
const DRAG_THRESHOLD = 5;
const EDGE_SCROLL_MARGIN = 40;
const EDGE_SCROLL_SPEED = 10;
const BATTLE_FLASH_DURATION = 500;
const SPRITE_PATHS = { ARMY: 'army.png', FIGHTER: 'fighter.png', TRANSPORT: 'transport.png', CARRIER: 'carrier.png', SUBMARINE: 'submarine.png', DESTROYER: 'destroyer.png', BATTLESHIP:'battleship.png', BOMBER: 'bomber.png', LAND: 'land.png', WATER: 'water.png', CITY: 'city.png' };

// --- INITIALIZATION ---
window.onload = function() {
    queryAllDOMElements();
    setupInitialUI();
    addEventListeners();
    handlePresetChange();
};

function queryAllDOMElements() {
    const ids = ['gameContainer', 'topBar', 'bottomBar', 'mapAndControlsContainer', 'viewportContainer', 'mapCanvas', 'minimapCanvas', 'hScrollbarContainer', 'vScrollbarContainer', 'dummyWidget', 'hLeftArrow', 'hRightArrow', 'hTrack', 'hThumb', 'vUpArrow', 'vDownArrow', 'vTrack', 'vThumb', 'zoomControlContainer', 'zoomSlider', 'zoomValueLabel', 'dayCounter', 'turnPlayer', 'playerCityCount', 'aiCityCount', 'nextUnitButton', 'cityListButton', 'endTurnButton', 'saveGameButton', 'loadGameButton', 'selectionInfoPanel', 'selectedUnitInfo', 'selectedCityInfo', 'tileInfo', 'actionsPanel', 'unitActions', 'cityActions', 'sleepButton', 'wakeButton', 'loadTransportButton', 'unloadTransportButton', 'cancelDestinationButton', 'openProductionModalButton', 'messageLogPanel', 'messageLog', 'productionModal', 'productionCityName', 'productionList', 'currentProductionInfo', 'haltProductionButton', 'closeProductionModalButton', 'confirmProductionChangeModal', 'confirmProductionChangeText', 'cancelProductionChangeButton', 'confirmProductionChangeButton', 'gameOverModal', 'gameOverMessage', 'restartGameButton', 'cityListModal', 'cityListTableBody', 'closeCityListModalButton', 'pieceInfoModal', 'pieceInfoContent', 'prevPieceButton', 'closePieceInfoModalButton', 'nextPieceButton', 'startupModal', 'mapPreset', 'mapSize', 'landRatio', 'landRatioValue', 'numIslands', 'difficultyRange', 'difficultyValue', 'cityDensity', 'startGameButton'];
    ids.forEach(id => {
        const element = document.getElementById(id);
        if (element) {
            dom[id] = element;
        }
    });
    mapCanvas = dom.mapCanvas;
    mapCtx = mapCanvas.getContext('2d');
    minimapCanvas = dom.minimapCanvas;
    minimapCtx = minimapCanvas.getContext('2d');
    viewportContainer = dom.viewportContainer;
}

function setupInitialUI() {
    dom.saveGameButton.disabled = true;
    dom.loadGameButton.disabled = true;
    dom.zoomSlider.min = MIN_ZOOM * 100;
    dom.zoomSlider.max = MAX_ZOOM * 100;
    dom.zoomSlider.value = currentZoomFactor * 100;
    dom.zoomValueLabel.textContent = currentZoomFactor.toFixed(2) + "x";
}

async function initializeNewGameWithUI() {
    dom.startupModal.classList.add('hidden');
    logMessage("---------------------------------", "system", true);
    logMessage("Starting new game...");
    await preloadSprites();

    const mapOptions = {
        mapSize: parseInt(dom.mapSize.value),
        numIslands: parseInt(dom.numIslands.value),
        landRatio: parseInt(dom.landRatio.value) / 100,
        cityDensity: parseInt(dom.cityDensity.value),
        playerCount: 2,
        seedAdherence: 0.5,
        difficulty: parseInt(dom.difficultyRange.value),
    };

    const startCoords = initializeNewGame(mapOptions);
    dom.minimapCanvas.classList.remove('hidden');

    const minimapSize = Math.min(200, WORLD_WIDTH_TILES * 2);
    dom.minimapCanvas.width = minimapSize;
    dom.minimapCanvas.height = minimapSize * (WORLD_HEIGHT_TILES / WORLD_WIDTH_TILES);
    preRenderMinimapBackground();

    if (startCoords) centerViewOn(startCoords.x, startCoords.y);
    handleResize();
    updateUI();
    logMessage(`Game started. Difficulty: ${mapOptions.difficulty}. Player turn.`);
    gameLoop();
}

function gameLoop() {
    if (!gameRunning) return;
    redrawAll();
    requestAnimationFrame(gameLoop);
}

async function handleEndTurn() {
    if (!gameRunning || currentPlayer !== 'player') return;
    logMessage(`Player ends turn.`);
    await endTurn();
    updateUI();
    redrawAll();

    logMessage("AI is thinking...", 'ai');
    setTimeout(async () => {
        await aiTurn();
        const winMessage = checkWinCondition();
        if (winMessage) {
            gameOver(winMessage);
        } else {
            updateUI();
            redrawAll();
            selectNextIdlePlayerUnit();
            logMessage("Player's turn.");
        }
    }, 250);
}

function redrawAll() {
    if (!gameRunning || !mapCtx) return;
    requestAnimationFrame(() => {
        drawMap();
        if (offscreenMinimapCanvas) drawMinimap();
        updateScrollbarThumbs();
    });
}

function drawMap() {
    if (!mapCtx || !gameMap || gameMap.length === 0) return;
    mapCtx.clearRect(0, 0, mapCanvas.width, mapCanvas.height);
    const onScreenTileSize = TILE_SIZE * currentZoomFactor;
    const startTileX = Math.floor(viewportWorldX / TILE_SIZE);
    const endTileX = Math.ceil((viewportWorldX + mapCanvas.width / currentZoomFactor) / TILE_SIZE);
    const startTileY = Math.floor(viewportWorldY / TILE_SIZE);
    const endTileY = Math.ceil((viewportWorldY + mapCanvas.height / currentZoomFactor) / TILE_SIZE);

    for (let ty = startTileY; ty < endTileY; ty++) {
        for (let tx = startTileX; tx < endTileX; tx++) {
            if (tx < 0 || tx >= WORLD_WIDTH_TILES || ty < 0 || ty >= WORLD_HEIGHT_TILES) continue;
            const gameTile = gameMap[ty][tx];
            const tileScreenX = (tx * TILE_SIZE - viewportWorldX) * currentZoomFactor;
            const tileScreenY = (ty * TILE_SIZE - viewportWorldY) * currentZoomFactor;

            if (!gameTile.exploredByPlayer) {
                mapCtx.fillStyle = '#1a202c';
                mapCtx.fillRect(Math.floor(tileScreenX), Math.floor(tileScreenY), Math.ceil(onScreenTileSize), Math.ceil(onScreenTileSize));
            } else {
                const terrainSprite = gameTile.terrain === TERRAIN_TYPES.WATER ? loadedSprites.WATER : loadedSprites.LAND;
                if (terrainSprite) mapCtx.drawImage(terrainSprite, Math.floor(tileScreenX), Math.floor(tileScreenY), Math.ceil(onScreenTileSize), Math.ceil(onScreenTileSize));
                if (gameTile.cityId && cities[gameTile.cityId]) {
                    const city = cities[gameTile.cityId];
                    if (loadedSprites.CITY) mapCtx.drawImage(loadedSprites.CITY, Math.floor(tileScreenX), Math.floor(tileScreenY), Math.ceil(onScreenTileSize), Math.ceil(onScreenTileSize));
                    let cityOverlayColor = 'rgba(160, 174, 192, 0.5)';
                    if (city.owner === 'player') cityOverlayColor = 'rgba(104, 211, 145, 0.5)';
                    else if (city.owner === 'ai') cityOverlayColor = 'rgba(245, 101, 101, 0.5)';
                    mapCtx.fillStyle = cityOverlayColor;
                    mapCtx.fillRect(Math.floor(tileScreenX), Math.floor(tileScreenY), Math.ceil(onScreenTileSize), Math.ceil(onScreenTileSize));
                }
            }
        }
    }

    for (let ty = startTileY; ty < endTileY; ty++) {
        for (let tx = startTileX; tx < endTileX; tx++) {
            if (tx < 0 || tx >= WORLD_WIDTH_TILES || ty < 0 || ty >= WORLD_HEIGHT_TILES || !gameMap[ty][tx].exploredByPlayer) continue;
            const tileScreenX = (tx * TILE_SIZE - viewportWorldX) * currentZoomFactor;
            const tileScreenY = (ty * TILE_SIZE - viewportWorldY) * currentZoomFactor;
            const unitsToDisplay = gameMap[ty][tx].units.map(uid => units[uid]).filter(u => u && u.status !== 'transported');

            if (unitsToDisplay.length > 0) {
                const unitToDisplay = unitsToDisplay[0];
                if (unitToDisplay.type === 'SUBMARINE' && unitToDisplay.owner !== 'player' && !isFriendlyDestroyerAdjacent(tx, ty)) continue;

                const sprite = loadedSprites[unitToDisplay.type];
                if (sprite) mapCtx.drawImage(sprite, Math.floor(tileScreenX), Math.floor(tileScreenY), Math.ceil(onScreenTileSize), Math.ceil(onScreenTileSize));

                if (unitsToDisplay.length > 1) {
                    mapCtx.fillStyle = "rgba(0,0,0,0.7)";
                    mapCtx.fillRect(Math.floor(tileScreenX + onScreenTileSize * 0.6), Math.floor(tileScreenY + onScreenTileSize * 0.05), Math.ceil(onScreenTileSize * 0.35), Math.ceil(onScreenTileSize * 0.3));
                    mapCtx.fillStyle = "white"; mapCtx.font = `${Math.ceil(onScreenTileSize * 0.3)}px Arial`;
                    mapCtx.textAlign = 'right'; mapCtx.textBaseline = 'top';
                    mapCtx.fillText(`+${unitsToDisplay.length - 1}`, tileScreenX + onScreenTileSize * 0.95, tileScreenY + onScreenTileSize * 0.1);
                }
                if (unitToDisplay.cargo.length > 0) {
                    mapCtx.fillStyle = "rgba(67, 56, 202, 0.8)";
                    mapCtx.fillRect(Math.floor(tileScreenX + onScreenTileSize * 0.05), Math.floor(tileScreenY + onScreenTileSize * 0.05), Math.ceil(onScreenTileSize *0.35), Math.ceil(onScreenTileSize *0.3));
                    mapCtx.fillStyle = "white"; mapCtx.font = `${Math.ceil(onScreenTileSize * 0.3)}px Arial`;
                    mapCtx.textAlign = 'left'; mapCtx.textBaseline = 'top';
                    mapCtx.fillText(`${unitToDisplay.cargo.length}`, tileScreenX + onScreenTileSize * 0.1, tileScreenY + onScreenTileSize * 0.1);
                }
            }
            if ((selectedUnitId && units[selectedUnitId]?.x === tx && units[selectedUnitId]?.y === ty) || (selectedCityId && cities[selectedCityId]?.x === tx && cities[selectedCityId]?.y === ty)) {
                mapCtx.strokeStyle = 'yellow';
                mapCtx.lineWidth = currentZoomFactor > 1 ? 2 : 1;
                mapCtx.strokeRect(Math.floor(tileScreenX) + 1, Math.floor(tileScreenY) + 1, Math.ceil(onScreenTileSize) - 2, Math.ceil(onScreenTileSize) - 2);
            }
        }
    }

    const selectedUnitObj = units[selectedUnitId];
    if (selectedUnitObj && selectedUnitObj.destination) {
        drawMovementLine(selectedUnitObj.x, selectedUnitObj.y, selectedUnitObj.destination.x, selectedUnitObj.destination.y, 'rgba(59, 130, 246, 0.8)', [4, 8]);
    }

    if (isActuallyDraggingUnit && draggedUnitId && units[draggedUnitId] && unitDragCurrentMouseMapCoords) {
        const unit = units[draggedUnitId];
        drawMovementLine(unit.x, unit.y, unitDragCurrentMouseMapCoords.x, unitDragCurrentMouseMapCoords.y, 'rgba(255, 255, 0, 0.7)', [5, 5]);
    }
}

function drawMovementLine(startX, startY, endX, endY, color, dashes) {
    const startPixelX = ((startX * TILE_SIZE + TILE_SIZE / 2) - viewportWorldX) * currentZoomFactor;
    const startPixelY = ((startY * TILE_SIZE + TILE_SIZE / 2) - viewportWorldY) * currentZoomFactor;
    const endPixelX = ((endX * TILE_SIZE + TILE_SIZE / 2) - viewportWorldX) * currentZoomFactor;
    const endPixelY = ((endY * TILE_SIZE + TILE_SIZE / 2) - viewportWorldY) * currentZoomFactor;
    mapCtx.beginPath();
    mapCtx.moveTo(startPixelX, startPixelY);
    mapCtx.lineTo(endPixelX, endPixelY);
    mapCtx.strokeStyle = color;
    mapCtx.lineWidth = 2;
    mapCtx.setLineDash(dashes);
    mapCtx.stroke();
    mapCtx.setLineDash([]);

    const dist = getDistance(startX, startY, endX, endY);
    if (dist > 0) {
        const midX = (startPixelX + endPixelX) / 2;
        const midY = (startPixelY + endPixelY) / 2;
        mapCtx.fillStyle = 'black';
        mapCtx.font = `bold ${Math.max(10, Math.ceil(TILE_SIZE * currentZoomFactor * 0.45))}px Arial`;
        mapCtx.textAlign = 'center';
        mapCtx.textBaseline = 'bottom';
        mapCtx.fillText(dist.toString(), midX + 1, midY - 4);
        mapCtx.fillStyle = 'yellow';
        mapCtx.fillText(dist.toString(), midX, midY - 5);
    }
}

function updateUI() {
    if (!gameRunning) return;
    dom.dayCounter.textContent = currentDay;
    dom.turnPlayer.textContent = currentPlayer === 'player' ? "Player" : "AI";
    dom.playerCityCount.textContent = Object.values(cities).filter(c => c.owner === 'player').length;
    dom.aiCityCount.textContent = Object.values(cities).filter(c => c.owner === 'ai').length;

    dom.selectedUnitInfo.classList.add('hidden');
    dom.selectedCityInfo.classList.add('hidden');
    dom.unitActions.classList.add('hidden');
    dom.cityActions.classList.add('hidden');

    const selectedUnitObj = units[selectedUnitId];
    const selectedCityObj = cities[selectedCityId];

    if (selectedUnitObj) {
        const config = UNIT_TYPES_CONFIG[selectedUnitObj.type];
        let info = `<b>${config.name} (#${selectedUnitObj.id})</b><br>Str: ${selectedUnitObj.currentStrength}/${config.strength} | Moves: ${selectedUnitObj.movesRemaining}/${config.maxMoves}<br>`;
        if (config.isAir) info += `Fuel: ${selectedUnitObj.fuelRemaining}/${config.maxFuel}<br>`;
        if (selectedUnitObj.destination) info += `Dest: (${selectedUnitObj.destination.x},${selectedUnitObj.destination.y})<br>`;
        if (selectedUnitObj.cargo?.length > 0) info += `Cargo: ${selectedUnitObj.cargo.length}/${config.cargoCapacity}<br>`;
        info += `Status: ${selectedUnitObj.status}`;
        if (selectedUnitObj.crippled) info += ' (Crippled)';
        if (selectedUnitObj.status === 'transported') info += ` on #${selectedUnitObj.transportedBy}`;
        dom.selectedUnitInfo.innerHTML = info;
        dom.selectedUnitInfo.classList.remove('hidden');

        if (selectedUnitObj.owner === 'player' && currentPlayer === 'player') {
            dom.unitActions.classList.remove('hidden');
            dom.sleepButton.classList.toggle('hidden', selectedUnitObj.status === 'sleeping');
            dom.wakeButton.classList.toggle('hidden', selectedUnitObj.status !== 'sleeping');
            dom.cancelDestinationButton.classList.toggle('hidden', !selectedUnitObj.destination);
            const isTransport = config.cargoCapacity > 0;
            dom.loadTransportButton.classList.toggle('hidden', !isTransport);
            dom.unloadTransportButton.classList.toggle('hidden', !(isTransport && selectedUnitObj.cargo.length > 0));
        }
    } else if (selectedCityObj) {
        let productionText = "Idle";
        if (selectedCityObj.productionQueue) {
            const config = UNIT_TYPES_CONFIG[selectedCityObj.productionQueue.type];
            productionText = `Producing: ${config.name} (${selectedCityObj.productionProgress}/${config.cost} days)`;
        }
        dom.selectedCityInfo.innerHTML = `<b>${selectedCityObj.name} (${selectedCityObj.owner})</b><br>Port: ${selectedCityObj.isPort ? 'Yes' : 'No'}<br>${productionText}`;
        dom.selectedCityInfo.classList.remove('hidden');
        if (selectedCityObj.owner === 'player' && currentPlayer === 'player') {
            dom.cityActions.classList.remove('hidden');
        }
    }
}

function addEventListeners() {
    dom.startGameButton.onclick = initializeNewGameWithUI;
    dom.endTurnButton.addEventListener('click', handleEndTurn);
    dom.restartGameButton.onclick = () => { dom.gameOverModal.classList.add('hidden'); dom.startupModal.classList.remove('hidden'); };
    dom.mapPreset.onchange = handlePresetChange;
    dom.landRatio.oninput = () => dom.landRatioValue.textContent = dom.landRatio.value;
    dom.difficultyRange.oninput = () => dom.difficultyValue.textContent = dom.difficultyRange.value;

    mapCanvas.addEventListener('mousedown', handleMapMouseDown);
    mapCanvas.addEventListener('dblclick', handleTileDoubleClick);
    mapCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mousemove', handleGlobalMouseMove);
    document.addEventListener('mouseup', handleGlobalMouseUp);
    document.addEventListener('keydown', handleKeyDown);

    window.addEventListener('resize', handleResize);
    dom.hLeftArrow.addEventListener('click', () => scrollMap(-TILE_SIZE, 0));
    dom.hRightArrow.addEventListener('click', () => scrollMap(TILE_SIZE, 0));
    dom.vUpArrow.addEventListener('click', () => scrollMap(0, -TILE_SIZE));
    dom.vDownArrow.addEventListener('click', () => scrollMap(0, TILE_SIZE));
    dom.hTrack.addEventListener('mousedown', handleTrackClick);
    dom.vTrack.addEventListener('mousedown', handleTrackClick);
    dom.hThumb.addEventListener('mousedown', handleThumbMouseDown);
    dom.vThumb.addEventListener('mousedown', handleThumbMouseDown);
    dom.zoomSlider.addEventListener('input', (e) => applyZoom(parseFloat(e.target.value) / 100));
    mapCanvas.addEventListener('wheel', handleMouseWheelZoom, { passive: false });
    minimapCanvas.addEventListener('mousedown', handleMinimapMouseDown);

    dom.cityListButton.addEventListener('click', openCityListModal);
    dom.closeCityListModalButton.addEventListener('click', () => dom.cityListModal.classList.add('hidden'));
    dom.openProductionModalButton.addEventListener('click', openProductionModal);
    dom.closeProductionModalButton.addEventListener('click', () => dom.productionModal.classList.add('hidden'));
    dom.haltProductionButton.addEventListener('click', handleHaltProduction);
    dom.cancelProductionChangeButton.addEventListener('click', () => dom.confirmProductionChangeModal.classList.add('hidden'));
    dom.confirmProductionChangeButton.addEventListener('click', confirmProductionChange);
    dom.closePieceInfoModalButton.addEventListener('click', () => dom.pieceInfoModal.classList.add('hidden'));
    dom.prevPieceButton.addEventListener('click', () => displayPieceInfo(pieceInfoModalIndex - 1));
    dom.nextPieceButton.addEventListener('click', () => displayPieceInfo(pieceInfoModalIndex + 1));

    dom.sleepButton.onclick = () => { if (selectedUnitId) { sleepUnit(selectedUnitId); updateUI(); } };
    dom.wakeButton.onclick = () => { if (selectedUnitId) { wakeUnit(selectedUnitId); updateUI(); } };
    dom.cancelDestinationButton.onclick = () => { if (selectedUnitId) { cancelUnitDestination(selectedUnitId); updateUI(); } };
    dom.loadTransportButton.onclick = () => { if (selectedUnitId) { loadTransport(selectedUnitId); updateUI(); } };
    dom.unloadTransportButton.onclick = () => { if (selectedUnitId) { unloadTransport(selectedUnitId); updateUI(); } };
}

async function preloadSprites() {
    logMessage("Loading sprites...", 'system');
    const promises = Object.entries(SPRITE_PATHS).map(([key, path]) => {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                loadedSprites[key] = img;
                resolve();
            };
            img.onerror = () => {
                logMessage(`Failed to load sprite: ${path}`, 'error');
                const canvas = document.createElement('canvas');
                canvas.width = TILE_SIZE;
                canvas.height = TILE_SIZE;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = 'magenta';
                ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
                loadedSprites[key] = canvas;
                resolve();
            };
            img.src = `./images/${path}`;
        });
    });
    await Promise.all(promises);
    logMessage("Sprites loaded.", 'success');
}

function logMessage(message, type = 'info', clear = false) {
    if (!dom.messageLog) return;
    if(clear) dom.messageLog.innerHTML = '';
    const p = document.createElement('p');
    p.textContent = `Day ${currentDay}: ${message}`;
    const colors = { error: '#f87171', success: '#4ade80', ai: '#facc15', combat: '#fb923c', important: '#60a5fa', system: '#a78bfa' };
    if (colors[type]) p.style.color = colors[type];
    if (type === 'important') p.style.fontWeight = 'bold';
    dom.messageLog.prepend(p);
}

function handleMapMouseDown(event) {
    isDraggingStack = (event.button === 2 || event.ctrlKey);
    if (isDraggingStack) event.preventDefault();
    isMouseDownOnMap = true;
    panStartX = event.clientX;
    panStartY = event.clientY;
    initialPanViewportX = viewportWorldX;
    initialPanViewportY = viewportWorldY;
    draggedUnitId = null;
    const { tileX, tileY } = screenToTileCoords(event.clientX, event.clientY);
    if (tileX < 0 || tileY < 0) return;
    const playerUnitOnTile = gameMap[tileY]?.[tileX]?.units.map(id => units[id]).find(u => u && u.owner === 'player' && u.status !== 'transported');
    if (playerUnitOnTile && currentPlayer === 'player') {
        draggedUnitId = playerUnitOnTile.id;
        if (selectedUnitId !== draggedUnitId) {
            setSelectedUnit(draggedUnitId);
            updateUI();
            redrawAll();
        }
    }
}

function handleGlobalMouseMove(event) {
    if (isMinimapPanning) {
        const rect = minimapCanvas.getBoundingClientRect();
        panToMinimapLocation(Math.max(0, Math.min(event.clientX - rect.left, dom.minimapCanvas.width)), Math.max(0, Math.min(event.clientY - rect.top, dom.minimapCanvas.height)));
        return;
    }
    if(isDraggingHScroll || isDraggingVScroll){
        handleScrollbarThumbMouseMove(event);
        return;
    }
    if (!isMouseDownOnMap) return;
    const dx = event.clientX - panStartX;
    const dy = event.clientY - panStartY;
    if (!isMapPanning && !isActuallyDraggingUnit && (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD)) {
        if (draggedUnitId) isActuallyDraggingUnit = true;
        else { isMapPanning = true; mapCanvas.classList.add('panning'); }
    }
    if (isMapPanning) {
        viewportWorldX = initialPanViewportX - (dx / currentZoomFactor);
        viewportWorldY = initialPanViewportY - (dy / currentZoomFactor);
        clampViewportWorldCoords();
    } else if (isActuallyDraggingUnit) {
        const { tileX, tileY } = screenToTileCoords(event.clientX, event.clientY);
        unitDragCurrentMouseMapCoords = (tileX >= 0 && tileX < WORLD_WIDTH_TILES && tileY >= 0 && tileY < WORLD_HEIGHT_TILES) ? { x: tileX, y: tileY } : null;
    }
}

async function handleGlobalMouseUp(event) {
    const wasPanning = isMapPanning;
    const wasDragging = isActuallyDraggingUnit;
    const wasSimpleClick = isMouseDownOnMap && !wasPanning && !wasDragging;

    isMouseDownOnMap = false; isMapPanning = false; isActuallyDraggingUnit = false;
    mapCanvas.classList.remove('panning');

    if (wasDragging && draggedUnitId && unitDragCurrentMouseMapCoords) {
        const initialUnit = units[draggedUnitId];
        if (!initialUnit) return;

        const unitsToMove = [];
        if (isDraggingStack) {
            const tileUnits = gameMap[initialUnit.y][initialUnit.x].units.map(uid => units[uid]);
            tileUnits.forEach(u => {
                if (u && u.owner === 'player' && u.movesRemaining > 0) {
                    unitsToMove.push(u);
                }
            });
            logMessage(`Stack move order issued for ${unitsToMove.length} units.`, 'info');
        } else {
            unitsToMove.push(initialUnit);
        }

        for (const unit of unitsToMove) {
            if(!units[unit.id]) continue;
            setUnitDestination(unit.id, unitDragCurrentMouseMapCoords);
            const path = getPath(unit.x, unit.y, unit.destination.x, unit.destination.y);
            if (path.length > 0) await executeMove(unit.id, path);
        }

    } else if (wasSimpleClick) {
        const { tileX, tileY } = screenToTileCoords(event.clientX, event.clientY);
        handleSelectionAndCycling(tileX, tileY);
    }

    draggedUnitId = null; unitDragCurrentMouseMapCoords = null; isDraggingStack = false;
    isMinimapPanning = false; minimapCanvas.classList.remove('panning');
    handleScrollbarThumbMouseUp();
    updateUI();
}

function handleSelectionAndCycling(tileX, tileY) {
    if (tileX < 0 || tileY < 0) return;
    const clickedTile = gameMap[tileY][tileX];
    if (!clickedTile) return;

    const cityOnTile = clickedTile.cityId ? cities[clickedTile.cityId] : null;
    const playerUnitsOnTile = clickedTile.units.map(id => units[id]).filter(u => u && u.owner === 'player' && u.status !== 'transported');
    const playerCityOnTile = cityOnTile && cityOnTile.owner === 'player' ? cityOnTile : null;
    const selectableEntities = [...playerUnitsOnTile, ...(playerCityOnTile ? [playerCityOnTile] : [])];

    if (selectableEntities.length === 0) {
        clearSelection();
        return;
    }

    const currentSelectedId = selectedUnitId || selectedCityId;
    const isCurrentSelectionOnTile = selectableEntities.some(e => e.id === currentSelectedId);

    if (isCurrentSelectionOnTile && selectableEntities.length > 1) {
        const currentIndex = selectableEntities.findIndex(e => e.id === currentSelectedId);
        const nextEntity = selectableEntities[(currentIndex + 1) % selectableEntities.length];
        if (nextEntity.productionQueue !== undefined) setSelectedCity(nextEntity.id);
        else setSelectedUnit(nextEntity.id);
    } else {
        const firstEntity = selectableEntities[0];
        if (firstEntity.productionQueue !== undefined) setSelectedCity(firstEntity.id);
        else setSelectedUnit(firstEntity.id);
    }
}

function handleKeyDown(event) {
    if (event.key === "Escape") {
        if (isActuallyDraggingUnit) {
            isActuallyDraggingUnit = false; isMouseDownOnMap = false;
            draggedUnitId = null; unitDragCurrentMouseMapCoords = null;
        } else if (selectedUnitId || selectedCityId) {
            clearSelection();
        }
        updateUI();
    }
    if (event.key === 'n' || event.key === 'N') selectNextIdlePlayerUnit();
    if (event.key === ' ') {
        event.preventDefault();
        handleEndTurn();
    }
}

function handlePresetChange() {
    const preset = dom.mapPreset.value;
    const isCustom = preset === 'custom';
    dom.mapSize.disabled = !isCustom;
    dom.landRatio.disabled = !isCustom;
    dom.numIslands.disabled = !isCustom;
    let settings = {};
    switch (preset) {
        case 'archipelago': settings = { size: 120, ratio: 20, islands: 40 }; break;
        case 'continent': settings = { size: 150, ratio: 50, islands: 5 }; break;
        case 'islands': settings = { size: 100, ratio: 30, islands: 15 }; break;
        default: return;
    }
    dom.mapSize.value = settings.size;
    dom.landRatio.value = settings.ratio;
    dom.landRatioValue.textContent = settings.ratio;
    dom.numIslands.value = settings.islands;
}

function flashTile(x, y, ownerType) {
    const onScreenTileSize = TILE_SIZE * currentZoomFactor;
    const flashLeft = ((x * TILE_SIZE - viewportWorldX) * currentZoomFactor);
    const flashTop = ((y * TILE_SIZE - viewportWorldY) * currentZoomFactor);
    const flashDiv = document.createElement('div');
    flashDiv.style.position = 'absolute';
    flashDiv.style.left = `${flashLeft}px`;
    flashDiv.style.top = `${flashTop}px`;
    flashDiv.style.width = `${onScreenTileSize}px`;
    flashDiv.style.height = `${onScreenTileSize}px`;
    let flashClass = 'battle-flash-neutral';
    if (ownerType === 'player') flashClass = 'battle-flash-player';
    else if (ownerType === 'ai') flashClass = 'battle-flash-ai';
    flashDiv.className = flashClass;
    viewportContainer.appendChild(flashDiv);
    setTimeout(() => {
        if (viewportContainer.contains(flashDiv)) {
            viewportContainer.removeChild(flashDiv);
        }
    }, BATTLE_FLASH_DURATION);
}

function gameOver(message) {
    gameRunning = false;
    dom.gameOverMessage.textContent = message;
    dom.gameOverModal.classList.remove('hidden');
}

function handleTileDoubleClick(e) {
    const { tileX, tileY } = screenToTileCoords(e.clientX, e.clientY);
    if(tileX < 0 || tileY < 0) return;
    const tile = gameMap[tileY][tileX];
    if (tile.units.length > 0) {
        openPieceInfoModal(tile.units.map(uid => units[uid]).filter(Boolean));
    }
}

function openCityListModal() {
    dom.cityListTableBody.innerHTML = '';
    const playerCities = Object.values(cities).filter(c => c.owner === 'player');
    playerCities.forEach(city => {
        const row = document.createElement('tr');
        row.className = 'cursor-pointer hover:bg-gray-600';
        let productionHTML = 'Idle';
        if (city.productionQueue) {
            const config = UNIT_TYPES_CONFIG[city.productionQueue.type];
            productionHTML = `${config.name} (${city.productionProgress}/${config.cost})`;
        }
        row.innerHTML = `
            <td class="p-2">${city.name}</td>
            <td class="p-2">(${city.x}, ${city.y})</td>
            <td class="p-2">${productionHTML}</td>
        `;
        row.onclick = () => {
            centerViewOn(city.x, city.y);
            setSelectedCity(city.id);
            updateUI();
            dom.cityListModal.classList.add('hidden');
        };
        dom.cityListTableBody.appendChild(row);
    });
    dom.cityListModal.classList.remove('hidden');
}

function openProductionModal() {
    const city = cities[selectedCityId];
    if (!city) return;

    dom.productionCityName.textContent = city.name;
    dom.productionList.innerHTML = '';

    Object.entries(UNIT_TYPES_CONFIG).forEach(([type, config]) => {
        const canBuild = !(config.productionGroup === 'naval' && !city.isPort);
        const btn = document.createElement('button');
        btn.className = `btn w-full text-left mb-1 ${canBuild ? 'btn-secondary' : 'btn-danger'}`;
        btn.disabled = !canBuild;
        btn.innerHTML = `${config.name} <span class="float-right">Cost: ${config.cost}</span>`;
        btn.onclick = () => {
            const success = setCityProduction(city.id, type);
            if (success) {
                logMessage(`${city.name} production set to ${type}.`, 'info');
                dom.productionModal.classList.add('hidden');
                updateUI();
            } else {
                pendingProductionChange = { cityId: city.id, unitType: type };
                dom.confirmProductionChangeText.textContent = `Changing production to ${config.name} will discard progress on the current unit. Continue?`;
                dom.confirmProductionChangeModal.classList.remove('hidden');
            }
        };
        dom.productionList.appendChild(btn);
    });

    dom.productionModal.classList.remove('hidden');
}

function confirmProductionChange() {
    if (pendingProductionChange.cityId && pendingProductionChange.unitType) {
        forceProductionChange(pendingProductionChange.cityId, pendingProductionChange.unitType);
        logMessage(`${cities[pendingProductionChange.cityId].name} production changed to ${pendingProductionChange.unitType}.`, 'important');
        pendingProductionChange = { cityId: null, unitType: null };
        dom.confirmProductionChangeModal.classList.add('hidden');
        dom.productionModal.classList.add('hidden');
        updateUI();
    }
}

function handleHaltProduction() {
    if (selectedCityId) {
        haltProduction(selectedCityId);
        logMessage(`Production halted in ${cities[selectedCityId].name}.`, 'info');
        dom.productionModal.classList.add('hidden');
        updateUI();
    }
}

function openPieceInfoModal(unitsOnTile) {
    if (unitsOnTile.length === 0) return;
    pieceInfoModalUnits = unitsOnTile;
    dom.pieceInfoModal.classList.remove('hidden');
    displayPieceInfo(0);
}

function displayPieceInfo(index) {
    if (index < 0 || index >= pieceInfoModalUnits.length) return;
    pieceInfoModalIndex = index;

    const unit = pieceInfoModalUnits[index];
    const config = UNIT_TYPES_CONFIG[unit.type];

    let html = `
        <h3 class="text-lg font-bold">${config.name} (#${unit.id})</h3>
        <p>Owner: ${unit.owner}</p>
        <p>Strength: ${unit.currentStrength} / ${config.strength}</p>
        <p>Moves: ${unit.movesRemaining} / ${config.maxMoves}</p>
    `;
    if (config.isAir) {
        html += `<p>Fuel: ${unit.fuelRemaining} / ${config.maxFuel}</p>`;
    }
    if (config.cargoCapacity > 0) {
        html += `<p>Cargo: ${unit.cargo.length} / ${config.cargoCapacity}</p>`;
    }
    html += `<p>Status: ${unit.status}${unit.crippled ? ' (Crippled)' : ''}</p>`;

    dom.pieceInfoContent.innerHTML = html;
    dom.prevPieceButton.disabled = index === 0;
    dom.nextPieceButton.disabled = index === pieceInfoModalUnits.length - 1;
}

function selectNextIdlePlayerUnit() {
    const idleUnits = Object.values(units).filter(u => u.owner === 'player' && u.movesRemaining > 0 && u.status === 'idle');
    if(idleUnits.length === 0) {
        logMessage("No units available to select.", "info");
        return;
    }
    lastSelectedIdleUnitIndex = (lastSelectedIdleUnitIndex + 1) % idleUnits.length;
    const unitToSelect = idleUnits[lastSelectedIdleUnitIndex];
    setSelectedUnit(unitToSelect.id);
    centerViewOn(unitToSelect.x, unitToSelect.y);
    updateUI();
}

function screenToTileCoords(screenX, screenY) {
    const rect = mapCanvas.getBoundingClientRect();
    const canvasX = screenX - rect.left;
    const canvasY = screenY - rect.top;
    const worldX = viewportWorldX + (canvasX / currentZoomFactor);
    const worldY = viewportWorldY + (canvasY / currentZoomFactor);
    return { tileX: Math.floor(worldX / TILE_SIZE), tileY: Math.floor(worldY / TILE_SIZE) };
}

function clampViewportWorldCoords() {
    if (!mapCanvas || mapCanvas.width === 0 || !gameRunning) return;
    const worldWidthPx = WORLD_WIDTH_TILES * TILE_SIZE;
    const worldHeightPx = WORLD_HEIGHT_TILES * TILE_SIZE;
    const effectiveViewportWidthWorldPx = mapCanvas.width / currentZoomFactor;
    const effectiveViewportHeightWorldPx = mapCanvas.height / currentZoomFactor;
    const maxScrollX = worldWidthPx - effectiveViewportWidthWorldPx;
    const maxScrollY = worldHeightPx - effectiveViewportHeightWorldPx;
    viewportWorldX = Math.max(0, Math.min(viewportWorldX, maxScrollX < 0 ? 0 : maxScrollX));
    viewportWorldY = Math.max(0, Math.min(viewportWorldY, maxScrollY < 0 ? 0 : maxScrollY));
}

function centerViewOn(mapTileX, mapTileY) {
    const effectiveViewportWidthWorldPx = mapCanvas.width / currentZoomFactor;
    const effectiveViewportHeightWorldPx = mapCanvas.height / currentZoomFactor;
    viewportWorldX = (mapTileX * TILE_SIZE + TILE_SIZE / 2) - (effectiveViewportWidthWorldPx / 2);
    viewportWorldY = (mapTileY * TILE_SIZE + TILE_SIZE / 2) - (effectiveViewportHeightWorldPx / 2);
    clampViewportWorldCoords();
}

function handleResize() {
    requestAnimationFrame(() => {
        if (!viewportContainer) return;
        mapCanvas.width = viewportContainer.clientWidth;
        mapCanvas.height = viewportContainer.clientHeight;
        clampViewportWorldCoords();
        redrawAll();
    });
}

function preRenderMinimapBackground() {
    if (!gameMap || gameMap.length === 0 || !dom.minimapCanvas) return;
    const minimapSize = dom.minimapCanvas.width;
    const aspect = WORLD_HEIGHT_TILES / WORLD_WIDTH_TILES;
    offscreenMinimapCanvas = document.createElement('canvas');
    offscreenMinimapCanvas.width = minimapSize;
    offscreenMinimapCanvas.height = minimapSize * aspect;
    offscreenMinimapCtx = offscreenMinimapCanvas.getContext('2d');
    const tileW = offscreenMinimapCanvas.width / WORLD_WIDTH_TILES;
    const tileH = offscreenMinimapCanvas.height / WORLD_HEIGHT_TILES;
    for (let y = 0; y < WORLD_HEIGHT_TILES; y++) {
        for (let x = 0; x < WORLD_WIDTH_TILES; x++) {
            const tile = gameMap[y][x];
            if (tile.exploredByPlayer) {
                offscreenMinimapCtx.fillStyle = tile.terrain === 1 ? '#22c55e' : '#3b82f6';
            } else {
                offscreenMinimapCtx.fillStyle = '#1a202c';
            }
            offscreenMinimapCtx.fillRect(x * tileW, y * tileH, tileW, tileH);
        }
    }
}

function drawMinimap() {
    if (!minimapCtx || !offscreenMinimapCanvas) return;
    minimapCtx.clearRect(0, 0, dom.minimapCanvas.width, dom.minimapCanvas.height);
    minimapCtx.drawImage(offscreenMinimapCanvas, 0, 0, dom.minimapCanvas.width, dom.minimapCanvas.height);
    const worldWidthPx = WORLD_WIDTH_TILES * TILE_SIZE;
    const worldHeightPx = WORLD_HEIGHT_TILES * TILE_SIZE;
    const effectiveViewportWidthWorldPx = mapCanvas.width / currentZoomFactor;
    const effectiveViewportHeightWorldPx = mapCanvas.height / currentZoomFactor;
    const minimapViewRectX = (viewportWorldX / worldWidthPx) * dom.minimapCanvas.width;
    const minimapViewRectY = (viewportWorldY / worldHeightPx) * dom.minimapCanvas.height;
    const minimapViewRectWidth = (effectiveViewportWidthWorldPx / worldWidthPx) * dom.minimapCanvas.width;
    const minimapViewRectHeight = (effectiveViewportHeightWorldPx / worldHeightPx) * dom.minimapCanvas.height;
    minimapCtx.strokeStyle = 'rgba(239, 68, 68, 0.9)';
    minimapCtx.lineWidth = 1.5;
    minimapCtx.strokeRect(minimapViewRectX, minimapViewRectY, minimapViewRectWidth, minimapViewRectHeight);
}

function updateScrollbarThumbs() {
    if (!gameRunning || !mapCanvas.width || !dom.hTrack || !dom.vTrack) return;
    const worldWidthPx = WORLD_WIDTH_TILES * TILE_SIZE;
    const worldHeightPx = WORLD_HEIGHT_TILES * TILE_SIZE;
    const viewWidthPx = mapCanvas.width / currentZoomFactor;
    const viewHeightPx = mapCanvas.height / currentZoomFactor;

    const hThumbWidth = Math.max(20, (viewWidthPx / worldWidthPx) * dom.hTrack.offsetWidth);
    const hThumbX = (viewportWorldX / (worldWidthPx - viewWidthPx)) * (dom.hTrack.offsetWidth - hThumbWidth);
    dom.hThumb.style.width = `${hThumbWidth}px`;
    dom.hThumb.style.left = `${hThumbX}px`;
    dom.hScrollbarContainer.style.display = worldWidthPx > viewWidthPx ? 'flex' : 'none';

    const vThumbHeight = Math.max(20, (viewHeightPx / worldHeightPx) * dom.vTrack.offsetHeight);
    const vThumbY = (viewportWorldY / (worldHeightPx - viewHeightPx)) * (dom.vTrack.offsetHeight - vThumbHeight);
    dom.vThumb.style.height = `${vThumbHeight}px`;
    dom.vThumb.style.top = `${vThumbY}px`;
    dom.vScrollbarContainer.style.display = worldHeightPx > viewHeightPx ? 'flex' : 'none';
}

function handleMinimapMouseDown(e) {
    isMinimapPanning = true;
    minimapCanvas.classList.add('panning');
    const rect = minimapCanvas.getBoundingClientRect();
    panToMinimapLocation(e.clientX - rect.left, e.clientY - rect.top);
}

function panToMinimapLocation(minimapX, minimapY) {
    const worldX = (minimapX / dom.minimapCanvas.width) * (WORLD_WIDTH_TILES * TILE_SIZE);
    const worldY = (minimapY / dom.minimapCanvas.height) * (WORLD_HEIGHT_TILES * TILE_SIZE);
    centerViewOn(Math.floor(worldX / TILE_SIZE), Math.floor(worldY / TILE_SIZE));
}

function handleScrollbarThumbMouseMove(event) {
    if (isDraggingHScroll) {
        const dx = event.clientX - scrollThumbDragStartX;
        const trackWidth = dom.hTrack.offsetWidth;
        const thumbWidth = dom.hThumb.offsetWidth;
        const worldWidthPx = WORLD_WIDTH_TILES * TILE_SIZE;
        const viewWidthPx = mapCanvas.width / currentZoomFactor;
        const worldScrollRatio = dx / (trackWidth - thumbWidth);
        viewportWorldX = initialViewportWorldX_scroll + worldScrollRatio * (worldWidthPx - viewWidthPx);
        clampViewportWorldCoords();
    }
    if (isDraggingVScroll) {
        const dy = event.clientY - scrollThumbDragStartY;
        const trackHeight = dom.vTrack.offsetHeight;
        const thumbHeight = dom.vThumb.offsetHeight;
        const worldHeightPx = WORLD_HEIGHT_TILES * TILE_SIZE;
        const viewHeightPx = mapCanvas.height / currentZoomFactor;
        const worldScrollRatio = dy / (trackHeight - thumbHeight);
        viewportWorldY = initialViewportWorldY_scroll + worldScrollRatio * (worldHeightPx - viewHeightPx);
        clampViewportWorldCoords();
    }
}

function handleScrollbarThumbMouseUp() {
    isDraggingHScroll = false;
    isDraggingVScroll = false;
    dom.hThumb.classList.remove('thumb-active');
    dom.vThumb.classList.remove('thumb-active');
}

function handleThumbMouseDown(e) {
    e.stopPropagation();
    if (e.target === dom.hThumb) {
        isDraggingHScroll = true;
        scrollThumbDragStartX = e.clientX;
        initialViewportWorldX_scroll = viewportWorldX;
        dom.hThumb.classList.add('thumb-active');
    } else if (e.target === dom.vThumb) {
        isDraggingVScroll = true;
        scrollThumbDragStartY = e.clientY;
        initialViewportWorldY_scroll = viewportWorldY;
        dom.vThumb.classList.add('thumb-active');
    }
}

function handleTrackClick(e) {
    if (e.target === dom.hThumb || e.target === dom.vThumb) return;
    const rect = e.target.getBoundingClientRect();
    if (e.target.id === 'hTrack') {
        const clickX = e.clientX - rect.left;
        const thumbWidth = dom.hThumb.offsetWidth;
        const direction = (clickX > dom.hThumb.offsetLeft + thumbWidth / 2) ? 1 : -1;
        scrollMap(direction * (mapCanvas.width / TILE_SIZE), 0);
    } else if (e.target.id === 'vTrack') {
        const clickY = e.clientY - rect.top;
        const thumbHeight = dom.vThumb.offsetHeight;
        const direction = (clickY > dom.vThumb.offsetTop + thumbHeight / 2) ? 1 : -1;
        scrollMap(0, direction * (mapCanvas.height / TILE_SIZE));
    }
}

function scrollMap(dx, dy) {
    viewportWorldX += dx;
    viewportWorldY += dy;
    clampViewportWorldCoords();
}

function applyZoom(newZoom, mouseX, mouseY) {
    const rect = mapCanvas.getBoundingClientRect();
    const canvasX = (mouseX ?? (rect.left + rect.width / 2)) - rect.left;
    const canvasY = (mouseY ?? (rect.top + rect.height / 2)) - rect.top;

    const worldXBeforeZoom = viewportWorldX + canvasX / currentZoomFactor;
    const worldYBeforeZoom = viewportWorldY + canvasY / currentZoomFactor;

    currentZoomFactor = Math.max(MIN_ZOOM, Math.min(newZoom, MAX_ZOOM));

    viewportWorldX = worldXBeforeZoom - canvasX / currentZoomFactor;
    viewportWorldY = worldYBeforeZoom - canvasY / currentZoomFactor;

    clampViewportWorldCoords();
    dom.zoomSlider.value = currentZoomFactor * 100;
    dom.zoomValueLabel.textContent = currentZoomFactor.toFixed(2) + 'x';
}

function handleMouseWheelZoom(e) {
    e.preventDefault();
    const zoomDelta = e.deltaY > 0 ? -0.1 : 0.1;
    applyZoom(currentZoomFactor + zoomDelta, e.clientX, e.clientY);
}
