/**
 * @file tests/browser-smoke.mjs
 * @description End-to-end browser harness smoke test.
 * Spawns server.py on a localhost port, launches headless Chrome/Edge with CDP,
 * drives the UI as a real player (start game, select/move unit, open City List &
 * Production modals, Save & Load, End Turn x3), and asserts ZERO JS console errors
 * or uncaught exceptions.
 *
 * Usage:
 *     node tests/browser-smoke.mjs
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const PORT = 18765;
const CDP_PORT = 19222;
const BASE_URL = `http://127.0.0.1:${PORT}/`;

function findPython() {
    const candidates = [
        'C:\\Users\\berni\\AppData\\Local\\Programs\\Python\\Python314\\python.exe',
        'py',
        'python',
        'python3'
    ];
    for (const c of candidates) {
        if (c.includes('\\') && fs.existsSync(c)) return c;
    }
    return 'py';
}

function findBrowser() {
    const candidates = [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
    ];
    for (const c of candidates) {
        if (fs.existsSync(c)) return c;
    }
    throw new Error('No Chromium-based browser (Chrome or Edge) found.');
}

async function waitForUrl(url, timeoutMs = 10000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        try {
            const res = await fetch(url);
            if (res.ok) return res;
        } catch {}
        await new Promise(r => setTimeout(r, 150));
    }
    throw new Error(`Timed out waiting for ${url}`);
}

class CDPClient {
    constructor(wsUrl) {
        this.ws = new WebSocket(wsUrl);
        this.nextId = 1;
        this.pending = new Map();
        this.events = [];
        this.ready = new Promise((resolve, reject) => {
            this.ws.addEventListener('open', resolve, { once: true });
            this.ws.addEventListener('error', reject, { once: true });
        });
        this.ws.addEventListener('message', ev => {
            const msg = JSON.parse(ev.data);
            if (msg.id && this.pending.has(msg.id)) {
                const { resolve, reject } = this.pending.get(msg.id);
                this.pending.delete(msg.id);
                if (msg.error) reject(new Error(msg.error.message));
                else resolve(msg.result);
            } else if (msg.method) {
                this.events.push(msg);
                if (this.onEvent) this.onEvent(msg);
            }
        });
    }

    send(method, params = {}) {
        const id = this.nextId++;
        return new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
            this.ws.send(JSON.stringify({ id, method, params }));
        });
    }

    async eval(expression) {
        const res = await this.send('Runtime.evaluate', {
            expression,
            awaitPromise: true,
            returnByValue: true
        });
        if (res.exceptionDetails) {
            throw new Error(`Page eval exception: ${res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
        }
        return res.result?.value;
    }

    close() {
        this.ws.close();
    }
}

async function run() {
    const pythonExe = findPython();
    const browserExe = findBrowser();
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-cdp-'));

    const serverProc = spawn(pythonExe, [path.join(ROOT_DIR, 'server.py'), '--port', String(PORT)], {
        cwd: ROOT_DIR,
        stdio: ['ignore', 'pipe', 'pipe']
    });
    serverProc.stdout.on('data', d => process.stdout.write(`[server] ${d}`));
    serverProc.stderr.on('data', d => process.stderr.write(`[server-err] ${d}`));

    let browserProc = null;
    let cdp = null;

    try {
        await waitForUrl(BASE_URL);
        await fetch(`${BASE_URL}__console/log`, { method: 'DELETE' });

        browserProc = spawn(browserExe, [
            '--headless=new',
            '--disable-gpu',
            '--no-first-run',
            '--no-default-browser-check',
            `--remote-debugging-port=${CDP_PORT}`,
            `--user-data-dir=${userDataDir}`,
            '--window-size=1280,800',
            'about:blank'
        ], { stdio: 'ignore' });

        await waitForUrl(`http://127.0.0.1:${CDP_PORT}/json/list`);
        const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
        const pageTarget = targets.find(t => t.type === 'page');
        assert.ok(pageTarget?.webSocketDebuggerUrl, 'Could not find browser page target');

        cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
        await cdp.ready;

        const cdpErrors = [];
        cdp.onEvent = (msg) => {
            if (msg.method === 'Runtime.exceptionThrown') {
                cdpErrors.push(`Exception: ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`);
            } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
                const text = (msg.params.args || []).map(a => a.value ?? a.description ?? '').join(' ');
                cdpErrors.push(`console.error: ${text}`);
            }
        };

        await cdp.send('Runtime.enable');
        await cdp.send('Page.enable');
        await cdp.send('Page.navigate', { url: BASE_URL });
        // Wait until DOMContentLoaded & module script finished initializing window.__SC_ENGINE__
        for (let i = 0; i < 40; i++) {
            const ready = await cdp.eval(`Boolean(window.__SC_ENGINE__ && document.readyState === 'complete')`);
            if (ready) break;
            await new Promise(r => setTimeout(r, 150));
        }

        // 1. Verify startup modal is visible and start a fast 30x30 game
        const started = await cdp.eval(`(async () => {
            document.getElementById('mapPreset').value = 'custom';
            document.getElementById('mapPreset').dispatchEvent(new Event('change'));
            document.getElementById('mapSize').value = '30';
            document.getElementById('numIslands').value = '4';
            document.getElementById('startGameButton').click();
            await new Promise(r => setTimeout(r, 600));
            return {
                running: window.__SC_ENGINE__?.gameRunning,
                day: window.__SC_ENGINE__?.currentDay,
                startupHidden: document.getElementById('startupModal').classList.contains('hidden'),
                playerCities: Object.values(window.__SC_ENGINE__.cities).filter(c => c.owner === 'player').length,
                aiCities: Object.values(window.__SC_ENGINE__.cities).filter(c => c.owner === 'ai').length
            };
        })()`);

        console.log('Game started state:', started);
        assert.equal(started.running, true, 'Game should be running');
        assert.equal(started.startupHidden, true, 'Startup modal should hide');
        assert.equal(started.playerCities, 1);
        assert.equal(started.aiCities, 1);

        // 2. Test Next Unit button, City List modal (4 columns!), Production modal, Save & Load, and End Turn x3
        const uiFlow = await cdp.eval(`(async () => {
            const eng = window.__SC_ENGINE__;
            // Click Next Unit button
            document.getElementById('nextUnitButton').click();
            const selectedUnitAfterNext = eng.selectedUnitId;

            // Open City List modal & verify 4 columns per row
            document.getElementById('cityListButton').click();
            const firstRow = document.querySelector('#cityListTableBody tr');
            const tdCount = firstRow ? firstRow.querySelectorAll('td').length : 0;
            // Click row to select city and close modal
            firstRow.click();
            const selectedCityAfterList = eng.selectedCityId;

            // Open Production modal & set ARMY; verify unbuildable units are HIDDEN (zero disabled buttons!)
            document.getElementById('openProductionModalButton').click();
            const prodInfoText = document.getElementById('currentProductionInfo').textContent;
            const prodButtons = Array.from(document.querySelectorAll('#productionList button'));
            const disabledProdButtons = prodButtons.filter(b => b.disabled).length;
            const armyBtn = prodButtons.find(b => b.textContent.includes('Army'));
            armyBtn.click();
            const cityQueue = eng.cities[selectedCityAfterList].productionQueue?.type;

            // Test God Mode toggle via keyboard 'g' and button
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'g' }));
            const godModeAfterKey = eng.godMode;
            const godBtnTextOn = document.getElementById('godModeButton').textContent;
            document.getElementById('godModeButton').click();
            const godModeAfterClickOff = eng.godMode;

            // Test Single-Click stack cycling on player capital with 2 armies + city
            const cap = eng.cities[selectedCityAfterList];
            eng.createUnit('ARMY', 'player', cap.x, cap.y);
            const canvas = document.getElementById('mapCanvas');
            const clickCap = () => {
                const pos = window.__SC_UI__.tileToScreenCoords(cap.x, cap.y);
                canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: pos.x, clientY: pos.y, bubbles: true }));
                document.dispatchEvent(new MouseEvent('mouseup', { clientX: pos.x, clientY: pos.y, bubbles: true }));
            };
            clickCap();
            const firstSel = eng.selectedUnitId || eng.selectedCityId;
            clickCap();
            const secondSel = eng.selectedUnitId || eng.selectedCityId;
            clickCap();
            const thirdSel = eng.selectedUnitId || eng.selectedCityId;
            const stackCycled = (firstSel !== secondSel) && (secondSel !== thirdSel) && (firstSel !== thirdSel);

            // Test Carrier 3-state UI buttons (Do Nothing / Loading / Unloading) + Patrol button
            let waterTile = null;
            for (let y = 1; y < eng.worldHeight - 1 && !waterTile; y++) {
                for (let x = 1; x < eng.worldWidth - 1 && !waterTile; x++) {
                    if (eng.gameMap[y][x].terrain === 0) waterTile = { x, y };
                }
            }
            let carrierButtonsOk = false;
            if (waterTile) {
                const testCarrier = eng.createUnit('CARRIER', 'player', waterTile.x, waterTile.y);
                const testFighter = eng.createUnit('FIGHTER', 'player', waterTile.x, waterTile.y);
                eng.setSelectedUnit(testCarrier.id);
                document.getElementById('loadTransportButton').click();
                const loadedOnCarrier = testCarrier.cargo.includes(testFighter.id);
                const idleBtnExists = !document.getElementById('transportIdleButton').classList.contains('hidden');
                document.getElementById('transportIdleButton').click();
                const backToIdle = testCarrier.status === 'idle';
                carrierButtonsOk = loadedOnCarrier && idleBtnExists && backToIdle;
            }

            // Test Patrol button arming + clicking an endpoint tile
            const patrolArmy = eng.createUnit('ARMY', 'player', cap.x, cap.y);
            eng.setSelectedUnit(patrolArmy.id);
            const patrolTarget = eng.getAdjacentTiles(cap.x, cap.y).find(p => eng.gameMap[p.y][p.x].terrain === 1);
            let patrolUiOk = false;
            if (patrolTarget) {
                document.getElementById('patrolButton').click();
                const pos = window.__SC_UI__.tileToScreenCoords(patrolTarget.x, patrolTarget.y);
                canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: pos.x, clientY: pos.y, button: 0, bubbles: true }));
                document.dispatchEvent(new MouseEvent('mouseup', { clientX: pos.x, clientY: pos.y, button: 0, bubbles: true }));
                patrolUiOk = Boolean(patrolArmy.patrol || patrolArmy.x === patrolTarget.x);
            }

            // Test adjacent click-to-attack: selected player unit clicking an adjacent enemy tile attacks & deducts 1 move
            let clickAttackOk = false;
            if (patrolTarget) {
                const atkArmy = eng.createUnit('ARMY', 'player', cap.x, cap.y);
                const enemyTarget = eng.createUnit('ARMY', 'ai', patrolTarget.x, patrolTarget.y);
                eng.setSelectedUnit(atkArmy.id);
                const movesBefore = atkArmy.movesRemaining;
                const pos = window.__SC_UI__.tileToScreenCoords(patrolTarget.x, patrolTarget.y);
                canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: pos.x, clientY: pos.y, button: 0, bubbles: true }));
                document.dispatchEvent(new MouseEvent('mouseup', { clientX: pos.x, clientY: pos.y, button: 0, bubbles: true }));
                // Either attacker won (deducting 1 move) or attacker died on loss — either way combat happened!
                const enemyDied = !eng.units[enemyTarget.id];
                const attackerDied = !eng.units[atkArmy.id];
                const moveDeducted = eng.units[atkArmy.id] ? (atkArmy.movesRemaining === movesBefore - 1) : true;
                clickAttackOk = (enemyDied || attackerDied) && moveDeducted;
            }

            // Test Bomber detonation + Canvas explosion effect renders cleanly with zero errors
            const aiCap = Object.values(eng.cities).find(c => c.owner === 'ai');
            let bombEffectOk = false;
            if (aiCap) {
                // Place backup AI city on a guaranteed land tile outside the 3x3 blast so game stays running
                let bx = aiCap.x >= 10 ? aiCap.x - 6 : aiCap.x + 6;
                let by = aiCap.y >= 10 ? aiCap.y - 6 : aiCap.y + 6;
                for (let y = 0; y < eng.mapSize; y++) {
                    for (let x = 0; x < eng.mapSize; x++) {
                        if (Math.max(Math.abs(x - aiCap.x), Math.abs(y - aiCap.y)) >= 5 && eng.map[y][x].terrain === 1 && !eng.map[y][x].cityId) {
                            bx = x; by = y; break;
                        }
                    }
                    if (eng.map[by][bx].terrain === 1 && !eng.map[by][bx].cityId) break;
                }
                const backupAi = eng.createCity(bx, by, 'ai', 'Backup');
                const testBomber = eng.createUnit('BOMBER', 'player', Math.max(0, aiCap.x - 1), Math.max(0, aiCap.y - 1));
                eng.detonateBomber(testBomber.id, aiCap.x, aiCap.y);
                await new Promise(r => setTimeout(r, 150)); // let several explosion animation frames render
                bombEffectOk = !eng.units[testBomber.id] && aiCap.owner === 'neutral';
                aiCap.owner = 'ai';
                if (backupAi) backupAi.owner = 'neutral';
            }

            // Test Sound subsystem toggle button & 'm' hotkey
            const soundInitiallyExists = Boolean(window.__SC_SOUND__);
            const muteBefore = window.__SC_SOUND__.muted;
            document.getElementById('soundToggleButton').click();
            const muteAfterClick = window.__SC_SOUND__.muted;
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
            const muteAfterKey = window.__SC_SOUND__.muted;
            const soundToggleOk = soundInitiallyExists && (muteAfterClick !== muteBefore) && (muteAfterKey === muteBefore);

            // Test Auto Play button advances at least 1 turn automatically then stops
            const dayBeforeAuto = eng.currentDay;
            document.getElementById('autoPlayButton').click();
            await new Promise(r => setTimeout(r, 600));
            document.getElementById('autoPlayButton').click();
            const dayAfterAuto = eng.currentDay;

            // Save game & reload game
            document.getElementById('saveGameButton').click();
            const loadEnabled = !document.getElementById('loadGameButton').disabled;
            document.getElementById('loadGameButton').click();
            await new Promise(r => setTimeout(r, 150));

            // Advance 2 full turns via End Turn button
            const dayBeforeManualTurns = eng.currentDay;
            for (let i = 0; i < 2; i++) {
                document.getElementById('endTurnButton').click();
                await new Promise(r => setTimeout(r, 300));
            }
            const dayAfterManualTurns = eng.currentDay;

            // Trigger victory via engine to confirm gameOver modal does NOT throw ES-module const error!
            for (const c of Object.values(eng.cities)) {
                if (c.owner === 'ai') c.owner = 'player';
            }
            eng.checkWinCondition();
            const gameOverVisible = !document.getElementById('gameOverModal').classList.contains('hidden');

            return {
                selectedUnitAfterNext,
                tdCount,
                selectedCityAfterList,
                prodInfoText,
                disabledProdButtons,
                cityQueue,
                godModeAfterKey,
                godBtnTextOn,
                godModeAfterClickOff,
                stackCycled,
                carrierButtonsOk,
                patrolUiOk,
                clickAttackOk,
                bombEffectOk,
                soundToggleOk,
                autoAdvanced: dayAfterAuto > dayBeforeAuto,
                loadEnabled,
                manualTurnsAdvanced: dayAfterManualTurns - dayBeforeManualTurns,
                gameOverVisible
            };
        })()`);

        console.log('UI interaction flow result:', uiFlow);
        assert.ok(uiFlow.selectedUnitAfterNext, 'Next Unit button should select an idle unit');
        assert.equal(uiFlow.tdCount, 4, 'City List rows should have 4 columns matching headers');
        assert.ok(uiFlow.selectedCityAfterList, 'Clicking City List row should select the city');
        assert.ok(uiFlow.prodInfoText.length > 0, 'Production modal should populate currentProductionInfo');
        assert.equal(uiFlow.disabledProdButtons, 0, 'Unbuildable units must be hidden, not shown disabled/redlined');
        assert.equal(uiFlow.cityQueue, 'ARMY', 'City production should be set to ARMY');
        assert.equal(uiFlow.godModeAfterKey, true, 'Pressing G should enable God Mode');
        assert.equal(uiFlow.godBtnTextOn, 'God Mode: ON');
        assert.equal(uiFlow.godModeAfterClickOff, false, 'Clicking God Mode button should disable it');
        assert.equal(uiFlow.stackCycled, true, 'Single-clicking a stack should cycle through stacked units/city');
        assert.equal(uiFlow.carrierButtonsOk, true, 'Carrier 3-state controls (Do Nothing / Loading / Unloading) should work cleanly');
        assert.equal(uiFlow.patrolUiOk, true, 'Patrol button + click endpoint should initiate patrol cleanly');
        assert.equal(uiFlow.clickAttackOk, true, 'Selected unit clicking an adjacent enemy tile should directly attack and deduct 1 move');
        assert.equal(uiFlow.bombEffectOk, true, 'Bomber detonation and canvas explosion animation should execute cleanly');
        assert.equal(uiFlow.soundToggleOk, true, 'Sound toggle button and M hotkey should toggle mute cleanly');
        assert.equal(uiFlow.autoAdvanced, true, 'Auto Play should advance turns automatically');
        assert.equal(uiFlow.loadEnabled, true, 'Load button should enable after Save');
        assert.equal(uiFlow.manualTurnsAdvanced, 2, '2 manual turns should advance day by 2');
        assert.equal(uiFlow.gameOverVisible, true, 'Game Over modal should open cleanly without TypeError');

        // 3. Check both CDP console errors AND server.py /__console/log
        const serverConsoleLog = await (await fetch(`${BASE_URL}__console/log`)).json();
        const serverErrors = serverConsoleLog.filter(e => e.level === 'error' || e.level === 'exception' || e.level === 'rejection');

        assert.deepEqual(cdpErrors, [], `CDP reported browser errors: ${cdpErrors.join(' | ')}`);
        assert.deepEqual(serverErrors, [], `server.py console watcher reported errors: ${JSON.stringify(serverErrors)}`);

        console.log('PASS: Live browser smoke test completed with 0 JS errors.');
    } finally {
        cdp?.close();
        browserProc?.kill();
        serverProc.kill();
        try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    }
}

run().catch(err => {
    console.error('BROWSER SMOKE TEST FAILED:', err);
    process.exit(1);
});
