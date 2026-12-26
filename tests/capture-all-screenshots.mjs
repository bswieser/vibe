#!/usr/bin/env node
/**
 * @file tests/capture-all-screenshots.mjs
 * @description Headless Chromium CDP harvester that visits every project listed
 * in vibe.htm (reusing one server.py + one browser instance) and captures 2-3
 * distinct, live-action / in-progress gameplay screenshots per project into
 * `<Project>/tests/screenshots/<stem>-{1,2,3}.jpg`.
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
    REPO_ROOT,
    CDPClient,
    findPython,
    findBrowser,
    getFreePort,
    waitForUrl,
    resolveScreenshotPath
} from './cdp-harness.mjs';

// All 55 projects/tools listed in vibe.htm
const TARGETS = [
    { path: 'Eagle/index.html', shots: 3, custom: 'eagle' },
    { path: 'BadSanta/index.html', shots: 3, custom: 'badsanta' },
    { path: 'eos/index.html', shots: 3, custom: 'eos' },
    { path: 'SpacewardClone/index.html', shots: 3, custom: 'spaceward' },
    { path: 'Floorplan/index.html', shots: 3, custom: 'floorplan' },
    { path: 'Anneal/index.html', shots: 3, custom: 'anneal' },
    { path: 'LightCycles3D/index.html', shots: 3, custom: 'lightcycles3d' },
    { path: 'Sabotage2/index.html', shots: 2, custom: 'sabotage2' },
    { path: 'Alan/index.html', shots: 2, custom: 'alan' },
    { path: 'Theogny/index.html', shots: 3, custom: 'theogny' },
    { path: 'StrategicConquest/stratcon-rf3.htm', shots: 3, custom: 'stratcon' },
    { path: 'JWorldDomination/index.html', shots: 3, custom: 'jwd' },
    { path: 'WizardsQuest/index.html', shots: 3, custom: 'wizards' },
    { path: 'ShadowsOverSahran/index.html', shots: 2, custom: 'sahran' },
    { path: 'Obsidian/index.html', shots: 2, custom: 'obsidian' },
    { path: 'ColossalCave/index.html', shots: 2, custom: 'colossal' },
    { path: 'Choplifter3D/index.html', shots: 2, custom: 'choplifter3d' },
    { path: 'Choplifter/index.html', shots: 2, custom: 'choplifter2d' },
    { path: 'Choplifter/modeler.html', shots: 2, custom: 'modeler' },
    { path: 'BilesToad/index.html', shots: 2, custom: 'bilestoad' },
    { path: 'StickmanStreetFight/index.html', shots: 2, custom: 'stickman' },
    { path: 'Broadsides/index.html', shots: 2, custom: 'broadsides' },
    { path: 'DART/index.html', shots: 2, custom: 'dart' },
    { path: 'ApeAscend/index.html', shots: 2, custom: 'apeascend' },
    { path: 'SpaceWars/index.html', shots: 2, custom: 'spacewars' },
    { path: 'Gorgon/index.html', shots: 2, custom: 'gorgon' },
    { path: 'SpaceEggs/index.html', shots: 2, custom: 'spaceeggs' },
    { path: 'SpaceParanoids/index.html', shots: 2, custom: 'spaceparanoids' },
    { path: 'Firebug/index.html', shots: 2, custom: 'firebug' },
    { path: 'Sabotage/index.html', shots: 2, custom: 'sabotage' },
    { path: 'bcqft/index.html', shots: 2, custom: 'bcqft' },
    { path: 'trumpman/index.html', shots: 2, custom: 'trumpman' },
    { path: 'CoptsnRobbers/index.html', shots: 2, custom: 'coptsnrobbers' },
    { path: 'CoptsnRobbers/editor.html', shots: 2, custom: 'copts-editor' },
    { path: 'MultiSnake/index.html', shots: 2, custom: 'multisnake' },
    { path: 'SnakeChase/index.html', shots: 2, custom: 'snakechase' },
    { path: 'JSnakes/index.html', shots: 2, custom: 'jsnakes' },
    { path: 'RobotChase/index.html', shots: 2, custom: 'robotchase' },
    { path: 'CityChase/index.html', shots: 2, custom: 'citychase' },
    { path: 'fishao/index.html', shots: 2, custom: 'fishao' },
    { path: 'Hockey/index.html', shots: 2, custom: 'hockey' },
    { path: 'Sudoku/index.html', shots: 2, custom: 'sudoku' },
    { path: 'SuperPaint/index.html', shots: 2, custom: 'superpaint' },
    { path: 'Bernio/index.html', shots: 2, custom: 'bernio' },
    { path: 'WineRate/index.html', shots: 3, custom: 'winerate' },
    { path: 'MimusLTC/index.html', shots: 2, custom: 'mimus-ltc' },
    { path: 'LiquidNN/index.html', shots: 2, custom: 'liquidnn' },
    { path: 'StigmergySwarm/index.html', shots: 2, custom: 'stigmergy' },
    { path: 'MimusLifecycle/index.html', shots: 2, custom: 'mimus-lifecycle' },
    { path: 'Trebuchet/index.html', shots: 2, custom: 'trebuchet' },
    { path: 'myna/index.html', shots: 2, custom: 'myna' },
    { path: 'TreasureChest/index.html', shots: 2, custom: 'treasurechest' },
    { path: 'kanban/index.html', shots: 2, custom: 'kanban' },
    { path: 'Match/index.html', shots: 2, custom: 'match' },
    { path: 'ProjectVelocity/index.html', shots: 2, custom: 'velocity' }
];

const KEY_CODES = {
    Enter: 13,
    ' ': 32,
    ArrowLeft: 37,
    ArrowUp: 38,
    ArrowRight: 39,
    ArrowDown: 40,
    KeyA: 65,
    KeyD: 68,
    KeyE: 69,
    KeyF: 70,
    KeyJ: 74,
    KeyK: 75,
    KeyQ: 81,
    KeyS: 83,
    KeyW: 87,
    KeyZ: 90
};

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function holdKey(cdp, key, ms = 250) {
    const code = key === ' ' ? 'Space' : (key.length === 1 ? `Key${key.toUpperCase()}` : key);
    const vk = KEY_CODES[code] || KEY_CODES[key] || 0;
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk }).catch(() => {});
    await sleep(ms);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk }).catch(() => {});
}

async function tapKey(cdp, key, count = 1, gapMs = 90) {
    for (let i = 0; i < count; i++) {
        await holdKey(cdp, key, 65);
        if (i < count - 1) await sleep(gapMs);
    }
}

async function captureJpg(cdp, outPath) {
    const res = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 84 });
    const buf = Buffer.from(res.data, 'base64');
    fs.writeFileSync(outPath, buf);
    return buf.length;
}

async function navigateAndSettle(cdp, url) {
    const loaded = new Promise(resolve => {
        const prev = cdp.onEvent;
        cdp.onEvent = (msg) => {
            if (prev) prev(msg);
            if (msg.method === 'Page.loadEventFired') {
                cdp.onEvent = prev;
                resolve();
            }
        };
    });
    await cdp.send('Page.navigate', { url });
    await Promise.race([loaded, sleep(4500)]);
    await sleep(450);
}

async function clickCenter(cdp, selector) {
    const pt = await cdp.eval(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return null;
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    if (!pt) return false;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
    return true;
}

async function clickAt(cdp, x, y) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}

async function runCustomCapture(cdp, target) {
    const out1 = resolveScreenshotPath('/' + target.path, '1');
    const out2 = resolveScreenshotPath('/' + target.path, '2');
    const out3 = resolveScreenshotPath('/' + target.path, '3');

    switch (target.custom) {
    case 'eagle': {
        await cdp.waitForCondition(
            `Boolean(window.__EAGLE_VIEWER__ && window.__EAGLE_VIEWER__.viewer && window.__EAGLE_VIEWER__.viewer.eagle3ds.loaded)`,
            12000
        );
        // Shot 1: Chase Cam — Orbital Insertion Burn lifting away from Moonbase Alpha
        await cdp.eval(`(async () => {
            const api = window.__EAGLE_VIEWER__;
            api.setViewMode('chase');
            api.viewer.mission.playing = false;
            api.viewer.mission.seek(12.6);
            for (let i = 0; i < 20; i++) await new Promise(r => requestAnimationFrame(r));
        })()`);
        await sleep(180);
        await captureJpg(cdp, out1); // Shot 1: Orbital Insertion Burn (Chase)

        // Shot 2: 1st-Person POV Cockpit pitched nose-down on Gravity-Turn Orbital Insertion
        await cdp.eval(`(async () => {
            const api = window.__EAGLE_VIEWER__;
            api.setViewMode('pov');
            api.viewer.mission.playing = false;
            api.viewer.mission.seek(14.0);
            for (let i = 0; i < 16; i++) await new Promise(r => requestAnimationFrame(r));
        })()`);
        await sleep(180);
        await captureJpg(cdp, out2); // Shot 2: 1st-Person POV Cockpit Orbit

        // Shot 3: Studio Eagle.3ds Hangar Inspector (3/4 Hero view with Rescue Pod on Pad 2)
        await cdp.eval(`(async () => {
            const api = window.__EAGLE_VIEWER__;
            api.setViewMode('hangar');
            document.querySelector('#pod-buttons button[data-pod="rescue"]')?.click();
            api.viewer.setCameraPreset('hero');
            document.getElementById('toggle-panel')?.click();
            for (let i = 0; i < 45; i++) await new Promise(r => requestAnimationFrame(r));
        })()`);
        await sleep(220);
        await captureJpg(cdp, out3); // Shot 3: Studio Eagle.3ds Hangar Inspector
        return 3;
    }

    case 'badsanta': {
        await cdp.waitForCondition(`window.__BADSANTA__ && window.__BADSANTA__.engine`, 6000);
        // Shot 1: Active Christmas village flight with falling presents, deliveries & roof chaos!
        await cdp.eval(`(() => {
            const api = window.__BADSANTA__;
            const eng = api.engine;
            for (let i = 0; i < 60 * 14; i++) eng.step(1 / 60);
            eng.tossPresent({ manual: true });
            for (let i = 0; i < 16; i++) eng.step(1 / 60);
            api.render();
        })()`);
        await sleep(160);
        await captureJpg(cdp, out1); // Shot 1: 50/50 Chimney Express & Bobbing Reindeer

        // Shot 2: NORAD Fighter Jet + Channel 4 News Helicopter Flyby Chaos!
        await cdp.eval(`(() => {
            const api = window.__BADSANTA__;
            const eng = api.engine;
            eng.flybys = [];
            const jet = eng.spawnFlyby('jet');
            jet.x = 590; jet.y = 92;
            const chop = eng.spawnFlyby('chopper');
            chop.x = 760; chop.y = 148; chop.dir = -1; chop.vx = -160;
            for (let i = 0; i < 8; i++) eng.step(1 / 60);
            api.render();
        })()`);
        await sleep(160);
        await captureJpg(cdp, out2); // Shot 2: NORAD Fighter Jet & News Chopper Flyby

        // Shot 3: Banner Biplane + Lost UFO + Rooftop Crash Debris Comedy!
        await cdp.eval(`(() => {
            const api = window.__BADSANTA__;
            const eng = api.engine;
            eng.flybys = [];
            const bp = eng.spawnFlyby('biplane');
            bp.x = 770; bp.y = 74; bp.dir = 1; bp.vx = 128;
            const ufo = eng.spawnFlyby('ufo');
            ufo.x = 185; ufo.y = 250; ufo.baseY = 250;
            const h = eng.houses.find(hh => hh.x > 300 && hh.x < 680);
            if (h) {
                const crashP = eng.tossPresent({ manual: false, targetHouse: h, intendedOutcome: 'smashed' });
                if (crashP) {
                    crashP.x = h.x + h.width * 0.25;
                    crashP.y = eng.getHouseRoofSurfaceY(h, crashP.x);
                    crashP.vy = 180;
                }
            }
            for (let i = 0; i < 12; i++) eng.step(1 / 60);
            api.render();
        })()`);
        await sleep(160);
        await captureJpg(cdp, out3); // Shot 3: Rooftop Splat, Sky-Banner & UFO Cameo
        return 3;
    }

    case 'eos': {
        await cdp.waitForCondition(`window.EOS && window.EOS.App && document.getElementById('title-canvas')`, 6000);
        await sleep(300);
        await captureJpg(cdp, out1); // Shot 1: Retro 8-Bit SS Curved-Earth Title & Mission Roster

        // Launch Research mission, build an iconic multi-wing high-res orbital station (with Shuttleport, Solar Collector, Labs & Telescope)!
        await cdp.eval(`(() => {
            const app = window.EOS.App;
            app.startNewMission();
            const st = app.getState();
            const d = st.directors[0];
            d.cash = 900; // showcase rich multi-wing blueprint station
            const sid = d.stations[0].id;
            const place = (defId, x, y, rotation = 0, initialStatus = 'Commerce') =>
                app.dispatch({ type: 'PLACE_MODULE', stationId: sid, defId, x, y, rotation, initialStatus });
            place('command', 4, 5, 0);
            place('long_connector', 6, 5, 0);
            place('solar_collector', 8, 4, 0, 'Commerce');
            place('station_power', 4, 3, 270);
            place('life_b', 2, 5, 0);
            place('galley_gym', 4, 6, 90);
            place('short_connector', 1, 5, 0);
            place('chemical_lab', 1, 3, 270, 'Commerce');
            place('computer_lab', 1, 6, 90, 'Research');
            place('logistics', 6, 6, 90);
            place('shuttle_port', 7, 6, 90, 'Commerce');
            app.dispatch({ type: 'ADVANCE_QUARTER' });
            app.setView('tools', 'stations');
        })()`);
        await sleep(350);
        await captureJpg(cdp, out2); // Shot 2: Active 12x11 Orbital Station Blueprint & Crew Support

        // Shot 3: Solar System Exploration / Orbit Map View with active Lunar Probe!
        await cdp.eval(`(() => {
            const app = window.EOS.App;
            app.dispatch({ type: 'LAUNCH_PROBE', destBodyId: 'moon' });
            app.setView('tools', 'planets');
        })()`);
        await sleep(300);
        await captureJpg(cdp, out3); // Shot 3: Solar System & Deep-Space Ops
        return 3;
    }

    case 'spaceward': {
        await cdp.waitForCondition(`window.__spacewardApp && window.__spacewardApp.game.stars.length === 36`, 6000);
        await cdp.eval(`(() => {
            const app = window.__spacewardApp;
            const g = app.game;
            const p1 = g.getHumanPlayer();
            const home = g.getStar(p1.homeStarId);
            const ftr = g.shipDesigns.find(d => d.ownerId === p1.id && d.hullClass === 'Fighter');
            const tnk = g.shipDesigns.find(d => d.ownerId === p1.id && d.hullClass === 'Tanker');
            if (ftr) g._spawnFleet(p1, ftr, 3, home);
            if (tnk) g._spawnFleet(p1, tnk, 1, home);
            const near = g.stars.filter(s => s.id !== home.id).sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y));
            const hop1 = near[0], hop2 = near[1];
            hop1.ownerId = p1.id; hop1.population = 140;
            g._recordExploration(p1, hop1); g._recordExploration(p1, hop2);
            const scout = g.getStationedFleets(home.id, p1.id).find(f => g.getDesign(f.designId)?.hullClass === 'Scout');
            app.ui.selectedStarId = home.id; app.ui.selectedFleetId = scout.id;
            app.ui.dragFleetId = scout.id; app.ui.dragGroupIds = [scout.id];
            app.ui.dragWaypoints = [hop1.id];
            app.ui.dragCurWorldX = hop2.x; app.ui.dragCurWorldY = hop2.y;
            app.centerOnWorld((home.x + hop2.x) / 2, (home.y + hop2.y) / 2, 1.0);
            app.refreshAllUI();
        })()`);
        await sleep(200);
        await captureJpg(cdp, out1);

        await cdp.eval(`(() => {
            const app = window.__spacewardApp;
            const g = app.game;
            const p1 = g.getHumanPlayer();
            const home = g.getStar(p1.homeStarId);
            app.ui.dragFleetId = null; app.ui.dragWaypoints = [];
            const far = g.stars.filter(s => s.id !== home.id).map(s => ({ s, d: Math.hypot(s.x - home.x, s.y - home.y) / 68 })).filter(x => x.d >= 2.2 && x.d <= 3.9).sort((a, b) => b.d - a.d);
            const scouts = g.getStationedFleets(home.id, p1.id).filter(f => g.getDesign(f.designId)?.hullClass === 'Scout');
            if (scouts[0] && far[0]) g.orderFleetRoute(p1.id, scouts[0].id, [far[0].s.id]);
            g.endTurn();
            app.centerOnWorld(home.x, home.y, 0.92);
            app.refreshAllUI();
        })()`);
        await sleep(200);
        await captureJpg(cdp, out2);

        await cdp.eval(`(() => {
            const app = window.__spacewardApp;
            app.openShipyardModal();
            document.getElementById('desHull').value = 'Dreadnought';
            document.getElementById('desHull').dispatchEvent(new Event('change'));
        })()`);
        await sleep(200);
        await captureJpg(cdp, out3);
        return 3;
    }

    case 'floorplan': {
        await cdp.waitForCondition(`window.__floorplanApp`, 6000);
        await sleep(300);
        await captureJpg(cdp, out1);
        await cdp.eval(`document.getElementById('btn-3d')?.click()`);
        await sleep(350);
        await captureJpg(cdp, out2);
        await cdp.eval(`document.getElementById('mode-cam-btn')?.click()`);
        await sleep(350);
        await captureJpg(cdp, out3);
        return 3;
    }

    case 'anneal': {
        await cdp.waitForCondition(`window.__annealApp`, 6000);
        await cdp.eval(`(() => {
            const spd = document.querySelector('#speedSlider, input[id*="speed" i]');
            if (spd) { spd.value = spd.max; spd.dispatchEvent(new Event('input')); }
            const startBtn = Array.from(document.querySelectorAll('button')).find(b => /start/i.test(b.textContent || ''));
            if (startBtn) startBtn.click();
        })()`);
        await sleep(1400);
        await captureJpg(cdp, out1);
        await cdp.eval(`(() => {
            const modeBtn = Array.from(document.querySelectorAll('button, option')).find(el => /race/i.test(el.textContent || '') || el.dataset?.mode === 'race' || el.value === 'race');
            if (modeBtn && modeBtn.tagName === 'BUTTON') modeBtn.click();
            else {
                const sel = document.querySelector('select');
                if (sel) { sel.value = 'race'; sel.dispatchEvent(new Event('change')); }
            }
            const startBtn = Array.from(document.querySelectorAll('button')).find(b => /start/i.test(b.textContent || ''));
            if (startBtn) startBtn.click();
        })()`);
        await sleep(1000);
        await captureJpg(cdp, out2);
        await cdp.eval(`(() => {
            const preset = document.querySelector('#presetSelect, select[id*="preset" i], select[id*="layout" i]');
            if (preset) { preset.value = 'spiral'; preset.dispatchEvent(new Event('change')); }
            const startBtn = Array.from(document.querySelectorAll('button')).find(b => /start/i.test(b.textContent || ''));
            if (startBtn) startBtn.click();
        })()`);
        await sleep(600);
        await captureJpg(cdp, out3);
        return 3;
    }

    case 'alan': {
        await cdp.waitForCondition(`window.__alanApp`, 6000);
        await cdp.eval(`(() => {
            if (window.__alanApp?.startDemo) window.__alanApp.startDemo(0);
            else document.querySelector('[data-track], button')?.click();
        })()`);
        await sleep(500);
        await captureJpg(cdp, out1);
        await cdp.eval(`(() => {
            const tabs = Array.from(document.querySelectorAll('[data-viz], .viz-tab'));
            if (tabs[1]) tabs[1].click();
            const dreamBtn = Array.from(document.querySelectorAll('button')).find(b => /dream/i.test(b.textContent || ''));
            if (dreamBtn) dreamBtn.click();
        })()`);
        await sleep(500);
        await captureJpg(cdp, out2);
        return 2;
    }

    case 'mimus-ltc': {
        await cdp.waitForCondition(`window.__mimusLtcApp && window.__mimusLtcApp.state.targetFrames.length >= 40`, 6000);
        await cdp.eval(`(() => {
            document.getElementById('btnTrain')?.click();
            document.getElementById('btnSaveEngram')?.click();
        })()`);
        await sleep(180);
        await captureJpg(cdp, out1);
        await cdp.eval(`(() => {
            document.getElementById('tabSpeech')?.click();
            document.getElementById('btnTrain')?.click();
            document.getElementById('btnMimic')?.click();
        })()`);
        await sleep(420);
        await captureJpg(cdp, out2);
        return 2;
    }

    case 'stratcon': {
        await cdp.eval(`(() => {
            document.getElementById('startGameButton')?.click();
        })()`);
        await sleep(300);
        // Advance 16 full turns of AI-assisted exploration & conquest under Fog of War!
        await cdp.eval(`(() => {
            const eng = window.__SC_ENGINE__;
            const ui = window.__SC_UI__;
            if (eng) {
                for (let t = 0; t < 16; t++) {
                    eng.runAutoPlayerTurn?.();
                    eng.endTurnAndProcessAI?.();
                }
                ui?.render?.();
                ui?.updateHUD?.();
            }
        })()`);
        await sleep(300);
        await captureJpg(cdp, out1); // Shot 1: Turn 17 Fog-of-War Expansion in Progress!

        // Turn on God Mode & advance 20 MORE turns so continents, fleets, fighters & armies clash!
        await cdp.eval(`(() => {
            const eng = window.__SC_ENGINE__;
            const ui = window.__SC_UI__;
            if (eng) {
                eng.setGodMode?.(true);
                for (let t = 0; t < 20; t++) {
                    eng.runAutoPlayerTurn?.();
                    eng.endTurnAndProcessAI?.();
                }
                ui?.render?.();
                ui?.updateHUD?.();
            }
        })()`);
        await sleep(300);
        await captureJpg(cdp, out2); // Shot 2: Turn 37 Full World War (God Mode)!

        // Shot 3: City Production & Empire Overview modal over the live mid-game war map!
        await cdp.eval(`document.getElementById('cityListButton')?.click()`);
        await sleep(250);
        await captureJpg(cdp, out3);
        return 3;
    }

    case 'theogny': {
        await cdp.waitForCondition(`window.__theognyApp`, 6000);
        await cdp.eval(`(() => {
            const b = document.getElementById('btnStartGame') || document.querySelector('#setupModal .primary');
            if (b) b.click();
            const app = window.__theognyApp;
            if (app?.game) {
                for (let i = 0; i < 6; i++) {
                    if (app.game.phase === 'DRAFT') app.game.autoFinishDraft?.();
                    else app.game.endTurn?.();
                }
                app.render?.();
            }
        })()`);
        await sleep(350);
        // Let Auto Play advance 1.5s of active movement & conquest
        await cdp.eval(`document.getElementById('btnAutoPlay')?.click()`);
        await sleep(1400);
        await cdp.eval(`document.getElementById('btnAutoPlay')?.click()`);
        await sleep(200);
        await captureJpg(cdp, out1); // Shot 1: Active Color Greek Hex Campaign

        // Shot 2: Classic Mac B&W Woodcut Mode (#btnStyle) + Fog Off to show full classical map!
        await cdp.eval(`(() => {
            document.getElementById('btnStyle')?.click();
            document.getElementById('btnFog')?.click();
        })()`);
        await sleep(300);
        await captureJpg(cdp, out2);

        // Shot 3: Switch back to Color & open 49 Retro Pixel Icons Gallery!
        await cdp.eval(`(() => {
            document.getElementById('btnStyle')?.click();
            document.getElementById('btnGallery')?.click();
        })()`);
        await sleep(300);
        await captureJpg(cdp, out3);
        return 3;
    }

    case 'wizards': {
        await cdp.eval(`document.getElementById('btn-quick-start')?.click()`);
        await sleep(450);
        await captureJpg(cdp, out1); // Shot 1: Turn 1 Active Territory & Castle Map

        // Advance 25 AI turns cleanly so borders shift, castles fall, and Orcs/Dragon roam!
        await cdp.eval(`(() => {
            const eng = window.__WQ_ENGINE__;
            const ui = window.__WQ_UI__;
            if (eng && eng.runAIStep) {
                for (let i = 0; i < 28 && !eng.gameOver; i++) {
                    const cur = eng.getCurrentPlayer?.();
                    if (cur) {
                        const prevAI = cur.isAI;
                        cur.isAI = true;
                        eng.runAIStep();
                        cur.isAI = prevAI;
                    }
                    eng.runAllAutoPhases?.();
                }
                ui?.render?.();
                ui?.updateHUD?.();
            }
        })()`);
        await sleep(350);
        await captureJpg(cdp, out2); // Shot 2: Mid-Campaign Border War & Castle Sieges

        await cdp.eval(`(() => {
            const eng = window.__WQ_ENGINE__;
            const ui = window.__WQ_UI__;
            if (eng && eng.runAIStep) {
                for (let i = 0; i < 35 && !eng.gameOver; i++) {
                    const cur = eng.getCurrentPlayer?.();
                    if (cur) {
                        const prevAI = cur.isAI;
                        cur.isAI = true;
                        eng.runAIStep();
                        cur.isAI = prevAI;
                    }
                    eng.runAllAutoPhases?.();
                }
                ui?.render?.();
                ui?.updateHUD?.();
            }
        })()`);
        await sleep(350);
        await captureJpg(cdp, out3); // Shot 3: Late-Game Empire Clash & Treasure Hunt
        return 3;
    }

    case 'sahran': {
        // Click a reachable tactical tile on the isometric canvas to move hero & show combat/movement!
        await cdp.eval(`(() => {
            const eng = window.__SAHRAN_ENGINE__;
            const ui = window.__SAHRAN_UI__;
            if (eng && eng.heroes && eng.heroes[0]) {
                const h = eng.heroes[0];
                const moves = eng.getReachableTiles ? eng.getReachableTiles(h) : [];
                if (moves && moves.length > 0) {
                    const target = moves[Math.min(moves.length - 1, Math.floor(moves.length / 2))];
                    if (eng.moveHero) eng.moveHero(h, target.x, target.y);
                }
                ui?.render?.();
                ui?.updateHUD?.();
            }
        })()`);
        await sleep(350);
        await captureJpg(cdp, out1); // Shot 1: Active Isometric Movement & Turn State

        // Shot 2: Open Deduction Board modal showing suspects/clues over tactical map
        await cdp.eval(`document.getElementById('btn-deduction')?.click()`);
        await sleep(350);
        await captureJpg(cdp, out2);
        return 2;
    }

    case 'obsidian': {
        // Set party size -> Roll Ability Scores for all 4 -> Confirm all 4 -> Finalize -> Enter Labyrinth!
        await cdp.eval(`document.getElementById('confirm-party-size')?.click()`);
        await sleep(250);
        await cdp.eval(`(() => {
            Array.from(document.querySelectorAll('button')).filter(b => /roll ability/i.test(b.textContent || '')).forEach(b => b.click());
        })()`);
        await sleep(250);
        await cdp.eval(`(() => {
            document.querySelectorAll('[id^="confirm-char-"]').forEach(b => b.click());
        })()`);
        await sleep(250);
        await cdp.eval(`document.getElementById('finalize-party-button')?.click()`);
        await sleep(300);
        await cdp.eval(`document.getElementById('enter-labyrinth-button')?.click()`);
        await sleep(450);
        await captureJpg(cdp, out1); // Shot 1: First-Person 3D Labyrinth Entry

        // Explore corridors & turns inside the 3D dungeon
        for (let i = 0; i < 4; i++) {
            await cdp.eval(`document.getElementById('btn-move-forward')?.click()`);
            await sleep(220);
        }
        await cdp.eval(`document.getElementById('btn-turn-right')?.click()`);
        await sleep(220);
        await cdp.eval(`document.getElementById('btn-move-forward')?.click()`);
        await sleep(300);
        await captureJpg(cdp, out2); // Shot 2: Deep Dungeon Corridor / Monster Encounter
        return 2;
    }

    case 'colossal': {
        const sendCmd = async (cmd) => {
            await cdp.eval(`(() => {
                const inp = document.querySelector('input[type="text"], #commandInput, input');
                if (inp) { inp.value = ${JSON.stringify(cmd)}; }
                document.getElementById('submitButton')?.click();
            })()`);
            await sleep(160);
        };
        await sendCmd('east');
        await sendCmd('take lamp');
        await sendCmd('take keys');
        await sendCmd('inventory');
        await sleep(200);
        await captureJpg(cdp, out1); // Shot 1: Inside Well House with Brass Lamp & Keys

        await sendCmd('west');
        await sendCmd('south');
        await sendCmd('south');
        await sendCmd('south');
        await sendCmd('unlock grate');
        await sendCmd('down');
        await sendCmd('light lamp');
        await sendCmd('west');
        await sleep(220);
        await captureJpg(cdp, out2); // Shot 2: Deep Inside Colossal Cave!
        return 2;
    }

    case 'choplifter3d': {
        // Shot 1: 3rd-Person Chase Cam banking toward a Ground Raider Tank & Level 2 Enemy Attack Chopper!
        await cdp.eval(`(() => {
            const g = window.__choplifter3DGame;
            if (!g) return;
            g.level = 2;
            g.helicopter.x = 0; g.helicopter.y = 10; g.helicopter.z = 8;
            g.helicopter.yaw = 0; // facing +Z
            g.enemies = [];
            g.projectiles = [];
            g.spawnGroundRaiders(3);
            g.enemies[0].x = -5; g.enemies[0].z = 26; g.enemies[0].yaw = 0.6;
            g.enemies[1].x = 9; g.enemies[1].z = 32; g.enemies[1].yaw = -0.5;
            g.spawnEnemyChopper(1);
            const ec = g.enemies.find(e => e.type === 'chopper');
            if (ec) { ec.x = 6; ec.y = 11.5; ec.z = 27; ec.yaw = Math.PI; }
            if (g.people[0]) { g.people[0].x = -8; g.people[0].z = 22; }
            if (g.people[1]) { g.people[1].x = 4; g.people[1].z = 20; }
            document.getElementById('cam-chase-btn')?.click();
            g.fireCooldown = 0;
            g.firePlayerWeapon();
            for (let i = 0; i < 6; i++) g.step({ ' ': i === 0 });
        })()`);
        await sleep(220);
        await captureJpg(cdp, out1); // Shot 1: 3rd-Person Chase Cam Dogfight vs Enemy Chopper & Raiders

        // Shot 2: 1st-Person POV Cockpit with Target Lock Reticle, Compass Tape & Cannon Fire!
        await cdp.eval(`(() => {
            const g = window.__choplifter3DGame;
            if (!g) return;
            document.getElementById('cam-pov-btn')?.click();
            g.helicopter.x = 0; g.helicopter.y = 9.5; g.helicopter.z = 10;
            g.helicopter.yaw = 0;
            g.fireCooldown = 0;
            g.firePlayerWeapon();
            for (let i = 0; i < 4; i++) g.step({});
        })()`);
        await sleep(220);
        await captureJpg(cdp, out2); // Shot 2: 1st-Person POV Cockpit View with Target Lock
        return 2;
    }

    case 'choplifter2d': {
        await cdp.eval(`document.getElementById('startMissionButton')?.click()`);
        await sleep(300);
        await clickCenter(cdp, 'canvas');
        await holdKey(cdp, 'ArrowUp', 500);
        await holdKey(cdp, 'ArrowLeft', 1800);
        await tapKey(cdp, ' ', 4, 80);
        await sleep(200);
        await captureJpg(cdp, out1); // Shot 1: Flying Over Enemy Desert Bunkers

        await holdKey(cdp, 'ArrowLeft', 1400);
        await holdKey(cdp, 'ArrowDown', 300);
        await tapKey(cdp, ' ', 5, 75);
        await sleep(200);
        await captureJpg(cdp, out2); // Shot 2: Bunker Breach & Hostage Rescue Combat
        return 2;
    }

    case 'modeler': {
        await cdp.eval(`(() => {
            const btn = Array.from(document.querySelectorAll('button')).find(b => (b.textContent || '').includes('3/4 Right'));
            if (btn) btn.click();
        })()`);
        await sleep(250);
        await captureJpg(cdp, out1);
        await cdp.eval(`(() => {
            const btn = Array.from(document.querySelectorAll('button')).find(b => (b.textContent || '').trim() === 'Front');
            if (btn) btn.click();
            for (let i = 0; i < 5; i++) document.getElementById('pitch-up')?.click();
            for (let i = 0; i < 4; i++) document.getElementById('yaw-left')?.click();
        })()`);
        await sleep(300);
        await captureJpg(cdp, out2);
        return 2;
    }

    case 'bilestoad': {
        await holdKey(cdp, 'ArrowUp', 550);
        await holdKey(cdp, 'ArrowRight', 450);
        await sleep(600);
        await captureJpg(cdp, out1);
        await cdp.eval(`document.getElementById('applySelectedEffectButton')?.click()`);
        await holdKey(cdp, 'ArrowLeft', 550);
        await holdKey(cdp, 'ArrowDown', 500);
        await sleep(700);
        await captureJpg(cdp, out2);
        return 2;
    }

    case 'stickman': {
        await holdKey(cdp, 'd', 750);
        await tapKey(cdp, 'j', 2, 120);
        await holdKey(cdp, 'w', 200);
        await tapKey(cdp, 'k', 2, 120);
        await sleep(200);
        await captureJpg(cdp, out1); // Shot 1: Active Street Brawl

        await cdp.eval(`document.getElementById('toggleEditorBtn')?.click()`);
        await sleep(300);
        await captureJpg(cdp, out2); // Shot 2: Interactive Stickman Pose Editor
        return 2;
    }

    case 'broadsides': {
        await cdp.eval(`document.getElementById('startBattleButton')?.click()`);
        await sleep(450);
        await cdp.eval(`(() => {
            document.getElementById('touchSailUp')?.click();
            document.getElementById('touchSailUp')?.click();
            document.getElementById('touchFireBoth')?.click();
        })()`);
        await sleep(550);
        await captureJpg(cdp, out1); // Shot 1: Opening Broadside Salvo

        await holdKey(cdp, 'ArrowRight', 650);
        await cdp.eval(`document.getElementById('touchFireStarboard')?.click()`);
        await sleep(750);
        await captureJpg(cdp, out2); // Shot 2: Naval Maneuver & Cannonade
        return 2;
    }

    case 'dart': {
        await cdp.eval(`document.getElementById('start-btn')?.click()`);
        await sleep(1600);
        await holdKey(cdp, 'ArrowRight', 350);
        await tapKey(cdp, ' ', 3, 100);
        await sleep(250);
        await captureJpg(cdp, out1);

        await holdKey(cdp, 'ArrowLeft', 600);
        await tapKey(cdp, ' ', 4, 90);
        await sleep(1100);
        await captureJpg(cdp, out2);
        return 2;
    }

    case 'apeascend': {
        await clickCenter(cdp, 'canvas');
        await sleep(150);
        // Step engine cleanly using touch-style key controls + direct engine ticks so climber runs & climbs girders!
        await cdp.eval(`(() => {
            const eng = window.__apeApp?.engine;
            if (eng && eng.step) {
                for (let i = 0; i < 45; i++) eng.step(1/60, { right: true, jump: i === 22 });
            }
        })()`);
        await sleep(250);
        await captureJpg(cdp, out1); // Shot 1: Running & Jumping Rolling Barrels

        await cdp.eval(`(() => {
            const eng = window.__apeApp?.engine;
            if (eng && eng.step) {
                for (let i = 0; i < 55; i++) eng.step(1/60, { right: true });
                for (let i = 0; i < 55; i++) eng.step(1/60, { up: true });
                for (let i = 0; i < 35; i++) eng.step(1/60, { left: true, jump: i === 18 });
            }
        })()`);
        await sleep(250);
        await captureJpg(cdp, out2); // Shot 2: Climbing Girders Mid-Level
        return 2;
    }

    case 'spacewars': {
        await holdKey(cdp, 'w', 450);
        await tapKey(cdp, 'f', 3, 120);
        await holdKey(cdp, 'ArrowUp', 450);
        await tapKey(cdp, ' ', 3, 120);
        await sleep(350);
        await captureJpg(cdp, out1);

        await holdKey(cdp, 'd', 400);
        await holdKey(cdp, 'w', 450);
        await tapKey(cdp, 'f', 4, 100);
        await holdKey(cdp, 'ArrowLeft', 400);
        await tapKey(cdp, ' ', 3, 100);
        await sleep(400);
        await captureJpg(cdp, out2);
        return 2;
    }

    case 'gorgon': {
        await cdp.eval(`document.getElementById('startBtn')?.click()`);
        await sleep(250);
        // Stage a rich Defender/Gorgon combat moment over the jagged neon ridges + radar!
        await cdp.eval(`(() => {
            const g = window.__GORGON_GAME__;
            if (!g) return;
            g.player.x = 340; g.player.y = 175; g.player.dx = 4.2; g.player.direction = 1; g.player.isThrusting = true;
            g.cameraX = 120;
            g.gorgons = [];
            g.lasers = [];
            const h0 = g.humans[0];
            if (h0) { h0.x = 610; h0.y = 210; h0.isCaptured = true; }
            g.gorgons.push({
                x: 600, y: 182, width: 28, height: 28, color: '#FF00FF', type: 'abductor',
                phase: 1.2, isTargetingHuman: false, targetHuman: h0 || null, isReturning: true
            });
            if (h0) h0.capturedBy = g.gorgons[0];
            g.gorgons.push({
                x: 740, y: 130, width: 28, height: 28, color: '#FF3366', type: 'mutant',
                phase: 2.1, isTargetingHuman: false, targetHuman: null, isReturning: false
            });
            g.gorgons.push({
                x: 500, y: 95, width: 28, height: 28, color: '#FF00FF', type: 'abductor',
                phase: 0.4, isTargetingHuman: true, targetHuman: g.humans[1] || null, isReturning: false
            });
            g.lasers.push({ x: 460, y: 184, width: 12, height: 3, color: '#FF5555', direction: 1, distanceTraveled: 110, maxRange: 760 });
            g.lasers.push({ x: 545, y: 184, width: 12, height: 3, color: '#FF5555', direction: 1, distanceTraveled: 180, maxRange: 760 });
        })()`);
        await sleep(180);
        await captureJpg(cdp, out1); // Shot 1: Defender Mountain Ridges, Tractor Beam & Plasma Fire

        await holdKey(cdp, 'ArrowLeft', 480);
        await tapKey(cdp, ' ', 4, 90);
        await sleep(320);
        await captureJpg(cdp, out2); // Shot 2: Reversing Firefight & Radar Terrain Profile
        return 2;
    }

    case 'spaceeggs': {
        await cdp.eval(`document.getElementById('start-button')?.click()`);
        await sleep(1100);
        await holdKey(cdp, 'ArrowRight', 450);
        await tapKey(cdp, ' ', 4, 110);
        await sleep(350);
        await captureJpg(cdp, out1);

        await holdKey(cdp, 'ArrowLeft', 750);
        await tapKey(cdp, ' ', 5, 110);
        await sleep(950);
        await captureJpg(cdp, out2);
        return 2;
    }

    case 'spaceparanoids': {
        await cdp.eval(`document.getElementById('start-button')?.click()`);
        await sleep(300);
        // Position tank facing a patrolling Recognizer directly down an open corridor!
        await cdp.eval(`(() => {
            const st = window.__SPACE_PARANOIDS__?.getState?.();
            if (!st) return;
            // Open corridor along row 3 (cols 3..6) with Recognizer facing player head-on!
            st.player.x = -18.5; st.player.z = -5; st.player.yaw = -Math.PI / 2; // Facing East (+X)
            const e0 = st.enemies.find(e => e.isAlive);
            if (e0) {
                e0.x = -7.5; e0.z = -5; e0.yaw = -Math.PI / 2; // Facing West (-X) head-on toward player!
                e0.health = 3;
            }
        })()`);
        await tapKey(cdp, ' ', 1);
        await sleep(220);
        await captureJpg(cdp, out1); // Shot 1: Head-On 1982 TRON Recognizer Duel

        // Shot 2: 3/4 Angled View of Damaged Orange Recognizer in corridor
        await cdp.eval(`(() => {
            const st = window.__SPACE_PARANOIDS__?.getState?.();
            if (!st) return;
            st.player.x = -17.0; st.player.z = -4.2; st.player.yaw = -Math.PI / 2 + 0.14;
            const e0 = st.enemies.find(e => e.isAlive);
            if (e0) {
                e0.x = -7.5; e0.z = -5.2; e0.yaw = -Math.PI / 2 - 0.42;
                e0.health = 2;
            }
        })()`);
        await tapKey(cdp, ' ', 1);
        await sleep(220);
        await captureJpg(cdp, out2); // Shot 2: 3/4 Damaged Recognizer Combat
        return 2;
    }

    case 'firebug': {
        await cdp.eval(`(() => {
            const b = Array.from(document.querySelectorAll('button')).find(x => /start game/i.test(x.textContent || ''));
            if (b) b.click();
        })()`);
        await sleep(300);
        await tapKey(cdp, 'ArrowRight', 3, 60);
        await tapKey(cdp, 'ArrowDown', 3, 60);
        await sleep(200);
        await captureJpg(cdp, out1); // Shot 1: Maze Entry & Gas Trail

        await tapKey(cdp, 'ArrowRight', 4, 60);
        await tapKey(cdp, ' ', 1);
        await tapKey(cdp, 'ArrowDown', 4, 60);
        await tapKey(cdp, 'ArrowRight', 3, 60);
        await sleep(200);
        await captureJpg(cdp, out2); // Shot 2: Active Burning Fuse Chase (Alive!)
        return 2;
    }

    case 'sabotage': {
        await cdp.eval(`(() => {
            const b = Array.from(document.querySelectorAll('button')).find(x => /start defense/i.test(x.textContent || ''));
            if (b) b.click();
        })()`);
        await sleep(1600);
        await holdKey(cdp, 'ArrowLeft', 320);
        await tapKey(cdp, ' ', 4, 100);
        await sleep(250);
        await captureJpg(cdp, out1);

        await holdKey(cdp, 'ArrowRight', 580);
        await tapKey(cdp, ' ', 5, 90);
        await sleep(1200);
        await captureJpg(cdp, out2);
        return 2;
    }

    case 'lightcycles3d': {
        await cdp.waitForCondition(`window.__lightCyclesApp && window.__lightCyclesApp.engine.cycles.length >= 4`, 6000);
        // Shot 1: 1st-Person POV Cockpit racing deep into the 200x200 Four Monoliths arena!
        await cdp.eval(`(() => {
            const app = window.__lightCyclesApp;
            app.engine.startRound({ preset: 'four-pillars', aiCount: 4, spectator: false, seed: 1982, countdown: 0 });
            app.camera.snapToCycle(app.engine.getPlayerCycle());
            app.setCameraMode('pov');
            app.engine.paused = false;
            app.stepSim(95, 1/60);
            app.engine.queueTurn(0, -1);
            app.stepSim(40, 1/60);
            app.engine.queueTurn(0, 1);
            app.engine.setBoost(0, true);
            app.stepSim(45, 1/60);
            app.engine.paused = true;
        })()`);
        await sleep(160);
        await captureJpg(cdp, out1); // Shot 1: 1st-Person POV Cockpit

        // Shot 2: Panning Action Drone Cam high over a bustling 200x200 5-cycle AI neon battle!
        await cdp.eval(`(() => {
            const app = window.__lightCyclesApp;
            app.engine.startRound({ preset: 'four-pillars', aiCount: 4, spectator: true, seed: 1982, countdown: 0 });
            app.setCameraMode('drone');
            app.engine.paused = false;
            app.stepSim(160, 1/60);
            app.engine.paused = true;
        })()`);
        await sleep(160);
        await captureJpg(cdp, out2); // Shot 2: Panning Action Drone Cam

        // Shot 3: 3rd-Person Chase Cam banking cleanly behind our wedge Light Cycle in Cross Sector!
        await cdp.eval(`(() => {
            const app = window.__lightCyclesApp;
            app.engine.startRound({ preset: 'cross-sector', aiCount: 4, spectator: false, seed: 2026, countdown: 0 });
            app.camera.snapToCycle(app.engine.getPlayerCycle());
            app.setCameraMode('chase');
            app.engine.paused = false;
            app.stepSim(34, 1/60);
            app.engine.queueTurn(0, 1);
            app.stepSim(44, 1/60);
            app.engine.queueTurn(0, -1);
            app.stepSim(50, 1/60);
            app.engine.paused = true;
        })()`);
        await sleep(160);
        await captureJpg(cdp, out3); // Shot 3: 3rd-Person Chase Cam
        return 3;
    }

    case 'sabotage2': {
        await tapKey(cdp, ' ', 1);
        await sleep(1900); // Wait past WAVE 1 banner so helicopters & paratroopers are airborne!
        await holdKey(cdp, 'ArrowLeft', 300);
        await tapKey(cdp, ' ', 5, 90);
        await sleep(250);
        await captureJpg(cdp, out1); // Shot 1: Apple II HGR Active Turret Combat

        // Switch to Green IIe phosphor CRT mode & fire right!
        await cdp.eval(`(() => {
            const b = Array.from(document.querySelectorAll('button')).find(x => /Green IIe/i.test(x.textContent || ''));
            if (b) b.click();
        })()`);
        await holdKey(cdp, 'ArrowRight', 550);
        await tapKey(cdp, ' ', 6, 85);
        await sleep(950);
        await captureJpg(cdp, out2); // Shot 2: Green IIe Phosphor Mid-Wave Flak
        return 2;
    }

    case 'bcqft': {
        await cdp.eval(`document.getElementById('startButton')?.click()`);
        await sleep(750);
        await holdKey(cdp, 'ArrowRight', 500);
        await holdKey(cdp, 'ArrowUp', 220);
        await sleep(450);
        await captureJpg(cdp, out1);

        await holdKey(cdp, 'ArrowRight', 650);
        await holdKey(cdp, 'ArrowUp', 240);
        await sleep(650);
        await captureJpg(cdp, out2);
        return 2;
    }

    case 'trumpman': {
        // Wait past the 3-2-1-GO! countdown (~3.5s) so live maze gameplay is running!
        await sleep(3600);
        await holdKey(cdp, 'ArrowLeft', 550);
        await holdKey(cdp, 'ArrowDown', 450);
        await holdKey(cdp, 'ArrowRight', 450);
        await sleep(250);
        await captureJpg(cdp, out1); // Shot 1: Live Maze & Cop Chase

        // Trigger Supreme Court or Level Editor for Shot 2
        await cdp.eval(`document.getElementById('editorButton')?.click()`);
        await sleep(300);
        await captureJpg(cdp, out2); // Shot 2: Built-In Level Editor
        return 2;
    }

    case 'coptsnrobbers': {
        await holdKey(cdp, 'ArrowRight', 750);
        await holdKey(cdp, 'ArrowDown', 550);
        await sleep(300);
        await captureJpg(cdp, out1);

        await holdKey(cdp, 'ArrowLeft', 650);
        await holdKey(cdp, 'ArrowDown', 650);
        await holdKey(cdp, 'ArrowRight', 500);
        await sleep(350);
        await captureJpg(cdp, out2);
        return 2;
    }

    case 'copts-editor': {
        await cdp.eval(`document.querySelector('[data-tab="tab-templates"]')?.click()`);
        await sleep(350);
        await captureJpg(cdp, out1); // Shot 1: Room Templates Editor
        await cdp.eval(`document.querySelector('[data-tab="tab-state"]')?.click()`);
        await sleep(350);
        await captureJpg(cdp, out2); // Shot 2: Multi-Room Level Topology
        return 2;
    }

    case 'multisnake': {
        await cdp.eval(`document.getElementById('overlayActionBtn')?.click()`);
        await sleep(750);
        await tapKey(cdp, 'ArrowDown', 1);
        await sleep(450);
        await captureJpg(cdp, out1);

        await tapKey(cdp, 'ArrowRight', 1);
        await sleep(600);
        await tapKey(cdp, 'ArrowUp', 1);
        await sleep(550);
        await captureJpg(cdp, out2);
        return 2;
    }

    case 'snakechase': {
        await cdp.eval(`document.getElementById('startButton')?.click()`);
        await sleep(650);
        await tapKey(cdp, 'ArrowDown', 1);
        await sleep(500);
        await captureJpg(cdp, out1);

        await tapKey(cdp, 'ArrowLeft', 1);
        await sleep(550);
        await tapKey(cdp, 'ArrowUp', 1);
        await sleep(550);
        await captureJpg(cdp, out2);
        return 2;
    }

    case 'jsnakes': {
        await cdp.waitForCondition(`window.__jsnakesApp && window.__jsnakesApp.getMaps().length === 11`, 6000);
        await cdp.eval(`(() => {
            const eng = window.__jsnakesApp.getEngine();
            for (let i = 0; i < 8; i++) eng.step();
            window.__jsnakesApp.render();
        })()`);
        await sleep(250);
        await captureJpg(cdp, out1); // Shot 1: Classic 1998 Garden Arena

        await cdp.eval(`(() => {
            document.getElementById('btnThemeCycles')?.click();
            const mapSel = document.getElementById('mapSelect');
            if (mapSel) { mapSel.value = '5'; mapSel.dispatchEvent(new Event('change')); }
            const modeSel = document.getElementById('modeSelect');
            if (modeSel) { modeSel.value = 'demo'; modeSel.dispatchEvent(new Event('change')); }
            const eng = window.__jsnakesApp.getEngine();
            for (let i = 0; i < 12; i++) eng.step();
            window.__jsnakesApp.render();
        })()`);
        await sleep(250);
        await captureJpg(cdp, out2); // Shot 2: Tron Cycles on "The X"
        return 2;
    }

    case 'winerate': {
        await cdp.waitForCondition(`window.__winerateApp && document.querySelectorAll('#criteria-container > *').length >= 6`, 6000);
        await cdp.eval(`(() => {
            document.getElementById('btn-set-excellent')?.click();
            const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
            set('wine-name', 'Château Margaux Pavillon Rouge');
            set('wine-winery', 'Château Margaux');
            set('wine-vintage', '2019');
            set('wine-varietal', 'Cabernet Sauvignon Blend');
            set('wine-region', 'Margaux, Bordeaux');
        })()`);
        await sleep(250);
        await captureJpg(cdp, out1); // Shot 1: 12-Criterion Wine Rating Calculator & Radar

        await cdp.eval(`document.querySelector('.tab-btn[data-tab="cellar"]')?.click()`);
        await sleep(300);
        await captureJpg(cdp, out2); // Shot 2: Tasting Cellar & Side-by-Side Radar Comparison

        await cdp.eval(`(() => {
            document.querySelector('.tab-btn[data-tab="stocking"]')?.click();
            const g = document.getElementById('st-guests');
            if (g) { g.value = '65'; g.dispatchEvent(new Event('input', { bubbles: true })); }
        })()`);
        await sleep(300);
        await captureJpg(cdp, out3); // Shot 3: MicroBartender Stocking & 121-Node Taxonomy
        return 3;
    }

    case 'jwd': {
        await cdp.waitForCondition(`window.__jwdApp && window.__jwdApp.getEngine()`, 6000);
        await cdp.eval(`(() => {
            const app = window.__jwdApp;
            for (let t = 0; t < 4; t++) app.doEndTurn();
        })()`);
        await sleep(350);
        await captureJpg(cdp, out1); // Shot 1: Archipelago Combined-Arms Hex Conquest

        await cdp.eval(`(() => {
            const pSel = document.getElementById('presetSelect');
            if (pSel) { pSel.value = 'continents'; pSel.dispatchEvent(new Event('change')); }
            const fSel = document.getElementById('factionSelect');
            if (fSel) { fSel.value = '3'; fSel.dispatchEvent(new Event('change')); }
            document.getElementById('btnFog')?.click();
            const app = window.__jwdApp;
            for (let t = 0; t < 6; t++) app.doEndTurn();
        })()`);
        await sleep(350);
        await captureJpg(cdp, out2); // Shot 2: Twin Continents 3-Faction War (Fog of War)

        await cdp.eval(`(() => {
            document.getElementById('btnFog')?.click();
            const pSel = document.getElementById('presetSelect');
            if (pSel) { pSel.value = 'strait'; pSel.dispatchEvent(new Event('change')); }
            const app = window.__jwdApp;
            for (let t = 0; t < 5; t++) app.doEndTurn();
        })()`);
        await sleep(350);
        await captureJpg(cdp, out3); // Shot 3: The Strait Naval Chokepoint
        return 3;
    }

    case 'robotchase': {
        await cdp.eval(`document.getElementById('restartButton')?.click()`);
        await sleep(4400); // Wait completely past 3-2-1-Go! countdown!
        await captureJpg(cdp, out1); // Shot 1: Active Robot Arena Start

        await cdp.eval(`(() => {
            const clickDir = (txt) => Array.from(document.querySelectorAll('button')).find(b => (b.textContent || '').includes(txt))?.click();
            clickDir('6→');
            setTimeout(() => clickDir('2↓'), 220);
        })()`);
        await sleep(550);
        await captureJpg(cdp, out2); // Shot 2: Live Robot Pursuit (Alive!)
        return 2;
    }

    case 'citychase': {
        await sleep(3600); // Wait past LEVEL 1 countdown!
        await holdKey(cdp, 'ArrowRight', 500);
        await holdKey(cdp, 'ArrowDown', 450);
        await sleep(250);
        await captureJpg(cdp, out1); // Shot 1: Active Street Chase

        await holdKey(cdp, 'ArrowLeft', 550);
        await holdKey(cdp, 'ArrowUp', 450);
        await sleep(300);
        await captureJpg(cdp, out2); // Shot 2: Evading Patrols
        return 2;
    }

    case 'fishao': {
        await cdp.eval(`document.getElementById('castBtn')?.click()`);
        await sleep(900);
        await captureJpg(cdp, out1); // Shot 1: Line Cast Into Lake

        // Trigger a fish bite / reel action cleanly
        await cdp.eval(`(() => {
            const f = window.__fishao;
            if (f && f.triggerBite) f.triggerBite();
        })()`);
        await sleep(350);
        await holdKey(cdp, 'ArrowRight', 450);
        await sleep(300);
        await captureJpg(cdp, out2); // Shot 2: Reeling & Active Fight
        return 2;
    }

    case 'hockey': {
        // Dismiss box splash screen, then click Start New Series!
        await clickAt(cdp, 640, 400);
        await sleep(450);
        await cdp.eval(`document.getElementById('start-game-btn')?.click()`);
        await sleep(750);
        await captureJpg(cdp, out1); // Shot 1: Live Dealt Card Table!

        // Play the first playable card in player's hand & peek/advance trick
        await cdp.eval(`(() => {
            const card = document.querySelector('.card.playable, .player-hand .card, #player-hand .card');
            if (card) card.click();
        })()`);
        await sleep(900);
        await captureJpg(cdp, out2); // Shot 2: Live Trick & Scoreboard!
        return 2;
    }

    case 'sudoku': {
        await cdp.eval(`(() => {
            document.getElementById('toggle-container')?.click();
            const cells = Array.from(document.querySelectorAll('#board .cell')).filter(c => !c.classList.contains('fixed'));
            for (let i = 0; i < Math.min(4, cells.length); i++) {
                cells[i].click();
                document.getElementById('btn-reveal')?.click();
            }
        })()`);
        await sleep(250);
        await captureJpg(cdp, out1); // Shot 1: Auto-Candidates & Active Play

        await cdp.eval(`(() => {
            const cells = Array.from(document.querySelectorAll('#board .cell')).filter(c => !c.classList.contains('fixed'));
            for (let i = 4; i < Math.min(20, cells.length); i++) {
                cells[i].click();
                document.getElementById('btn-reveal')?.click();
            }
            document.getElementById('btn-notes')?.click();
        })()`);
        await sleep(250);
        await captureJpg(cdp, out2); // Shot 2: Mid-Solve Progress & Notes Mode
        return 2;
    }

    case 'superpaint': {
        // Paint a vibrant retro pixel-art mountain sunset + cottage directly on #spriteCanvas!
        await cdp.eval(`(() => {
            const c = document.getElementById('spriteCanvas') || document.querySelector('canvas');
            if (!c) return;
            const ctx = c.getContext('2d');
            const w = c.width, h = c.height;
            // Sky gradient bands (retro 8-bit style)
            const sky = ['#1e3a8a', '#2563eb', '#38bdf8', '#f59e0b', '#fb7185'];
            sky.forEach((col, i) => {
                ctx.fillStyle = col;
                ctx.fillRect(0, Math.floor(i * h * 0.13), w, Math.ceil(h * 0.14));
            });
            // Glowing sun
            ctx.fillStyle = '#fde047';
            ctx.beginPath(); ctx.arc(w * 0.72, h * 0.30, Math.min(w, h) * 0.12, 0, Math.PI * 2); ctx.fill();
            // Mountains
            ctx.fillStyle = '#334155';
            ctx.beginPath(); ctx.moveTo(0, h * 0.68); ctx.lineTo(w * 0.25, h * 0.28); ctx.lineTo(w * 0.52, h * 0.68); ctx.fill();
            ctx.fillStyle = '#475569';
            ctx.beginPath(); ctx.moveTo(w * 0.35, h * 0.68); ctx.lineTo(w * 0.62, h * 0.34); ctx.lineTo(w * 0.92, h * 0.68); ctx.fill();
            // Meadow & lake
            ctx.fillStyle = '#15803d'; ctx.fillRect(0, h * 0.65, w, h * 0.35);
            ctx.fillStyle = '#0284c7'; ctx.beginPath(); ctx.ellipse(w * 0.68, h * 0.82, w * 0.24, h * 0.11, 0, 0, Math.PI * 2); ctx.fill();
            // Retro Pixel Cottage
            ctx.fillStyle = '#fef3c7'; ctx.fillRect(w * 0.16, h * 0.58, w * 0.18, h * 0.18);
            ctx.fillStyle = '#b91c1c';
            ctx.beginPath(); ctx.moveTo(w * 0.13, h * 0.58); ctx.lineTo(w * 0.25, h * 0.44); ctx.lineTo(w * 0.37, h * 0.58); ctx.fill();
            ctx.fillStyle = '#78350f'; ctx.fillRect(w * 0.23, h * 0.66, w * 0.04, h * 0.10);
            ctx.fillStyle = '#38bdf8'; ctx.fillRect(w * 0.18, h * 0.62, w * 0.04, h * 0.05);
            ctx.fillStyle = '#facc15'; ctx.fillRect(w * 0.29, h * 0.62, w * 0.04, h * 0.05);
            document.getElementById('oval')?.click();
        })()`);
        await sleep(250);
        await captureJpg(cdp, out1); // Shot 1: Retro Pixel-Art Illustration

        // Open Color Palette & select Rect tool + draw crisp geometric accent
        await cdp.eval(`(() => {
            document.getElementById('showPaletteBtn')?.click();
            document.getElementById('rect')?.click();
        })()`);
        await sleep(300);
        await captureJpg(cdp, out2); // Shot 2: Color Palette & Drawing Studio
        return 2;
    }

    case 'bernio': {
        // Load two different built-in example diagrams from #diagramExamples!
        await cdp.eval(`(() => {
            const sel = document.getElementById('diagramExamples');
            if (sel && sel.options.length > 1) {
                sel.selectedIndex = 1;
                sel.dispatchEvent(new Event('change'));
            }
        })()`);
        await sleep(450);
        await captureJpg(cdp, out1); // Shot 1: Loaded Example Diagram #1

        await cdp.eval(`(() => {
            const sel = document.getElementById('diagramExamples');
            if (sel && sel.options.length > 2) {
                sel.selectedIndex = 2;
                sel.dispatchEvent(new Event('change'));
            }
        })()`);
        await sleep(450);
        await captureJpg(cdp, out2); // Shot 2: Loaded Example Diagram #2
        return 2;
    }

    case 'liquidnn': {
        await sleep(900);
        await captureJpg(cdp, out1); // Shot 1: Live C. elegans & LTC Brain
        await cdp.eval(`(() => {
            document.getElementById('btnWind')?.click();
            document.getElementById('btnVectors')?.click();
        })()`);
        await sleep(1100);
        await captureJpg(cdp, out2); // Shot 2: Swirling Currents & Vector Field
        return 2;
    }

    case 'stigmergy': {
        // Speed up simulation so 450 ants radiate and build glowing pheromone highways!
        await cdp.eval(`(() => {
            document.getElementById('speedBtn')?.click();
            document.getElementById('speedBtn')?.click();
        })()`);
        await sleep(1400);
        await captureJpg(cdp, out1); // Shot 1: 450-Ant Scout Exploration

        // Drop extra food sources on the canvas and let pheromone trails build!
        const box = await cdp.eval(`(() => {
            const c = document.querySelector('canvas');
            if (!c) return null;
            const r = c.getBoundingClientRect();
            return { x: r.left, y: r.top, w: r.width, h: r.height };
        })()`);
        if (box) {
            await clickAt(cdp, box.x + box.w * 0.28, box.y + box.h * 0.30);
            await clickAt(cdp, box.x + box.w * 0.72, box.y + box.h * 0.70);
        }
        await sleep(2200);
        await captureJpg(cdp, out2); // Shot 2: Glowing Pheromone Highways
        return 2;
    }

    case 'mimus-lifecycle': {
        await cdp.eval(`(() => {
            const btns = Array.from(document.querySelectorAll('button')).filter(b => /tone|chord|chirp|pulse|bell|synth|stim/i.test(b.textContent || ''));
            if (btns[0]) btns[0].click();
        })()`);
        await sleep(220);
        await captureJpg(cdp, out1); // Shot 1: Live Stimulus & Active 4 Audio Scopes

        await cdp.eval(`(() => {
            const btns = Array.from(document.querySelectorAll('button')).filter(b => /tone|chord|chirp|pulse|bell|synth|stim/i.test(b.textContent || ''));
            if (btns[1]) btns[1].click();
            if (btns[2]) btns[2].click();
        })()`);
        await sleep(240);
        await captureJpg(cdp, out2); // Shot 2: Multi-Neuron Maturation & Active Spectrum
        return 2;
    }

    case 'trebuchet': {
        await cdp.eval(`document.getElementById('btnFire')?.click()`);
        await sleep(650);
        await captureJpg(cdp, out1); // Shot 1: Mid-Flight Parabolic Launch

        await cdp.eval(`(() => {
            document.getElementById('btnAutoScale')?.click();
            const sliders = Array.from(document.querySelectorAll('input[type="range"]'));
            if (sliders[1]) { sliders[1].value = sliders[1].max; sliders[1].dispatchEvent(new Event('input')); }
            document.getElementById('btnFire')?.click();
        })()`);
        await sleep(950);
        await captureJpg(cdp, out2); // Shot 2: Heavy-Build Long-Range Trajectory
        return 2;
    }

    case 'myna': {
        await cdp.eval(`(() => {
            const preset = Array.from(document.querySelectorAll('button')).find(b => /Cat-Call/i.test(b.textContent || ''));
            if (preset) preset.click();
            document.getElementById('btnTrain')?.click();
        })()`);
        await sleep(700);
        await captureJpg(cdp, out1); // Shot 1: Active Evolutionary FM Training

        await sleep(1400);
        await cdp.eval(`document.getElementById('btnPlay')?.click()`);
        await sleep(400);
        await captureJpg(cdp, out2); // Shot 2: Trained Mimicry & Songbook
        return 2;
    }

    case 'treasurechest': {
        await sleep(250);
        await captureJpg(cdp, out1); // Shot 1: Default Chest Geometry
        await cdp.eval(`(() => {
            const s1 = document.getElementById('lidScaleSlider');
            if (s1) { s1.value = '1.7'; s1.dispatchEvent(new Event('input', { bubbles: true })); }
            const s2 = document.querySelectorAll('input[type="range"]')[1];
            if (s2) { s2.value = s2.max; s2.dispatchEvent(new Event('input', { bubbles: true })); }
            document.getElementById('animateButton')?.click();
        })()`);
        await sleep(420);
        await captureJpg(cdp, out2); // Shot 2: Tall Lid Scale & Mid-Open Animation!
        return 2;
    }

    case 'kanban': {
        await sleep(250);
        await captureJpg(cdp, out1); // Shot 1: Classic Light Task Board
        // Switch to Dark Slate theme & open a card modal to showcase rich workflow!
        await cdp.eval(`(() => {
            document.getElementById('project-settings-btn')?.click();
            const swatches = Array.from(document.querySelectorAll('#settings-presets button, #settings-presets .preset-swatch, #settings-presets > *'));
            const dark = swatches.find(s => /slate|dark|#0f172a|#1e293b/i.test((s.title || s.dataset?.bg || s.style?.background || s.textContent || ''))) || swatches[swatches.length - 1];
            if (dark) dark.click();
            document.getElementById('settings-save-btn')?.click();
        })()`);
        await sleep(300);
        await cdp.eval(`(() => {
            const card = document.querySelector('.kanban-card, .card');
            if (card) card.click();
        })()`);
        await sleep(300);
        await captureJpg(cdp, out2); // Shot 2: Dark Slate Theme & Card Details
        return 2;
    }

    case 'match': {
        // Add 6 teams -> capture populated roster -> generate schedule & enter Round 1 scores!
        await cdp.eval(`(() => {
            const teams = ['Thunderbirds', 'Shuttle Kings', 'Net Ninjas', 'Smash Bros', 'Feather Fury', 'Drop Shotters'];
            const inp = document.getElementById('team-input');
            const form = document.getElementById('add-team-form');
            for (const t of teams) {
                inp.value = t;
                form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
            }
        })()`);
        await sleep(300);
        await captureJpg(cdp, out1); // Shot 1: Populated 6-Team Roster

        await cdp.eval(`(() => {
            document.getElementById('generate-schedule-btn')?.click();
        })()`);
        await sleep(350);
        await cdp.eval(`(() => {
            const inputs = Array.from(document.querySelectorAll('#matches-list input[type="number"]'));
            const scores = [21, 17, 21, 14, 19, 21];
            for (let i = 0; i < Math.min(scores.length, inputs.length); i++) {
                inputs[i].value = String(scores[i]);
                inputs[i].dispatchEvent(new Event('input', { bubbles: true }));
                inputs[i].dispatchEvent(new Event('change', { bubbles: true }));
            }
        })()`);
        await sleep(300);
        await captureJpg(cdp, out2); // Shot 2: Active Round-Robin Grid & Standings
        return 2;
    }

    case 'velocity': {
        await cdp.eval(`(() => {
            const drop = document.getElementById('data-input');
            if (drop) {
                drop.value = 'NVDA Q4 Rev $39.3B (+78% YoY), Data Center $35.6B, Blackwell ramp accelerating. Gross Margin 73.5%.\\nMSFT Azure +31% YoY; AI services contributing 13 pts of growth.';
                drop.dispatchEvent(new Event('input', { bubbles: true }));
            }
            const sel = document.getElementById('prompt-selector');
            if (sel) { sel.value = 'morning-scan'; sel.dispatchEvent(new Event('change')); }
        })()`);
        await sleep(250);
        await captureJpg(cdp, out1); // Shot 1: Mission Control & Morning Scan

        await cdp.eval(`(() => {
            const sel = document.getElementById('prompt-selector');
            if (sel) { sel.value = 'deep-dive'; sel.dispatchEvent(new Event('change')); }
            const outBox = document.getElementById('ai-output');
            if (outBox) {
                outBox.innerHTML = '<div style="color:#38bdf8;font-weight:700;margin-bottom:8px;">AI THESIS BRIEF — SEMICONDUCTOR &amp; CLOUD LEADERS</div><p style="color:#e2e8f0;font-size:13px;line-height:1.5;"><strong>1. Bull Case (NVDA):</strong> Data center revenue (+78% YoY) confirms sustained hyperscaler CapEx cycle.<br><strong>2. Key Risk:</strong> CoWoS packaging bottlenecks &amp; sovereign export curbs.<br><strong>3. Trigger:</strong> Accumulate on pullback near 50-DMA ($122–$128).</p>';
            }
            const tInp = document.getElementById('input-ticker');
            const form = document.getElementById('add-ticker-form');
            if (tInp && form) {
                tInp.value = 'NVDA';
                form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
            }
        })()`);
        await sleep(250);
        await captureJpg(cdp, out2); // Shot 2: Deep Dive Thesis & Watchlist
        return 2;
    }

    default:
        return 0;
    }
}

async function main() {
    const pythonExe = findPython();
    const browserExe = findBrowser();
    const httpPort = await getFreePort();
    const cdpPort = await getFreePort();
    const baseUrl = `http://127.0.0.1:${httpPort}`;
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-shots-'));

    const serverProc = spawn(pythonExe, [path.join(REPO_ROOT, 'server.py'), '--port', String(httpPort)], {
        cwd: REPO_ROOT,
        stdio: ['ignore', 'ignore', 'pipe']
    });
    let browserProc = null;
    let cdp = null;

    try {
        await waitForUrl(`${baseUrl}/__health`);
        browserProc = spawn(browserExe, [
            '--headless=new',
            '--disable-gpu',
            '--no-first-run',
            '--no-default-browser-check',
            `--remote-debugging-port=${cdpPort}`,
            `--user-data-dir=${userDataDir}`,
            '--window-size=1280,800',
            'about:blank'
        ], { stdio: 'ignore' });

        await waitForUrl(`http://127.0.0.1:${cdpPort}/json/list`);
        const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
        const pageTarget = targets.find(t => t.type === 'page');
        cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
        await cdp.ready;
        await cdp.send('Page.enable');
        await cdp.send('Runtime.enable');
        await cdp.send('Emulation.setDeviceMetricsOverride', {
            width: 1280, height: 800, deviceScaleFactor: 1, mobile: false
        });

        const onlyIdx = process.argv.indexOf('--only');
        const filterStr = onlyIdx >= 0 ? (process.argv[onlyIdx + 1] || '').toLowerCase() : '';
        const filterList = filterStr ? filterStr.split(',').map(s => s.trim()).filter(Boolean) : [];
        const fromIdx = process.argv.indexOf('--from');
        const startAt = fromIdx >= 0 ? Math.max(0, parseInt(process.argv[fromIdx + 1] || '0', 10) || 0) : 0;
        const list = filterList.length
            ? TARGETS.filter(t => filterList.some(f => t.path.toLowerCase().includes(f) || (t.custom || '').toLowerCase().includes(f)))
            : TARGETS.slice(startAt);

        let totalSaved = 0;
        for (const t of list) {
            const url = `${baseUrl}/${t.path}`;
            await navigateAndSettle(cdp, url);
            const n = await runCustomCapture(cdp, t);
            totalSaved += n;
            console.log(`[OK] ${t.path} -> ${n} custom screenshots`);
        }
        console.log(`\nDone! Captured ${totalSaved} screenshots across ${list.length} Vibe Hub projects.`);
    } finally {
        if (cdp) cdp.close();
        if (browserProc) try { browserProc.kill(); } catch {}
        try { serverProc.kill(); } catch {}
        await sleep(200);
        try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
