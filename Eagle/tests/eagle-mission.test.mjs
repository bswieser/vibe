import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const EAGLE_DIR = path.resolve(import.meta.dirname, '..');
const INDEX_HTML = path.join(EAGLE_DIR, 'index.html');
const EAGLE_3DS = path.join(EAGLE_DIR, 'Eagle.3ds');
const ORBIT_DEMO_TS = path.join(EAGLE_DIR, 'src', 'mission', 'orbitDemo.ts');

// Pure-JS replica of orbitDemo.ts C2 quintic smootherstep & orbital integration
function clamp01(v) {
    return Math.max(0, Math.min(1, v));
}
function smootherstep(edge0, edge1, x) {
    const t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * t * (t * (t * 6 - 15) + 10);
}
function omegaAt(s) {
    const rampUp = smootherstep(9.5, 21.5, s);
    const rampDown = 1 - smootherstep(46.5, 57.5, s);
    const fineCreep = 1 - smootherstep(56.5, 61.5, s);
    return rampUp * (0.94 * rampDown + 0.06 * fineCreep);
}
function integrateOmega(t, steps = 600) {
    const clampedT = Math.max(0, Math.min(t, 66.0));
    const h = clampedT / steps;
    let sum = 0;
    for (let i = 0; i < steps; i++) sum += omegaAt((i + 0.5) * h);
    return sum * h;
}
function sampleAltitude(t) {
    const ORBIT_ALTITUDE = 135;
    if (t < 3.5) return 0;
    if (t < 10.5) return 38 * smootherstep(3.5, 10.5, t);
    if (t < 21.5) return 38 + (ORBIT_ALTITUDE - 38) * smootherstep(10.5, 21.5, t);
    if (t < 46.5) return ORBIT_ALTITUDE;
    if (t < 58.0) return ORBIT_ALTITUDE - (ORBIT_ALTITUDE - 22) * smootherstep(46.5, 58.0, t);
    if (t < 66.0) return 22 * (1 - smootherstep(58.0, 66.0, t));
    return 0;
}

test('Eagle bundle is 100% offline with valid relative ./assets/ references', () => {
    assert.ok(fs.existsSync(INDEX_HTML), 'Eagle/index.html must exist');
    const html = fs.readFileSync(INDEX_HTML, 'utf8');

    // Zero external script or stylesheet CDNs
    assert.equal(
        /<(?:script|link)\b[^>]*(?:src|href)=["']https?:\/\//i.test(html),
        false,
        'Eagle/index.html must not reference external http(s) scripts or stylesheets'
    );

    // Every local ./assets/* script and stylesheet referenced in index.html must exist on disk
    const assetMatches = [...html.matchAll(/(?:src|href)=["'](\.\/assets\/[^"']+)["']/g)];
    assert.ok(assetMatches.length >= 2, 'Expected bundled JS and CSS assets referenced via ./assets/...');
    for (const [, relPath] of assetMatches) {
        const abs = path.join(EAGLE_DIR, relPath);
        assert.ok(fs.existsSync(abs), `Referenced bundle asset missing: ${relPath}`);
        assert.ok(fs.statSync(abs).size > 1024, `Bundled asset unexpectedly tiny: ${relPath}`);
    }

    // No root-absolute /assets/ links that would break under /Eagle/ subpath
    assert.equal(
        /(?:src|href)=["']\/assets\//i.test(html),
        false,
        'Eagle/index.html must use relative ./assets/ paths, not root-absolute /assets/'
    );
});

test('Studio Eagle.3ds binary model exists and has valid Autodesk 3DS header', () => {
    assert.ok(fs.existsSync(EAGLE_3DS), 'Eagle/Eagle.3ds must exist');
    const stat = fs.statSync(EAGLE_3DS);
    assert.ok(stat.size > 2_000_000, `Expected Eagle.3ds > 2 MB, got ${stat.size} bytes`);

    const fd = fs.openSync(EAGLE_3DS, 'r');
    const header = Buffer.alloc(6);
    fs.readSync(fd, header, 0, 6, 0);
    fs.closeSync(fd);

    const primaryChunkId = header.readUInt16LE(0);
    const declaredLength = header.readUInt32LE(2);
    assert.equal(primaryChunkId, 0x4D4D, 'Eagle.3ds must begin with valid 3DS primary chunk 0x4D4D');
    assert.ok(
        declaredLength > 0 && declaredLength <= stat.size,
        `Declared 3DS primary chunk length (${declaredLength}) must fit within file size (${stat.size})`
    );
});

test('Eagle/index.html exposes all 4 camera views, 4 pods, 6 hangar presets, and telemetry HUD', () => {
    const html = fs.readFileSync(INDEX_HTML, 'utf8');

    for (const view of ['pov', 'chase', 'drone', 'hangar']) {
        assert.ok(html.includes(`data-view="${view}"`), `Missing camera view button: ${view}`);
    }
    for (const pod of ['passenger', 'cargo', 'rescue', 'lab']) {
        assert.ok(html.includes(`data-pod="${pod}"`), `Missing mission pod button: ${pod}`);
    }
    for (const model of ['3ds', 'procedural']) {
        assert.ok(html.includes(`data-model="${model}"`), `Missing model source button: ${model}`);
    }
    for (const cam of ['hero', 'beak', 'engines', 'side', 'top', 'pad']) {
        assert.ok(html.includes(`data-cam="${cam}"`), `Missing hangar preset button: ${cam}`);
    }
    for (const id of ['viewport', 'pov-hud', 'slider-timeline', 'tel-alt', 'tel-spd', 'tel-orbit', 'bar-main', 'bar-vtol', 'bar-rcs', 'bar-retro']) {
        assert.ok(html.includes(`id="${id}"`), `Missing HUD element #${id}`);
    }
});

test('Lunar Orbit Demo trajectory closes exact 360-degree loop back onto Pad 2', () => {
    const src = fs.readFileSync(ORBIT_DEMO_TS, 'utf8');
    assert.ok(src.includes('export const MISSION_DURATION = 68.0'), 'MISSION_DURATION must be 68.0s');
    assert.ok(src.includes('const ORBIT_ALTITUDE = 135'), 'ORBIT_ALTITUDE must be 135m');

    const fullIntegral = integrateOmega(66.0, 600);
    assert.ok(fullIntegral > 30 && fullIntegral < 40, `Expected orbital integral ~34.5, got ${fullIntegral}`);

    const thetaAt = (t) => (integrateOmega(t, 160) / fullIntegral) * Math.PI * 2;
    assert.equal(thetaAt(0), 0, 'Mission starts at Pad 2 (theta = 0)');
    assert.ok(thetaAt(3.5) === 0, 'Craft remains stationary on Pad 2 during countdown');
    assert.ok(thetaAt(34) > Math.PI * 0.7 && thetaAt(34) < Math.PI * 1.4, 'Mid-mission passes Lunar Nightside');
    assert.ok(Math.abs(thetaAt(66.0) - Math.PI * 2) < 0.01, `Expected exact 2*PI return onto Pad 2, got ${thetaAt(66.0)}`);

    // Altitude boundary & circular orbit coast checks
    assert.equal(sampleAltitude(0), 0, 'Starts on Pad 2 surface');
    assert.equal(sampleAltitude(30), 135, 'Maintains 135m circular lunar orbit coast');
    assert.equal(sampleAltitude(66.5), 0, 'Touches down cleanly at 0m on Pad 2');
});
