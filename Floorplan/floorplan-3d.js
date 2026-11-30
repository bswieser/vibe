/**
 * @file Floorplan/floorplan-3d.js
 * @description 100% Offline Pure-Canvas 3D Software Renderer for the Floorplan Editor.
 * Zero external libraries (no Three.js / CDN). Supports:
 * - Orbit / Isometric perspective mode (left-drag orbit, right-drag pan, scroll zoom, WASD/Arrows pan)
 * - First-person Camera POV mode (mouse-drag look, WASD/Arrows walk, live FOV & 2D sync)
 * - Carved wall openings for doors & windows, shaded faces, translucent window glass, fireplace,
 *   floor grid, camera marker, and clickable animated swinging doors with brass knobs.
 */

import { computeWallSegments, getBounds, normalizeDoorType } from './floorplan-engine.js';

const NEAR_PLANE = 1.8;
const LIGHT_MAIN = normalize3({ x: 0.45, y: 0.78, z: 0.42 });
const LIGHT_FILL = normalize3({ x: -0.5, y: 0.35, z: -0.6 });

function normalize3(v) {
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function sub3(a, b) {
    return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function dot3(a, b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross3(a, b) {
    return {
        x: a.y * b.z - a.z * b.y,
        y: a.z * b.x - a.x * b.z,
        z: a.x * b.y - a.y * b.x
    };
}

function rotateAroundY(pt, pivot, angleRad) {
    const lx = pt.x - pivot.x;
    const lz = pt.z - pivot.z;
    const c = Math.cos(angleRad);
    const s = Math.sin(angleRad);
    return {
        x: pivot.x + lx * c + lz * s,
        y: pt.y,
        z: pivot.z - lx * s + lz * c
    };
}

function shadeColor(rgb, normal, alpha = 1) {
    const d1 = Math.max(0, dot3(normal, LIGHT_MAIN));
    const d2 = Math.max(0, dot3(normal, LIGHT_FILL));
    const lum = Math.min(1.06, Math.max(0.36, 0.48 + d1 * 0.44 + d2 * 0.14));
    const r = Math.min(255, Math.round(rgb[0] * lum));
    const g = Math.min(255, Math.round(rgb[1] * lum));
    const b = Math.min(255, Math.round(rgb[2] * lum));
    return alpha < 1 ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`;
}

/**
 * Clips a polygon in camera space against z >= NEAR_PLANE using Sutherland-Hodgman.
 */
function clipPolygonNear(pts) {
    const out = [];
    const n = pts.length;
    if (n < 3) return out;
    for (let i = 0; i < n; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % n];
        const aIn = a.z >= NEAR_PLANE;
        const bIn = b.z >= NEAR_PLANE;
        if (aIn && bIn) {
            out.push(b);
        } else if (aIn && !bIn) {
            const t = (NEAR_PLANE - a.z) / (b.z - a.z);
            out.push({
                x: a.x + (b.x - a.x) * t,
                y: a.y + (b.y - a.y) * t,
                z: NEAR_PLANE
            });
        } else if (!aIn && bIn) {
            const t = (NEAR_PLANE - a.z) / (b.z - a.z);
            out.push({
                x: a.x + (b.x - a.x) * t,
                y: a.y + (b.y - a.y) * t,
                z: NEAR_PLANE
            });
            out.push(b);
        }
    }
    return out;
}

function clipSegmentNear(a, b) {
    const aIn = a.z >= NEAR_PLANE;
    const bIn = b.z >= NEAR_PLANE;
    if (!aIn && !bIn) return null;
    if (aIn && bIn) return [a, b];
    const t = (NEAR_PLANE - a.z) / (b.z - a.z);
    const mid = {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: NEAR_PLANE
    };
    return aIn ? [a, mid] : [mid, b];
}

function pointInPolygon2D(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].x, yi = poly[i].y;
        const xj = poly[j].x, yj = poly[j].y;
        const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
        if (intersect) inside = !inside;
    }
    return inside;
}

/**
 * Generates the 6 faces (each with 4 world-space vertices in outward CCW order) and 12 edges
 * of an axis-aligned box, optionally rotated around a Y-axis pivot.
 */
function buildBoxGeometry(cx, cy, cz, w, h, d, pivot = null, angleY = 0) {
    const x0 = cx - w / 2, x1 = cx + w / 2;
    const y0 = cy - h / 2, y1 = cy + h / 2;
    const z0 = cz - d / 2, z1 = cz + d / 2;

    const rawCorners = [
        { x: x0, y: y0, z: z0 }, // 0
        { x: x1, y: y0, z: z0 }, // 1
        { x: x1, y: y1, z: z0 }, // 2
        { x: x0, y: y1, z: z0 }, // 3
        { x: x0, y: y0, z: z1 }, // 4
        { x: x1, y: y0, z: z1 }, // 5
        { x: x1, y: y1, z: z1 }, // 6
        { x: x0, y: y1, z: z1 }  // 7
    ];

    const c = pivot && angleY !== 0
        ? rawCorners.map(p => rotateAroundY(p, pivot, angleY))
        : rawCorners;

    const faces = [
        [c[3], c[7], c[6], c[2]], // Top (+Y)
        [c[0], c[1], c[5], c[4]], // Bottom (-Y)
        [c[4], c[5], c[6], c[7]], // Front (+Z)
        [c[1], c[0], c[3], c[2]], // Back (-Z)
        [c[5], c[1], c[2], c[6]], // Right (+X)
        [c[0], c[4], c[7], c[3]]  // Left (-X)
    ];

    const edges = [
        [c[0], c[1]], [c[1], c[2]], [c[2], c[3]], [c[3], c[0]],
        [c[4], c[5]], [c[5], c[6]], [c[6], c[7]], [c[7], c[4]],
        [c[0], c[4]], [c[1], c[5]], [c[2], c[6]], [c[3], c[7]]
    ];

    return { faces, edges };
}

/**
 * Subdivides a quad face along its u and v axes when longer than `maxSpan`
 * so painter's algorithm sorts intersecting walls accurately without seam lines.
 */
function subdivideQuad(verts, maxSpan = 52) {
    const [v0, v1, v2, v3] = verts;
    const lenU = Math.hypot(v1.x - v0.x, v1.y - v0.y, v1.z - v0.z);
    const lenV = Math.hypot(v3.x - v0.x, v3.y - v0.y, v3.z - v0.z);
    const stepsU = Math.max(1, Math.min(8, Math.ceil(lenU / maxSpan)));
    const stepsV = Math.max(1, Math.min(4, Math.ceil(lenV / maxSpan)));
    if (stepsU === 1 && stepsV === 1) return [verts];

    const lerp3 = (a, b, t) => ({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t
    });

    const sample = (u, v) => {
        const top = lerp3(v0, v1, u);
        const bot = lerp3(v3, v2, u);
        return lerp3(top, bot, v);
    };

    const quads = [];
    for (let iu = 0; iu < stepsU; iu++) {
        const u0 = iu / stepsU;
        const u1 = (iu + 1) / stepsU;
        for (let iv = 0; iv < stepsV; iv++) {
            const tv0 = iv / stepsV;
            const tv1 = (iv + 1) / stepsV;
            quads.push([sample(u0, tv0), sample(u1, tv0), sample(u1, tv1), sample(u0, tv1)]);
        }
    }
    return quads;
}

export class Floorplan3DViewer {
    /**
     * @param {Object} opts
     * @param {HTMLElement} opts.mountEl
     * @param {() => Array} opts.getElements
     * @param {() => string|null} opts.getSelectedId
     * @param {(camEl: Object) => void} [opts.onCameraChanged]
     * @param {(mode: 'iso'|'camera') => void} [opts.onModeChanged]
     */
    constructor(opts) {
        this.mountEl = opts.mountEl;
        this.getElements = opts.getElements;
        this.getSelectedId = opts.getSelectedId;
        this.onCameraChanged = opts.onCameraChanged || (() => {});
        this.onModeChanged = opts.onModeChanged || (() => {});

        this.canvas = null;
        this.ctx = null;
        this.isOpen = false;
        this.mode = 'iso';
        this.animId = null;
        this.width = 800;
        this.height = 600;

        this.orbit = { theta: Math.PI / 4, phi: Math.PI / 3, radius: 460, targetX: 585, targetZ: 270 };
        this.camLook = { yaw: 0, pitch: 0 };

        this.keys = {};
        this.isPointerDown = false;
        this.pointerButton = 0;
        this.lastPointer = { x: 0, y: 0 };
        this.downPointer = { x: 0, y: 0 };

        this.doorStates = {};
        this.doorAngles = {};
        this.doorHitPolys = [];
        this.lastStats = { facesDrawn: 0, doorsCount: 0, mode: 'iso' };

        this._boundKeyDown = this._onKeyDown.bind(this);
        this._boundKeyUp = this._onKeyUp.bind(this);
        this._boundPointerMove = this._onPointerMove.bind(this);
        this._boundPointerUp = this._onPointerUp.bind(this);
        this._boundResize = this._onResize.bind(this);
    }

    open(initialMode = null) {
        if (this.isOpen) {
            if (initialMode) this.setMode(initialMode);
            return;
        }
        this.isOpen = true;
        this.mountEl.innerHTML = '';

        this.canvas = document.createElement('canvas');
        this.canvas.className = 'viewer-3d-canvas';
        this.canvas.setAttribute('aria-label', '3D Floorplan Canvas');
        this.mountEl.appendChild(this.canvas);
        this.ctx = this.canvas.getContext('2d');

        this._centerOrbitOnFloorplan();
        this._onResize();
        this._bindEvents();

        if (initialMode) {
            this.setMode(initialMode);
        } else {
            this.setMode(this.mode);
        }

        const loop = () => {
            if (!this.isOpen) return;
            this._stepAnimation();
            this.renderFrame();
            this.animId = requestAnimationFrame(loop);
        };
        this.renderFrame();
        this.animId = requestAnimationFrame(loop);
    }

    close() {
        if (!this.isOpen) return;
        this.isOpen = false;
        if (this.animId) {
            cancelAnimationFrame(this.animId);
            this.animId = null;
        }
        this.keys = {};
        this.isPointerDown = false;
        this._unbindEvents();
    }

    setMode(newMode) {
        if (newMode === 'camera') {
            const camObj = this.getActiveCameraElement();
            if (!camObj) {
                this.mode = 'iso';
                this.onModeChanged('iso');
                return;
            }
            this.mode = 'camera';
            this.camLook.yaw = ((camObj.angle || 0) * Math.PI) / 180;
            this.camLook.pitch = 0;
        } else {
            this.mode = 'iso';
        }
        this.onModeChanged(this.mode);
        if (this.isOpen) this.renderFrame();
    }

    syncFromCameraElement() {
        if (this.mode !== 'camera') return;
        const camObj = this.getActiveCameraElement();
        if (!camObj) return;
        this.camLook.yaw = ((camObj.angle || 0) * Math.PI) / 180;
        if (this.isOpen) this.renderFrame();
    }

    toggleDoor(doorId) {
        if (!doorId) return false;
        this.doorStates[doorId] = !this.doorStates[doorId];
        if (this.isOpen) this.renderFrame();
        return this.doorStates[doorId];
    }

    getDoorState(doorId) {
        return Boolean(this.doorStates[doorId]);
    }

    getActiveCameraElement() {
        const elements = this.getElements();
        const selId = this.getSelectedId();
        const sel = elements.find(e => e.id === selId && e.type === 'camera');
        if (sel) return sel;
        return elements.find(e => e.type === 'camera') || null;
    }

    _centerOrbitOnFloorplan() {
        const elements = this.getElements();
        const walls = elements.filter(e => e.type === 'wall');
        const bounds = getBounds(walls.length ? walls : elements);
        this.orbit.targetX = bounds.cx;
        this.orbit.targetZ = bounds.cy;
        const span = Math.max(bounds.width, bounds.height, 260);
        this.orbit.radius = Math.max(260, Math.min(900, span * 1.45));
    }

    _onResize() {
        if (!this.canvas || !this.mountEl) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = this.mountEl.clientWidth || 800;
        const h = this.mountEl.clientHeight || 600;
        this.width = w;
        this.height = h;
        this.canvas.width = Math.round(w * dpr);
        this.canvas.height = Math.round(h * dpr);
        this.canvas.style.width = `${w}px`;
        this.canvas.style.height = `${h}px`;
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _bindEvents() {
        window.addEventListener('keydown', this._boundKeyDown);
        window.addEventListener('keyup', this._boundKeyUp);
        window.addEventListener('pointermove', this._boundPointerMove);
        window.addEventListener('pointerup', this._boundPointerUp);
        window.addEventListener('resize', this._boundResize);

        this.canvas.addEventListener('contextmenu', e => e.preventDefault());
        this.canvas.addEventListener('pointerdown', e => {
            this.isPointerDown = true;
            this.pointerButton = e.button;
            this.lastPointer = { x: e.clientX, y: e.clientY };
            this.downPointer = { x: e.clientX, y: e.clientY };
        });
        this.canvas.addEventListener('pointerup', e => {
            const dist = Math.hypot(e.clientX - this.downPointer.x, e.clientY - this.downPointer.y);
            if (dist < 6 && e.button === 0) {
                const rect = this.canvas.getBoundingClientRect();
                const mx = e.clientX - rect.left;
                const my = e.clientY - rect.top;
                this._handleCanvasClick(mx, my);
            }
        });
        this.canvas.addEventListener(
            'wheel',
            e => {
                e.preventDefault();
                if (this.mode === 'iso') {
                    this.orbit.radius = Math.max(80, Math.min(1800, this.orbit.radius + e.deltaY * 0.5));
                }
            },
            { passive: false }
        );
    }

    _unbindEvents() {
        window.removeEventListener('keydown', this._boundKeyDown);
        window.removeEventListener('keyup', this._boundKeyUp);
        window.removeEventListener('pointermove', this._boundPointerMove);
        window.removeEventListener('pointerup', this._boundPointerUp);
        window.removeEventListener('resize', this._boundResize);
    }

    _onKeyDown(e) {
        if (!this.isOpen) return;
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) {
            return;
        }
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyS', 'KeyA', 'KeyD'].includes(e.code)) {
            e.preventDefault();
            this.keys[e.code] = true;
        }
    }

    _onKeyUp(e) {
        this.keys[e.code] = false;
    }

    _onPointerMove(e) {
        if (!this.isOpen || !this.isPointerDown) return;
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.lastPointer = { x: e.clientX, y: e.clientY };

        if (this.mode === 'iso') {
            if (this.pointerButton === 0) {
                this.orbit.theta += dx * 0.01;
                this.orbit.phi = Math.max(0.12, Math.min(Math.PI / 2 - 0.05, this.orbit.phi - dy * 0.01));
            } else {
                const panScale = this.orbit.radius / 520;
                const rx = Math.sin(this.orbit.theta);
                const rz = -Math.cos(this.orbit.theta);
                const fx = -Math.cos(this.orbit.theta);
                const fz = -Math.sin(this.orbit.theta);
                this.orbit.targetX += (-dx * rx + dy * fx) * 0.65 * panScale;
                this.orbit.targetZ += (-dx * rz + dy * fz) * 0.65 * panScale;
            }
        } else {
            this.camLook.yaw += dx * 0.005;
            this.camLook.pitch = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, this.camLook.pitch - dy * 0.005));
            const camObj = this.getActiveCameraElement();
            if (camObj) {
                camObj.angle = Math.round(((this.camLook.yaw * 180) / Math.PI + 360) % 360);
                this.onCameraChanged(camObj);
            }
        }
    }

    _onPointerUp() {
        this.isPointerDown = false;
    }

    _handleCanvasClick(mx, my) {
        // doorHitPolys is sorted front-to-back (smallest avgZ first)
        for (const hit of this.doorHitPolys) {
            if (pointInPolygon2D(mx, my, hit.pts)) {
                this.doorStates[hit.doorId] = !this.doorStates[hit.doorId];
                return;
            }
        }
    }

    _stepAnimation() {
        const elements = this.getElements();
        for (const el of elements) {
            if (el.type !== 'door') continue;
            const target = this.doorStates[el.id] ? 1 : 0;
            const cur = this.doorAngles[el.id] ?? 0;
            const next = cur + (target - cur) * 0.14;
            this.doorAngles[el.id] = Math.abs(target - next) < 0.002 ? target : next;
        }

        const moveSpeed = 3.0;
        let fwd = 0;
        let right = 0;
        if (this.keys['ArrowUp'] || this.keys['KeyW']) fwd += 1;
        if (this.keys['ArrowDown'] || this.keys['KeyS']) fwd -= 1;
        if (this.keys['ArrowRight'] || this.keys['KeyD']) right += 1;
        if (this.keys['ArrowLeft'] || this.keys['KeyA']) right -= 1;

        if (fwd !== 0 || right !== 0) {
            if (this.mode === 'camera') {
                const camObj = this.getActiveCameraElement();
                if (camObj) {
                    const fx = Math.cos(this.camLook.yaw);
                    const fz = Math.sin(this.camLook.yaw);
                    const rx = -Math.sin(this.camLook.yaw);
                    const rz = Math.cos(this.camLook.yaw);
                    camObj.x += (fx * fwd + rx * right) * moveSpeed;
                    camObj.y += (fz * fwd + rz * right) * moveSpeed;
                    this.onCameraChanged(camObj);
                }
            } else {
                const fx = -Math.cos(this.orbit.theta);
                const fz = -Math.sin(this.orbit.theta);
                const rx = Math.sin(this.orbit.theta);
                const rz = -Math.cos(this.orbit.theta);
                this.orbit.targetX += (fx * fwd + rx * right) * (moveSpeed * 1.5);
                this.orbit.targetZ += (fz * fwd + rz * right) * (moveSpeed * 1.5);
            }
        }
    }

    _getCameraBasis() {
        let pos, target, fov;
        if (this.mode === 'camera') {
            const camObj = this.getActiveCameraElement();
            if (camObj) {
                const cx = camObj.x + camObj.w / 2;
                const cy = camObj.elevation || 60;
                const cz = camObj.y + camObj.h / 2;
                pos = { x: cx, y: cy, z: cz };
                target = {
                    x: cx + Math.cos(this.camLook.yaw) * Math.cos(this.camLook.pitch) * 100,
                    y: cy + Math.sin(this.camLook.pitch) * 100,
                    z: cz + Math.sin(this.camLook.yaw) * Math.cos(this.camLook.pitch) * 100
                };
                fov = camObj.fov || 60;
            }
        }

        if (!pos) {
            fov = 50;
            const x = this.orbit.targetX + this.orbit.radius * Math.sin(this.orbit.phi) * Math.cos(this.orbit.theta);
            const y = Math.max(10, this.orbit.radius * Math.cos(this.orbit.phi));
            const z = this.orbit.targetZ + this.orbit.radius * Math.sin(this.orbit.phi) * Math.sin(this.orbit.theta);
            pos = { x, y, z };
            target = { x: this.orbit.targetX, y: 40, z: this.orbit.targetZ };
        }

        const fwd = normalize3(sub3(target, pos));
        const worldUp = { x: 0, y: 1, z: 0 };
        const right = normalize3(cross3(fwd, worldUp));
        const up = cross3(right, fwd);
        const focal = (this.height / 2) / Math.tan(((fov * Math.PI) / 180) / 2);

        return { pos, fwd, right, up, focal };
    }

    renderFrame() {
        if (!this.ctx) return;
        const ctx = this.ctx;
        const W = this.width;
        const H = this.height;
        const cam = this._getCameraBasis();

        // Sky / architectural blueprint dark slate backdrop
        const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
        bgGrad.addColorStop(0, '#0b1220');
        bgGrad.addColorStop(0.55, '#0f172a');
        bgGrad.addColorStop(1, '#111c33');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        const toCam = p => {
            const v = sub3(p, cam.pos);
            return {
                x: dot3(v, cam.right),
                y: dot3(v, cam.up),
                z: dot3(v, cam.fwd)
            };
        };

        const projectCam = cp => ({
            x: W / 2 + (cp.x / cp.z) * cam.focal,
            y: H / 2 - (cp.y / cp.z) * cam.focal
        });

        // 1. Floor grid on Y = 0
        this._drawFloorGrid(ctx, toCam, projectCam);

        // 2. Collect all shaded 3D polygons + doorway wireframes + click hit targets
        const elements = this.getElements();
        const drawList = [];
        const doorHits = [];
        let doorsCount = 0;

        const addBoxToScene = (cx, cy, cz, w, h, d, style) => {
            if (w <= 0.1 || h <= 0.1 || d <= 0.1) return;
            const { faces, edges } = buildBoxGeometry(cx, cy, cz, w, h, d, style.pivot, style.angleY || 0);

            for (const face of faces) {
                const e1 = sub3(face[1], face[0]);
                const e2 = sub3(face[2], face[0]);
                const normal = normalize3(cross3(e1, e2));
                const fCenter = {
                    x: (face[0].x + face[1].x + face[2].x + face[3].x) / 4,
                    y: (face[0].y + face[1].y + face[2].y + face[3].y) / 4,
                    z: (face[0].z + face[1].z + face[2].z + face[3].z) / 4
                };
                const facing = dot3(normal, sub3(cam.pos, fCenter));
                if (!style.doubleSided && facing <= 0) continue;

                const subQuads = style.subdivide ? subdivideQuad(face, 48) : [face];
                const fill = style.invisible
                    ? null
                    : shadeColor(style.rgb, facing >= 0 ? normal : { x: -normal.x, y: -normal.y, z: -normal.z }, style.alpha ?? 1);

                for (const q of subQuads) {
                    const camPts = q.map(toCam);
                    const clipped = clipPolygonNear(camPts);
                    if (clipped.length < 3) continue;
                    const screenPts = clipped.map(projectCam);
                    let avgZ = 0;
                    for (const cp of clipped) avgZ += cp.z;
                    avgZ /= clipped.length;

                    if (style.doorId) {
                        doorHits.push({ doorId: style.doorId, avgZ, pts: screenPts });
                    }
                    if (!style.invisible) {
                        drawList.push({
                            kind: 'poly',
                            avgZ,
                            pts: screenPts,
                            fill,
                            stroke: style.subdivide ? null : style.edgeColor,
                            lineWidth: style.edgeWidth || 1,
                            alphaOrder: (style.alpha ?? 1) < 1 ? 1 : 0
                        });
                    }
                }
            }

            if (style.edgeColor && (style.subdivide || style.wireframeOnly)) {
                for (const [pA, pB] of edges) {
                    const seg = clipSegmentNear(toCam(pA), toCam(pB));
                    if (!seg) continue;
                    const avgZ = (seg[0].z + seg[1].z) / 2 - 0.4;
                    drawList.push({
                        kind: 'line',
                        avgZ,
                        a: projectCam(seg[0]),
                        b: projectCam(seg[1]),
                        stroke: style.edgeColor,
                        lineWidth: style.edgeWidth || 1,
                        alphaOrder: 0
                    });
                }
            }
        };

        for (const el of elements) {
            if (el.type === 'region') continue;
            const zh = el.zHeight || (el.type === 'wall' ? 96 : 36);
            const elev = el.elevation || 0;

            if (el.type === 'wall') {
                const segs = computeWallSegments(el, elements);
                for (const seg of segs) {
                    addBoxToScene(
                        seg.x + seg.w / 2,
                        seg.elevation + seg.zHeight / 2,
                        seg.y + seg.h / 2,
                        seg.w,
                        seg.zHeight,
                        seg.h,
                        { rgb: [148, 163, 184], edgeColor: '#1e293b', edgeWidth: 1, subdivide: true }
                    );
                }
                continue;
            }

            if (el.type === 'camera') {
                if (this.mode === 'iso') {
                    const cx = el.x + el.w / 2;
                    const cy = elev;
                    const cz = el.y + el.h / 2;
                    addBoxToScene(cx, cy, cz, 11, 11, 11, {
                        rgb: [16, 185, 129],
                        edgeColor: '#065f46',
                        edgeWidth: 1.2
                    });
                    // Direction indicator ray
                    const ang = ((el.angle || 0) * Math.PI) / 180;
                    const tip = { x: cx + Math.cos(ang) * 32, y: cy, z: cz + Math.sin(ang) * 32 };
                    const seg = clipSegmentNear(toCam({ x: cx, y: cy, z: cz }), toCam(tip));
                    if (seg) {
                        drawList.push({
                            kind: 'line',
                            avgZ: (seg[0].z + seg[1].z) / 2,
                            a: projectCam(seg[0]),
                            b: projectCam(seg[1]),
                            stroke: '#34d399',
                            lineWidth: 2.5,
                            alphaOrder: 0
                        });
                    }
                }
                continue;
            }

            if (el.type === 'window') {
                const ww = el.w > el.h ? el.w : el.w * 1.15;
                const wd = el.w > el.h ? el.h * 1.15 : el.h;
                addBoxToScene(el.x + el.w / 2, elev + zh / 2, el.y + el.h / 2, ww, zh, wd, {
                    rgb: [96, 165, 250],
                    alpha: 0.52,
                    edgeColor: '#1d4ed8',
                    edgeWidth: 1.1,
                    doubleSided: true
                });
                continue;
            }

            if (el.type === 'fireplace') {
                addBoxToScene(el.x + el.w / 2, elev + zh / 2, el.y + el.h / 2, el.w, zh, el.h, {
                    rgb: [239, 68, 68],
                    edgeColor: '#7f1d1d',
                    edgeWidth: 1.2
                });
                continue;
            }

            if (el.type === 'door') {
                doorsCount++;
                const dType = normalizeDoorType(el.doorType, 'open');
                const isPassage = dType === 'open';
                const isHoriz = el.w >= el.h;
                const cy = elev + zh / 2;

                // Invisible doorway click hitbox + subtle amber doorframe wireframe
                addBoxToScene(el.x + el.w / 2, cy, el.y + el.h / 2, el.w, zh, el.h, {
                    invisible: true,
                    wireframeOnly: true,
                    edgeColor: '#d97706',
                    edgeWidth: 1.2,
                    doorId: el.id,
                    doubleSided: true
                });

                if (!isPassage) {
                    const progress = this.doorAngles[el.id] ?? (this.doorStates[el.id] ? 1 : 0);
                    const thick = 2.4;

                    const addLeaf = (pivot, leafW, leafD, offsetX, offsetZ, knobOffX, knobOffZ, openAngle) => {
                        const angleY = progress * openAngle;
                        addBoxToScene(
                            pivot.x + offsetX,
                            cy,
                            pivot.z + offsetZ,
                            leafW,
                            zh,
                            leafD,
                            {
                                rgb: [217, 119, 6],
                                edgeColor: '#451a03',
                                edgeWidth: 1,
                                pivot,
                                angleY,
                                doorId: el.id
                            }
                        );
                        // Brass door handle
                        addBoxToScene(
                            pivot.x + offsetX + knobOffX,
                            cy - 4,
                            pivot.z + offsetZ + knobOffZ,
                            isHoriz ? 2.4 : 4.2,
                            2.4,
                            isHoriz ? 4.2 : 2.4,
                            {
                                rgb: [254, 240, 138],
                                edgeColor: '#854d0e',
                                edgeWidth: 0.7,
                                pivot,
                                angleY,
                                doorId: el.id
                            }
                        );
                    };

                    if (isHoriz) {
                        const r = el.w;
                        const cz = el.y + el.h / 2;
                        if (dType === 'in-left' || dType === 'out-left') {
                            addLeaf(
                                { x: el.x, y: cy, z: cz },
                                r,
                                thick,
                                r / 2,
                                0,
                                r * 0.35,
                                0,
                                dType === 'in-left' ? Math.PI / 2 : -Math.PI / 2
                            );
                        } else if (dType === 'in-right' || dType === 'out-right') {
                            addLeaf(
                                { x: el.x + r, y: cy, z: cz },
                                r,
                                thick,
                                -r / 2,
                                0,
                                -r * 0.35,
                                0,
                                dType === 'in-right' ? -Math.PI / 2 : Math.PI / 2
                            );
                        } else if (dType === 'double-in' || dType === 'double-out') {
                            const hr = r / 2;
                            const dir = dType === 'double-in' ? 1 : -1;
                            addLeaf({ x: el.x, y: cy, z: cz }, hr, thick, hr / 2, 0, hr * 0.35, 0, dir * (Math.PI / 2));
                            addLeaf({ x: el.x + r, y: cy, z: cz }, hr, thick, -hr / 2, 0, -hr * 0.35, 0, -dir * (Math.PI / 2));
                        }
                    } else {
                        const r = el.h;
                        const cx = el.x + el.w / 2;
                        if (dType === 'in-left' || dType === 'out-left') {
                            addLeaf(
                                { x: cx, y: cy, z: el.y },
                                thick,
                                r,
                                0,
                                r / 2,
                                0,
                                r * 0.35,
                                dType === 'in-left' ? -Math.PI / 2 : Math.PI / 2
                            );
                        } else if (dType === 'in-right' || dType === 'out-right') {
                            addLeaf(
                                { x: cx, y: cy, z: el.y + r },
                                thick,
                                r,
                                0,
                                -r / 2,
                                0,
                                -r * 0.35,
                                dType === 'in-right' ? Math.PI / 2 : -Math.PI / 2
                            );
                        } else if (dType === 'double-in' || dType === 'double-out') {
                            const hr = r / 2;
                            const dir = dType === 'double-in' ? -1 : 1;
                            addLeaf({ x: cx, y: cy, z: el.y }, thick, hr, 0, hr / 2, 0, hr * 0.35, dir * (Math.PI / 2));
                            addLeaf({ x: cx, y: cy, z: el.y + r }, thick, hr, 0, -hr / 2, 0, -hr * 0.35, -dir * (Math.PI / 2));
                        }
                    }
                }
            }
        }

        // Sort back-to-front (painter's algorithm), translucent after opaque at similar depths
        drawList.sort((a, b) => {
            if (Math.abs(b.avgZ - a.avgZ) > 0.5) return b.avgZ - a.avgZ;
            return a.alphaOrder - b.alphaOrder;
        });

        let facesDrawn = 0;
        for (const item of drawList) {
            if (item.kind === 'poly') {
                facesDrawn++;
                ctx.beginPath();
                ctx.moveTo(item.pts[0].x, item.pts[0].y);
                for (let i = 1; i < item.pts.length; i++) {
                    ctx.lineTo(item.pts[i].x, item.pts[i].y);
                }
                ctx.closePath();
                if (item.fill) {
                    ctx.fillStyle = item.fill;
                    ctx.fill();
                    if (!item.stroke && item.alphaOrder === 0) {
                        ctx.strokeStyle = item.fill;
                        ctx.lineWidth = 0.7;
                        ctx.stroke();
                    }
                }
                if (item.stroke) {
                    ctx.strokeStyle = item.stroke;
                    ctx.lineWidth = item.lineWidth;
                    ctx.stroke();
                }
            } else {
                ctx.beginPath();
                ctx.moveTo(item.a.x, item.a.y);
                ctx.lineTo(item.b.x, item.b.y);
                ctx.strokeStyle = item.stroke;
                ctx.lineWidth = item.lineWidth;
                ctx.stroke();
            }
        }

        // Front-to-back order for accurate door click hit-testing
        doorHits.sort((a, b) => a.avgZ - b.avgZ);
        this.doorHitPolys = doorHits;
        this.lastStats = { facesDrawn, doorsCount, mode: this.mode };
    }

    _drawFloorGrid(ctx, toCam, projectCam) {
        const cx = Math.round(this.orbit.targetX / 20) * 20;
        const cz = Math.round(this.orbit.targetZ / 20) * 20;
        const half = 560;
        const step = 28;

        ctx.lineWidth = 1;
        for (let offset = -half; offset <= half; offset += step) {
            const isMajor = offset === 0 || offset % (step * 5) === 0;
            ctx.strokeStyle = isMajor ? 'rgba(71, 85, 105, 0.55)' : 'rgba(30, 41, 59, 0.75)';

            const seg1 = clipSegmentNear(
                toCam({ x: cx + offset, y: 0, z: cz - half }),
                toCam({ x: cx + offset, y: 0, z: cz + half })
            );
            if (seg1) {
                const a = projectCam(seg1[0]);
                const b = projectCam(seg1[1]);
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
            }

            const seg2 = clipSegmentNear(
                toCam({ x: cx - half, y: 0, z: cz + offset }),
                toCam({ x: cx + half, y: 0, z: cz + offset })
            );
            if (seg2) {
                const a = projectCam(seg2[0]);
                const b = projectCam(seg2[1]);
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
            }
        }
    }
}
