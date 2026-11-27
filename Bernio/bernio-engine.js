/**
 * @file bernio-engine.js
 * @description Pure headless diagram engine for Bernio SVG Editor.
 * Contains geometry math, alignment/distribution solvers, SVG markup formatting,
 * path parsing, color conversion, JSON serialization/normalization, history stack
 * management, and a headless DiagramModel — zero DOM dependencies so it runs
 * identically in both browsers and Node.js.
 */

export const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
export const HISTORY_LIMIT = 30;

export const DEFAULT_STYLES = Object.freeze({
    lineColor: '#000000',
    fillColor: '#e0f2fe',
    lineStyle: 'solid',
    arrowStyle: 'none',
    fontFamily: 'Inter, sans-serif',
    fontSize: 12,
    fontColor: '#1f2937',
    fontBold: false,
    fontItalic: false
});

export const STYLE_KEY_MAP = Object.freeze({
    lineColor: 'lineColor',
    nextLineColor: 'lineColor',
    fillColor: 'fillColor',
    nextFillColor: 'fillColor',
    lineStyle: 'lineStyle',
    nextLineStyle: 'lineStyle',
    arrowStyle: 'arrowStyle',
    nextArrowStyle: 'arrowStyle',
    fontFamily: 'fontFamily',
    nextFontFamily: 'fontFamily',
    fontSize: 'fontSize',
    nextFontSize: 'fontSize',
    fontColor: 'fontColor',
    nextFontColor: 'fontColor',
    fontBold: 'fontBold',
    nextFontBold: 'fontBold',
    fontItalic: 'fontItalic',
    nextFontItalic: 'fontItalic'
});

let idCounter = 0;

export function generateId(prefix = 'item') {
    idCounter += 1;
    const rand = Math.random().toString(36).slice(2, 9);
    return `${prefix}_${Date.now()}_${idCounter}_${rand}`;
}

/**
 * Converts an rgb(...) or rgba(...) CSS color string into #rrggbb hex.
 * Passes through existing hex strings or non-rgb values unchanged.
 */
export function rgbToHex(rgb) {
    if (!rgb || typeof rgb !== 'string') return rgb;
    const trimmed = rgb.trim();
    if (trimmed.startsWith('#')) {
        if (trimmed.length === 4) {
            return (
                '#' +
                trimmed[1] + trimmed[1] +
                trimmed[2] + trimmed[2] +
                trimmed[3] + trimmed[3]
            ).toLowerCase();
        }
        return trimmed.toLowerCase();
    }
    if (!/^rgba?\(/i.test(trimmed)) return trimmed;

    const inner = trimmed.slice(trimmed.indexOf('(') + 1, trimmed.indexOf(')'));
    const parts = inner.split(/[\s,/]+/).filter(Boolean);
    if (parts.length < 3) return trimmed;

    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    const r = clamp(parseFloat(parts[0]));
    const g = clamp(parseFloat(parts[1]));
    const b = clamp(parseFloat(parts[2]));
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return trimmed;

    return (
        '#' +
        r.toString(16).padStart(2, '0') +
        g.toString(16).padStart(2, '0') +
        b.toString(16).padStart(2, '0')
    );
}

/**
 * Axis-aligned bounding box intersection check.
 */
export function rectsIntersect(r1, r2) {
    return !(
        r2.x > r1.x + r1.width ||
        r2.x + r2.width < r1.x ||
        r2.y > r1.y + r1.height ||
        r2.y + r2.height < r1.y
    );
}

/**
 * Exact geometric check: does a line segment {x1,y1,x2,y2} intersect
 * an axis-aligned rectangle {x,y,width,height} (including containment)?
 */
export function lineIntersectsRect(line, rect) {
    function onSegment(p, q, r) {
        return (
            q.x <= Math.max(p.x, r.x) + 1e-6 &&
            q.x >= Math.min(p.x, r.x) - 1e-6 &&
            q.y <= Math.max(p.y, r.y) + 1e-6 &&
            q.y >= Math.min(p.y, r.y) - 1e-6
        );
    }

    function orientation(p, q, r) {
        const val = (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
        if (Math.abs(val) < 1e-6) return 0;
        return val > 0 ? 1 : 2;
    }

    function segmentsIntersect(p1, q1, p2, q2) {
        const o1 = orientation(p1, q1, p2);
        const o2 = orientation(p1, q1, q2);
        const o3 = orientation(p2, q2, p1);
        const o4 = orientation(p2, q2, q1);
        if (o1 !== o2 && o3 !== o4) return true;
        if (o1 === 0 && onSegment(p1, p2, q1)) return true;
        if (o2 === 0 && onSegment(p1, q2, q1)) return true;
        if (o3 === 0 && onSegment(p2, p1, q2)) return true;
        if (o4 === 0 && onSegment(p2, q1, q2)) return true;
        return false;
    }

    const p1 = { x: line.x1, y: line.y1 };
    const q1 = { x: line.x2, y: line.y2 };

    const inside = (pt) =>
        pt.x >= rect.x &&
        pt.x <= rect.x + rect.width &&
        pt.y >= rect.y &&
        pt.y <= rect.y + rect.height;

    if (inside(p1) || inside(q1)) return true;

    const tl = { x: rect.x, y: rect.y };
    const tr = { x: rect.x + rect.width, y: rect.y };
    const br = { x: rect.x + rect.width, y: rect.y + rect.height };
    const bl = { x: rect.x, y: rect.y + rect.height };

    return (
        segmentsIntersect(p1, q1, tl, tr) ||
        segmentsIntersect(p1, q1, tr, br) ||
        segmentsIntersect(p1, q1, br, bl) ||
        segmentsIntersect(p1, q1, bl, tl)
    );
}

/**
 * Pure anchor coordinate lookup on a local bounding box {x, y, width, height}.
 */
export function computeAnchorCoords(bbox, anchorType) {
    if (!bbox) return { x: 0, y: 0 };
    let x = bbox.x + bbox.width / 2;
    let y = bbox.y + bbox.height / 2;
    if (anchorType === 'top') y = bbox.y;
    else if (anchorType === 'bottom') y = bbox.y + bbox.height;
    else if (anchorType === 'left') x = bbox.x;
    else if (anchorType === 'right') x = bbox.x + bbox.width;
    return {
        x: Number.isNaN(x) ? 0 : x,
        y: Number.isNaN(y) ? 0 : y
    };
}

/**
 * Computes the closest point on a local rectangle boundary to a local point.
 */
export function computeClosestPointOnRect(bbox, pt) {
    const left = bbox.x;
    const right = bbox.x + bbox.width;
    const top = bbox.y;
    const bottom = bbox.y + bbox.height;

    const clampedX = Math.max(left, Math.min(pt.x, right));
    const clampedY = Math.max(top, Math.min(pt.y, bottom));
    const isInside = pt.x >= left && pt.x <= right && pt.y >= top && pt.y <= bottom;

    if (!isInside) {
        const dx = pt.x - clampedX;
        const dy = pt.y - clampedY;
        let anchorType;
        if (Math.abs(dy) >= Math.abs(dx)) {
            anchorType = dy < 0 ? 'top' : 'bottom';
        } else {
            anchorType = dx < 0 ? 'left' : 'right';
        }
        return { x: clampedX, y: clampedY, anchorType };
    }

    const distTop = Math.abs(pt.y - top);
    const distBottom = Math.abs(pt.y - bottom);
    const distLeft = Math.abs(pt.x - left);
    const distRight = Math.abs(pt.x - right);
    const minDist = Math.min(distTop, distBottom, distLeft, distRight);

    let x = clampedX;
    let y = clampedY;
    let anchorType = 'right';
    if (minDist === distTop) {
        y = top;
        anchorType = 'top';
    } else if (minDist === distBottom) {
        y = bottom;
        anchorType = 'bottom';
    } else if (minDist === distLeft) {
        x = left;
        anchorType = 'left';
    } else {
        x = right;
        anchorType = 'right';
    }
    return { x, y, anchorType };
}

/**
 * Computes the boundary intersection point on a circle/ellipse centered at (cx, cy)
 * with radii (rx, ry) along the ray toward pt.
 */
export function computeClosestPointOnEllipse(cx, cy, rx, ry, pt) {
    const angle = Math.atan2(pt.y - cy, pt.x - cx);
    const x = cx + rx * Math.cos(angle);
    const y = cy + ry * Math.sin(angle);
    const PI_4 = Math.PI / 4;
    let anchorType = 'top';
    if (angle > -PI_4 && angle <= PI_4) anchorType = 'right';
    else if (angle > PI_4 && angle <= 3 * PI_4) anchorType = 'bottom';
    else if (angle > 3 * PI_4 || angle <= -3 * PI_4) anchorType = 'left';
    else anchorType = 'top';
    return { x, y, anchorType };
}

/**
 * Computes translation deltas { id, dx, dy } for aligning bounding boxes.
 * Supports: 'left', 'center', 'right', 'top', 'middle', 'bottom', 'circle'.
 * @param {Array<{id: string, bbox: {x:number, y:number, width:number, height:number, right?:number, bottom?:number}}>} items
 * @param {string} type
 * @returns {Array<{id: string, dx: number, dy: number}>}
 */
export function computeAlignmentDeltas(items, type) {
    if (!Array.isArray(items) || items.length < 2) return [];
    const normalized = items.map((item) => {
        const b = item.bbox;
        return {
            id: item.id,
            x: b.x,
            y: b.y,
            width: b.width,
            height: b.height,
            right: b.right !== undefined ? b.right : b.x + b.width,
            bottom: b.bottom !== undefined ? b.bottom : b.y + b.height
        };
    });

    if (type === 'circle') {
        const n = normalized.length;
        const cx = normalized.reduce((s, b) => s + b.x + b.width / 2, 0) / n;
        const cy = normalized.reduce((s, b) => s + b.y + b.height / 2, 0) / n;
        const maxDist = Math.max(
            ...normalized.map((b) => Math.hypot(b.x + b.width / 2 - cx, b.y + b.height / 2 - cy))
        );
        const radius = maxDist > 20 ? maxDist : 100;
        const angleStep = (2 * Math.PI) / n;
        return normalized.map((b, i) => {
            const angle = i * angleStep - Math.PI / 2;
            const targetX = cx + radius * Math.cos(angle);
            const targetY = cy + radius * Math.sin(angle);
            return {
                id: b.id,
                dx: targetX - (b.x + b.width / 2),
                dy: targetY - (b.y + b.height / 2)
            };
        });
    }

    let targetPos;
    switch (type) {
        case 'left':
            targetPos = Math.min(...normalized.map((b) => b.x));
            break;
        case 'center':
            targetPos = normalized.reduce((s, b) => s + b.x + b.width / 2, 0) / normalized.length;
            break;
        case 'right':
            targetPos = Math.max(...normalized.map((b) => b.right));
            break;
        case 'top':
            targetPos = Math.min(...normalized.map((b) => b.y));
            break;
        case 'middle':
            targetPos = normalized.reduce((s, b) => s + b.y + b.height / 2, 0) / normalized.length;
            break;
        case 'bottom':
            targetPos = Math.max(...normalized.map((b) => b.bottom));
            break;
        default:
            return [];
    }

    return normalized.map((b) => {
        let dx = 0;
        let dy = 0;
        if (type === 'left') dx = targetPos - b.x;
        else if (type === 'center') dx = targetPos - (b.x + b.width / 2);
        else if (type === 'right') dx = targetPos - b.right;
        else if (type === 'top') dy = targetPos - b.y;
        else if (type === 'middle') dy = targetPos - (b.y + b.height / 2);
        else if (type === 'bottom') dy = targetPos - b.bottom;
        return { id: b.id, dx, dy };
    });
}

/**
 * Computes even-gap distribution deltas along 'horizontal' or 'vertical' axis.
 * Returns { ok: boolean, deltas: Array<{id, dx, dy}>, reason?: string }.
 */
export function computeDistributionDeltas(items, axis) {
    if (!Array.isArray(items) || items.length < 3) {
        return { ok: false, deltas: [], reason: 'Select at least three elements to distribute.' };
    }
    const sorted = items
        .map((item) => ({
            id: item.id,
            x: item.bbox.x,
            y: item.bbox.y,
            width: item.bbox.width,
            height: item.bbox.height
        }))
        .sort((a, b) => (axis === 'horizontal' ? a.x - b.x : a.y - b.y));

    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    let totalSpace;
    let totalInnerSize = 0;

    if (axis === 'horizontal') {
        totalSpace = last.x - (first.x + first.width);
        for (let i = 1; i < sorted.length - 1; i++) totalInnerSize += sorted[i].width;
    } else {
        totalSpace = last.y - (first.y + first.height);
        for (let i = 1; i < sorted.length - 1; i++) totalInnerSize += sorted[i].height;
    }

    const spacing = (totalSpace - totalInnerSize) / (sorted.length - 1);
    if (spacing < 0) {
        return { ok: false, deltas: [], reason: 'Cannot distribute: Elements overlap or span is too narrow.' };
    }

    const deltas = [];
    let cursor = axis === 'horizontal' ? first.x + first.width : first.y + first.height;
    for (let i = 1; i < sorted.length - 1; i++) {
        const b = sorted[i];
        if (axis === 'horizontal') {
            const targetX = cursor + spacing;
            deltas.push({ id: b.id, dx: targetX - b.x, dy: 0 });
            cursor = targetX + b.width;
        } else {
            const targetY = cursor + spacing;
            deltas.push({ id: b.id, dx: 0, dy: targetY - b.y });
            cursor = targetY + b.height;
        }
    }
    return { ok: true, deltas };
}

/**
 * Parses an SVG path 'd' attribute into a list of anchor/control vertices.
 * Supports M/m, L/l, H/h, V/v, Q/q, C/c, T/t, S/s, Z/z commands.
 */
export function parsePathPoints(d) {
    if (!d || typeof d !== 'string') return [];
    const points = [];
    const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g);
    if (!tokens) return [];

    let i = 0;
    let cmd = null;
    let cx = 0;
    let cy = 0;
    let startX = 0;
    let startY = 0;

    const readNum = () => (i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]) ? parseFloat(tokens[i++]) : null);

    while (i < tokens.length) {
        if (/^[a-zA-Z]$/.test(tokens[i])) {
            cmd = tokens[i++];
        }
        if (!cmd) break;

        if (cmd === 'Z' || cmd === 'z') {
            cx = startX;
            cy = startY;
            cmd = null;
            continue;
        }

        if (cmd === 'M' || cmd === 'm' || cmd === 'L' || cmd === 'l' || cmd === 'T' || cmd === 't') {
            const x = readNum();
            const y = readNum();
            if (x === null || y === null) break;
            if (cmd === cmd.toLowerCase()) {
                cx += x;
                cy += y;
            } else {
                cx = x;
                cy = y;
            }
            if (cmd === 'M' || cmd === 'm') {
                startX = cx;
                startY = cy;
                cmd = cmd === 'M' ? 'L' : 'l';
            }
            points.push({ x: cx, y: cy });
        } else if (cmd === 'H' || cmd === 'h') {
            const x = readNum();
            if (x === null) break;
            cx = cmd === 'h' ? cx + x : x;
            points.push({ x: cx, y: cy });
        } else if (cmd === 'V' || cmd === 'v') {
            const y = readNum();
            if (y === null) break;
            cy = cmd === 'v' ? cy + y : y;
            points.push({ x: cx, y: cy });
        } else if (cmd === 'Q' || cmd === 'q' || cmd === 'S' || cmd === 's') {
            const x1 = readNum(), y1 = readNum(), x = readNum(), y = readNum();
            if (x === null || y === null) break;
            if (cmd === cmd.toLowerCase()) {
                points.push({ x: cx + x1, y: cy + y1, control: true });
                cx += x;
                cy += y;
            } else {
                points.push({ x: x1, y: y1, control: true });
                cx = x;
                cy = y;
            }
            points.push({ x: cx, y: cy });
        } else if (cmd === 'C' || cmd === 'c') {
            const x1 = readNum(), y1 = readNum(), x2 = readNum(), y2 = readNum(), x = readNum(), y = readNum();
            if (x === null || y === null) break;
            if (cmd === 'c') {
                points.push({ x: cx + x1, y: cy + y1, control: true });
                points.push({ x: cx + x2, y: cy + y2, control: true });
                cx += x;
                cy += y;
            } else {
                points.push({ x: x1, y: y1, control: true });
                points.push({ x: x2, y: y2, control: true });
                cx = x;
                cy = y;
            }
            points.push({ x: cx, y: cy });
        } else {
            // Skip unknown command token safely
            i++;
        }
    }
    return points;
}

/**
 * Parses a simple SVG transform attribute ('matrix(...)' or 'translate(...)')
 * into a 2D affine matrix { a, b, c, d, e, f }.
 */
export function parseTransformMatrix(transformStr) {
    const identity = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    if (!transformStr || typeof transformStr !== 'string') return identity;

    const matrixMatch = transformStr.match(/matrix\(\s*([^)]+)\)/i);
    if (matrixMatch) {
        const nums = matrixMatch[1].trim().split(/[\s,]+/).map(Number);
        if (nums.length >= 6 && nums.every((n) => Number.isFinite(n))) {
            return { a: nums[0], b: nums[1], c: nums[2], d: nums[3], e: nums[4], f: nums[5] };
        }
    }

    const translateMatch = transformStr.match(/translate\(\s*([^)]+)\)/i);
    if (translateMatch) {
        const nums = translateMatch[1].trim().split(/[\s,]+/).map(Number);
        if (nums.length >= 1 && Number.isFinite(nums[0])) {
            return { a: 1, b: 0, c: 0, d: 1, e: nums[0], f: Number.isFinite(nums[1]) ? nums[1] : 0 };
        }
    }

    return identity;
}

/**
 * Formats an SVG transform string preserving affine scale/rotation/skew (a, b, c, d)
 * while replacing only the translation components (e, f).
 */
export function formatTransformWithTranslation(matrix, newE, newF) {
    const m = matrix || { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    const a = Number.isFinite(m.a) ? m.a : 1;
    const b = Number.isFinite(m.b) ? m.b : 0;
    const c = Number.isFinite(m.c) ? m.c : 0;
    const d = Number.isFinite(m.d) ? m.d : 1;
    const e = Number.isFinite(newE) ? newE : 0;
    const f = Number.isFinite(newF) ? newF : 0;

    const isPureTranslate =
        Math.abs(a - 1) < 1e-9 &&
        Math.abs(b) < 1e-9 &&
        Math.abs(c) < 1e-9 &&
        Math.abs(d - 1) < 1e-9;

    return isPureTranslate ? `translate(${e},${f})` : `matrix(${a} ${b} ${c} ${d} ${e} ${f})`;
}

/**
 * Updates only the translation components (e, f) of an existing SVG transform string,
 * preserving any scale/rotation/skew encoded in a matrix(...) transform.
 */
export function updateTransformTranslation(transformStr, newE, newF) {
    const parsed = parseTransformMatrix(transformStr);
    return formatTransformWithTranslation(parsed, newE, newF);
}

/**
 * Pure string-based SVG/XML pretty-printer that works identically in Node and browsers.
 */
export function formatSVGMarkup(svgStr) {
    if (!svgStr || typeof svgStr !== 'string') return '';
    const cleaned = svgStr.trim().replace(/>\s*</g, '>\n<');
    const lines = cleaned.split('\n').map((l) => l.trim()).filter(Boolean);
    let indent = 0;
    const pad = '  ';
    return lines
        .map((line) => {
            const isClosing = /^<\//.test(line);
            const isSelfClosing = /\/>$/.test(line) || /^<\?/.test(line) || /^<!--/.test(line);
            const isInlinePair = /^<[a-zA-Z][^>]*>.*<\/[a-zA-Z][^>]*>$/.test(line);
            if (isClosing && indent > 0) indent -= 1;
            const out = pad.repeat(indent) + line;
            if (!isClosing && !isSelfClosing && !isInlinePair && /^<[a-zA-Z]/.test(line)) {
                indent += 1;
            }
            return out;
        })
        .join('\n');
}

/**
 * Normalizes a raw imported JSON diagram payload into a consistent structure,
 * fixing legacy style keys (e.g. nextLineColor -> lineColor) and providing safe defaults.
 */
export function normalizeImportedJSON(rawData) {
    if (!rawData || typeof rawData !== 'object') {
        throw new Error('Invalid diagram JSON: expected an object.');
    }
    const styles = { ...DEFAULT_STYLES };
    if (rawData.nextColorsAndStyles && typeof rawData.nextColorsAndStyles === 'object') {
        for (const [k, v] of Object.entries(rawData.nextColorsAndStyles)) {
            const mapped = STYLE_KEY_MAP[k];
            if (mapped && v !== undefined) styles[mapped] = v;
        }
    }

    const shapes = Array.isArray(rawData.shapes)
        ? rawData.shapes.map((s) => ({
            id: s.id || generateId('shape_imported'),
            type: s.type || 'rect',
            textContent: typeof s.textContent === 'string' ? s.textContent : '',
            transform: typeof s.transform === 'string' ? s.transform : null,
            x: s.x !== undefined ? Number(s.x) : undefined,
            y: s.y !== undefined ? Number(s.y) : undefined,
            shapeElAttributes: s.shapeElAttributes ? { ...s.shapeElAttributes } : {},
            textAttributes: s.textAttributes ? { ...s.textAttributes } : {},
            connections: Array.isArray(s.connections) ? s.connections.map((c) => ({ ...c })) : [],
            children: s.type === 'group' ? (Array.isArray(s.children) ? [...s.children] : []) : undefined
        }))
        : [];

    const lines = Array.isArray(rawData.lines)
        ? rawData.lines.map((l) => {
            const lineAttributes = l.lineAttributes ? { ...l.lineAttributes } : {};
            const tagName =
                typeof l.tagName === 'string'
                    ? l.tagName.toLowerCase()
                    : typeof lineAttributes.d === 'string'
                        ? 'path'
                        : 'line';
            return {
                id: l.id || generateId('line_imported'),
                tagName,
                textContent: typeof l.textContent === 'string' ? l.textContent : '',
                startShapeId: l.startShapeId || null,
                endShapeId: l.endShapeId || null,
                startAnchor: l.startAnchor || null,
                endAnchor: l.endAnchor || null,
                lineAttributes
            };
        })
        : [];

    return {
        svgWidth: String(rawData.svgWidth || '2000'),
        svgHeight: String(rawData.svgHeight || '1500'),
        shapes,
        lines,
        styles
    };
}

/**
 * Pure Undo/Redo History stack manager with bounded capacity.
 * Keeps index 0 as the initial baseline snapshot so Undo stops cleanly
 * at the initial state instead of requiring a redundant empty-canvas undo.
 */
export class HistoryManager {
    constructor(limit = HISTORY_LIMIT) {
        this.limit = limit;
        this.undoStack = [];
        this.redoStack = [];
    }

    push(snapshot) {
        this.undoStack.push(snapshot);
        if (this.undoStack.length > this.limit) {
            this.undoStack.shift();
        }
        this.redoStack.length = 0;
        return this.undoStack.length;
    }

    canUndo() {
        return this.undoStack.length > 1;
    }

    canRedo() {
        return this.redoStack.length > 0;
    }

    current() {
        return this.undoStack.length > 0 ? this.undoStack[this.undoStack.length - 1] : null;
    }

    undo() {
        if (!this.canUndo()) return null;
        const popped = this.undoStack.pop();
        this.redoStack.push(popped);
        return this.current();
    }

    redo() {
        if (!this.canRedo()) return null;
        const restored = this.redoStack.pop();
        this.undoStack.push(restored);
        return restored;
    }

    clear() {
        this.undoStack.length = 0;
        this.redoStack.length = 0;
    }

    get length() {
        return this.undoStack.length;
    }

    get redoLength() {
        return this.redoStack.length;
    }
}

/**
 * Headless DiagramModel for pure-JS simulation and unit testing of diagram
 * operations (add/move/resize shapes, connect/disconnect lines, group/ungroup,
 * align/distribute, undo/redo, JSON serialization round-trips).
 */
export class DiagramModel {
    constructor({ width = 2000, height = 1500, historyLimit = HISTORY_LIMIT } = {}) {
        this.width = width;
        this.height = height;
        this.shapes = [];
        this.lines = [];
        this.styles = { ...DEFAULT_STYLES };
        this.history = new HistoryManager(historyLimit);
        this.saveSnapshot('initial');
    }

    snapshot(label = 'action') {
        return {
            label,
            width: this.width,
            height: this.height,
            styles: { ...this.styles },
            shapes: this.shapes.map((s) => ({
                ...s,
                connections: s.connections.map((c) => ({ ...c })),
                ...(s.type === 'group' ? { children: [...(s.children || [])] } : {})
            })),
            lines: this.lines.map((l) => ({ ...l }))
        };
    }

    saveSnapshot(label = 'action') {
        this.history.push(this.snapshot(label));
    }

    restoreSnapshot(snap) {
        if (!snap) return false;
        this.width = snap.width;
        this.height = snap.height;
        this.styles = { ...snap.styles };
        this.shapes = snap.shapes.map((s) => ({
            ...s,
            connections: s.connections.map((c) => ({ ...c })),
            ...(s.type === 'group' ? { children: [...(s.children || [])] } : {})
        }));
        this.lines = snap.lines.map((l) => ({ ...l }));
        return true;
    }

    addShape({ id, type = 'rect', x = 0, y = 0, width = 100, height = 60, text = '', fill, stroke } = {}) {
        const shape = {
            id: id || generateId(`group_${type}`),
            type,
            x,
            y,
            width,
            height,
            textContent: text,
            fill: fill || this.styles.fillColor,
            stroke: stroke || this.styles.lineColor,
            connections: []
        };
        this.shapes.push(shape);
        this.saveSnapshot(`add ${type}`);
        return shape;
    }

    getShape(id) {
        return this.shapes.find((s) => s.id === id) || null;
    }

    getLine(id) {
        return this.lines.find((l) => l.id === id) || null;
    }

    getShapeBBox(shape) {
        return {
            x: shape.x,
            y: shape.y,
            width: shape.width,
            height: shape.height,
            right: shape.x + shape.width,
            bottom: shape.y + shape.height
        };
    }

    addLine({ id, tagName = 'line', d = null, x1 = 0, y1 = 0, x2 = 100, y2 = 100, text = '', startShapeId = null, startAnchor = null, endShapeId = null, endAnchor = null } = {}) {
        const resolvedTag = d ? 'path' : tagName;
        const line = {
            id: id || generateId(resolvedTag === 'path' ? 'path' : 'line'),
            tagName: resolvedTag,
            ...(d ? { d } : {}),
            x1,
            y1,
            x2,
            y2,
            textContent: text,
            stroke: this.styles.lineColor,
            lineStyle: this.styles.lineStyle,
            arrowStyle: this.styles.arrowStyle,
            startShapeId,
            startAnchor,
            endShapeId,
            endAnchor
        };
        this.lines.push(line);

        if (startShapeId && startAnchor) {
            const s = this.getShape(startShapeId);
            if (s) {
                const pt = computeAnchorCoords(this.getShapeBBox(s), startAnchor);
                line.x1 = pt.x;
                line.y1 = pt.y;
                s.connections.push({ lineId: line.id, end: 'start' });
            }
        }
        if (endShapeId && endAnchor) {
            const e = this.getShape(endShapeId);
            if (e) {
                const pt = computeAnchorCoords(this.getShapeBBox(e), endAnchor);
                line.x2 = pt.x;
                line.y2 = pt.y;
                e.connections.push({ lineId: line.id, end: 'end' });
            }
        }
        this.saveSnapshot('add line');
        return line;
    }

    moveShape(id, dx, dy) {
        const shape = this.getShape(id);
        if (!shape) return false;
        shape.x += dx;
        shape.y += dy;
        this.syncConnectedLines(id);
        this.saveSnapshot('move shape');
        return true;
    }

    syncConnectedLines(shapeId) {
        const shape = this.getShape(shapeId);
        if (!shape) return;
        const bbox = this.getShapeBBox(shape);
        for (const conn of shape.connections) {
            const line = this.getLine(conn.lineId);
            if (!line) continue;
            if (conn.end === 'start' && line.startAnchor) {
                const pt = computeAnchorCoords(bbox, line.startAnchor);
                line.x1 = pt.x;
                line.y1 = pt.y;
            } else if (conn.end === 'end' && line.endAnchor) {
                const pt = computeAnchorCoords(bbox, line.endAnchor);
                line.x2 = pt.x;
                line.y2 = pt.y;
            }
        }
    }

    deleteElement(id) {
        const sIdx = this.shapes.findIndex((s) => s.id === id);
        if (sIdx > -1) {
            const [shape] = this.shapes.splice(sIdx, 1);
            for (const conn of [...shape.connections]) {
                const lIdx = this.lines.findIndex((l) => l.id === conn.lineId);
                if (lIdx > -1) {
                    const [removedLine] = this.lines.splice(lIdx, 1);
                    this.shapes.forEach((other) => {
                        other.connections = other.connections.filter((c) => c.lineId !== removedLine.id);
                    });
                }
            }
            this.saveSnapshot('delete shape');
            return true;
        }
        const lIdx = this.lines.findIndex((l) => l.id === id);
        if (lIdx > -1) {
            this.lines.splice(lIdx, 1);
            this.shapes.forEach((s) => {
                s.connections = s.connections.filter((c) => c.lineId !== id);
            });
            this.saveSnapshot('delete line');
            return true;
        }
        return false;
    }

    alignShapes(ids, type) {
        const items = ids
            .map((id) => this.getShape(id))
            .filter(Boolean)
            .map((s) => ({ id: s.id, bbox: this.getShapeBBox(s) }));
        const deltas = computeAlignmentDeltas(items, type);
        if (deltas.length === 0) return false;
        for (const { id, dx, dy } of deltas) {
            const s = this.getShape(id);
            if (s) {
                s.x += dx;
                s.y += dy;
                this.syncConnectedLines(id);
            }
        }
        this.saveSnapshot(`align ${type}`);
        return true;
    }

    distributeShapes(ids, axis) {
        const items = ids
            .map((id) => this.getShape(id))
            .filter(Boolean)
            .map((s) => ({ id: s.id, bbox: this.getShapeBBox(s) }));
        const res = computeDistributionDeltas(items, axis);
        if (!res.ok) return res;
        for (const { id, dx, dy } of res.deltas) {
            const s = this.getShape(id);
            if (s) {
                s.x += dx;
                s.y += dy;
                this.syncConnectedLines(id);
            }
        }
        this.saveSnapshot(`distribute ${axis}`);
        return res;
    }

    undo() {
        const prev = this.history.undo();
        return prev ? this.restoreSnapshot(prev) : false;
    }

    redo() {
        const next = this.history.redo();
        return next ? this.restoreSnapshot(next) : false;
    }

    toJSON() {
        return {
            svgWidth: String(this.width),
            svgHeight: String(this.height),
            shapes: this.shapes.map((s) => ({
                id: s.id,
                type: s.type,
                x: s.x,
                y: s.y,
                textContent: s.textContent,
                transform: `translate(${s.x + s.width / 2}, ${s.y + s.height / 2})`,
                shapeElAttributes: {
                    x: String(-s.width / 2),
                    y: String(-s.height / 2),
                    width: String(s.width),
                    height: String(s.height),
                    fill: s.fill,
                    stroke: s.stroke
                },
                connections: s.connections.map((c) => ({ ...c }))
            })),
            lines: this.lines.map((l) => ({
                id: l.id,
                tagName: l.tagName || (l.d ? 'path' : 'line'),
                textContent: l.textContent,
                startShapeId: l.startShapeId,
                startAnchor: l.startAnchor,
                endShapeId: l.endShapeId,
                endAnchor: l.endAnchor,
                lineAttributes: l.d
                    ? { d: l.d, fill: 'none', stroke: l.stroke }
                    : {
                        x1: String(l.x1),
                        y1: String(l.y1),
                        x2: String(l.x2),
                        y2: String(l.y2),
                        stroke: l.stroke
                    }
            })),
            nextColorsAndStyles: {
                nextLineColor: this.styles.lineColor,
                nextFillColor: this.styles.fillColor,
                nextLineStyle: this.styles.lineStyle,
                nextArrowStyle: this.styles.arrowStyle,
                nextFontFamily: this.styles.fontFamily,
                nextFontSize: this.styles.fontSize,
                nextFontColor: this.styles.fontColor,
                nextFontBold: this.styles.fontBold,
                nextFontItalic: this.styles.fontItalic
            }
        };
    }

    loadJSON(rawData) {
        const norm = normalizeImportedJSON(rawData);
        this.width = Number(norm.svgWidth) || 2000;
        this.height = Number(norm.svgHeight) || 1500;
        this.styles = { ...norm.styles };
        this.shapes = norm.shapes.map((s) => {
            const w = parseFloat(s.shapeElAttributes.width || 80);
            const h = parseFloat(s.shapeElAttributes.height || 50);
            return {
                id: s.id,
                type: s.type,
                x: s.x !== undefined ? s.x : 0,
                y: s.y !== undefined ? s.y : 0,
                width: w,
                height: h,
                textContent: s.textContent,
                fill: s.shapeElAttributes.fill || this.styles.fillColor,
                stroke: s.shapeElAttributes.stroke || this.styles.lineColor,
                connections: s.connections
            };
        });
        this.lines = norm.lines.map((l) => ({
            id: l.id,
            tagName: l.tagName || (l.lineAttributes.d ? 'path' : 'line'),
            ...(l.lineAttributes.d ? { d: l.lineAttributes.d } : {}),
            x1: parseFloat(l.lineAttributes.x1 || 0),
            y1: parseFloat(l.lineAttributes.y1 || 0),
            x2: parseFloat(l.lineAttributes.x2 || 0),
            y2: parseFloat(l.lineAttributes.y2 || 0),
            textContent: l.textContent,
            stroke: l.lineAttributes.stroke || this.styles.lineColor,
            lineStyle: this.styles.lineStyle,
            arrowStyle: this.styles.arrowStyle,
            startShapeId: l.startShapeId,
            startAnchor: l.startAnchor,
            endShapeId: l.endShapeId,
            endAnchor: l.endAnchor
        }));
        this.saveSnapshot('load JSON');
    }
}
