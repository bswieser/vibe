#!/usr/bin/env node
/**
 * @file tests/capture-all-screenshots.mjs
 * @description Fast headless Chromium CDP harvester that visits every project listed
 * in vibe.htm (reusing one server.py + one browser instance) and saves 2-3 gameplay
 * preview screenshots per project into `<Project>/tests/screenshots/<stem>-{1,2,3}.jpg`.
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

// All 48 projects/tools listed in vibe.htm
const TARGETS = [
    { path: 'SpacewardClone/index.html', shots: 3, custom: 'spaceward' },
    { path: 'Floorplan/index.html', shots: 3, custom: 'floorplan' },
    { path: 'Anneal/index.html', shots: 3, custom: 'anneal' },
    { path: 'Sabotage2/index.html', shots: 2 },
    { path: 'Alan/index.html', shots: 2, custom: 'alan' },
    { path: 'Theogny/index.html', shots: 3, custom: 'theogny' },
    { path: 'StrategicConquest/stratcon-rf3.htm', shots: 3, custom: 'stratcon' },
    { path: 'WizardsQuest/index.html', shots: 3, custom: 'wizards' },
    { path: 'ShadowsOverSahran/index.html', shots: 2 },
    { path: 'Obsidian/index.html', shots: 2 },
    { path: 'ColossalCave/index.html', shots: 2 },
    { path: 'Choplifter3D/index.html', shots: 2 },
    { path: 'Choplifter/index.html', shots: 2 },
    { path: 'Choplifter/modeler.html', shots: 2 },
    { path: 'BilesToad/index.html', shots: 2 },
    { path: 'StickmanStreetFight/index.html', shots: 2 },
    { path: 'Broadsides/index.html', shots: 2 },
    { path: 'DART/index.html', shots: 2 },
    { path: 'ApeAscend/index.html', shots: 2 },
    { path: 'SpaceWars/index.html', shots: 2 },
    { path: 'Gorgon/index.html', shots: 2 },
    { path: 'SpaceEggs/index.html', shots: 2 },
    { path: 'SpaceParanoids/index.html', shots: 2 },
    { path: 'Firebug/index.html', shots: 2 },
    { path: 'Sabotage/index.html', shots: 2 },
    { path: 'bcqft/index.html', shots: 2 },
    { path: 'trumpman/index.html', shots: 2 },
    { path: 'CoptsnRobbers/index.html', shots: 2 },
    { path: 'CoptsnRobbers/editor.html', shots: 2 },
    { path: 'MultiSnake/index.html', shots: 2 },
    { path: 'SnakeChase/index.html', shots: 2 },
    { path: 'JSnakes/index.html', shots: 2 },
    { path: 'RobotChase/index.html', shots: 2 },
    { path: 'CityChase/index.html', shots: 2 },
    { path: 'fishao/index.html', shots: 2 },
    { path: 'Hockey/index.html', shots: 2 },
    { path: 'Sudoku/index.html', shots: 2 },
    { path: 'SuperPaint/index.html', shots: 2 },
    { path: 'Bernio/index.html', shots: 2 },
    { path: 'MimusLTC/index.html', shots: 2 },
    { path: 'LiquidNN/index.html', shots: 2 },
    { path: 'StigmergySwarm/index.html', shots: 2 },
    { path: 'MimusLifecycle/index.html', shots: 2 },
    { path: 'Trebuchet/index.html', shots: 2 },
    { path: 'myna/index.html', shots: 2 },
    { path: 'TreasureChest/index.html', shots: 2 },
    { path: 'kanban/index.html', shots: 2 },
    { path: 'Match/index.html', shots: 2 },
    { path: 'ProjectVelocity/index.html', shots: 2 }
];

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
    await Promise.race([loaded, new Promise(r => setTimeout(r, 4500))]);
    await new Promise(r => setTimeout(r, 550));
}

async function pokeGenericGameplay(cdp) {
    // Click common Start / Play / Launch / Deal / New / Auto / Demo buttons if visible
    await cdp.eval(`(() => {
        const rx = /^(start|play|begin|launch|new game|deal|cast|fire|demo|auto|ok|enter|continue|next|battle|go|roll|solve|generate|animate)/i;
        const btns = Array.from(document.querySelectorAll('button, .btn, a.btn, input[type="button"], input[type="submit"]'))
            .filter(el => {
                const st = getComputedStyle(el);
                const r = el.getBoundingClientRect();
                return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 12 && r.height > 12 && !el.disabled;
            });
        const match = btns.find(b => rx.test((b.textContent || b.value || '').trim()));
        if (match) { try { match.click(); } catch (_) {} return match.textContent || match.value; }
        return null;
    })()`);
    await new Promise(r => setTimeout(r, 450));

    // Dispatch gentle keyboard inputs (Space, Enter, ArrowRight, ArrowUp) to trigger canvas action
    for (const key of ['Enter', ' ', 'ArrowRight', 'ArrowUp', 'ArrowRight']) {
        const code = key === ' ' ? 'Space' : key;
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: key === ' ' ? 32 : 13 }).catch(() => {});
        await new Promise(r => setTimeout(r, 80));
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code }).catch(() => {});
    }
    await new Promise(r => setTimeout(r, 650));
}

async function runCustomCapture(cdp, target) {
    const out1 = resolveScreenshotPath('/' + target.path, '1');
    const out2 = resolveScreenshotPath('/' + target.path, '2');
    const out3 = resolveScreenshotPath('/' + target.path, '3');

    if (target.custom === 'spaceward') {
        await cdp.waitForCondition(`window.__spacewardApp && window.__spacewardApp.game.stars.length === 36`, 6000);
        // Shot 1: Galaxy overview with Star Trek vector ships + Multi-Planet Hop drag preview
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
        await new Promise(r => setTimeout(r, 200));
        await captureJpg(cdp, out1);

        // Shot 2: In-transit Star Trek vector starships flying along flight lines!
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
        await new Promise(r => setTimeout(r, 200));
        await captureJpg(cdp, out2);

        // Shot 3: Custom Ship Designer / Shipyard modal showing v5.0 Tanker & Dreadnought
        await cdp.eval(`(() => {
            const app = window.__spacewardApp;
            app.openShipyardModal();
            document.getElementById('desHull').value = 'Dreadnought';
            document.getElementById('desHull').dispatchEvent(new Event('change'));
        })()`);
        await new Promise(r => setTimeout(r, 200));
        await captureJpg(cdp, out3);
        return 3;
    }

    if (target.custom === 'anneal') {
        await cdp.waitForCondition(`window.__annealApp`, 6000);
        // Shot 1: Converged SA tour
        await cdp.eval(`(() => {
            const app = window.__annealApp;
            const startBtn = Array.from(document.querySelectorAll('button')).find(b => /start/i.test(b.textContent || ''));
            if (startBtn) startBtn.click();
        })()`);
        await new Promise(r => setTimeout(r, 700));
        await captureJpg(cdp, out1);
        // Shot 2: SA vs GA Race Mode side-by-side!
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
        await new Promise(r => setTimeout(r, 750));
        await captureJpg(cdp, out2);
        // Shot 3: Clustered / Spiral preset view
        await cdp.eval(`(() => {
            const preset = document.querySelector('#presetSelect, select[id*="preset" i], select[id*="layout" i]');
            if (preset) { preset.value = 'spiral'; preset.dispatchEvent(new Event('change')); }
        })()`);
        await new Promise(r => setTimeout(r, 350));
        await captureJpg(cdp, out3);
        return 3;
    }

    if (target.custom === 'floorplan') {
        await cdp.waitForCondition(`window.__floorplanApp`, 6000);
        await new Promise(r => setTimeout(r, 300));
        await captureJpg(cdp, out1); // 2D SVG blueprint (41 elements)
        await cdp.eval(`(() => { document.getElementById('btn-3d')?.click(); })()`);
        await new Promise(r => setTimeout(r, 350));
        await captureJpg(cdp, out2); // 3D Orbit / Iso View
        await cdp.eval(`(() => { document.getElementById('mode-cam-btn')?.click(); })()`);
        await new Promise(r => setTimeout(r, 350));
        await captureJpg(cdp, out3); // 3D Camera POV View
        return 3;
    }

    if (target.custom === 'alan') {
        await cdp.waitForCondition(`window.__alanApp`, 6000);
        await cdp.eval(`(() => {
            const btn = document.querySelector('[data-track], button');
            if (window.__alanApp?.startDemo) window.__alanApp.startDemo(0);
            else if (btn) btn.click();
        })()`);
        await new Promise(r => setTimeout(r, 500));
        await captureJpg(cdp, out1);
        await cdp.eval(`(() => {
            const tabs = Array.from(document.querySelectorAll('[data-viz], .viz-tab'));
            if (tabs[1]) tabs[1].click();
            const dreamBtn = Array.from(document.querySelectorAll('button')).find(b => /dream/i.test(b.textContent || ''));
            if (dreamBtn) dreamBtn.click();
        })()`);
        await new Promise(r => setTimeout(r, 500));
        await captureJpg(cdp, out2);
        return 2;
    }

    if (target.custom === 'theogny') {
        await new Promise(r => setTimeout(r, 300));
        await captureJpg(cdp, out1); // Setup / Start screen or map
        await cdp.eval(`(() => {
            const b = document.getElementById('btnStartGame') || document.querySelector('#setupModal .primary, button.primary');
            if (b) b.click();
        })()`);
        await new Promise(r => setTimeout(r, 450));
        await captureJpg(cdp, out2); // Active Color Greek Hex Map
        await cdp.eval(`(() => {
            const app = window.__theognyApp;
            if (app && app.game) {
                for (let i = 0; i < 4; i++) {
                    if (app.game.phase === 'DRAFT') app.game.autoFinishDraft?.();
                    else app.game.endTurn?.();
                }
                app.render?.();
            }
            const artBtn = document.getElementById('btnArtStyle');
            if (artBtn) artBtn.click();
        })()`);
        await new Promise(r => setTimeout(r, 300));
        await captureJpg(cdp, out3); // Classic Mac B&W Woodcut art mode!
        return 3;
    }

    if (target.custom === 'stratcon') {
        await new Promise(r => setTimeout(r, 300));
        await captureJpg(cdp, out3); // Setup modal as slide 3
        await pokeGenericGameplay(cdp); // Click "Start New Game" so Slide 1 is the live map!
        await new Promise(r => setTimeout(r, 350));
        await captureJpg(cdp, out1);
        await cdp.eval(`(() => {
            const btn = Array.from(document.querySelectorAll('button')).find(b => /god mode|auto play|end turn/i.test(b.textContent || ''));
            if (btn) try { btn.click(); } catch (_) {}
        })()`);
        await new Promise(r => setTimeout(r, 450));
        await captureJpg(cdp, out2);
        return 3;
    }

    if (target.custom === 'wizards') {
        await new Promise(r => setTimeout(r, 350));
        await captureJpg(cdp, out1);
        await pokeGenericGameplay(cdp);
        await captureJpg(cdp, out2);
        await pokeGenericGameplay(cdp);
        await captureJpg(cdp, out3);
        return 3;
    }

    return 0;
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
        const list = filterStr ? TARGETS.filter(t => t.path.toLowerCase().includes(filterStr)) : TARGETS;

        let totalSaved = 0;
        for (const t of list) {
            const url = `${baseUrl}/${t.path}`;
            await navigateAndSettle(cdp, url);
            if (t.custom) {
                const n = await runCustomCapture(cdp, t);
                totalSaved += n;
                console.log(`[OK] ${t.path} -> ${n} custom screenshots`);
            } else {
                const out1 = resolveScreenshotPath('/' + t.path, '1');
                const out2 = resolveScreenshotPath('/' + t.path, '2');
                const b1 = await captureJpg(cdp, out1);
                await pokeGenericGameplay(cdp);
                const b2 = await captureJpg(cdp, out2);
                totalSaved += 2;
                console.log(`[OK] ${t.path} -> 2 screenshots (${Math.round(b1 / 1024)}KB, ${Math.round(b2 / 1024)}KB)`);
            }
        }
        console.log(`\nDone! Captured ${totalSaved} screenshots across ${TARGETS.length} Vibe Hub projects.`);
    } finally {
        if (cdp) cdp.close();
        if (browserProc) try { browserProc.kill(); } catch {}
        try { serverProc.kill(); } catch {}
        await new Promise(r => setTimeout(r, 200));
        try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
