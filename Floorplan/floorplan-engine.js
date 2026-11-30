/**
 * @file Floorplan/floorplan-engine.js
 * @description Pure headless ES module for the 2D/3D Floorplan Editor.
 * Handles element defaults (preserving the 41 elements from the user's latest save),
 * normalization, snapping, Ctrl-stretch connected wall logic, 8-handle resizing,
 * 90-degree flip/rotation, undo/redo history, 3D wall opening carving, and
 * JSON / Takeoff CSV / standalone SVG export.
 */

export const STORAGE_KEY = 'vibe-floorplan-v1';
export const SNAP_THRESHOLD = 20;
export const MAX_HISTORY = 50;

export const ELEMENT_TYPES = Object.freeze([
    'wall',
    'door',
    'window',
    'fireplace',
    'region',
    'camera'
]);

export const DOOR_TYPES = Object.freeze([
    'open',
    'in-left',
    'in-right',
    'out-left',
    'out-right',
    'double-in',
    'double-out'
]);

/**
 * Exact 41 elements preserved from the user's latest saved floorplan (`floorplan (9).json`),
 * cleaned of the obsolete Three.js `userDataMesh` serialization blob and duplicate legacy aliases.
 */
export const DEFAULT_ELEMENTS = Object.freeze([
    {
        id: 'w1',
        type: 'wall',
        label: 'Top Wall',
        x: 522.727294921875,
        y: 421.3636169433594,
        w: 221.54547119140625,
        h: 7.818206787109375,
        zHeight: 96,
        elevation: 0
    },
    {
        id: 'w2',
        type: 'wall',
        label: 'Left Wall',
        x: 738.6362915039062,
        y: 120.99998474121094,
        w: 6,
        h: 300,
        zHeight: 96,
        elevation: 0
    },
    {
        id: 'w3',
        type: 'wall',
        label: 'Right Wall',
        x: 540.0909423828125,
        y: 114.18181610107422,
        w: 198,
        h: 6,
        zHeight: 97,
        elevation: 0
    },
    {
        id: 'w4',
        type: 'wall',
        label: 'Bottom Wall',
        x: 433.63641357421875,
        y: 283.3636169433594,
        w: 182,
        h: 6,
        zHeight: 96,
        elevation: 0
    },
    {
        id: 'w5',
        type: 'wall',
        label: 'Utility Row',
        x: 516.0227661132812,
        y: 290.43182373046875,
        w: 6,
        h: 131.5,
        zHeight: 96,
        elevation: 0
    },
    {
        id: 'w6',
        type: 'wall',
        label: 'Utility Side',
        x: 533.3181762695312,
        y: 121,
        w: 6,
        h: 96.5,
        zHeight: 96,
        elevation: 0
    },
    {
        id: 'd1',
        type: 'door',
        label: 'A (32x80.5)',
        x: 424.36366133256394,
        y: 221.81819915771484,
        w: 10,
        h: 32,
        zHeight: 80.5,
        elevation: 0,
        doorType: 'in-left'
    },
    {
        id: 'd2',
        type: 'door',
        label: 'B (24x84)',
        x: 440.63641357421875,
        y: 209.81818736683238,
        w: 34,
        h: 10,
        zHeight: 84,
        elevation: 0
    },
    {
        id: 'd3',
        type: 'door',
        label: 'C (32x84)',
        x: 492.54547119140625,
        y: 209.81818736683238,
        w: 32,
        h: 10,
        zHeight: 84,
        elevation: 0,
        doorType: 'out-right'
    },
    {
        id: 'd4',
        type: 'door',
        label: 'Garage I',
        x: 736.6362915039062,
        y: 307.6363220214844,
        w: 10,
        h: 32,
        zHeight: 83,
        elevation: 0,
        doorType: 'in-right'
    },
    {
        id: 'd5',
        type: 'door',
        label: 'Double J',
        x: 647.3636322021484,
        y: 420.27272033691406,
        w: 64,
        h: 10,
        zHeight: 80,
        elevation: 0,
        doorType: 'double-out'
    },
    {
        id: 'd6',
        type: 'door',
        label: 'Door K',
        x: 460.3181457519531,
        y: 281.3636169433594,
        w: 32,
        h: 10,
        zHeight: 80,
        elevation: 0,
        doorType: 'out-right'
    },
    {
        id: 'win1',
        type: 'window',
        label: 'D',
        x: 551.2273254394531,
        y: 112.18181610107422,
        w: 31,
        h: 10,
        zHeight: 37.5,
        elevation: 44
    },
    {
        id: 'win2',
        type: 'window',
        label: 'E',
        x: 590.3181762695312,
        y: 112.18181610107422,
        w: 31,
        h: 10,
        zHeight: 37.5,
        elevation: 44
    },
    {
        id: 'win3',
        type: 'window',
        label: 'F',
        x: 652.1363220214844,
        y: 112.18181610107422,
        w: 31,
        h: 10,
        zHeight: 37.5,
        elevation: 44
    },
    {
        id: 'win4',
        type: 'window',
        label: 'G',
        x: 691.6817932128906,
        y: 112.18181610107422,
        w: 31,
        h: 10,
        zHeight: 37.5,
        elevation: 44
    },
    {
        id: 'fp1',
        type: 'fireplace',
        label: 'Fireplace H',
        x: 731.6364135742188,
        y: 192.04542541503906,
        w: 10,
        h: 24,
        zHeight: 15,
        elevation: 21
    },
    {
        id: 'wall-1792268868759',
        type: 'wall',
        label: 'New wall',
        x: 433.1818015358665,
        y: 211.81818736683238,
        w: 106,
        h: 6,
        zHeight: 96,
        elevation: 0
    },
    {
        id: 'wall-1792268964821',
        type: 'wall',
        label: 'New wall',
        x: 426.36366133256394,
        y: 218.63635392622513,
        w: 6,
        h: 63.5,
        zHeight: 96,
        elevation: 0
    },
    {
        id: 'region-1792272098342',
        type: 'region',
        label: 'New region',
        x: 536,
        y: 116.5,
        w: 6,
        h: 6,
        zHeight: 0,
        elevation: 0,
        isJoint: true
    },
    {
        id: 'region-1792272199899',
        type: 'region',
        label: 'New region',
        x: 738,
        y: 115.5,
        w: 6,
        h: 6,
        zHeight: 0,
        elevation: 0,
        isJoint: true
    },
    {
        id: 'wall-1792272259406',
        type: 'wall',
        label: 'New wall',
        x: 734.6364135742188,
        y: 168.59091186523438,
        w: 4,
        h: 80,
        zHeight: 96,
        elevation: 0
    },
    {
        id: 'region-1792272316005',
        type: 'region',
        label: 'New region',
        x: 614.5,
        y: 283.04547119140625,
        w: 126,
        h: 6,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'region-1792272370104',
        type: 'region',
        label: 'New region',
        x: 517,
        y: 421.5,
        w: 6,
        h: 6,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'camera-1792272590509',
        type: 'camera',
        label: 'New camera',
        x: 665.1649958894117,
        y: 279.34215256477785,
        w: 16,
        h: 16,
        zHeight: 12,
        elevation: 60,
        angle: 273,
        fov: 60
    },
    {
        id: 'region-1793472843991',
        type: 'region',
        label: 'New region',
        x: 712.2726745605469,
        y: 418.1817932128906,
        w: 26,
        h: 100,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'region-1793472993942',
        type: 'region',
        label: 'New region',
        x: 748.6363830566406,
        y: 340.4545593261719,
        w: 31.363616943359375,
        h: 79,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'region-1793473140952',
        type: 'region',
        label: 'New region',
        x: 731.8181984641335,
        y: 121.81817904385656,
        w: 100,
        h: 46,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'region-1793473206496',
        type: 'region',
        label: 'New region',
        x: 717.2727577903054,
        y: 167.27273837002843,
        w: 100,
        h: 19,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'region-1793473363991',
        type: 'region',
        label: 'New region',
        x: 622.2727272727273,
        y: 25.454562100497185,
        w: 30,
        h: 100,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'region-1793473385666',
        type: 'region',
        label: 'New region',
        x: 722.2726967551491,
        y: 32.27273698286575,
        w: 15,
        h: 100,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'region-1793473409982',
        type: 'region',
        label: 'New region',
        x: 684.0908425071023,
        y: 29.99999757246536,
        w: 6.5,
        h: 100,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'region-1793473495071',
        type: 'region',
        label: 'New region',
        x: 583.1818764426491,
        y: 26.818177656693877,
        w: 6.5,
        h: 100,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'region-1793473528723',
        type: 'region',
        label: 'New region',
        x: 540.4545204856179,
        y: 40.4545607133345,
        w: 9,
        h: 100,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'region-1793473739892',
        type: 'region',
        label: 'New region',
        x: 707.727256081321,
        y: 167.72728105024856,
        w: 100,
        h: 22,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'region-1793473802337',
        type: 'region',
        label: 'New region',
        x: 715.454551003196,
        y: 217.72728105024856,
        w: 100,
        h: 30,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'region-1793473865983',
        type: 'region',
        label: 'New region',
        x: 434.0909035422585,
        y: 275.45454545454544,
        w: 26.5,
        h: 100,
        zHeight: 0,
        elevation: 0,
        isJoint: true
    },
    {
        id: 'region-1793473899855',
        type: 'region',
        label: 'New region',
        x: 341.3636391379616,
        y: 254.09089799360794,
        w: 100,
        h: 28.5,
        zHeight: 0,
        elevation: 0,
        isJoint: true
    },
    {
        id: 'region-1793473938637',
        type: 'region',
        label: 'New region',
        x: 434.0909035422585,
        y: 121.36363358931106,
        w: 7.5,
        h: 100,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'region-1793473970835',
        type: 'region',
        label: 'New region',
        x: 474.9999916770241,
        y: 122.27272172407669,
        w: 18,
        h: 100,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    },
    {
        id: 'region-1793474019135',
        type: 'region',
        label: 'New region',
        x: 524.5454628684304,
        y: 203.6363691850142,
        w: 14,
        h: 100,
        zHeight: 0,
        elevation: 0,
        isJoint: false
    }
]);

export function round2(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function getElementColors(type) {
    switch (type) {
        case 'wall':
            return { fill: '#475569', stroke: '#1e293b' };
        case 'door':
            return { fill: '#f59e0b', stroke: '#b45309' };
        case 'window':
            return { fill: '#3b82f6', stroke: '#1d4ed8' };
        case 'fireplace':
            return { fill: '#ef4444', stroke: '#b91c1c' };
        case 'region':
            return { fill: 'rgba(167, 139, 250, 0.2)', stroke: '#8b5cf6' };
        case 'camera':
            return { fill: '#10b981', stroke: '#047857' };
        default:
            return { fill: '#cbd5e1', stroke: '#64748b' };
    }
}

export function normalizeDoorType(doorType, fallback = 'open') {
    if (doorType === 'in') return 'in-left';
    if (doorType === 'out') return 'out-left';
    if (DOOR_TYPES.includes(doorType)) return doorType;
    return fallback;
}

function defaultDimsForType(type) {
    switch (type) {
        case 'wall':
            return { w: 100, h: 10, zHeight: 96, elevation: 0 };
        case 'door':
            return { w: 32, h: 10, zHeight: 80, elevation: 0, doorType: 'in-left' };
        case 'window':
            return { w: 30, h: 10, zHeight: 36, elevation: 36 };
        case 'region':
            return { w: 100, h: 100, zHeight: 0, elevation: 0, isJoint: true };
        case 'camera':
            return { w: 16, h: 16, zHeight: 12, elevation: 60, angle: 0, fov: 60 };
        case 'fireplace':
        default:
            return { w: 40, h: 20, zHeight: 96, elevation: 0 };
    }
}

function finiteOr(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

/**
 * Normalizes a single floorplan element, stripping any obsolete Three.js `userDataMesh`
 * or duplicate `z`/`zh` keys while preserving all architectural fields.
 */
export function normalizeElement(raw, index = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const type = ELEMENT_TYPES.includes(raw.type) ? raw.type : 'wall';
    const defaults = defaultDimsForType(type);
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `${type}-${index + 1}`;
    const label = typeof raw.label === 'string' ? raw.label : `New ${type}`;

    const el = {
        id,
        type,
        label,
        x: finiteOr(raw.x, 0),
        y: finiteOr(raw.y, 0),
        w: Math.max(1, finiteOr(raw.w, defaults.w)),
        h: Math.max(1, finiteOr(raw.h, defaults.h)),
        zHeight: Math.max(0, finiteOr(raw.zHeight ?? raw.zh, defaults.zHeight)),
        elevation: finiteOr(raw.elevation ?? raw.z, defaults.elevation)
    };

    if (type === 'door') {
        if (raw.doorType !== undefined) {
            el.doorType = normalizeDoorType(raw.doorType, 'open');
        }
    } else if (type === 'region') {
        el.isJoint = raw.isJoint !== false;
    } else if (type === 'camera') {
        const rawAngle = finiteOr(raw.angle, 0);
        el.angle = ((rawAngle % 360) + 360) % 360;
        el.fov = Math.max(30, Math.min(110, finiteOr(raw.fov, 60)));
    }

    return el;
}

export function cloneElements(elements) {
    return elements.map(el => ({ ...el }));
}

export function getDefaultElements() {
    return DEFAULT_ELEMENTS.map((el, i) => normalizeElement(el, i));
}

export function normalizeElements(list) {
    if (!Array.isArray(list) || list.length === 0) {
        return getDefaultElements();
    }
    const cleaned = [];
    const seen = new Set();
    for (let i = 0; i < list.length; i++) {
        const el = normalizeElement(list[i], i);
        if (!el) continue;
        let uid = el.id;
        let suffix = 2;
        while (seen.has(uid)) {
            uid = `${el.id}-${suffix++}`;
        }
        el.id = uid;
        seen.add(uid);
        cleaned.push(el);
    }
    return cleaned.length > 0 ? cleaned : getDefaultElements();
}

export function createElement(type, opts = {}) {
    const safeType = ELEMENT_TYPES.includes(type) ? type : 'wall';
    const defaults = defaultDimsForType(safeType);
    const id = opts.id || `${safeType}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const x = finiteOr(opts.x, 300);
    const y = finiteOr(opts.y, 300);
    return normalizeElement({
        id,
        type: safeType,
        label: opts.label ?? `New ${safeType}`,
        x,
        y,
        ...defaults,
        ...opts,
        id,
        type: safeType
    });
}

export function isObjectOnWall(obj, wall, threshold = SNAP_THRESHOLD) {
    const cx = obj.x + obj.w / 2;
    const cy = obj.y + obj.h / 2;
    if (wall.w > wall.h) {
        return cx >= wall.x && cx <= wall.x + wall.w && Math.abs(cy - (wall.y + wall.h / 2)) < threshold;
    }
    return cy >= wall.y && cy <= wall.y + wall.h && Math.abs(cx - (wall.x + wall.w / 2)) < threshold;
}

export function checkOverlap(r1, r2, pad = 0) {
    return !(
        r2.x >= r1.x + r1.w + pad ||
        r2.x + r2.w <= r1.x - pad ||
        r2.y >= r1.y + r1.h + pad ||
        r2.y + r2.h <= r1.y - pad
    );
}

export function calculateSnap(el, walls, targetX, targetY, threshold = SNAP_THRESHOLD) {
    let snappedX = targetX;
    let snappedY = targetY;
    let newW = el.w;
    let newH = el.h;

    if (el.type === 'wall' || el.type === 'camera' || el.type === 'region') {
        return { x: targetX, y: targetY, w: newW, h: newH };
    }

    const cx = targetX + el.w / 2;
    const cy = targetY + el.h / 2;

    for (const wall of walls) {
        const isHoriz = wall.w > wall.h;
        if (isHoriz && cx >= wall.x && cx <= wall.x + wall.w && Math.abs(cy - (wall.y + wall.h / 2)) < threshold) {
            if (newH > newW) {
                newW = el.h;
                newH = el.w;
            }
            snappedY = wall.y + (wall.h - newH) / 2;
            snappedX = targetX + el.w / 2 - newW / 2;
            break;
        } else if (!isHoriz && cy >= wall.y && cy <= wall.y + wall.h && Math.abs(cx - (wall.x + wall.w / 2)) < threshold) {
            if (newW > newH) {
                newW = el.h;
                newH = el.w;
            }
            snappedX = wall.x + (wall.w - newW) / 2;
            snappedY = targetY + el.h / 2 - newH / 2;
            break;
        }
    }

    return { x: snappedX, y: snappedY, w: newW, h: newH };
}

export function snapCorners(movingEl, walls, newX, newY, threshold = SNAP_THRESHOLD) {
    const mc = [
        { x: newX, y: newY },
        { x: newX + movingEl.w, y: newY },
        { x: newX, y: newY + movingEl.h },
        { x: newX + movingEl.w, y: newY + movingEl.h }
    ];
    for (const wall of walls) {
        const tc = [
            { x: wall.x, y: wall.y },
            { x: wall.x + wall.w, y: wall.y },
            { x: wall.x, y: wall.y + wall.h },
            { x: wall.x + wall.w, y: wall.y + wall.h }
        ];
        for (const m of mc) {
            for (const t of tc) {
                if (Math.hypot(m.x - t.x, m.y - t.y) < threshold) {
                    return { x: newX + (t.x - m.x), y: newY + (t.y - m.y) };
                }
            }
        }
    }
    return { x: newX, y: newY };
}

/**
 * Moves an element by (dx, dy) from `initialElements`, applying:
 * - Magnetic wall snapping & auto-rotation for doors/windows/fireplaces
 * - Corner snapping + perpendicular connected wall rubber-band stretching when `ctrlKey` is true on a wall
 * - Carrying attached objects (on a wall, or overlapping a connecting-joint region)
 */
export function moveElement(initialElements, id, dx, dy, opts = {}) {
    const ctrlKey = Boolean(opts.ctrlKey);
    const threshold = opts.threshold ?? SNAP_THRESHOLD;
    let next = cloneElements(initialElements);
    const elIndex = next.findIndex(e => e.id === id);
    if (elIndex === -1) return next;

    const el = next[elIndex];
    const initEl = initialElements[elIndex];
    el.x = initEl.x + dx;
    el.y = initEl.y + dy;

    const walls = initialElements.filter(w => w.type === 'wall' && w.id !== el.id);
    const attached =
        el.type === 'wall'
            ? initialElements.filter(o => o.type !== 'wall' && isObjectOnWall(o, initEl, threshold))
            : el.type === 'region' && el.isJoint !== false
              ? initialElements.filter(o => o.id !== el.id && checkOverlap(o, initEl, 0))
              : [];

    if (el.type === 'wall') {
        if (ctrlKey) {
            const snapped = snapCorners(el, walls, el.x, el.y, threshold);
            el.x = snapped.x;
            el.y = snapped.y;

            const adx = el.x - initEl.x;
            const ady = el.y - initEl.y;
            if (adx !== 0 || ady !== 0) {
                next = next.map(other => {
                    if (other.type !== 'wall' || other.id === el.id) return other;
                    const no = { ...other };
                    const mh = initEl.w > initEl.h;
                    const ov = no.h > no.w;
                    const xOlap = Math.max(initEl.x, no.x) <= Math.min(initEl.x + initEl.w, no.x + no.w) + 15;
                    const yOlap = Math.max(initEl.y, no.y) <= Math.min(initEl.y + initEl.h, no.y + no.h) + 15;

                    if (mh && ov && xOlap) {
                        if (Math.abs(no.y + no.h - initEl.y) <= 15) {
                            no.h = Math.max(1, no.h + ady);
                        } else if (Math.abs(no.y - (initEl.y + initEl.h)) <= 15) {
                            no.y += ady;
                            no.h = Math.max(1, no.h - ady);
                        }
                    } else if (!mh && !ov && yOlap) {
                        if (Math.abs(no.x + no.w - initEl.x) <= 15) {
                            no.w = Math.max(1, no.w + adx);
                        } else if (Math.abs(no.x - (initEl.x + initEl.w)) <= 15) {
                            no.x += adx;
                            no.w = Math.max(1, no.w - adx);
                        }
                    }
                    return no;
                });
            }
        }
    } else {
        const snapped = calculateSnap(el, walls, el.x, el.y, threshold);
        el.x = snapped.x;
        el.y = snapped.y;
        el.w = snapped.w;
        el.h = snapped.h;
    }

    if (attached.length > 0) {
        const fdx = el.x - initEl.x;
        const fdy = el.y - initEl.y;
        const attachedIds = new Set(attached.map(a => a.id));
        next = next.map(other => {
            if (attachedIds.has(other.id)) {
                const io = initialElements.find(i => i.id === other.id);
                return { ...other, x: io.x + fdx, y: io.y + fdy };
            }
            return other;
        });
    }

    const finalIdx = next.findIndex(e => e.id === el.id);
    if (finalIdx !== -1) next[finalIdx] = el;
    return next;
}

/**
 * Resizes an element using one of the 8 resize handles:
 * `resize-n`, `resize-s`, `resize-e`, `resize-w`, `resize-nw`, `resize-ne`, `resize-sw`, `resize-se`.
 */
export function resizeElement(initialElements, id, action, dx, dy) {
    const next = cloneElements(initialElements);
    const elIndex = next.findIndex(e => e.id === id);
    if (elIndex === -1) return next;

    const el = next[elIndex];
    const initEl = initialElements[elIndex];
    const dir = String(action || '').replace(/^resize-/, '');

    if (dir.includes('e')) el.w = Math.max(1, initEl.w + dx);
    if (dir.includes('s')) el.h = Math.max(1, initEl.h + dy);
    if (dir.includes('w')) {
        const diff = Math.min(initEl.w - 1, dx);
        el.x = initEl.x + diff;
        el.w = initEl.w - diff;
    }
    if (dir.includes('n')) {
        const diff = Math.min(initEl.h - 1, dy);
        el.y = initEl.y + diff;
        el.h = initEl.h - diff;
    }

    return next;
}

/**
 * Nudges an element by (dx, dy) via arrow keys, also carrying attached wall/joint objects.
 */
export function nudgeElement(elements, id, dx, dy) {
    const next = cloneElements(elements);
    const idx = next.findIndex(e => e.id === id);
    if (idx === -1) return next;

    const el = next[idx];
    const orig = elements[idx];
    el.x += dx;
    el.y += dy;

    const attached =
        el.type === 'wall'
            ? next.filter(o => o.type !== 'wall' && isObjectOnWall(o, orig))
            : el.type === 'region' && el.isJoint !== false
              ? next.filter(o => o.id !== el.id && checkOverlap(o, orig, 0))
              : [];

    attached.forEach(att => {
        att.x += dx;
        att.y += dy;
    });

    return next;
}

/**
 * Flips / rotates an element 90 degrees around its center.
 * - For walls: rotates attached objects geometrically around the wall's center too.
 * - For cameras: increments view yaw angle by +90 degrees.
 * - For all other elements: swaps width & height around center.
 */
export function flipElement(elements, id) {
    const next = cloneElements(elements);
    const idx = next.findIndex(e => e.id === id);
    if (idx === -1) return next;

    const el = next[idx];
    const cx = el.x + el.w / 2;
    const cy = el.y + el.h / 2;

    if (el.type === 'wall') {
        const attached = next.filter(o => o.type !== 'wall' && isObjectOnWall(o, el));
        const oldW = el.w;
        el.w = el.h;
        el.h = oldW;
        el.x = cx - el.w / 2;
        el.y = cy - el.h / 2;

        attached.forEach(obj => {
            const objCx = obj.x + obj.w / 2;
            const objCy = obj.y + obj.h / 2;
            const newObjCx = cx - (objCy - cy);
            const newObjCy = cy + (objCx - cx);

            const objOldW = obj.w;
            obj.w = obj.h;
            obj.h = objOldW;
            obj.x = newObjCx - obj.w / 2;
            obj.y = newObjCy - obj.h / 2;
        });
    } else if (el.type === 'camera') {
        el.angle = (((el.angle || 0) + 90) % 360 + 360) % 360;
    } else {
        const oldW = el.w;
        el.w = el.h;
        el.h = oldW;
        el.x = cx - el.w / 2;
        el.y = cy - el.h / 2;
    }

    return next;
}

export function deleteElement(elements, id) {
    return elements.filter(e => e.id !== id).map(e => ({ ...e }));
}

export function updateElementProps(elements, id, patch) {
    return elements.map(el => {
        if (el.id !== id) return { ...el };
        const updated = { ...el };
        if (patch.label !== undefined) updated.label = String(patch.label);
        if (patch.x !== undefined) updated.x = finiteOr(patch.x, updated.x);
        if (patch.y !== undefined) updated.y = finiteOr(patch.y, updated.y);
        if (patch.w !== undefined) updated.w = Math.max(1, finiteOr(patch.w, updated.w));
        if (patch.h !== undefined) updated.h = Math.max(1, finiteOr(patch.h, updated.h));
        if (patch.zHeight !== undefined) updated.zHeight = Math.max(0, finiteOr(patch.zHeight, updated.zHeight));
        if (patch.elevation !== undefined) updated.elevation = finiteOr(patch.elevation, updated.elevation);
        if (updated.type === 'region' && patch.isJoint !== undefined) {
            updated.isJoint = Boolean(patch.isJoint);
        }
        if (updated.type === 'door' && patch.doorType !== undefined) {
            updated.doorType = normalizeDoorType(patch.doorType, 'open');
        }
        if (updated.type === 'camera') {
            if (patch.angle !== undefined) {
                const a = finiteOr(patch.angle, updated.angle || 0);
                updated.angle = ((a % 360) + 360) % 360;
            }
            if (patch.fov !== undefined) {
                updated.fov = Math.max(30, Math.min(110, finiteOr(patch.fov, updated.fov || 60)));
            }
        }
        return updated;
    });
}

export function getBounds(elements, opts = {}) {
    const filterTypes = opts.types ? new Set(opts.types) : null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const el of elements) {
        if (filterTypes && !filterTypes.has(el.type)) continue;
        minX = Math.min(minX, el.x);
        minY = Math.min(minY, el.y);
        maxX = Math.max(maxX, el.x + el.w);
        maxY = Math.max(maxY, el.y + el.h);
    }

    if (minX === Infinity) {
        return { minX: 0, minY: 0, maxX: 600, maxY: 600, width: 600, height: 600, cx: 300, cy: 300 };
    }

    const width = Math.max(1, maxX - minX);
    const height = Math.max(1, maxY - minY);
    return {
        minX,
        minY,
        maxX,
        maxY,
        width,
        height,
        cx: (minX + maxX) / 2,
        cy: (minY + maxY) / 2
    };
}

/**
 * Carves door and window openings out of a wall into solid 3D box segments
 * (`{ x, y, w, h, elevation, zHeight }`) — jamb segments, headers above openings, and sills below windows.
 */
export function computeWallSegments(wall, allElements) {
    if (!wall || wall.type !== 'wall') return [];
    const zh = wall.zHeight || 96;
    const elev = wall.elevation || 0;
    const isHoriz = wall.w >= wall.h;

    const openings = allElements.filter(
        o => (o.type === 'door' || o.type === 'window') && (isObjectOnWall(o, wall) || checkOverlap(wall, o, 0))
    );

    if (openings.length === 0) {
        return [{ x: wall.x, y: wall.y, w: wall.w, h: wall.h, elevation: elev, zHeight: zh }];
    }

    const wallStart = isHoriz ? wall.x : wall.y;
    const wallEnd = wallStart + (isHoriz ? wall.w : wall.h);

    const spans = openings
        .map(o => {
            const s = Math.max(wallStart, isHoriz ? o.x : o.y);
            const e = Math.min(wallEnd, isHoriz ? o.x + o.w : o.y + o.h);
            const oElev = o.elevation || 0;
            const oZh = o.zHeight || (o.type === 'door' ? 80 : 36);
            return { s, e, bot: oElev, top: oElev + oZh };
        })
        .filter(sp => sp.e > sp.s)
        .sort((a, b) => a.s - b.s);

    const boxes = [];
    const pushSeg = (segStart, segLen, segElev, segZh) => {
        if (segLen <= 0.1 || segZh <= 0.1) return;
        if (isHoriz) {
            boxes.push({ x: segStart, y: wall.y, w: segLen, h: wall.h, elevation: segElev, zHeight: segZh });
        } else {
            boxes.push({ x: wall.x, y: segStart, w: wall.w, h: segLen, elevation: segElev, zHeight: segZh });
        }
    };

    let cursor = wallStart;
    const wallTop = elev + zh;

    for (const sp of spans) {
        const segStart = Math.max(cursor, sp.s);
        if (segStart > cursor) {
            pushSeg(cursor, segStart - cursor, elev, zh);
        }
        if (sp.e > segStart) {
            const openLen = sp.e - segStart;
            if (wallTop > sp.top) {
                pushSeg(segStart, openLen, sp.top, wallTop - sp.top);
            }
            if (sp.bot > elev) {
                pushSeg(segStart, openLen, elev, sp.bot - elev);
            }
            cursor = sp.e;
        }
    }

    if (cursor < wallEnd) {
        pushSeg(cursor, wallEnd - cursor, elev, zh);
    }

    return boxes;
}

/**
 * Computes the 2D SVG arc path (`d`) in element-local coordinates for a swinging door.
 */
export function getDoorSwingPath(el) {
    if (!el || el.type !== 'door') return '';
    const dType = normalizeDoorType(el.doorType, 'open');
    if (dType === 'open') return '';

    const isHoriz = el.w >= el.h;
    if (isHoriz) {
        const r = el.w;
        const hr = r / 2;
        if (dType === 'in-left') return `M 0 0 L 0 ${-r} A ${r} ${r} 0 0 1 ${r} 0 Z`;
        if (dType === 'in-right') return `M ${r} 0 L ${r} ${-r} A ${r} ${r} 0 0 0 0 0 Z`;
        if (dType === 'out-left') return `M 0 ${el.h} L 0 ${el.h + r} A ${r} ${r} 0 0 0 ${r} ${el.h} Z`;
        if (dType === 'out-right') return `M ${r} ${el.h} L ${r} ${el.h + r} A ${r} ${r} 0 0 1 0 ${el.h} Z`;
        if (dType === 'double-in') {
            return `M 0 0 L 0 ${-hr} A ${hr} ${hr} 0 0 1 ${hr} 0 Z M ${r} 0 L ${r} ${-hr} A ${hr} ${hr} 0 0 0 ${hr} 0 Z`;
        }
        if (dType === 'double-out') {
            return `M 0 ${el.h} L 0 ${el.h + hr} A ${hr} ${hr} 0 0 0 ${hr} ${el.h} Z M ${r} ${el.h} L ${r} ${el.h + hr} A ${hr} ${hr} 0 0 1 ${hr} ${el.h} Z`;
        }
    } else {
        const r = el.h;
        const hr = r / 2;
        if (dType === 'in-left') return `M 0 0 L ${-r} 0 A ${r} ${r} 0 0 0 0 ${r} Z`;
        if (dType === 'in-right') return `M 0 ${r} L ${-r} ${r} A ${r} ${r} 0 0 1 0 0 Z`;
        if (dType === 'out-left') return `M ${el.w} 0 L ${el.w + r} 0 A ${r} ${r} 0 0 1 ${el.w} ${r} Z`;
        if (dType === 'out-right') return `M ${el.w} ${r} L ${el.w + r} ${r} A ${r} ${r} 0 0 0 ${el.w} 0 Z`;
        if (dType === 'double-in') {
            return `M 0 0 L ${-hr} 0 A ${hr} ${hr} 0 0 0 0 ${hr} Z M 0 ${r} L ${-hr} ${r} A ${hr} ${hr} 0 0 1 0 ${hr} Z`;
        }
        if (dType === 'double-out') {
            return `M ${el.w} 0 L ${el.w + hr} 0 A ${hr} ${hr} 0 0 1 ${el.w} ${hr} Z M ${el.w} ${r} L ${el.w + hr} ${r} A ${hr} ${hr} 0 0 0 ${el.w} ${hr} Z`;
        }
    }
    return '';
}

export function getCameraConePath(el, coneLen = 85) {
    if (!el || el.type !== 'camera') return '';
    const cx = el.w / 2;
    const cy = el.h / 2;
    const angleRad = ((el.angle || 0) * Math.PI) / 180;
    const fovRad = ((el.fov || 60) * Math.PI) / 180;
    const x1 = cx + Math.cos(angleRad - fovRad / 2) * coneLen;
    const y1 = cy + Math.sin(angleRad - fovRad / 2) * coneLen;
    const x2 = cx + Math.cos(angleRad + fovRad / 2) * coneLen;
    const y2 = cy + Math.sin(angleRad + fovRad / 2) * coneLen;
    return `M ${cx} ${cy} L ${x1} ${y1} A ${coneLen} ${coneLen} 0 0 1 ${x2} ${y2} Z`;
}

// --- Undo / Redo History ---

export function createHistory(maxDepth = MAX_HISTORY) {
    return { past: [], future: [], maxDepth };
}

export function commitHistory(history, stateToSave) {
    const nextPast = [...history.past, cloneElements(stateToSave)];
    if (nextPast.length > history.maxDepth) {
        nextPast.shift();
    }
    return {
        past: nextPast,
        future: [],
        maxDepth: history.maxDepth
    };
}

export function undoHistory(history, currentElements) {
    if (!history.past.length) {
        return { changed: false, elements: cloneElements(currentElements), history };
    }
    const past = history.past.slice(0, -1);
    const restored = cloneElements(history.past[history.past.length - 1]);
    const future = [...history.future, cloneElements(currentElements)];
    return {
        changed: true,
        elements: restored,
        history: { past, future, maxDepth: history.maxDepth }
    };
}

export function redoHistory(history, currentElements) {
    if (!history.future.length) {
        return { changed: false, elements: cloneElements(currentElements), history };
    }
    const future = history.future.slice(0, -1);
    const restored = cloneElements(history.future[history.future.length - 1]);
    const past = [...history.past, cloneElements(currentElements)];
    if (past.length > history.maxDepth) past.shift();
    return {
        changed: true,
        elements: restored,
        history: { past, future, maxDepth: history.maxDepth }
    };
}

// --- Serialization & Exports ---

export function serializeJSON(elements) {
    const cleaned = elements.map((el, i) => normalizeElement(el, i)).filter(Boolean);
    return JSON.stringify(cleaned, null, 2);
}

export function parseJSON(text) {
    let parsed;
    try {
        parsed = JSON.parse(text);
    } catch (err) {
        throw new Error(`Invalid JSON: ${err.message}`);
    }
    if (!Array.isArray(parsed)) {
        throw new Error('Invalid floorplan file: expected a JSON array of elements.');
    }
    if (parsed.length === 0) {
        throw new Error('Invalid floorplan file: element list is empty.');
    }
    return normalizeElements(parsed);
}

function escapeCsvCell(str) {
    return String(str ?? '').replace(/"/g, '""');
}

export function exportTakeoffCSV(elements) {
    let csv = 'ID,Type,Label,X,Y,Width,Depth,Vertical_Height,Elevation,Door_Type,Related\n';
    for (const el of elements) {
        const related = elements
            .filter(o => o.id !== el.id && checkOverlap(el, o, 0))
            .map(o => o.id)
            .join(';');
        const dType = el.type === 'door' ? normalizeDoorType(el.doorType, 'open') : '';
        csv += `${el.id},${el.type},"${escapeCsvCell(el.label)}",${round2(el.x)},${round2(el.y)},${round2(el.w)},${round2(el.h)},${round2(el.zHeight || 0)},${round2(el.elevation || 0)},${dType},"${related}"\n`;
    }
    return csv;
}

function escapeXml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function exportFloorplanSVG(elements, opts = {}) {
    const pad = opts.padding ?? 80;
    const bounds = getBounds(elements);
    const vx = Math.floor(bounds.minX - pad);
    const vy = Math.floor(bounds.minY - pad);
    const vw = Math.ceil(bounds.width + pad * 2);
    const vh = Math.ceil(bounds.height + pad * 2);

    const sorted = [...elements].sort((a, b) => (a.type === 'wall' ? -1 : b.type === 'wall' ? 1 : 0));
    const parts = [];

    for (const el of sorted) {
        const c = getElementColors(el.type);
        const w = Math.max(1, el.w);
        const h = Math.max(1, el.h);
        const inner = [];

        if (el.type === 'camera') {
            const coneD = getCameraConePath(el, 85);
            inner.push(
                `<path d="${coneD}" fill="rgba(16, 185, 129, 0.22)" stroke="#10b981" stroke-width="1" stroke-dasharray="3 3" />`
            );
        }

        const dashAttr = el.type === 'region' ? ' stroke-dasharray="6 4"' : '';
        const rxAttr = el.type === 'camera' ? ` rx="${round2(w / 2)}"` : '';
        inner.push(
            `<rect width="${round2(w)}" height="${round2(h)}" fill="${c.fill}" stroke="${c.stroke}" stroke-width="1"${dashAttr}${rxAttr} />`
        );

        if (el.type === 'door') {
            const swingD = getDoorSwingPath(el);
            if (swingD) {
                inner.push(
                    `<path d="${swingD}" fill="rgba(245, 158, 11, 0.22)" stroke="#d97706" stroke-width="1" stroke-dasharray="3 2" />`
                );
            }
        }

        if (el.label) {
            const fontSize = round2(Math.min(12, Math.max(6, Math.min(w, h) * 0.8)));
            inner.push(
                `<text x="${round2(w / 2)}" y="${round2(h / 2)}" fill="#ffffff" font-size="${fontSize}" text-anchor="middle" dominant-baseline="central">${escapeXml(el.label.charAt(0))}</text>`
            );
        }

        inner.push(
            `<text x="${round2(w / 2)}" y="-4" fill="#64748b" font-size="9" text-anchor="middle">${Math.round(w)}</text>`
        );
        inner.push(
            `<text x="${round2(w + 4)}" y="${round2(h / 2)}" fill="#64748b" font-size="9" dominant-baseline="central">${Math.round(h)}</text>`
        );

        parts.push(`<g data-id="${escapeXml(el.id)}" transform="translate(${round2(el.x)}, ${round2(el.y)})">${inner.join('')}</g>`);
    }

    return [
        '<?xml version="1.0" standalone="no"?>',
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" width="${vw}" height="${vh}" style="background:#f8fafc;font-family:system-ui,-apple-system,sans-serif">`,
        `<g id="elements-layer">${parts.join('')}</g>`,
        '</svg>'
    ].join('\n');
}
