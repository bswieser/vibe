/**
 * @file tests/cdp-harness.mjs
 * @description Shared headless Chromium/Edge CDP harness for Vibe project smoke tests.
 * Spawns the root server.py on an ephemeral localhost port, drives a headless browser
 * over WebSocket CDP, and collects both browser-side CDP errors and /__console/log entries.
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

export const REPO_ROOT = path.resolve(import.meta.dirname, '..');

export function findPython() {
    const candidates = [
        'C:\\Users\\berni\\AppData\\Local\\Programs\\Python\\Python314\\python.exe',
        process.env.PYTHON,
        'py',
        'python',
        'python3'
    ].filter(Boolean);
    for (const c of candidates) {
        if (c.includes('\\') || c.includes('/')) {
            if (fs.existsSync(c)) return c;
        }
    }
    return 'py';
}

export function findBrowser() {
    const candidates = [
        process.env.CHROME_PATH,
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
    ].filter(Boolean);
    for (const c of candidates) {
        if (fs.existsSync(c)) return c;
    }
    throw new Error('No Chromium-based browser (Chrome or Edge) found.');
}

export function getFreePort() {
    return new Promise((resolve, reject) => {
        const srv = net.createServer();
        srv.unref();
        srv.on('error', reject);
        srv.listen(0, '127.0.0.1', () => {
            const { port } = srv.address();
            srv.close(() => resolve(port));
        });
    });
}

export async function waitForUrl(url, timeoutMs = 10000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        try {
            const res = await fetch(url);
            if (res.ok) return res;
        } catch {}
        await new Promise(r => setTimeout(r, 120));
    }
    throw new Error(`Timed out waiting for ${url}`);
}

export class CDPClient {
    constructor(wsUrl) {
        this.ws = new WebSocket(wsUrl);
        this.nextId = 1;
        this.pending = new Map();
        this.onEvent = null;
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
            } else if (msg.method && this.onEvent) {
                this.onEvent(msg);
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
            const detail = res.exceptionDetails.exception?.description || res.exceptionDetails.text || JSON.stringify(res.exceptionDetails);
            throw new Error(`Page eval exception: ${detail}`);
        }
        return res.result?.value;
    }

    async waitForCondition(expression, timeoutMs = 8000, pollMs = 80) {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
            if (await this.eval(expression)) return true;
            await new Promise(r => setTimeout(r, pollMs));
        }
        throw new Error(`Timed out waiting for condition: ${expression}`);
    }

    close() {
        try { this.ws.close(); } catch {}
    }
}

export function resolveScreenshotPath(urlPath, suffix) {
    const clean = urlPath.replace(/^\/+/, '').split('?')[0];
    const parts = clean.split('/').filter(Boolean);
    if (parts.length >= 2) {
        const projDir = parts[0];
        const fileName = parts[parts.length - 1];
        const stem = fileName.replace(/\.[^.]+$/, '') || 'index';
        const dir = path.join(REPO_ROOT, projDir, 'tests', 'screenshots');
        fs.mkdirSync(dir, { recursive: true });
        return path.join(dir, `${stem}-${suffix}.jpg`);
    }
    const dir = path.join(REPO_ROOT, 'tests', 'screenshots');
    fs.mkdirSync(dir, { recursive: true });
    return path.join(dir, `hub-${suffix}.jpg`);
}

/**
 * Runs a browser smoke test against a path served by the root server.py.
 * Automatically captures before/after gameplay screenshots into each project's
 * gitignored `<Project>/tests/screenshots/` folder.
 * @param {string} urlPath - e.g. '/Sudoku/index.html'
 * @param {(ctx: { cdp: CDPClient, baseUrl: string, pageUrl: string, saveScreenshot: (name?: string) => Promise<string> }) => Promise<void>} testFn
 */
export async function runBrowserSmoke(urlPath, testFn) {
    const pythonExe = findPython();
    const browserExe = findBrowser();
    const httpPort = await getFreePort();
    const cdpPort = await getFreePort();
    const baseUrl = `http://127.0.0.1:${httpPort}`;
    const pageUrl = `${baseUrl}${urlPath.startsWith('/') ? urlPath : '/' + urlPath}`;
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-cdp-'));

    const serverProc = spawn(pythonExe, [path.join(REPO_ROOT, 'server.py'), '--port', String(httpPort)], {
        cwd: REPO_ROOT,
        stdio: ['ignore', 'pipe', 'pipe']
    });
    let serverErr = '';
    serverProc.stderr.on('data', d => { serverErr += d.toString(); });

    let browserProc = null;
    let cdp = null;

    try {
        await waitForUrl(`${baseUrl}/__health`);
        await fetch(`${baseUrl}/__console/log`, { method: 'DELETE' });

        browserProc = spawn(browserExe, [
            '--headless=new',
            '--disable-gpu',
            '--no-first-run',
            '--no-default-browser-check',
            `--remote-debugging-port=${cdpPort}`,
            `--user-data-dir=${userDataDir}`,
            '--window-size=1280,900',
            'about:blank'
        ], { stdio: 'ignore' });

        await waitForUrl(`http://127.0.0.1:${cdpPort}/json/list`);
        const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
        const pageTarget = targets.find(t => t.type === 'page');
        assert.ok(pageTarget?.webSocketDebuggerUrl, 'Could not find browser page target');

        cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
        await cdp.ready;

        const cdpErrors = [];
        cdp.onEvent = (msg) => {
            if (msg.method === 'Runtime.exceptionThrown') {
                const d = msg.params.exceptionDetails;
                cdpErrors.push(`Runtime.exceptionThrown: ${d.exception?.description || d.text}`);
            } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
                const txt = msg.params.entry.text || '';
                // Ignore external CDN network errors in offline environments
                if (!/cdn\.tailwindcss\.com|fonts\.googleapis\.com|unpkg\.com|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED/i.test(txt)) {
                    cdpErrors.push(`Log.error: ${txt}`);
                }
            }
        };

        await cdp.send('Page.enable');
        await cdp.send('Runtime.enable');
        await cdp.send('Log.enable');

        const loaded = new Promise(resolve => {
            const orig = cdp.onEvent;
            cdp.onEvent = (msg) => {
                if (orig) orig(msg);
                if (msg.method === 'Page.loadEventFired') resolve();
            };
        });

        await cdp.send('Page.navigate', { url: pageUrl });
        await Promise.race([
            loaded,
            new Promise((_, rej) => setTimeout(() => rej(new Error(`Timeout loading ${pageUrl}`)), 10000))
        ]);
        await new Promise(r => setTimeout(r, 250));

        const saveScreenshot = async (suffix = 'custom') => {
            const outPath = resolveScreenshotPath(urlPath, suffix);
            try {
                const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
                if (shot?.data) fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
            } catch (_) {}
            return outPath;
        };

        // Capture initial loaded screenshot (Shot 1) into project's gitignored tests/screenshots/
        await saveScreenshot('1');

        await testFn({ cdp, baseUrl, pageUrl, saveScreenshot });

        // Capture post-test active gameplay screenshot (Shot 2)
        await saveScreenshot('2');

        // Give beacon/console events a moment to flush
        await new Promise(r => setTimeout(r, 200));
        const watcherLogs = await (await fetch(`${baseUrl}/__console/log`)).json();
        const severeWatcher = watcherLogs.filter(e =>
            ['error', 'exception', 'rejection'].includes(e.level) &&
            !/tailwindcss|fonts\.googleapis|unpkg\.com/i.test(e.message || '')
        );

        assert.equal(cdpErrors.length, 0, `CDP errors on ${urlPath}:\n${cdpErrors.join('\n')}`);
        assert.equal(severeWatcher.length, 0, `Console watcher errors on ${urlPath}:\n${JSON.stringify(severeWatcher, null, 2)}`);
    } finally {
        if (cdp) cdp.close();
        if (browserProc) {
            try { browserProc.kill(); } catch {}
        }
        try { serverProc.kill(); } catch {}
        await new Promise(r => setTimeout(r, 200));
        try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    }
}
