#!/usr/bin/env node
/**
 * @file tests/run-all.mjs
 * @description Discovers and runs all unit tests (*.test.mjs) and browser smoke tests
 * (browser-smoke.mjs) across all cleaned Vibe projects.
 *
 * Usage:
 *     node tests/run-all.mjs                # Run all unit + browser tests
 *     node tests/run-all.mjs --unit-only    # Run only headless Node unit tests
 *     node tests/run-all.mjs --project Sudoku Match
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const unitOnly = args.includes('--unit-only');
const projFlagIdx = args.indexOf('--project');
const requestedProjects = projFlagIdx >= 0
    ? args.slice(projFlagIdx + 1).filter(a => !a.startsWith('--')).map(s => s.toLowerCase())
    : null;

const entries = fs.readdirSync(REPO_ROOT, { withFileTypes: true })
    .filter(d => d.isDirectory() && !['.git', 'turf', 'tests', 'node_modules'].includes(d.name))
    .map(d => d.name)
    .sort((a, b) => a.localeCompare(b));

const targetProjects = requestedProjects
    ? entries.filter(name => requestedProjects.includes(name.toLowerCase()))
    : entries;

let passed = 0;
let failed = 0;

for (const proj of targetProjects) {
    const testsDir = path.join(REPO_ROOT, proj, 'tests');
    if (!fs.existsSync(testsDir)) continue;

    const files = fs.readdirSync(testsDir).sort();
    const unitFiles = files.filter(f => f.endsWith('.test.mjs'));
    const smokeFiles = unitOnly ? [] : files.filter(f => f === 'browser-smoke.mjs');

    for (const uf of unitFiles) {
        const full = path.join(testsDir, uf);
        console.log(`\n=== [UNIT] ${proj}/tests/${uf} ===`);
        const res = spawnSync(process.execPath, ['--test', full], { stdio: 'inherit', cwd: path.join(REPO_ROOT, proj) });
        if (res.status === 0) passed++;
        else failed++;
    }

    for (const sf of smokeFiles) {
        const full = path.join(testsDir, sf);
        console.log(`\n=== [SMOKE] ${proj}/tests/${sf} ===`);
        const res = spawnSync(process.execPath, [full], { stdio: 'inherit', cwd: path.join(REPO_ROOT, proj) });
        if (res.status === 0) passed++;
        else failed++;
    }
}

console.log(`\n========================================`);
console.log(`Vibe Test Summary: ${passed} suite(s) passed, ${failed} failed.`);
console.log(`========================================`);
process.exit(failed > 0 ? 1 : 0);
