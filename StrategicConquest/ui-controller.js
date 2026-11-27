/**
 * @file ui-controller.js
 * @description Browser UI controller, animated canvas renderer, XOR drag lines,
 * God Mode, Auto Play, minimap, scrollbars, stack cycling, and localStorage persistence.
 */

import { GameEngine, PLAYER_ID, AI_ID, TERRAIN_TYPES, UNIT_TYPES_CONFIG } from './game-engine.js';
import { SoundEngine } from './sound-engine.js';

// --- ENGINE & SOUND INSTANCES ---
const engine = new GameEngine();
const sound = new SoundEngine();
window.__SC_ENGINE__ = engine;
window.__SC_SOUND__ = sound;
window.__SC_UI__ = {
    tileToScreenCoords(tileX, tileY) {
        const rect = mapCanvas.getBoundingClientRect();
        return {
            x: rect.left + ((tileX * TILE_SIZE + TILE_SIZE / 2) - viewportWorldX) * currentZoomFactor,
            y: rect.top + ((tileY * TILE_SIZE + TILE_SIZE / 2) - viewportWorldY) * currentZoomFactor
        };
    }
};

// --- UI STATE & CONSTANTS ---
const SAVE_STORAGE_KEY = 'strategic_conquest_rf3_save_v1';

let dom = {};
let mapCanvas, mapCtx, minimapCanvas, minimapCtx, viewportContainer;
let loadedSprites = {};
let loadedCutoutSprites = {};
let spritesLoaded = false;
let lastSelectedIdleUnitIndex = -1;
let pieceInfoModalUnits = [], pieceInfoModalIndex = 0;
let pendingProductionChange = { cityId: null, unitType: null };

let viewportWorldX = 0, viewportWorldY = 0, currentZoomFactor = 1.0;
let isDraggingHScroll = false, isDraggingVScroll = false;
let scrollThumbDragStartX = 0, scrollThumbDragStartY = 0;
let initialViewportWorldX_scroll = 0, initialViewportWorldY_scroll = 0;
let isMouseDownOnMap = false, isMapPanning = false, isMinimapPanning = false;
let isActuallyDraggingUnit = false, isDraggingStack = false, isDraggingPatrol = false;
let isSettingPatrolMode = false, patrolPreviewTile = null;
let panStartX = 0, panStartY = 0, initialPanViewportX = 0, initialPanViewportY = 0;
let draggedUnitId = null, unitDragCurrentMouseMapCoords = null;
let offscreenMinimapCanvas = null, offscreenMinimapCtx = null;
let needsRedraw = false, minimapDirty = false, rafHandle = null;

// Movement animation state: unitId -> Array<{ fromX, fromY, toX, toY, type, owner, startTime, duration }>
const unitAnimations = new Map();
// Active bomb explosion effects rendered on the map canvas
const activeExplosions = [];
const BOMB_EFFECT_DURATION_MS = 950;
let isAutoPlaying = false;
let autoPlayTimer = null;

const TILE_SIZE = 20;
const MIN_ZOOM = 0.5, MAX_ZOOM = 3.0;
const DRAG_THRESHOLD = 5;
const EDGE_SCROLL_MARGIN = 40;
const EDGE_SCROLL_SPEED = 10;
const BATTLE_FLASH_DURATION = 500;
const STEP_ANIM_MS_NORMAL = 75;
const STEP_ANIM_MS_AIR = 32;
const STEP_ANIM_MS_AUTO = 25;
const AUTO_PLAY_TURN_DELAY_MS = 220;

const SPRITE_PATHS = {
    ARMY: 'army.png',
    FIGHTER: 'fighter.png',
    TRANSPORT: 'transport.png',
    CARRIER: 'carrier.png',
    SUBMARINE: 'submarine.png',
    DESTROYER: 'destroyer.png',
    BATTLESHIP: 'battleship.png',
    BOMBER: 'bomber.png',
    LAND: 'land.png',
    WATER: 'water.png',
    CITY: 'city.png'
};

// --- INITIALIZATION ---
window.addEventListener('DOMContentLoaded', () => {
    queryAllDOMElements();
    bindEngineEvents();
    setupInitialUI();
    addEventListeners();
    handlePresetChange();
    refreshLoadButtonState();
});

function queryAllDOMElements() {
    const ids = [
        'gameContainer', 'topBar', 'bottomBar', 'mapAndControlsContainer', 'viewportContainer',
        'mapCanvas', 'minimapCanvas', 'hScrollbarContainer', 'vScrollbarContainer', 'dummyWidget',
        'hLeftArrow', 'hRightArrow', 'hTrack', 'hThumb', 'vUpArrow', 'vDownArrow', 'vTrack', 'vThumb',
        'zoomControlContainer', 'zoomSlider', 'zoomValueLabel', 'dayCounter', 'turnPlayer',
        'playerCityCount', 'aiCityCount', 'nextUnitButton', 'cityListButton', 'godModeButton',
        'autoPlayButton', 'soundToggleButton', 'endTurnButton', 'saveGameButton', 'loadGameButton',
        'selectionInfoPanel', 'selectedUnitInfo', 'selectedCityInfo', 'tileInfo', 'actionsPanel',
        'unitActions', 'cityActions', 'sleepButton', 'wakeButton', 'patrolButton', 'transportModeGroup',
        'transportIdleButton', 'loadTransportButton',
        'unloadTransportButton', 'cancelDestinationButton', 'openProductionModalButton',
        'messageLogPanel', 'messageLog', 'productionModal', 'productionCityName', 'productionList',
        'currentProductionInfo', 'haltProductionButton', 'closeProductionModalButton',
        'confirmProductionChangeModal', 'confirmProductionChangeText', 'cancelProductionChangeButton',
        'confirmProductionChangeButton', 'gameOverModal', 'gameOverMessage', 'restartGameButton',
        'cityListModal', 'cityListTableBody', 'closeCityListModalButton', 'pieceInfoModal',
        'pieceInfoContent', 'prevPieceButton', 'closePieceInfoModalButton', 'nextPieceButton',
        'startupModal', 'mapPreset', 'mapSize', 'landRatio', 'landRatioValue', 'numIslands',
        'difficultyRange', 'difficultyValue', 'cityDensity', 'startGameButton'
    ];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (el) dom[id] = el;
    });
    mapCanvas = dom.mapCanvas;
    mapCtx = mapCanvas.getContext('2d');
    minimapCanvas = dom.minimapCanvas;
    minimapCtx = minimapCanvas.getContext('2d');
    viewportContainer = dom.viewportContainer;
}

function bindEngineEvents() {
    engine.on('log', ({ message, level }) => {
        logMessage(message, level);
    });
    engine.on('unitMoved', ({ unitId, type, owner, fromX, fromY, toX, toY }) => {
        // Animate player units and any enemy unit visible in current fog/god-mode
        const visible = engine.godMode || owner === PLAYER_ID ||
            engine.isTileVisibleToPlayer(fromX, fromY) || engine.isTileVisibleToPlayer(toX, toY);
        if (!visible) return;
        const unit = engine.units[unitId];
        if (owner !== PLAYER_ID && type === 'SUBMARINE' && !engine.godMode &&
            !engine.isFriendlyDestroyerAdjacent(toX, toY, PLAYER_ID)) {
            return;
        }
        enqueueMoveAnimation(unitId, type, owner, fromX, fromY, toX, toY);
    });
    engine.on('combat', ({ x, y, defenderOwner, outcome }) => {
        flashTile(x, y, defenderOwner);
        if (engine.isTileVisibleToPlayer(x, y)) {
            sound.playCombat(outcome);
        }
        requestRedraw();
    });
    engine.on('bomb', ({ x, y, blastSize, tiles }) => {
        spawnBombExplosionEffect(x, y, blastSize || 3, tiles || []);
        if (engine.isTileVisibleToPlayer(x, y)) {
            sound.playBomb(blastSize || 3);
        }
        minimapDirty = true;
        requestRedraw();
    });
    engine.on('cityCaptured', ({ x, y, newOwner, success }) => {
        flashTile(x, y, newOwner);
        if (engine.isTileVisibleToPlayer(x, y)) {
            sound.playCityCapture(success && newOwner === PLAYER_ID);
        }
        minimapDirty = true;
        requestRedraw();
    });
    engine.on('fogUpdated', () => {
        minimapDirty = true;
        requestRedraw();
    });
    engine.on('godModeChanged', () => {
        updateGodModeButton();
        minimapDirty = true;
        requestRedraw();
    });
    engine.on('unitProduced', ({ unit }) => {
        if (unit?.owner === PLAYER_ID && !isAutoPlaying) {
            sound.playUnitProduced();
        }
        minimapDirty = true;
        requestRedraw();
    });
    engine.on('gameOver', ({ winner, message }) => {
        stopAutoPlay();
        sound.playGameOver(winner === 'DRAW' ? 'draw' : winner === PLAYER_ID);
        showGameOverModal(message, winner);
    });
}

function spawnBombExplosionEffect(centerX, centerY, blastSize, tiles) {
    const now = performance.now();
    // Compute exact visual center of the blast square (handles even 4x4/6x6 squares cleanly!)
    let avgX = centerX + 0.5;
    let avgY = centerY + 0.5;
    if (tiles.length > 0) {
        avgX = tiles.reduce((s, t) => s + t.x + 0.5, 0) / tiles.length;
        avgY = tiles.reduce((s, t) => s + t.y + 0.5, 0) / tiles.length;
    }

    const sparkCount = Math.min(36, 12 + blastSize * 4);
    const sparks = [];
    for (let i = 0; i < sparkCount; i++) {
        const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.25;
        const speed = 0.45 + Math.random() * 0.75;
        sparks.push({ angle, speed, size: 1.5 + Math.random() * 2.5 });
    }

    activeExplosions.push({
        centerX: avgX,
        centerY: avgY,
        blastSize,
        tiles,
        sparks,
        startTime: now,
        duration: BOMB_EFFECT_DURATION_MS
    });

    triggerScreenShake(Math.min(7, 2 + blastSize));
    requestRedraw();
}

function triggerScreenShake(intensityPx = 4) {
    if (!viewportContainer) return;
    const duration = 260;
    const start = performance.now();
    const step = (now) => {
        const elapsed = now - start;
        if (elapsed >= duration) {
            viewportContainer.style.transform = '';
            return;
        }
        const decay = 1 - elapsed / duration;
        const dx = (Math.random() * 2 - 1) * intensityPx * decay;
        const dy = (Math.random() * 2 - 1) * intensityPx * decay;
        viewportContainer.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
        requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

function drawBombExplosions(now) {
    const sz = TILE_SIZE * currentZoomFactor;

    for (let i = activeExplosions.length - 1; i >= 0; i--) {
        const exp = activeExplosions[i];
        const rawT = (now - exp.startTime) / exp.duration;
        if (rawT >= 1) {
            activeExplosions.splice(i, 1);
            continue;
        }
        const t = Math.max(0, rawT);

        const cx = (exp.centerX * TILE_SIZE - viewportWorldX) * currentZoomFactor;
        const cy = (exp.centerY * TILE_SIZE - viewportWorldY) * currentZoomFactor;
        const maxRadius = (exp.blastSize * 0.72) * sz;

        mapCtx.save();

        // 1. Scorched / blazing tile highlights across the exact bombed square
        const tileAlpha = t < 0.2 ? (t / 0.2) * 0.85 : (1 - (t - 0.2) / 0.8) * 0.75;
        for (const tile of exp.tiles) {
            const tx = Math.floor((tile.x * TILE_SIZE - viewportWorldX) * currentZoomFactor);
            const ty = Math.floor((tile.y * TILE_SIZE - viewportWorldY) * currentZoomFactor);
            mapCtx.fillStyle = t < 0.18
                ? `rgba(255, 255, 240, ${tileAlpha.toFixed(3)})`
                : `rgba(249, 115, 22, ${(tileAlpha * 0.65).toFixed(3)})`;
            mapCtx.fillRect(tx, ty, Math.ceil(sz), Math.ceil(sz));
        }

        // 2. Glowing radial fireball core
        if (t < 0.78) {
            const fireProgress = t / 0.78;
            const radius = Math.max(4, maxRadius * (0.25 + 0.85 * Math.sin(fireProgress * Math.PI * 0.65)));
            const fade = 1 - Math.pow(fireProgress, 1.6);
            const grad = mapCtx.createRadialGradient(cx, cy, 0, cx, cy, radius);
            grad.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * fade).toFixed(3)})`);
            grad.addColorStop(0.32, `rgba(253, 224, 71, ${(0.88 * fade).toFixed(3)})`);
            grad.addColorStop(0.65, `rgba(249, 115, 22, ${(0.72 * fade).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(185, 28, 28, 0)');
            mapCtx.fillStyle = grad;
            mapCtx.beginPath();
            mapCtx.arc(cx, cy, radius, 0, Math.PI * 2);
            mapCtx.fill();
        }

        // 3. Expanding shockwave ring
        const ringRadius = maxRadius * (0.15 + 1.15 * Math.pow(t, 0.55));
        const ringAlpha = Math.max(0, (1 - t) * 0.9);
        mapCtx.strokeStyle = `rgba(254, 240, 138, ${ringAlpha.toFixed(3)})`;
        mapCtx.lineWidth = Math.max(1.5, (1 - t) * 4 * currentZoomFactor);
        mapCtx.beginPath();
        mapCtx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
        mapCtx.stroke();

        // 4. Flying ember sparks
        const sparkAlpha = Math.max(0, 1 - t * 1.15);
        if (sparkAlpha > 0) {
            for (const sp of exp.sparks) {
                const dist = maxRadius * sp.speed * Math.pow(t, 0.65) * 1.25;
                const sx = cx + Math.cos(sp.angle) * dist;
                const sy = cy + Math.sin(sp.angle) * dist;
                mapCtx.fillStyle = `rgba(254, 215, 170, ${sparkAlpha.toFixed(3)})`;
                mapCtx.beginPath();
                mapCtx.arc(sx, sy, sp.size * (1 - t * 0.5), 0, Math.PI * 2);
                mapCtx.fill();
            }
        }

        // 5. Lingering dark smoke ring near end of blast
        if (t > 0.35) {
            const smokeT = (t - 0.35) / 0.65;
            const smokeAlpha = (1 - smokeT) * 0.38;
            mapCtx.fillStyle = `rgba(30, 41, 59, ${smokeAlpha.toFixed(3)})`;
            mapCtx.beginPath();
            mapCtx.arc(cx, cy, maxRadius * (0.5 + smokeT * 0.45), 0, Math.PI * 2);
            mapCtx.fill();
        }

        mapCtx.restore();
    }
}

function enqueueMoveAnimation(unitId, type, owner, fromX, fromY, toX, toY) {
    const now = performance.now();
    const cfg = UNIT_TYPES_CONFIG[type];
    const duration = isAutoPlaying
        ? STEP_ANIM_MS_AUTO
        : (cfg?.isAir ? STEP_ANIM_MS_AIR : STEP_ANIM_MS_NORMAL);

    let queue = unitAnimations.get(unitId);
    if (!queue) {
        queue = [];
        unitAnimations.set(unitId, queue);
    }
    const last = queue[queue.length - 1];
    const startTime = last ? last.startTime + last.duration : now;
    queue.push({ fromX, fromY, toX, toY, type, owner, startTime, duration });

    // Schedule synchronized movement audio (capped at 6 staggered steps per burst to avoid spam)
    if (queue.length <= 6) {
        const delaySec = Math.max(0, (startTime - now) / 1000);
        sound.playMove(type, delaySec, isAutoPlaying);
    }

    requestRedraw();
}

function setupInitialUI() {
    dom.saveGameButton.disabled = true;
    dom.zoomSlider.min = MIN_ZOOM * 100;
    dom.zoomSlider.max = MAX_ZOOM * 100;
    dom.zoomSlider.value = currentZoomFactor * 100;
    dom.zoomValueLabel.textContent = currentZoomFactor.toFixed(2) + 'x';
    updateGodModeButton();
    updateAutoPlayButton();
    updateSoundButton();
}

function updateSoundButton() {
    if (!dom.soundToggleButton) return;
    const on = !sound.muted;
    dom.soundToggleButton.textContent = `Sound: ${on ? 'ON' : 'OFF'}`;
    dom.soundToggleButton.classList.toggle('btn-active', on);
    dom.soundToggleButton.classList.toggle('btn-secondary', !on);
}

function toggleSoundUI() {
    const muted = sound.toggleMute();
    updateSoundButton();
    logMessage(`Sound ${muted ? 'MUTED' : 'ENABLED'}.`, 'system');
}

function updateGodModeButton() {
    if (!dom.godModeButton) return;
    dom.godModeButton.textContent = `God Mode: ${engine.godMode ? 'ON' : 'OFF'}`;
    dom.godModeButton.classList.toggle('btn-active', engine.godMode);
    dom.godModeButton.classList.toggle('btn-secondary', !engine.godMode);
}

function updateAutoPlayButton() {
    if (!dom.autoPlayButton) return;
    dom.autoPlayButton.textContent = `Auto Play: ${isAutoPlaying ? 'ON' : 'OFF'}`;
    dom.autoPlayButton.classList.toggle('btn-active', isAutoPlaying);
    dom.autoPlayButton.classList.toggle('btn-secondary', !isAutoPlaying);
}

function toggleGodModeUI() {
    if (!engine.worldWidth) return;
    const active = engine.toggleGodMode();
    logMessage(`God Mode ${active ? 'ENABLED (fog removed)' : 'DISABLED (fog restored)'}.`, 'system');
}

function toggleAutoPlay() {
    if (!engine.gameRunning) return;
    if (isAutoPlaying) {
        stopAutoPlay();
        logMessage('Auto Play paused.', 'system');
    } else {
        isAutoPlaying = true;
        updateAutoPlayButton();
        logMessage('Auto Play started (AI playing your turns). Press A to stop.', 'important');
        scheduleNextAutoPlayStep();
    }
}

function stopAutoPlay() {
    isAutoPlaying = false;
    if (autoPlayTimer !== null) {
        clearTimeout(autoPlayTimer);
        autoPlayTimer = null;
    }
    updateAutoPlayButton();
}

function scheduleNextAutoPlayStep() {
    if (!isAutoPlaying || !engine.gameRunning) {
        stopAutoPlay();
        return;
    }
    autoPlayTimer = setTimeout(() => {
        if (!isAutoPlaying || !engine.gameRunning) return;
        if (engine.currentPlayer === PLAYER_ID) {
            engine.runAutoPlayerTurn();
            if (!engine.gameRunning) return;
            engine.endPlayerTurn();
            engine.runAITurn();
            minimapDirty = true;
            updateUI();
            requestRedraw();
        }
        if (engine.gameRunning && isAutoPlaying) {
            scheduleNextAutoPlayStep();
        } else {
            stopAutoPlay();
        }
    }, AUTO_PLAY_TURN_DELAY_MS);
}

function refreshLoadButtonState() {
    try {
        dom.loadGameButton.disabled = !localStorage.getItem(SAVE_STORAGE_KEY);
    } catch {
        dom.loadGameButton.disabled = true;
    }
}

async function initializeNewGameWithUI() {
    stopAutoPlay();
    unitAnimations.clear();
    dom.startupModal.classList.add('hidden');
    dom.gameOverModal.classList.add('hidden');
    logMessage('---------------------------------', 'system', true);
    logMessage('Starting new game...');
    if (!spritesLoaded) await preloadSprites();

    const mapOptions = {
        mapSize: parseInt(dom.mapSize.value, 10) || 100,
        numIslands: parseInt(dom.numIslands.value, 10) || 15,
        landRatio: (parseInt(dom.landRatio.value, 10) || 30) / 100,
        cityDensity: parseInt(dom.cityDensity.value, 10) || 120,
        playerCount: 2,
        seedAdherence: 0.5,
        difficulty: parseInt(dom.difficultyRange.value, 10) || 3
    };

    const startCoords = engine.initializeNewGame(mapOptions);
    lastSelectedIdleUnitIndex = -1;
    dom.saveGameButton.disabled = false;
    refreshLoadButtonState();
    setupMinimapCanvas();

    handleResizeSync();
    if (startCoords) centerViewOn(startCoords.x, startCoords.y);
    updateUI();
    requestRedraw();
    logMessage(`Game started. Difficulty: ${engine.difficulty}. Player turn.`);
    startRenderLoop();
}

function setupMinimapCanvas() {
    dom.minimapCanvas.classList.remove('hidden');
    const minimapSize = Math.min(200, Math.max(100, engine.worldWidth * 2));
    dom.minimapCanvas.width = minimapSize;
    dom.minimapCanvas.height = Math.round(minimapSize * (engine.worldHeight / engine.worldWidth));
    preRenderMinimapBackground();
}

function startRenderLoop() {
    if (rafHandle !== null) cancelAnimationFrame(rafHandle);
    const tick = (now) => {
        if (!engine.gameRunning && unitAnimations.size === 0 && activeExplosions.length === 0) {
            rafHandle = null;
            return;
        }
        if (minimapDirty) {
            preRenderMinimapBackground();
            minimapDirty = false;
            needsRedraw = true;
        }
        if (needsRedraw || unitAnimations.size > 0 || activeExplosions.length > 0) {
            needsRedraw = false;
            drawMap(now);
            if (offscreenMinimapCanvas) drawMinimap();
            updateScrollbarThumbs();
        }
        rafHandle = requestAnimationFrame(tick);
    };
    rafHandle = requestAnimationFrame(tick);
}

function requestRedraw() {
    needsRedraw = true;
    if ((engine.gameRunning || unitAnimations.size > 0 || activeExplosions.length > 0) && rafHandle === null) {
        startRenderLoop();
    }
}

// --- TURN & PERSISTENCE ---

function handleEndTurn() {
    if (!engine.gameRunning || engine.currentPlayer !== PLAYER_ID) return;
    logMessage('Player ends turn.');
    engine.endPlayerTurn();
    updateUI();
    requestRedraw();

    logMessage('AI is thinking...', 'ai');
    setTimeout(() => {
        if (!engine.gameRunning) return;
        engine.runAITurn();
        minimapDirty = true;
        updateUI();
        requestRedraw();
        if (engine.gameRunning && !isAutoPlaying) {
            selectNextIdlePlayerUnit();
            logMessage("Player's turn.");
        }
    }, 150);
}

function handleSaveGame() {
    if (!engine.gameRunning) return;
    try {
        const state = engine.getSaveState();
        localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
        refreshLoadButtonState();
        logMessage(`Game saved (Day ${engine.currentDay}).`, 'success');
    } catch (err) {
        logMessage(`Save failed: ${err.message}`, 'error');
    }
}

async function handleLoadGame() {
    try {
        const raw = localStorage.getItem(SAVE_STORAGE_KEY);
        if (!raw) {
            logMessage('No saved game found.', 'error');
            return;
        }
        stopAutoPlay();
        unitAnimations.clear();
        if (!spritesLoaded) await preloadSprites();
        const state = JSON.parse(raw);
        engine.loadFromState(state);
        dom.startupModal.classList.add('hidden');
        dom.gameOverModal.classList.add('hidden');
        dom.saveGameButton.disabled = false;
        setupMinimapCanvas();
        handleResizeSync();
        const playerCity = Object.values(engine.cities).find(c => c.owner === PLAYER_ID);
        if (playerCity) centerViewOn(playerCity.x, playerCity.y);
        updateUI();
        requestRedraw();
        startRenderLoop();
        logMessage(`Saved game loaded (Day ${engine.currentDay}).`, 'success');
    } catch (err) {
        logMessage(`Load failed: ${err.message}`, 'error');
    }
}

// --- RENDERING ---

function drawUnitSpriteAtPixel(unitOrStub, sx, sy, sz, stackCount = 1) {
    const sprite = loadedSprites[unitOrStub.type];
    if (sprite) mapCtx.drawImage(sprite, sx, sy, sz, sz);

    mapCtx.strokeStyle = unitOrStub.owner === PLAYER_ID ? '#22c55e' : '#ef4444';
    mapCtx.lineWidth = Math.max(1.5, currentZoomFactor);
    mapCtx.strokeRect(sx + 0.5, sy + 0.5, sz - 1, sz - 1);

    if (unitOrStub.crippled) {
        const ratio = Math.max(0.1, unitOrStub.currentStrength / unitOrStub.strength);
        mapCtx.fillStyle = 'rgba(0,0,0,0.75)';
        mapCtx.fillRect(sx + 1, sy + sz - 4, sz - 2, 3);
        mapCtx.fillStyle = '#f59e0b';
        mapCtx.fillRect(sx + 1, sy + sz - 4, Math.max(2, Math.floor((sz - 2) * ratio)), 3);
    }

    if (stackCount > 1) {
        mapCtx.fillStyle = 'rgba(0,0,0,0.8)';
        mapCtx.fillRect(Math.floor(sx + sz * 0.58), Math.floor(sy + sz * 0.04), Math.ceil(sz * 0.38), Math.ceil(sz * 0.32));
        mapCtx.fillStyle = 'white';
        mapCtx.font = `bold ${Math.max(8, Math.ceil(sz * 0.3))}px Arial`;
        mapCtx.textAlign = 'right';
        mapCtx.textBaseline = 'top';
        mapCtx.fillText(`+${stackCount - 1}`, sx + sz * 0.94, sy + sz * 0.06);
    }

    // Transparent chroma-keyed cargo silhouette (no solid lime/white box hiding the ship!) + count badge
    if ((unitOrStub.owner === PLAYER_ID || engine.godMode) && unitOrStub.cargo?.length > 0) {
        const firstCargo = engine.units[unitOrStub.cargo[0]];
        const cargoType = firstCargo?.type || UNIT_TYPES_CONFIG[unitOrStub.type]?.canCarry?.[0];
        const cargoCutout = cargoType ? (loadedCutoutSprites[cargoType] || loadedSprites[cargoType]) : null;
        if (cargoCutout) {
            mapCtx.save();
            mapCtx.globalAlpha = 0.8;
            // Tuck compact silhouette on the upper deck so the Transport/Carrier hull stays clearly visible underneath
            const miniW = Math.max(6, Math.round(sz * 0.56));
            const miniH = Math.max(6, Math.round(sz * 0.56));
            const miniX = Math.floor(sx + sz - miniW - Math.max(1, sz * 0.04));
            const miniY = Math.floor(sy + Math.max(1, sz * 0.02));
            mapCtx.drawImage(cargoCutout, miniX, miniY, miniW, miniH);
            mapCtx.restore();
        }
        mapCtx.fillStyle = 'rgba(67, 56, 202, 0.92)';
        mapCtx.fillRect(Math.floor(sx + sz * 0.04), Math.floor(sy + sz * 0.04), Math.ceil(sz * 0.42), Math.ceil(sz * 0.34));
        mapCtx.fillStyle = 'white';
        mapCtx.font = `bold ${Math.max(8, Math.ceil(sz * 0.32))}px Arial`;
        mapCtx.textAlign = 'left';
        mapCtx.textBaseline = 'top';
        mapCtx.fillText(`${unitOrStub.cargo.length}`, sx + sz * 0.09, sy + sz * 0.06);
    }

    // Active transport loading/unloading or patrol badge (bottom-right)
    if (unitOrStub.status === 'loading' || unitOrStub.status === 'unloading' || unitOrStub.status === 'patrolling') {
        mapCtx.fillStyle = unitOrStub.status === 'loading'
            ? '#16a34a'
            : unitOrStub.status === 'unloading'
                ? '#d97706'
                : '#0891b2';
        mapCtx.fillRect(Math.floor(sx + sz * 0.55), Math.floor(sy + sz * 0.65), Math.ceil(sz * 0.42), Math.ceil(sz * 0.32));
        mapCtx.fillStyle = 'white';
        mapCtx.font = `bold ${Math.max(7, Math.ceil(sz * 0.28))}px Arial`;
        mapCtx.textAlign = 'center';
        mapCtx.textBaseline = 'middle';
        const tag = unitOrStub.status === 'loading' ? 'LD' : unitOrStub.status === 'unloading' ? 'UL' : 'PT';
        mapCtx.fillText(tag, sx + sz * 0.76, sy + sz * 0.82);
    }
}

function drawMap(now = performance.now()) {
    if (!mapCtx || !engine.gameMap || engine.gameMap.length === 0) return;
    mapCtx.clearRect(0, 0, mapCanvas.width, mapCanvas.height);

    const onScreenTileSize = TILE_SIZE * currentZoomFactor;
    const startTileX = Math.floor(viewportWorldX / TILE_SIZE);
    const endTileX = Math.ceil((viewportWorldX + mapCanvas.width / currentZoomFactor) / TILE_SIZE);
    const startTileY = Math.floor(viewportWorldY / TILE_SIZE);
    const endTileY = Math.ceil((viewportWorldY + mapCanvas.height / currentZoomFactor) / TILE_SIZE);

    // Prune completed animation segments & determine which units are actively animating
    const activeAnimFrames = [];
    const animatingUnitIds = new Set();

    for (const [unitId, queue] of unitAnimations.entries()) {
        while (queue.length > 0 && now >= queue[0].startTime + queue[0].duration) {
            queue.shift();
        }
        if (queue.length === 0) {
            unitAnimations.delete(unitId);
            continue;
        }
        const seg = queue[0];
        const t = Math.max(0, Math.min(1, (now - seg.startTime) / seg.duration));
        const curX = seg.fromX + (seg.toX - seg.fromX) * t;
        const curY = seg.fromY + (seg.toY - seg.fromY) * t;
        animatingUnitIds.add(unitId);
        activeAnimFrames.push({ unitId, seg, curX, curY });
    }

    // Layer 1: Terrain & Cities
    for (let ty = startTileY; ty < endTileY; ty++) {
        for (let tx = startTileX; tx < endTileX; tx++) {
            if (tx < 0 || tx >= engine.worldWidth || ty < 0 || ty >= engine.worldHeight) continue;
            const gameTile = engine.gameMap[ty][tx];
            const tileScreenX = (tx * TILE_SIZE - viewportWorldX) * currentZoomFactor;
            const tileScreenY = (ty * TILE_SIZE - viewportWorldY) * currentZoomFactor;
            const sx = Math.floor(tileScreenX);
            const sy = Math.floor(tileScreenY);
            const sz = Math.ceil(onScreenTileSize);

            if (!engine.isTileVisibleToPlayer(tx, ty)) {
                mapCtx.fillStyle = '#1a202c';
                mapCtx.fillRect(sx, sy, sz, sz);
                continue;
            }

            const terrainSprite = gameTile.terrain === TERRAIN_TYPES.WATER ? loadedSprites.WATER : loadedSprites.LAND;
            if (terrainSprite) {
                mapCtx.drawImage(terrainSprite, sx, sy, sz, sz);
            } else {
                mapCtx.fillStyle = gameTile.terrain === TERRAIN_TYPES.WATER ? '#2563eb' : '#6b8e23';
                mapCtx.fillRect(sx, sy, sz, sz);
            }

            // Subtle fog tint on unexplored tiles when viewing in God Mode
            if (engine.godMode && !gameTile.exploredByPlayer) {
                mapCtx.fillStyle = 'rgba(0, 0, 0, 0.22)';
                mapCtx.fillRect(sx, sy, sz, sz);
            }

            if (gameTile.cityId && engine.cities[gameTile.cityId]) {
                const city = engine.cities[gameTile.cityId];
                if (loadedSprites.CITY) mapCtx.drawImage(loadedSprites.CITY, sx, sy, sz, sz);
                let cityOverlayColor = 'rgba(160, 174, 192, 0.45)';
                if (city.owner === PLAYER_ID) cityOverlayColor = 'rgba(72, 187, 120, 0.5)';
                else if (city.owner === AI_ID) cityOverlayColor = 'rgba(245, 101, 101, 0.55)';
                mapCtx.fillStyle = cityOverlayColor;
                mapCtx.fillRect(sx, sy, sz, sz);
            }
        }
    }

    // Layer 2: Stationary Units & Selection
    for (let ty = startTileY; ty < endTileY; ty++) {
        for (let tx = startTileX; tx < endTileX; tx++) {
            if (tx < 0 || tx >= engine.worldWidth || ty < 0 || ty >= engine.worldHeight) continue;
            if (!engine.isTileVisibleToPlayer(tx, ty)) continue;

            const gameTile = engine.gameMap[ty][tx];
            const tileScreenX = (tx * TILE_SIZE - viewportWorldX) * currentZoomFactor;
            const tileScreenY = (ty * TILE_SIZE - viewportWorldY) * currentZoomFactor;
            const sx = Math.floor(tileScreenX);
            const sy = Math.floor(tileScreenY);
            const sz = Math.ceil(onScreenTileSize);

            const unitsToDisplay = gameTile.units
                .map(uid => engine.units[uid])
                .filter(u => engine.isUnitVisibleToPlayer(u) && !animatingUnitIds.has(u.id));

            if (unitsToDisplay.length > 0) {
                const selectedOnTile = unitsToDisplay.find(u => u.id === engine.selectedUnitId);
                const carrierOrTransport = unitsToDisplay.find(u => UNIT_TYPES_CONFIG[u.type]?.cargoCapacity > 0);
                // If an airborne plane or tank is stacked on the same tile as a Transport/Carrier,
                // keep the ship visible underneath and draw the stacked unit's transparent silhouette on top!
                if (carrierOrTransport && unitsToDisplay.length > 1) {
                    const topOverlayUnit = (selectedOnTile && selectedOnTile.id !== carrierOrTransport.id)
                        ? selectedOnTile
                        : unitsToDisplay.find(u => u.id !== carrierOrTransport.id);
                    drawUnitSpriteAtPixel(carrierOrTransport, sx, sy, sz, unitsToDisplay.length);
                    if (topOverlayUnit) {
                        const cutout = loadedCutoutSprites[topOverlayUnit.type];
                        if (cutout) {
                            mapCtx.save();
                            mapCtx.globalAlpha = 0.8;
                            mapCtx.drawImage(cutout, sx, sy, sz, sz);
                            mapCtx.restore();
                        }
                    }
                } else {
                    const unitToDisplay = selectedOnTile || unitsToDisplay[0];
                    drawUnitSpriteAtPixel(unitToDisplay, sx, sy, sz, unitsToDisplay.length);
                }
            }

            const selU = engine.units[engine.selectedUnitId];
            const selC = engine.cities[engine.selectedCityId];
            if ((selU && !animatingUnitIds.has(selU.id) && selU.x === tx && selU.y === ty) || (selC && selC.x === tx && selC.y === ty)) {
                mapCtx.strokeStyle = '#fde047';
                mapCtx.lineWidth = currentZoomFactor > 1 ? 2.5 : 2;
                mapCtx.strokeRect(sx + 1, sy + 1, sz - 2, sz - 2);
            }
        }
    }

    // Layer 3: Animated Moving Units (smooth tile-by-tile interpolation)
    for (const { unitId, seg, curX, curY } of activeAnimFrames) {
        const sx = Math.floor((curX * TILE_SIZE - viewportWorldX) * currentZoomFactor);
        const sy = Math.floor((curY * TILE_SIZE - viewportWorldY) * currentZoomFactor);
        const sz = Math.ceil(onScreenTileSize);
        const liveUnit = engine.units[unitId] || { type: seg.type, owner: seg.owner, cargo: [], crippled: false };

        // Subtle movement wake/trail from previous tile center to current center
        const prevCx = ((seg.fromX + 0.5) * TILE_SIZE - viewportWorldX) * currentZoomFactor;
        const prevCy = ((seg.fromY + 0.5) * TILE_SIZE - viewportWorldY) * currentZoomFactor;
        const currCx = sx + sz / 2;
        const currCy = sy + sz / 2;
        mapCtx.save();
        mapCtx.strokeStyle = seg.owner === PLAYER_ID ? 'rgba(253, 224, 71, 0.7)' : 'rgba(248, 113, 113, 0.7)';
        mapCtx.lineWidth = Math.max(2, currentZoomFactor * 1.5);
        mapCtx.beginPath();
        mapCtx.moveTo(prevCx, prevCy);
        mapCtx.lineTo(currCx, currCy);
        mapCtx.stroke();
        mapCtx.restore();

        drawUnitSpriteAtPixel(liveUnit, sx, sy, sz, 1);

        if (engine.selectedUnitId === unitId) {
            mapCtx.strokeStyle = '#fde047';
            mapCtx.lineWidth = 2;
            mapCtx.strokeRect(sx + 1, sy + 1, sz - 2, sz - 2);
        }
    }

    // Layer 4: High-contrast XOR Destination, Patrol, & Drag Lines
    const selectedUnitObj = engine.units[engine.selectedUnitId];
    if (selectedUnitObj?.patrol) {
        drawMovementLine(
            selectedUnitObj.patrol.a.x, selectedUnitObj.patrol.a.y,
            selectedUnitObj.patrol.b.x, selectedUnitObj.patrol.b.y,
            [3, 5], false, true
        );
    } else if (selectedUnitObj?.destination) {
        drawMovementLine(
            selectedUnitObj.x, selectedUnitObj.y,
            selectedUnitObj.destination.x, selectedUnitObj.destination.y,
            [6, 6], false, false
        );
    }

    if (isSettingPatrolMode && selectedUnitObj && patrolPreviewTile) {
        drawMovementLine(
            selectedUnitObj.x, selectedUnitObj.y,
            patrolPreviewTile.x, patrolPreviewTile.y,
            [3, 4], true, true
        );
    }

    if (isActuallyDraggingUnit && draggedUnitId && engine.units[draggedUnitId] && unitDragCurrentMouseMapCoords) {
        const unit = engine.units[draggedUnitId];
        drawMovementLine(
            unit.x, unit.y,
            unitDragCurrentMouseMapCoords.x, unitDragCurrentMouseMapCoords.y,
            isDraggingPatrol ? [3, 4] : [8, 4], true, isDraggingPatrol
        );
    }

    // Layer 5: Strategic Bomber Explosion & Shockwave Effects
    if (activeExplosions.length > 0) {
        drawBombExplosions(now);
    }
}

/**
 * Draws a high-contrast XOR ('difference') movement or patrol line that is crisp and unmistakable
 * over dark fog, blue ocean, light green/tan land, and cities alike.
 */
function drawMovementLine(startX, startY, endX, endY, dashes, isActiveDrag, isPatrol = false) {
    const startPixelX = ((startX * TILE_SIZE + TILE_SIZE / 2) - viewportWorldX) * currentZoomFactor;
    const startPixelY = ((startY * TILE_SIZE + TILE_SIZE / 2) - viewportWorldY) * currentZoomFactor;
    const endPixelX = ((endX * TILE_SIZE + TILE_SIZE / 2) - viewportWorldX) * currentZoomFactor;
    const endPixelY = ((endY * TILE_SIZE + TILE_SIZE / 2) - viewportWorldY) * currentZoomFactor;

    mapCtx.save();
    mapCtx.globalCompositeOperation = 'difference';
    mapCtx.strokeStyle = '#ffffff';
    mapCtx.lineWidth = isActiveDrag ? 3 : 2.5;
    mapCtx.setLineDash(dashes);
    mapCtx.beginPath();
    mapCtx.moveTo(startPixelX, startPixelY);
    mapCtx.lineTo(endPixelX, endPixelY);
    mapCtx.stroke();
    mapCtx.setLineDash([]);

    const sz = Math.ceil(TILE_SIZE * currentZoomFactor);
    const targetSx = Math.floor((endX * TILE_SIZE - viewportWorldX) * currentZoomFactor);
    const targetSy = Math.floor((endY * TILE_SIZE - viewportWorldY) * currentZoomFactor);
    mapCtx.lineWidth = 2;
    mapCtx.strokeRect(targetSx + 1, targetSy + 1, sz - 2, sz - 2);

    // Patrol routes highlight BOTH endpoints A and B
    if (isPatrol) {
        const startSx = Math.floor((startX * TILE_SIZE - viewportWorldX) * currentZoomFactor);
        const startSy = Math.floor((startY * TILE_SIZE - viewportWorldY) * currentZoomFactor);
        mapCtx.strokeRect(startSx + 1, startSy + 1, sz - 2, sz - 2);
    }
    mapCtx.restore();

    const dist = engine.getDistance(startX, startY, endX, endY);
    if (dist > 0) {
        const midX = (startPixelX + endPixelX) / 2;
        const midY = (startPixelY + endPixelY) / 2;
        const label = isPatrol ? `⇄ ${dist}` : dist.toString();
        const fontSize = Math.max(11, Math.ceil(TILE_SIZE * currentZoomFactor * 0.48));
        mapCtx.save();
        mapCtx.font = `bold ${fontSize}px Arial`;
        const textW = mapCtx.measureText(label).width;
        const padX = 5, padY = 2;
        const boxW = textW + padX * 2;
        const boxH = fontSize + padY * 2;
        mapCtx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        mapCtx.fillRect(midX - boxW / 2, midY - boxH - 4, boxW, boxH);
        mapCtx.strokeStyle = isPatrol ? '#22d3ee' : (isActiveDrag ? '#fde047' : '#60a5fa');
        mapCtx.lineWidth = 1.5;
        mapCtx.strokeRect(midX - boxW / 2, midY - boxH - 4, boxW, boxH);
        mapCtx.fillStyle = isPatrol ? '#67e8f9' : (isActiveDrag ? '#fde047' : '#93c5fd');
        mapCtx.textAlign = 'center';
        mapCtx.textBaseline = 'middle';
        mapCtx.fillText(label, midX, midY - boxH / 2 - 4);
        mapCtx.restore();
    }
}

function updateUI() {
    if (!engine.worldWidth) return;
    dom.dayCounter.textContent = engine.currentDay;
    dom.turnPlayer.textContent = engine.currentPlayer === PLAYER_ID ? 'Player' : 'AI';
    dom.playerCityCount.textContent = Object.values(engine.cities).filter(c => c.owner === PLAYER_ID).length;
    dom.aiCityCount.textContent = Object.values(engine.cities).filter(c => c.owner === AI_ID).length;
    dom.endTurnButton.disabled = !engine.gameRunning || engine.currentPlayer !== PLAYER_ID || isAutoPlaying;

    dom.selectedUnitInfo.classList.add('hidden');
    dom.selectedCityInfo.classList.add('hidden');
    dom.unitActions.classList.add('hidden');
    dom.cityActions.classList.add('hidden');

    const selectedUnitObj = engine.units[engine.selectedUnitId];
    const selectedCityObj = engine.cities[engine.selectedCityId];

    if (selectedUnitObj) {
        const config = UNIT_TYPES_CONFIG[selectedUnitObj.type];
        const effMoves = engine.getEffectiveMaxMoves(selectedUnitObj);
        const tile = engine.gameMap[selectedUnitObj.y]?.[selectedUnitObj.x];
        const friendlyStack = tile
            ? tile.units.map(id => engine.units[id]).filter(u => u && u.owner === selectedUnitObj.owner && u.status !== 'transported')
            : [];
        const stackIdx = friendlyStack.findIndex(u => u.id === selectedUnitObj.id);
        const stackBadge = friendlyStack.length > 1 ? ` <span class="text-yellow-300">[${stackIdx + 1}/${friendlyStack.length} on tile]</span>` : '';

        let info = `<b>${config.name} (#${selectedUnitObj.id})</b>${stackBadge}<br>Str: ${selectedUnitObj.currentStrength}/${config.strength} | Moves: ${selectedUnitObj.movesRemaining}/${effMoves}<br>`;
        if (config.isAir) info += `Fuel: ${selectedUnitObj.fuelRemaining}/${selectedUnitObj.maxFuel}<br>`;
        if (selectedUnitObj.type === 'BOMBER') {
            const bStats = engine.getBomberStats();
            info += `Blast: ${bStats.blastSize}x${bStats.blastSize} (${bStats.blastArea} tiles)<br>`;
        }
        if (selectedUnitObj.patrol) {
            const { a, b } = selectedUnitObj.patrol;
            info += `Patrol: (${a.x},${a.y}) ⇄ (${b.x},${b.y})<br>`;
        } else if (selectedUnitObj.destination) {
            info += `Dest: (${selectedUnitObj.destination.x},${selectedUnitObj.destination.y})<br>`;
        }
        if (config.cargoCapacity > 0) {
            const movableCargo = selectedUnitObj.cargo.filter(cid => engine.units[cid]?.movesRemaining > 0).length;
            info += `Cargo: ${selectedUnitObj.cargo.length}/${config.cargoCapacity} (${movableCargo} ready)<br>`;
        }
        info += `Status: ${selectedUnitObj.status}`;
        if (selectedUnitObj.crippled) info += ' (Crippled)';
        if (selectedUnitObj.status === 'transported') info += ` on #${selectedUnitObj.transportedBy}`;
        dom.selectedUnitInfo.innerHTML = info;
        dom.selectedUnitInfo.classList.remove('hidden');

        if (selectedUnitObj.owner === PLAYER_ID && engine.currentPlayer === PLAYER_ID && engine.gameRunning) {
            dom.unitActions.classList.remove('hidden');
            const isResting = selectedUnitObj.status === 'sleeping' || selectedUnitObj.status === 'loading' || selectedUnitObj.status === 'unloading';
            dom.sleepButton.classList.toggle('hidden', isResting);
            dom.wakeButton.classList.toggle('hidden', !isResting && selectedUnitObj.status !== 'patrolling');
            dom.cancelDestinationButton.classList.toggle('hidden', !selectedUnitObj.destination && !selectedUnitObj.patrol);
            dom.cancelDestinationButton.textContent = selectedUnitObj.patrol ? 'Cancel Patrol' : 'Cancel Dest.';
            if (dom.patrolButton) {
                const patrolActive = isSettingPatrolMode || selectedUnitObj.status === 'patrolling';
                dom.patrolButton.classList.toggle('btn-active', patrolActive);
                dom.patrolButton.classList.toggle('btn-secondary', !patrolActive);
                dom.patrolButton.textContent = isSettingPatrolMode ? 'Click Endpoint...' : 'Patrol';
            }

            const isTransport = config.cargoCapacity > 0;
            dom.transportModeGroup?.classList.toggle('hidden', !isTransport);
            if (isTransport) {
                const isLoading = selectedUnitObj.status === 'loading';
                const isUnloading = selectedUnitObj.status === 'unloading';
                const isDoingNothing = !isLoading && !isUnloading;

                dom.transportIdleButton.classList.toggle('btn-active', isDoingNothing);
                dom.transportIdleButton.classList.toggle('btn-secondary', !isDoingNothing);

                dom.loadTransportButton.classList.toggle('btn-active', isLoading);
                dom.loadTransportButton.classList.toggle('btn-secondary', !isLoading);

                dom.unloadTransportButton.classList.toggle('btn-active', isUnloading);
                dom.unloadTransportButton.classList.toggle('btn-secondary', !isUnloading);
                dom.unloadTransportButton.disabled = selectedUnitObj.cargo.length === 0 && !isUnloading;
            }
        }
    } else if (selectedCityObj) {
        let productionText = 'Idle';
        if (selectedCityObj.productionQueue) {
            const type = selectedCityObj.productionQueue.type;
            const config = UNIT_TYPES_CONFIG[type];
            const cost = type === 'BOMBER' ? engine.getBomberStats().cost : config.cost;
            productionText = `Producing: ${config.name} (${selectedCityObj.productionProgress}/${cost} days)`;
        }
        dom.selectedCityInfo.innerHTML = `<b>${selectedCityObj.name} (${selectedCityObj.owner})</b><br>Port: ${selectedCityObj.isPort ? 'Yes' : 'No'}<br>${productionText}`;
        dom.selectedCityInfo.classList.remove('hidden');
        if (selectedCityObj.owner === PLAYER_ID && engine.currentPlayer === PLAYER_ID && engine.gameRunning) {
            dom.cityActions.classList.remove('hidden');
        }
    }
}

function updateTileInfo(tileX, tileY) {
    if (!dom.tileInfo) return;
    if (tileX < 0 || tileX >= engine.worldWidth || tileY < 0 || tileY >= engine.worldHeight) {
        dom.tileInfo.textContent = '';
        return;
    }
    const tile = engine.gameMap[tileY]?.[tileX];
    if (!tile) return;
    if (!engine.isTileVisibleToPlayer(tileX, tileY)) {
        dom.tileInfo.textContent = `Tile (${tileX}, ${tileY}): Unexplored`;
        return;
    }
    const terrain = tile.terrain === TERRAIN_TYPES.LAND ? 'Land' : 'Water';
    const parts = [`Tile (${tileX}, ${tileY}): ${terrain}`];
    if (tile.cityId && engine.cities[tile.cityId]) {
        const c = engine.cities[tile.cityId];
        parts.push(`${c.name} [${c.owner}${c.isPort ? ', Port' : ''}]`);
    }
    const visibleUnits = tile.units.map(id => engine.units[id]).filter(u => engine.isUnitVisibleToPlayer(u));
    if (visibleUnits.length > 0) {
        parts.push(`${visibleUnits.length} unit${visibleUnits.length > 1 ? 's' : ''}`);
    }
    dom.tileInfo.textContent = parts.join(' | ');
}

// --- EVENT LISTENERS ---

function addEventListeners() {
    dom.startGameButton.addEventListener('click', initializeNewGameWithUI);
    dom.endTurnButton.addEventListener('click', handleEndTurn);
    dom.nextUnitButton.addEventListener('click', selectNextIdlePlayerUnit);
    dom.godModeButton?.addEventListener('click', toggleGodModeUI);
    dom.autoPlayButton?.addEventListener('click', toggleAutoPlay);
    dom.soundToggleButton?.addEventListener('click', toggleSoundUI);
    // Unlock Web Audio cleanly on first pointer/key interaction
    document.addEventListener('pointerdown', () => sound.unlock(), { once: true });
    dom.saveGameButton.addEventListener('click', handleSaveGame);
    dom.loadGameButton.addEventListener('click', handleLoadGame);
    dom.restartGameButton.addEventListener('click', () => {
        stopAutoPlay();
        dom.gameOverModal.classList.add('hidden');
        dom.startupModal.classList.remove('hidden');
    });
    dom.mapPreset.addEventListener('change', handlePresetChange);
    dom.landRatio.addEventListener('input', () => { dom.landRatioValue.textContent = dom.landRatio.value; });
    dom.difficultyRange.addEventListener('input', () => { dom.difficultyValue.textContent = dom.difficultyRange.value; });

    mapCanvas.addEventListener('mousedown', handleMapMouseDown);
    mapCanvas.addEventListener('dblclick', handleTileDoubleClick);
    mapCanvas.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('mousemove', handleGlobalMouseMove);
    document.addEventListener('mouseup', handleGlobalMouseUp);
    document.addEventListener('keydown', handleKeyDown);

    window.addEventListener('resize', handleResize);
    dom.hLeftArrow.addEventListener('click', () => scrollMap(-TILE_SIZE * 2, 0));
    dom.hRightArrow.addEventListener('click', () => scrollMap(TILE_SIZE * 2, 0));
    dom.vUpArrow.addEventListener('click', () => scrollMap(0, -TILE_SIZE * 2));
    dom.vDownArrow.addEventListener('click', () => scrollMap(0, TILE_SIZE * 2));
    dom.hTrack.addEventListener('mousedown', handleTrackClick);
    dom.vTrack.addEventListener('mousedown', handleTrackClick);
    dom.hThumb.addEventListener('mousedown', handleThumbMouseDown);
    dom.vThumb.addEventListener('mousedown', handleThumbMouseDown);
    dom.zoomSlider.addEventListener('input', e => applyZoom(parseFloat(e.target.value) / 100));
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

    dom.patrolButton?.addEventListener('click', togglePatrolPlacementMode);
    dom.sleepButton.addEventListener('click', () => {
        if (engine.selectedUnitId) {
            cancelPatrolPlacementMode();
            engine.sleepUnit(engine.selectedUnitId);
            updateUI();
            requestRedraw();
        }
    });
    dom.wakeButton.addEventListener('click', () => {
        if (engine.selectedUnitId) {
            cancelPatrolPlacementMode();
            engine.wakeUnit(engine.selectedUnitId);
            updateUI();
            requestRedraw();
        }
    });
    dom.cancelDestinationButton.addEventListener('click', () => {
        if (engine.selectedUnitId) {
            cancelPatrolPlacementMode();
            engine.cancelUnitDestination(engine.selectedUnitId);
            updateUI();
            requestRedraw();
        }
    });
    dom.transportIdleButton?.addEventListener('click', () => {
        if (engine.selectedUnitId) {
            engine.setTransportMode(engine.selectedUnitId, 'idle');
            updateUI();
            requestRedraw();
        }
    });
    dom.loadTransportButton.addEventListener('click', () => {
        if (engine.selectedUnitId) {
            const res = engine.setTransportMode(engine.selectedUnitId, 'loading');
            if (!res.ok && res.reason) logMessage(res.reason, 'error');
            updateUI();
            requestRedraw();
        }
    });
    dom.unloadTransportButton.addEventListener('click', () => {
        if (engine.selectedUnitId) {
            const res = engine.setTransportMode(engine.selectedUnitId, 'unloading');
            if (!res.ok && res.reason) logMessage(res.reason, 'error');
            minimapDirty = true;
            updateUI();
            requestRedraw();
        }
    });
}

/**
 * Creates a background-stripped transparent cutout canvas from a solid-background sprite
 * by chroma-keying pixels matching the top-left corner pixel color.
 */
function createTransparentCutout(img) {
    const w = img.naturalWidth || img.width || TILE_SIZE;
    const h = img.naturalHeight || img.height || TILE_SIZE;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    try {
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        const bgR = d[0], bgG = d[1], bgB = d[2], bgA = d[3];
        if (bgA > 10) {
            const threshold = 55;
            for (let i = 0; i < d.length; i += 4) {
                const dr = Math.abs(d[i] - bgR);
                const dg = Math.abs(d[i + 1] - bgG);
                const db = Math.abs(d[i + 2] - bgB);
                if (dr + dg + db < threshold * 2) {
                    d[i + 3] = 0;
                }
            }
            ctx.putImageData(imgData, 0, 0);
        }
    } catch {
        // Fallback if canvas readback is ever blocked
    }
    return canvas;
}

async function preloadSprites() {
    logMessage('Loading sprites...', 'system');
    const promises = Object.entries(SPRITE_PATHS).map(([key, path]) => new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
            loadedSprites[key] = img;
            if (UNIT_TYPES_CONFIG[key]) {
                loadedCutoutSprites[key] = createTransparentCutout(img);
            }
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
    }));
    await Promise.all(promises);
    spritesLoaded = true;
    logMessage('Sprites loaded.', 'success');
}

function logMessage(message, type = 'info', clear = false) {
    if (!dom.messageLog) return;
    if (clear) dom.messageLog.innerHTML = '';
    const p = document.createElement('p');
    p.textContent = `Day ${engine.currentDay}: ${message}`;
    const colors = {
        error: '#f87171',
        success: '#4ade80',
        ai: '#facc15',
        combat: '#fb923c',
        important: '#60a5fa',
        system: '#a78bfa'
    };
    if (colors[type]) p.style.color = colors[type];
    if (type === 'important') p.style.fontWeight = 'bold';
    dom.messageLog.prepend(p);
    while (dom.messageLog.children.length > 200) {
        dom.messageLog.removeChild(dom.messageLog.lastChild);
    }
}

// --- MAP INPUT ---

function togglePatrolPlacementMode() {
    if (!engine.gameRunning || engine.currentPlayer !== PLAYER_ID) return;
    const unit = engine.units[engine.selectedUnitId];
    if (!unit || unit.owner !== PLAYER_ID) return;

    if (isSettingPatrolMode) {
        cancelPatrolPlacementMode();
        updateUI();
        requestRedraw();
        return;
    }

    isSettingPatrolMode = true;
    patrolPreviewTile = null;
    mapCanvas.style.cursor = 'crosshair';
    logMessage('Patrol mode armed: click a destination tile to patrol back and forth (Esc to cancel).', 'important');
    updateUI();
    requestRedraw();
}

function cancelPatrolPlacementMode() {
    isSettingPatrolMode = false;
    patrolPreviewTile = null;
    if (mapCanvas) mapCanvas.style.cursor = '';
}

function handleMapMouseDown(event) {
    if (!engine.gameRunning) return;

    // If Patrol endpoint placement mode is armed, clicking a map tile sets the patrol immediately!
    if (isSettingPatrolMode && event.button === 0) {
        const { tileX, tileY } = screenToTileCoords(event.clientX, event.clientY);
        if (engine.selectedUnitId && tileX >= 0 && tileX < engine.worldWidth && tileY >= 0 && tileY < engine.worldHeight) {
            const res = engine.setUnitPatrol(engine.selectedUnitId, tileX, tileY);
            if (!res.ok && res.reason) logMessage(res.reason, 'error');
            minimapDirty = true;
        }
        cancelPatrolPlacementMode();
        updateUI();
        requestRedraw();
        return;
    }

    isDraggingStack = (event.button === 2 || event.ctrlKey);
    isDraggingPatrol = Boolean(event.shiftKey && event.button === 0 && !event.ctrlKey);
    if (isDraggingStack) event.preventDefault();

    isMouseDownOnMap = true;
    panStartX = event.clientX;
    panStartY = event.clientY;
    initialPanViewportX = viewportWorldX;
    initialPanViewportY = viewportWorldY;
    draggedUnitId = null;

    const { tileX, tileY } = screenToTileCoords(event.clientX, event.clientY);
    if (tileX < 0 || tileX >= engine.worldWidth || tileY < 0 || tileY >= engine.worldHeight) return;

    const tile = engine.gameMap[tileY][tileX];
    const selectedOnTile = engine.selectedUnitId &&
        engine.units[engine.selectedUnitId]?.x === tileX &&
        engine.units[engine.selectedUnitId]?.y === tileY &&
        engine.units[engine.selectedUnitId]?.owner === PLAYER_ID;

    if (selectedOnTile && engine.currentPlayer === PLAYER_ID) {
        draggedUnitId = engine.selectedUnitId;
    } else if (engine.currentPlayer === PLAYER_ID) {
        const playerUnitOnTile = tile.units
            .map(id => engine.units[id])
            .find(u => u && u.owner === PLAYER_ID && u.status !== 'transported');
        if (playerUnitOnTile) {
            draggedUnitId = playerUnitOnTile.id;
        }
    }
}

function handleGlobalMouseMove(event) {
    if (isMinimapPanning) {
        const rect = minimapCanvas.getBoundingClientRect();
        panToMinimapLocation(
            Math.max(0, Math.min(event.clientX - rect.left, dom.minimapCanvas.width)),
            Math.max(0, Math.min(event.clientY - rect.top, dom.minimapCanvas.height))
        );
        return;
    }
    if (isDraggingHScroll || isDraggingVScroll) {
        handleScrollbarThumbMouseMove(event);
        return;
    }
    if (isSettingPatrolMode) {
        const { tileX, tileY } = screenToTileCoords(event.clientX, event.clientY);
        patrolPreviewTile = (tileX >= 0 && tileX < engine.worldWidth && tileY >= 0 && tileY < engine.worldHeight)
            ? { x: tileX, y: tileY }
            : null;
        requestRedraw();
        return;
    }
    if (!isMouseDownOnMap) return;

    const dx = event.clientX - panStartX;
    const dy = event.clientY - panStartY;

    if (!isMapPanning && !isActuallyDraggingUnit && (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD)) {
        if (draggedUnitId) {
            isActuallyDraggingUnit = true;
            if (engine.selectedUnitId !== draggedUnitId) {
                engine.setSelectedUnit(draggedUnitId);
                updateUI();
            }
        } else {
            isMapPanning = true;
            mapCanvas.classList.add('panning');
        }
    }

    if (isMapPanning) {
        viewportWorldX = initialPanViewportX - (dx / currentZoomFactor);
        viewportWorldY = initialPanViewportY - (dy / currentZoomFactor);
        clampViewportWorldCoords();
        requestRedraw();
    } else if (isActuallyDraggingUnit) {
        const rect = viewportContainer.getBoundingClientRect();
        if (event.clientX < rect.left + EDGE_SCROLL_MARGIN) viewportWorldX -= EDGE_SCROLL_SPEED / currentZoomFactor;
        else if (event.clientX > rect.right - EDGE_SCROLL_MARGIN) viewportWorldX += EDGE_SCROLL_SPEED / currentZoomFactor;
        if (event.clientY < rect.top + EDGE_SCROLL_MARGIN) viewportWorldY -= EDGE_SCROLL_SPEED / currentZoomFactor;
        else if (event.clientY > rect.bottom - EDGE_SCROLL_MARGIN) viewportWorldY += EDGE_SCROLL_SPEED / currentZoomFactor;
        clampViewportWorldCoords();

        const { tileX, tileY } = screenToTileCoords(event.clientX, event.clientY);
        unitDragCurrentMouseMapCoords = (tileX >= 0 && tileX < engine.worldWidth && tileY >= 0 && tileY < engine.worldHeight)
            ? { x: tileX, y: tileY }
            : null;
        requestRedraw();
    }
}

function handleGlobalMouseUp(event) {
    const wasPanning = isMapPanning;
    const wasDragging = isActuallyDraggingUnit;
    const wasSimpleClick = isMouseDownOnMap && !wasPanning && !wasDragging;

    isMouseDownOnMap = false;
    isMapPanning = false;
    isActuallyDraggingUnit = false;
    mapCanvas.classList.remove('panning');

    if (wasDragging && draggedUnitId && unitDragCurrentMouseMapCoords && engine.gameRunning) {
        const initialUnit = engine.units[draggedUnitId];
        if (initialUnit) {
            if (isDraggingPatrol) {
                const res = engine.setUnitPatrol(initialUnit.id, unitDragCurrentMouseMapCoords.x, unitDragCurrentMouseMapCoords.y);
                if (!res.ok && res.reason) logMessage(res.reason, 'error');
            } else if (isDraggingStack) {
                const tileUnitIds = engine.gameMap[initialUnit.y][initialUnit.x].units.filter(uid => {
                    const u = engine.units[uid];
                    return u && u.owner === PLAYER_ID && u.status !== 'transported' && u.movesRemaining > 0;
                });
                logMessage(`Stack move order issued for ${tileUnitIds.length} units.`, 'info');
                engine.orderStackMove(tileUnitIds, unitDragCurrentMouseMapCoords.x, unitDragCurrentMouseMapCoords.y);
            } else {
                engine.orderMoveUnit(initialUnit.id, unitDragCurrentMouseMapCoords.x, unitDragCurrentMouseMapCoords.y);
            }
            minimapDirty = true;
        }
    } else if (wasSimpleClick && engine.gameRunning) {
        const { tileX, tileY } = screenToTileCoords(event.clientX, event.clientY);
        handleSelectionAndCycling(tileX, tileY);
    }

    draggedUnitId = null;
    unitDragCurrentMouseMapCoords = null;
    isDraggingStack = false;
    isDraggingPatrol = false;
    isMinimapPanning = false;
    minimapCanvas.classList.remove('panning');
    handleScrollbarThumbMouseUp();
    updateUI();
    requestRedraw();
}

function handleSelectionAndCycling(tileX, tileY) {
    if (tileX < 0 || tileX >= engine.worldWidth || tileY < 0 || tileY >= engine.worldHeight) {
        engine.clearSelection();
        updateTileInfo(-1, -1);
        return;
    }
    updateTileInfo(tileX, tileY);

    const clickedTile = engine.gameMap[tileY][tileX];
    if (!clickedTile || !engine.isTileVisibleToPlayer(tileX, tileY)) {
        engine.clearSelection();
        return;
    }

    // If a friendly unit is already selected and the player clicks an adjacent tile containing
    // an enemy unit (or enemy city for a Bomber), treat it directly as an attack!
    const selectedUnit = engine.units[engine.selectedUnitId];
    if (selectedUnit && selectedUnit.owner === PLAYER_ID && engine.currentPlayer === PLAYER_ID &&
        engine.getDistance(selectedUnit.x, selectedUnit.y, tileX, tileY) === 1) {
        const hasEnemyOnTile = clickedTile.units.some(id => {
            const u = engine.units[id];
            return u && u.owner !== PLAYER_ID && u.status !== 'transported' && engine.isUnitVisibleToPlayer(u);
        });
        const isBomberTargetCity = selectedUnit.type === 'BOMBER' && clickedTile.cityId &&
            engine.cities[clickedTile.cityId]?.owner !== PLAYER_ID &&
            engine.cities[clickedTile.cityId]?.owner !== 'neutral';

        if (hasEnemyOnTile || isBomberTargetCity) {
            const res = engine.attackAdjacentTile(selectedUnit.id, tileX, tileY);
            if (!res.ok && res.reason) logMessage(res.reason, 'error');
            minimapDirty = true;
            return;
        }
    }

    const cityOnTile = clickedTile.cityId ? engine.cities[clickedTile.cityId] : null;
    const playerUnitsOnTile = clickedTile.units
        .map(id => engine.units[id])
        .filter(u => u && u.owner === PLAYER_ID && u.status !== 'transported');
    const playerCityOnTile = cityOnTile?.owner === PLAYER_ID ? cityOnTile : null;

    // In God Mode, also allow clicking enemy stacks/cities to inspect them
    const visibleEnemyUnits = engine.godMode && playerUnitsOnTile.length === 0
        ? clickedTile.units.map(id => engine.units[id]).filter(u => u && u.owner !== PLAYER_ID && u.status !== 'transported')
        : [];
    const fallbackCity = engine.godMode && !playerCityOnTile && cityOnTile ? cityOnTile : null;

    const selectableEntities = [
        ...playerUnitsOnTile.map(u => ({ kind: 'unit', id: u.id })),
        ...(playerCityOnTile ? [{ kind: 'city', id: playerCityOnTile.id }] : []),
        ...visibleEnemyUnits.map(u => ({ kind: 'unit', id: u.id })),
        ...(fallbackCity ? [{ kind: 'city', id: fallbackCity.id }] : [])
    ];

    if (selectableEntities.length === 0) {
        engine.clearSelection();
        return;
    }

    const currentSelectedId = engine.selectedUnitId || engine.selectedCityId;
    const currentIndex = selectableEntities.findIndex(e => e.id === currentSelectedId);

    const chosen = (currentIndex !== -1 && selectableEntities.length > 1)
        ? selectableEntities[(currentIndex + 1) % selectableEntities.length]
        : selectableEntities[0];

    if (chosen.kind === 'city') engine.setSelectedCity(chosen.id);
    else engine.setSelectedUnit(chosen.id);
}

function isAnyModalOpen() {
    return [
        dom.startupModal,
        dom.productionModal,
        dom.confirmProductionChangeModal,
        dom.gameOverModal,
        dom.cityListModal,
        dom.pieceInfoModal
    ].some(m => m && !m.classList.contains('hidden'));
}

function handleKeyDown(event) {
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    if (event.key === 'Escape') {
        if (isSettingPatrolMode) {
            cancelPatrolPlacementMode();
        } else if (isActuallyDraggingUnit) {
            isActuallyDraggingUnit = false;
            isMouseDownOnMap = false;
            draggedUnitId = null;
            unitDragCurrentMouseMapCoords = null;
        } else if (!dom.productionModal.classList.contains('hidden')) {
            dom.productionModal.classList.add('hidden');
        } else if (!dom.cityListModal.classList.contains('hidden')) {
            dom.cityListModal.classList.add('hidden');
        } else if (!dom.pieceInfoModal.classList.contains('hidden')) {
            dom.pieceInfoModal.classList.add('hidden');
        } else if (isAutoPlaying) {
            stopAutoPlay();
        } else if (engine.selectedUnitId || engine.selectedCityId) {
            engine.clearSelection();
        }
        updateUI();
        requestRedraw();
        return;
    }

    if (!engine.gameRunning || isAnyModalOpen()) return;

    if (event.key === 'g' || event.key === 'G') {
        toggleGodModeUI();
    } else if (event.key === 'a' || event.key === 'A') {
        toggleAutoPlay();
    } else if (event.key === 'm' || event.key === 'M') {
        toggleSoundUI();
    } else if (event.key === 'p' || event.key === 'P') {
        togglePatrolPlacementMode();
    } else if (event.key === 'n' || event.key === 'N') {
        selectNextIdlePlayerUnit();
    } else if (event.key === ' ') {
        event.preventDefault();
        if (!isAutoPlaying) handleEndTurn();
    }
}

function handlePresetChange() {
    const preset = dom.mapPreset.value;
    const isCustom = preset === 'custom';
    dom.mapSize.disabled = !isCustom;
    dom.landRatio.disabled = !isCustom;
    dom.numIslands.disabled = !isCustom;
    let settings;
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
    if (!viewportContainer) return;
    const onScreenTileSize = TILE_SIZE * currentZoomFactor;
    const flashLeft = (x * TILE_SIZE - viewportWorldX) * currentZoomFactor;
    const flashTop = (y * TILE_SIZE - viewportWorldY) * currentZoomFactor;
    const flashDiv = document.createElement('div');
    flashDiv.style.position = 'absolute';
    flashDiv.style.left = `${flashLeft}px`;
    flashDiv.style.top = `${flashTop}px`;
    flashDiv.style.width = `${onScreenTileSize}px`;
    flashDiv.style.height = `${onScreenTileSize}px`;
    let flashClass = 'battle-flash-neutral';
    if (ownerType === PLAYER_ID) flashClass = 'battle-flash-player';
    else if (ownerType === AI_ID) flashClass = 'battle-flash-ai';
    flashDiv.className = flashClass;
    viewportContainer.appendChild(flashDiv);
    setTimeout(() => {
        if (viewportContainer.contains(flashDiv)) {
            viewportContainer.removeChild(flashDiv);
        }
    }, BATTLE_FLASH_DURATION);
}

function showGameOverModal(message, winner = engine.winner) {
    updateUI();
    requestRedraw();
    const fallback = winner === 'DRAW'
        ? 'DRAW! Both sides have lost all their cities!'
        : winner === PLAYER_ID
            ? 'VICTORY!'
            : 'DEFEAT!';
    dom.gameOverMessage.textContent = message || fallback;
    dom.gameOverMessage.style.color = winner === 'DRAW'
        ? '#fbbf24'
        : winner === PLAYER_ID
            ? '#4ade80'
            : '#f87171';
    dom.gameOverModal.classList.remove('hidden');
}

// --- MODALS ---

function handleTileDoubleClick(e) {
    if (!engine.gameRunning) return;
    const { tileX, tileY } = screenToTileCoords(e.clientX, e.clientY);
    if (tileX < 0 || tileX >= engine.worldWidth || tileY < 0 || tileY >= engine.worldHeight) return;

    const tile = engine.gameMap[tileY][tileX];
    if (!tile || !engine.isTileVisibleToPlayer(tileX, tileY)) return;

    const visibleUnits = tile.units
        .map(uid => engine.units[uid])
        .filter(u => engine.isUnitVisibleToPlayer(u));

    if (visibleUnits.length > 0) {
        openPieceInfoModal(visibleUnits);
    } else if (tile.cityId && engine.cities[tile.cityId]?.owner === PLAYER_ID) {
        engine.setSelectedCity(tile.cityId);
        updateUI();
        openProductionModal();
    }
}

function openCityListModal() {
    if (!engine.gameRunning) return;
    dom.cityListTableBody.innerHTML = '';
    const playerCities = Object.values(engine.cities).filter(c => c.owner === PLAYER_ID);

    for (const city of playerCities) {
        const row = document.createElement('tr');
        row.className = 'cursor-pointer hover:bg-gray-600';
        let producingText = 'Idle';
        let progressText = '-';
        if (city.productionQueue) {
            const type = city.productionQueue.type;
            const config = UNIT_TYPES_CONFIG[type];
            const cost = type === 'BOMBER' ? engine.getBomberStats().cost : config.cost;
            producingText = config.name;
            progressText = `${city.productionProgress}/${cost} days`;
        }
        row.innerHTML = `
            <td class="p-2">${city.name}${city.isPort ? ' (Port)' : ''}</td>
            <td class="p-2">(${city.x}, ${city.y})</td>
            <td class="p-2">${producingText}</td>
            <td class="p-2">${progressText}</td>
        `;
        row.addEventListener('click', () => {
            centerViewOn(city.x, city.y);
            engine.setSelectedCity(city.id);
            updateUI();
            requestRedraw();
            dom.cityListModal.classList.add('hidden');
        });
        dom.cityListTableBody.appendChild(row);
    }
    dom.cityListModal.classList.remove('hidden');
}

function openProductionModal() {
    const city = engine.cities[engine.selectedCityId];
    if (!city || city.owner !== PLAYER_ID) return;

    dom.productionCityName.textContent = `${city.name}${city.isPort ? ' (Port)' : ''}`;
    dom.productionList.innerHTML = '';

    if (city.productionQueue) {
        const type = city.productionQueue.type;
        const cfg = UNIT_TYPES_CONFIG[type];
        const cost = type === 'BOMBER' ? engine.getBomberStats().cost : cfg.cost;
        dom.currentProductionInfo.textContent = `Currently producing: ${cfg.name} (${city.productionProgress}/${cost} days)`;
    } else {
        dom.currentProductionInfo.textContent = 'Currently idle.';
    }

    // Only list units this city can actually build (hide naval units for non-port cities!)
    Object.entries(UNIT_TYPES_CONFIG).forEach(([type, config]) => {
        if (config.productionGroup === 'naval' && !city.isPort) return;
        const bStats = type === 'BOMBER' ? engine.getBomberStats() : null;
        const cost = bStats ? bStats.cost : config.cost;
        const label = bStats ? `${config.name} (${bStats.blastSize}x${bStats.blastSize} / ${bStats.blastArea} tiles)` : config.name;
        const btn = document.createElement('button');
        const isCurrent = city.productionQueue?.type === type;
        btn.className = `btn w-full text-left mb-1 ${isCurrent ? 'btn-active' : 'btn-secondary'}`;
        btn.innerHTML = `${label} <span class="float-right">Cost: ${cost} days</span>`;
        btn.addEventListener('click', () => {
            const status = engine.setCityProduction(city.id, type);
            if (status === 'applied' || status === 'unchanged') {
                if (status === 'applied') logMessage(`${city.name} production set to ${config.name}.`, 'info');
                dom.productionModal.classList.add('hidden');
                updateUI();
            } else if (status === 'confirm_needed') {
                pendingProductionChange = { cityId: city.id, unitType: type };
                dom.confirmProductionChangeText.textContent = `Changing production to ${config.name} will discard progress on the current unit. Continue?`;
                dom.confirmProductionChangeModal.classList.remove('hidden');
            }
        });
        dom.productionList.appendChild(btn);
    });

    dom.productionModal.classList.remove('hidden');
}

function confirmProductionChange() {
    if (pendingProductionChange.cityId && pendingProductionChange.unitType) {
        const city = engine.cities[pendingProductionChange.cityId];
        const cfg = UNIT_TYPES_CONFIG[pendingProductionChange.unitType];
        engine.forceCityProduction(pendingProductionChange.cityId, pendingProductionChange.unitType);
        logMessage(`${city.name} production changed to ${cfg.name}.`, 'important');
        pendingProductionChange = { cityId: null, unitType: null };
        dom.confirmProductionChangeModal.classList.add('hidden');
        dom.productionModal.classList.add('hidden');
        updateUI();
    }
}

function handleHaltProduction() {
    if (engine.selectedCityId && engine.cities[engine.selectedCityId]) {
        engine.haltProduction(engine.selectedCityId);
        logMessage(`Production halted in ${engine.cities[engine.selectedCityId].name}.`, 'info');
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
    const effMoves = engine.getEffectiveMaxMoves(unit);

    let html = `
        <h3 class="text-lg font-bold">${config.name} (#${unit.id}) [${index + 1}/${pieceInfoModalUnits.length}]</h3>
        <p>Owner: ${unit.owner}</p>
        <p>Strength: ${unit.currentStrength} / ${config.strength}</p>
        <p>Moves: ${unit.movesRemaining} / ${effMoves}</p>
    `;
    if (config.isAir) {
        html += `<p>Fuel: ${unit.fuelRemaining} / ${unit.maxFuel}</p>`;
    }
    if (config.cargoCapacity > 0 && (unit.owner === PLAYER_ID || engine.godMode)) {
        html += `<p>Cargo: ${unit.cargo.length} / ${config.cargoCapacity}</p>`;
    }
    html += `<p>Status: ${unit.status}${unit.crippled ? ' (Crippled)' : ''}</p>`;

    dom.pieceInfoContent.innerHTML = html;
    dom.prevPieceButton.disabled = index === 0;
    dom.nextPieceButton.disabled = index === pieceInfoModalUnits.length - 1;
}

function selectNextIdlePlayerUnit() {
    if (!engine.gameRunning) return;
    const idleUnits = Object.values(engine.units).filter(
        u => u.owner === PLAYER_ID && u.movesRemaining > 0 && u.status === 'idle'
    );
    if (idleUnits.length === 0) {
        logMessage('No idle units with moves remaining.', 'info');
        return;
    }
    lastSelectedIdleUnitIndex = (lastSelectedIdleUnitIndex + 1) % idleUnits.length;
    const unitToSelect = idleUnits[lastSelectedIdleUnitIndex];
    engine.setSelectedUnit(unitToSelect.id);
    centerViewOn(unitToSelect.x, unitToSelect.y);
    updateTileInfo(unitToSelect.x, unitToSelect.y);
    updateUI();
    requestRedraw();
}

// --- VIEWPORT, MINIMAP & SCROLLBARS ---

function screenToTileCoords(screenX, screenY) {
    const rect = mapCanvas.getBoundingClientRect();
    const canvasX = screenX - rect.left;
    const canvasY = screenY - rect.top;
    const worldX = viewportWorldX + (canvasX / currentZoomFactor);
    const worldY = viewportWorldY + (canvasY / currentZoomFactor);
    return {
        tileX: Math.floor(worldX / TILE_SIZE),
        tileY: Math.floor(worldY / TILE_SIZE)
    };
}

function clampViewportWorldCoords() {
    if (!mapCanvas || mapCanvas.width === 0 || !engine.worldWidth) return;
    const worldWidthPx = engine.worldWidth * TILE_SIZE;
    const worldHeightPx = engine.worldHeight * TILE_SIZE;
    const viewW = mapCanvas.width / currentZoomFactor;
    const viewH = mapCanvas.height / currentZoomFactor;
    const maxScrollX = Math.max(0, worldWidthPx - viewW);
    const maxScrollY = Math.max(0, worldHeightPx - viewH);
    viewportWorldX = Math.max(0, Math.min(viewportWorldX, maxScrollX));
    viewportWorldY = Math.max(0, Math.min(viewportWorldY, maxScrollY));
}

function centerViewOn(mapTileX, mapTileY) {
    const viewW = mapCanvas.width / currentZoomFactor;
    const viewH = mapCanvas.height / currentZoomFactor;
    viewportWorldX = (mapTileX * TILE_SIZE + TILE_SIZE / 2) - (viewW / 2);
    viewportWorldY = (mapTileY * TILE_SIZE + TILE_SIZE / 2) - (viewH / 2);
    clampViewportWorldCoords();
    requestRedraw();
}

function handleResizeSync() {
    if (!viewportContainer) return;
    mapCanvas.width = viewportContainer.clientWidth || 800;
    mapCanvas.height = viewportContainer.clientHeight || 600;
    clampViewportWorldCoords();
}

function handleResize() {
    requestAnimationFrame(() => {
        handleResizeSync();
        requestRedraw();
    });
}

function preRenderMinimapBackground() {
    if (!engine.gameMap || engine.gameMap.length === 0 || !dom.minimapCanvas) return;
    const w = dom.minimapCanvas.width;
    const h = dom.minimapCanvas.height;
    if (!offscreenMinimapCanvas || offscreenMinimapCanvas.width !== w || offscreenMinimapCanvas.height !== h) {
        offscreenMinimapCanvas = document.createElement('canvas');
        offscreenMinimapCanvas.width = w;
        offscreenMinimapCanvas.height = h;
        offscreenMinimapCtx = offscreenMinimapCanvas.getContext('2d');
    }
    const tileW = w / engine.worldWidth;
    const tileH = h / engine.worldHeight;

    for (let y = 0; y < engine.worldHeight; y++) {
        for (let x = 0; x < engine.worldWidth; x++) {
            const tile = engine.gameMap[y][x];
            if (!engine.isTileVisibleToPlayer(x, y)) {
                offscreenMinimapCtx.fillStyle = '#111827';
            } else if (tile.cityId && engine.cities[tile.cityId]) {
                const owner = engine.cities[tile.cityId].owner;
                offscreenMinimapCtx.fillStyle = owner === PLAYER_ID ? '#4ade80' : owner === AI_ID ? '#f87171' : '#e2e8f0';
            } else {
                offscreenMinimapCtx.fillStyle = tile.terrain === TERRAIN_TYPES.LAND ? '#15803d' : '#1d4ed8';
            }
            offscreenMinimapCtx.fillRect(x * tileW, y * tileH, Math.ceil(tileW), Math.ceil(tileH));
        }
    }
}

function drawMinimap() {
    if (!minimapCtx || !offscreenMinimapCanvas || !engine.worldWidth) return;
    minimapCtx.clearRect(0, 0, dom.minimapCanvas.width, dom.minimapCanvas.height);
    minimapCtx.drawImage(offscreenMinimapCanvas, 0, 0, dom.minimapCanvas.width, dom.minimapCanvas.height);

    const tileW = dom.minimapCanvas.width / engine.worldWidth;
    const tileH = dom.minimapCanvas.height / engine.worldHeight;
    for (const unit of Object.values(engine.units)) {
        if (!engine.isUnitVisibleToPlayer(unit)) continue;
        minimapCtx.fillStyle = unit.owner === PLAYER_ID ? '#fde047' : '#fb7185';
        minimapCtx.fillRect(unit.x * tileW, unit.y * tileH, Math.max(2, tileW), Math.max(2, tileH));
    }

    const worldWidthPx = engine.worldWidth * TILE_SIZE;
    const worldHeightPx = engine.worldHeight * TILE_SIZE;
    const viewW = mapCanvas.width / currentZoomFactor;
    const viewH = mapCanvas.height / currentZoomFactor;
    const rx = (viewportWorldX / worldWidthPx) * dom.minimapCanvas.width;
    const ry = (viewportWorldY / worldHeightPx) * dom.minimapCanvas.height;
    const rw = Math.min(dom.minimapCanvas.width, (viewW / worldWidthPx) * dom.minimapCanvas.width);
    const rh = Math.min(dom.minimapCanvas.height, (viewH / worldHeightPx) * dom.minimapCanvas.height);
    minimapCtx.strokeStyle = 'rgba(239, 68, 68, 0.9)';
    minimapCtx.lineWidth = 1.5;
    minimapCtx.strokeRect(rx, ry, rw, rh);
}

function updateScrollbarThumbs() {
    if (!engine.gameRunning || !mapCanvas.width || !dom.hTrack || !dom.vTrack) return;
    const worldWidthPx = engine.worldWidth * TILE_SIZE;
    const worldHeightPx = engine.worldHeight * TILE_SIZE;
    const viewW = mapCanvas.width / currentZoomFactor;
    const viewH = mapCanvas.height / currentZoomFactor;

    const showH = worldWidthPx > viewW + 1;
    dom.hScrollbarContainer.style.display = showH ? 'flex' : 'none';
    if (showH) {
        const trackW = dom.hTrack.offsetWidth || 1;
        const thumbW = Math.min(trackW, Math.max(20, (viewW / worldWidthPx) * trackW));
        const maxScrollX = Math.max(1, worldWidthPx - viewW);
        const thumbX = (viewportWorldX / maxScrollX) * Math.max(0, trackW - thumbW);
        dom.hThumb.style.width = `${thumbW}px`;
        dom.hThumb.style.left = `${thumbX}px`;
    }

    const showV = worldHeightPx > viewH + 1;
    dom.vScrollbarContainer.style.display = showV ? 'flex' : 'none';
    if (showV) {
        const trackH = dom.vTrack.offsetHeight || 1;
        const thumbH = Math.min(trackH, Math.max(20, (viewH / worldHeightPx) * trackH));
        const maxScrollY = Math.max(1, worldHeightPx - viewH);
        const thumbY = (viewportWorldY / maxScrollY) * Math.max(0, trackH - thumbH);
        dom.vThumb.style.height = `${thumbH}px`;
        dom.vThumb.style.top = `${thumbY}px`;
    }
}

function handleMinimapMouseDown(e) {
    if (!engine.gameRunning) return;
    isMinimapPanning = true;
    minimapCanvas.classList.add('panning');
    const rect = minimapCanvas.getBoundingClientRect();
    panToMinimapLocation(e.clientX - rect.left, e.clientY - rect.top);
}

function panToMinimapLocation(minimapX, minimapY) {
    const worldX = (minimapX / dom.minimapCanvas.width) * (engine.worldWidth * TILE_SIZE);
    const worldY = (minimapY / dom.minimapCanvas.height) * (engine.worldHeight * TILE_SIZE);
    centerViewOn(Math.floor(worldX / TILE_SIZE), Math.floor(worldY / TILE_SIZE));
}

function handleScrollbarThumbMouseMove(event) {
    if (isDraggingHScroll) {
        const dx = event.clientX - scrollThumbDragStartX;
        const avail = Math.max(1, dom.hTrack.offsetWidth - dom.hThumb.offsetWidth);
        const maxScrollX = Math.max(0, engine.worldWidth * TILE_SIZE - mapCanvas.width / currentZoomFactor);
        viewportWorldX = initialViewportWorldX_scroll + (dx / avail) * maxScrollX;
        clampViewportWorldCoords();
        requestRedraw();
    }
    if (isDraggingVScroll) {
        const dy = event.clientY - scrollThumbDragStartY;
        const avail = Math.max(1, dom.vTrack.offsetHeight - dom.vThumb.offsetHeight);
        const maxScrollY = Math.max(0, engine.worldHeight * TILE_SIZE - mapCanvas.height / currentZoomFactor);
        viewportWorldY = initialViewportWorldY_scroll + (dy / avail) * maxScrollY;
        clampViewportWorldCoords();
        requestRedraw();
    }
}

function handleScrollbarThumbMouseUp() {
    isDraggingHScroll = false;
    isDraggingVScroll = false;
    dom.hThumb?.classList.remove('thumb-active');
    dom.vThumb?.classList.remove('thumb-active');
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
        const direction = clickX > dom.hThumb.offsetLeft + dom.hThumb.offsetWidth / 2 ? 1 : -1;
        scrollMap(direction * (mapCanvas.width / currentZoomFactor) * 0.5, 0);
    } else if (e.target.id === 'vTrack') {
        const clickY = e.clientY - rect.top;
        const direction = clickY > dom.vThumb.offsetTop + dom.vThumb.offsetHeight / 2 ? 1 : -1;
        scrollMap(0, direction * (mapCanvas.height / currentZoomFactor) * 0.5);
    }
}

function scrollMap(dx, dy) {
    viewportWorldX += dx;
    viewportWorldY += dy;
    clampViewportWorldCoords();
    requestRedraw();
}

function applyZoom(newZoom, mouseX, mouseY) {
    const rect = mapCanvas.getBoundingClientRect();
    const canvasX = (mouseX ?? (rect.left + rect.width / 2)) - rect.left;
    const canvasY = (mouseY ?? (rect.top + rect.height / 2)) - rect.top;

    const worldXBefore = viewportWorldX + canvasX / currentZoomFactor;
    const worldYBefore = viewportWorldY + canvasY / currentZoomFactor;

    currentZoomFactor = Math.max(MIN_ZOOM, Math.min(newZoom, MAX_ZOOM));

    viewportWorldX = worldXBefore - canvasX / currentZoomFactor;
    viewportWorldY = worldYBefore - canvasY / currentZoomFactor;

    clampViewportWorldCoords();
    dom.zoomSlider.value = Math.round(currentZoomFactor * 100);
    dom.zoomValueLabel.textContent = currentZoomFactor.toFixed(2) + 'x';
    requestRedraw();
}

function handleMouseWheelZoom(e) {
    e.preventDefault();
    const zoomDelta = e.deltaY > 0 ? -0.1 : 0.1;
    applyZoom(currentZoomFactor + zoomDelta, e.clientX, e.clientY);
}
