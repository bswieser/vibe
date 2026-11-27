/**
 * @file CoptsnRobbers/editor-engine.js
 * @description Pure, zero-DOM engine for Map Master Pro (Copts & Robbers Map Editor).
 * Handles Apple II palette snapping, pixel-to-template slicing, tile size auto-detection,
 * template editing (paint, resize, nudge, fuse), resolution-independent template matching,
 * wrap-around topology decycling, A* orthogonal link routing, force-directed layout,
 * and game-ready JS/JSON serialization.
 */

import { encodeTemplateDataToHex, encodeMapStateToCsv } from './copts-engine.js';

export const APPLE_PALETTE = [
    { name: 'Black', hex: '#000000', r: 0, g: 0, b: 0 },
    { name: 'Magenta', hex: '#c247a8', r: 194, g: 71, b: 168 },
    { name: 'Dark Blue', hex: '#4066e5', r: 64, g: 102, b: 229 },
    { name: 'Green', hex: '#31b52d', r: 49, g: 181, b: 45 },
    { name: 'Orange', hex: '#f26d21', r: 242, g: 109, b: 33 },
    { name: 'White', hex: '#ffffff', r: 255, g: 255, b: 255 }
];

export const GRID_SNAP_SIZE = 15;
export const NODE_W = 90;
export const NODE_H = 60;

export function createDefaultProject() {
    return {
        templates: [
            {
                id: 'Template_1',
                metadata: { width: 140, height: 96, cols: 16, rows: 10, vault: false, castle: false },
                colors: ['#31b52d'],
                vault: false,
                castle: false,
                data: Array.from({ length: 10 }, () => Array(16).fill(1))
            }
        ],
        stateGraph: [
            {
                id: 0,
                templateId: 'Template_1',
                color: '#31b52d',
                n: null,
                e: null,
                s: null,
                w: null,
                edX: 60,
                edY: 60
            }
        ]
    };
}

export function snapToGrid(val, gridSize = GRID_SNAP_SIZE) {
    return Math.round(val / gridSize) * gridSize;
}

export function snapColor(r, g, b) {
    let closest = APPLE_PALETTE[0];
    let min = Infinity;
    for (const c of APPLE_PALETTE) {
        const d = (r - c.r) ** 2 + (g - c.g) ** 2 + (b - c.b) ** 2;
        if (d < min) {
            min = d;
            closest = c;
        }
    }
    return closest.hex;
}

export function isWallPixel(r, g, b, invert = false) {
    const isGrayscale = (Math.max(r, g, b) - Math.min(r, g, b)) < 25;
    let isWall = !isGrayscale;
    if (invert) isWall = !isWall;
    return isWall;
}

/**
 * Scans horizontal and vertical wall runs in an RGBA buffer to infer minimum tile width/height.
 */
export function autoDetectTileSize(rgbaData, sw, sh, invert = false) {
    let minW = Infinity;
    let minH = Infinity;

    for (let y = 0; y < sh; y++) {
        let run = 0;
        for (let x = 0; x < sw; x++) {
            const i = (y * sw + x) * 4;
            if (isWallPixel(rgbaData[i], rgbaData[i + 1], rgbaData[i + 2], invert)) {
                run++;
            } else {
                if (run > 0 && run < minW) minW = run;
                run = 0;
            }
        }
        if (run > 0 && run < minW) minW = run;
    }

    for (let x = 0; x < sw; x++) {
        let run = 0;
        for (let y = 0; y < sh; y++) {
            const i = (y * sw + x) * 4;
            if (isWallPixel(rgbaData[i], rgbaData[i + 1], rgbaData[i + 2], invert)) {
                run++;
            } else {
                if (run > 0 && run < minH) minH = run;
                run = 0;
            }
        }
        if (run > 0 && run < minH) minH = run;
    }

    return {
        tileW: minW < Infinity && minW > 1 ? minW : null,
        tileH: minH < Infinity && minH > 1 ? minH : null
    };
}

/**
 * Samples an RGBA room slice into a binary wall grid and dominant Apple II color.
 */
export function extractRoomFromPixels(rgbaData, sw, sh, tileW, tileH, invert = false) {
    const cols = Math.max(1, Math.floor(sw / tileW));
    const rows = Math.max(1, Math.floor(sh / tileH));
    const grid = [];
    let hasWall = false;
    const colorTallies = {};

    for (let gr = 0; gr < rows; gr++) {
        const rArr = [];
        for (let gc = 0; gc < cols; gc++) {
            const sy = Math.min(sh - 1, Math.floor(gr * (sh / rows) + (sh / rows / 2)));
            const sx = Math.min(sw - 1, Math.floor(gc * (sw / cols) + (sw / cols / 2)));
            const pi = (sy * sw + sx) * 4;
            const r = rgbaData[pi];
            const g = rgbaData[pi + 1];
            const b = rgbaData[pi + 2];
            const wall = isWallPixel(r, g, b, invert);
            if (wall) {
                hasWall = true;
                if ((Math.max(r, g, b) - Math.min(r, g, b)) >= 25 || invert) {
                    const hex = snapColor(r, g, b);
                    colorTallies[hex] = (colorTallies[hex] || 0) + 1;
                }
            }
            rArr.push(wall ? 1 : 0);
        }
        grid.push(rArr);
    }

    const domColor = Object.keys(colorTallies).sort((a, b) => colorTallies[b] - colorTallies[a])[0] || '#ffffff';
    return { grid, cols, rows, hasWall, domColor, colorTallies };
}

/**
 * Fuses two or more extracted templates using bitwise OR (or AND).
 */
export function fuseTemplates(templateList, mode = 'OR', id = `Fused_${Date.now()}`) {
    if (!templateList || templateList.length < 2) {
        throw new Error('At least 2 templates are required to fuse.');
    }
    const base = templateList[0];
    const rows = base.metadata.rows;
    const cols = base.metadata.cols;
    const newGrid = Array.from({ length: rows }, () => Array(cols).fill(mode === 'AND' ? 1 : 0));
    const newColors = new Set();

    templateList.forEach(t => {
        (t.colors || []).forEach(c => newColors.add(c));
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const v = (t.data[r] && t.data[r][c]) ? 1 : 0;
                if (mode === 'AND') newGrid[r][c] &= v;
                else newGrid[r][c] |= v;
            }
        }
    });

    return {
        id,
        metadata: { ...base.metadata, accuracy: 'Merged' },
        colors: Array.from(newColors),
        vault: Boolean(base.vault || (base.metadata && base.metadata.vault)),
        castle: Boolean(base.castle || (base.metadata && base.metadata.castle)),
        data: newGrid
    };
}

/**
 * Resizes a template grid to newCols x newRows, preserving overlapping cells.
 */
export function resizeTemplateGrid(tmpl, newCols, newRows) {
    if (!tmpl || newCols < 1 || newRows < 1) return false;
    const newData = Array.from({ length: newRows }, () => Array(newCols).fill(0));
    const copyRows = Math.min(tmpl.metadata.rows, newRows);
    const copyCols = Math.min(tmpl.metadata.cols, newCols);
    for (let r = 0; r < copyRows; r++) {
        for (let c = 0; c < copyCols; c++) {
            newData[r][c] = (tmpl.data[r] && tmpl.data[r][c]) ? 1 : 0;
        }
    }
    tmpl.metadata.cols = newCols;
    tmpl.metadata.rows = newRows;
    tmpl.data = newData;
    return true;
}

/**
 * Nudges all cells of a template grid by (dx, dy), filling vacated borders with 0.
 * Restored from mapomatic11.htm (was missing in mapomatic12-14.htm).
 */
export function nudgeTemplateGrid(tmpl, dx, dy) {
    if (!tmpl) return false;
    const rows = tmpl.metadata.rows;
    const cols = tmpl.metadata.cols;
    const newData = Array.from({ length: rows }, () => Array(cols).fill(0));
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const nr = r + dy;
            const nc = c + dx;
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
                newData[nr][nc] = (tmpl.data[r] && tmpl.data[r][c]) ? 1 : 0;
            }
        }
    }
    tmpl.data = newData;
    return true;
}

export function renameTemplateInProject(templates, stateGraph, oldId, newId) {
    const trimmed = (newId || '').trim();
    if (!trimmed || trimmed === oldId) return false;
    if (templates.some(t => t.id === trimmed)) return false;
    const tmpl = templates.find(t => t.id === oldId);
    if (!tmpl) return false;
    tmpl.id = trimmed;
    stateGraph.forEach(s => {
        if (s.templateId === oldId) s.templateId = trimmed;
    });
    return true;
}

export function deleteTemplateFromProject(templates, stateGraph, id) {
    if (templates.length <= 1) return { deleted: false, templates };
    const nextTemplates = templates.filter(t => t.id !== id);
    if (nextTemplates.length === templates.length) return { deleted: false, templates };
    stateGraph.forEach(s => {
        if (s.templateId === id) s.templateId = nextTemplates[0].id;
    });
    return { deleted: true, templates: nextTemplates };
}

/**
 * Resolution-independent template similarity matcher (returns best match above threshold).
 */
export function matchTemplate(grid, templates, threshold = 0.6) {
    if (!grid || grid.length === 0 || !grid[0] || grid[0].length === 0) {
        return { template: null, score: 0 };
    }
    const rows = grid.length;
    const cols = grid[0].length;
    let bestMatch = null;
    let bestScore = -1;

    templates.forEach(t => {
        const tCols = t.metadata.cols;
        const tRows = t.metadata.rows;
        let score = 0;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const tr = Math.floor(r * tRows / rows);
                const tc = Math.floor(c * tCols / cols);
                const tmplVal = (t.data[tr] && t.data[tr][tc] !== undefined) ? t.data[tr][tc] : 0;
                if (tmplVal === grid[r][c]) score++;
            }
        }
        const accuracy = score / (rows * cols);
        if (accuracy > bestScore && accuracy > threshold) {
            bestScore = accuracy;
            bestMatch = t;
        }
    });

    return { template: bestMatch, score: bestScore > 0 ? bestScore : 0 };
}

/**
 * Links physically adjacent extracted nodes (N/E/S/W) and generates wrap-around
 * ("decycled") torus links where border centers are open floor tiles (0).
 */
export function linkTopologyAdjacencyAndWrap(stateGraph, templates, sw, sh) {
    stateGraph.forEach(node => {
        node.n = stateGraph.find(o => o._imgX === node._imgX && o._imgY === node._imgY - sh)?.id ?? null;
        node.s = stateGraph.find(o => o._imgX === node._imgX && o._imgY === node._imgY + sh)?.id ?? null;
        node.e = stateGraph.find(o => o._imgX === node._imgX + sw && o._imgY === node._imgY)?.id ?? null;
        node.w = stateGraph.find(o => o._imgX === node._imgX - sw && o._imgY === node._imgY)?.id ?? null;
    });

    stateGraph.forEach(node => {
        const tmpl = templates.find(t => t.id === node.templateId);
        if (!tmpl) return;
        const tCols = tmpl.metadata.cols;
        const tRows = tmpl.metadata.rows;
        const midC = Math.floor(tCols / 2);
        const midR = Math.floor(tRows / 2);

        if (node.n === null && tmpl.data[0] && tmpl.data[0][midC] === 0) {
            const colNodes = stateGraph.filter(o => o._imgX === node._imgX).sort((a, b) => b._imgY - a._imgY);
            if (colNodes.length > 0 && colNodes[0].id !== node.id) node.n = colNodes[0].id;
        }
        if (node.s === null && tmpl.data[tRows - 1] && tmpl.data[tRows - 1][midC] === 0) {
            const colNodes = stateGraph.filter(o => o._imgX === node._imgX).sort((a, b) => a._imgY - b._imgY);
            if (colNodes.length > 0 && colNodes[0].id !== node.id) node.s = colNodes[0].id;
        }
        if (node.e === null && tmpl.data[midR] && tmpl.data[midR][tCols - 1] === 0) {
            const rowNodes = stateGraph.filter(o => o._imgY === node._imgY).sort((a, b) => a._imgX - b._imgX);
            if (rowNodes.length > 0 && rowNodes[0].id !== node.id) node.e = rowNodes[0].id;
        }
        if (node.w === null && tmpl.data[midR] && tmpl.data[midR][0] === 0) {
            const rowNodes = stateGraph.filter(o => o._imgY === node._imgY).sort((a, b) => b._imgX - a._imgX);
            if (rowNodes.length > 0 && rowNodes[0].id !== node.id) node.w = rowNodes[0].id;
        }
    });

    return stateGraph;
}

export function severLink(stateGraph, nodeId, dir) {
    const node = stateGraph.find(n => n.id === nodeId);
    if (!node) return false;
    const targetId = node[dir];
    if (targetId !== null && targetId !== undefined) {
        const targetNode = stateGraph.find(n => n.id === targetId);
        if (targetNode) {
            ['n', 'e', 's', 'w'].forEach(td => {
                if (targetNode[td] === nodeId) targetNode[td] = null;
            });
        }
    }
    node[dir] = null;
    return true;
}

export function connectBidirectional(stateGraph, fromId, fromDir, toId, toDir) {
    if (fromId === toId) return false;
    const fromNode = stateGraph.find(n => n.id === fromId);
    const toNode = stateGraph.find(n => n.id === toId);
    if (!fromNode || !toNode) return false;

    severLink(stateGraph, fromId, fromDir);
    severLink(stateGraph, toId, toDir);
    fromNode[fromDir] = toId;
    toNode[toDir] = fromId;
    return true;
}

export function deleteNodeFromGraph(stateGraph, id) {
    const next = stateGraph.filter(n => n.id !== id);
    next.forEach(n => {
        if (n.n === id) n.n = null;
        if (n.e === id) n.e = null;
        if (n.s === id) n.s = null;
        if (n.w === id) n.w = null;
    });
    return next;
}

export function getAnchorPoint(n, dir) {
    if (dir === 'n') return { x: n.edX + NODE_W / 2, y: n.edY - 8 };
    if (dir === 's') return { x: n.edX + NODE_W / 2, y: n.edY + NODE_H + 8 };
    if (dir === 'e') return { x: n.edX + NODE_W + 8, y: n.edY + NODE_H / 2 };
    if (dir === 'w') return { x: n.edX - 8, y: n.edY + NODE_H / 2 };
    return { x: n.edX + NODE_W / 2, y: n.edY + NODE_H / 2 };
}

export function distToSegment(px, py, x1, y1, x2, y2) {
    const l2 = (x1 - x2) ** 2 + (y1 - y2) ** 2;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}

/**
 * Computes obstacle-avoiding orthogonal A* polylines between linked room nodes.
 */
export function routeOrthogonalLinks(stateGraph, cs = GRID_SNAP_SIZE) {
    const drawnLinks = [];
    if (!stateGraph || stateGraph.length === 0) return drawnLinks;

    let gMinX = Infinity, gMinY = Infinity, gMaxX = -Infinity, gMaxY = -Infinity;
    stateGraph.forEach(n => {
        gMinX = Math.min(gMinX, n.edX);
        gMinY = Math.min(gMinY, n.edY);
        gMaxX = Math.max(gMaxX, n.edX + NODE_W);
        gMaxY = Math.max(gMaxY, n.edY + NODE_H);
    });
    gMinX -= 150; gMaxX += 150;
    gMinY -= 150; gMaxY += 150;

    const cols = Math.ceil((gMaxX - gMinX) / cs);
    const rows = Math.ceil((gMaxY - gMinY) / cs);
    const useAStar = cols * rows < 500000;

    let globalGrid = null;
    if (useAStar) {
        globalGrid = new Uint8Array(cols * rows);
        stateGraph.forEach(n => {
            const sx = Math.floor((n.edX - 5 - gMinX) / cs);
            const sy = Math.floor((n.edY - 5 - gMinY) / cs);
            const ex = Math.ceil((n.edX + NODE_W + 5 - gMinX) / cs);
            const ey = Math.ceil((n.edY + NODE_H + 5 - gMinY) / cs);
            for (let x = sx; x <= ex; x++) {
                for (let y = sy; y <= ey; y++) {
                    if (x >= 0 && x < cols && y >= 0 && y < rows) globalGrid[y * cols + x] = 1;
                }
            }
        });
    }

    const getIdx = (x, y) => y * cols + x;
    const insertSorted = (arr, item) => {
        let low = 0, high = arr.length;
        while (low < high) {
            const mid = (low + high) >>> 1;
            if (arr[mid].f <= item.f) low = mid + 1;
            else high = mid;
        }
        arr.splice(low, 0, item);
    };

    const occupiedEdges = {};
    const processedPairs = new Set();

    stateGraph.forEach(n => {
        ['n', 'e', 's', 'w'].forEach(d => {
            if (n[d] === null || n[d] === undefined) return;
            const target = stateGraph.find(o => o.id === n[d]);
            if (!target) return;

            const minId = Math.min(n.id, target.id);
            const maxId = Math.max(n.id, target.id);
            const pairKey = `${minId}-${maxId}`;
            if (processedPairs.has(pairKey)) return;
            processedPairs.add(pairKey);

            const p1 = getAnchorPoint(n, d);
            let tDir = null;
            ['n', 'e', 's', 'w'].forEach(td => {
                if (target[td] === n.id) tDir = td;
            });
            if (!tDir) tDir = { n: 's', s: 'n', e: 'w', w: 'e' }[d];
            const p2 = getAnchorPoint(target, tDir);

            let rawPath = [];
            let finalNode = null;

            if (useAStar) {
                const gx1 = Math.floor((p1.x - gMinX) / cs);
                const gy1 = Math.floor((p1.y - gMinY) / cs);
                const gx2 = Math.floor((p2.x - gMinX) / cs);
                const gy2 = Math.floor((p2.y - gMinY) / cs);

                const sox = gx1 + (d === 'e' ? 1 : d === 'w' ? -1 : 0);
                const soy = gy1 + (d === 's' ? 1 : d === 'n' ? -1 : 0);
                const eox = gx2 + (tDir === 'e' ? 1 : tDir === 'w' ? -1 : 0);
                const eoy = gy2 + (tDir === 's' ? 1 : tDir === 'n' ? -1 : 0);

                const clears = [[gx1, gy1], [gx2, gy2], [sox, soy], [eox, eoy]];
                const restored = [];
                clears.forEach(([x, y]) => {
                    if (x >= 0 && x < cols && y >= 0 && y < rows && globalGrid[getIdx(x, y)] === 1) {
                        globalGrid[getIdx(x, y)] = 0;
                        restored.push([x, y]);
                    }
                });

                const openSet = [{ x: sox, y: soy, dir: d, g: 0, f: Math.abs(eox - sox) + Math.abs(eoy - soy), parent: null }];
                const closedSet = new Set();
                const openMap = new Map();
                openMap.set(`${sox},${soy},${d}`, openSet[0]);

                let iters = 0;
                while (openSet.length > 0 && iters < 3000) {
                    iters++;
                    const curr = openSet.shift();
                    openMap.delete(`${curr.x},${curr.y},${curr.dir}`);
                    closedSet.add(`${curr.x},${curr.y},${curr.dir}`);

                    if (curr.x === eox && curr.y === eoy) { finalNode = curr; break; }

                    const neighbors = [
                        { x: curr.x, y: curr.y - 1, dir: 'n' },
                        { x: curr.x, y: curr.y + 1, dir: 's' },
                        { x: curr.x + 1, y: curr.y, dir: 'e' },
                        { x: curr.x - 1, y: curr.y, dir: 'w' }
                    ];

                    for (const nbr of neighbors) {
                        if (nbr.x < 0 || nbr.x >= cols || nbr.y < 0 || nbr.y >= rows) continue;
                        if (globalGrid[getIdx(nbr.x, nbr.y)] === 1) continue;
                        if ((curr.dir === 'n' && nbr.dir === 's') || (curr.dir === 's' && nbr.dir === 'n') ||
                            (curr.dir === 'e' && nbr.dir === 'w') || (curr.dir === 'w' && nbr.dir === 'e')) continue;

                        const turnCost = curr.dir !== nbr.dir ? 10 : 0;
                        const edgeKey = `${Math.min(curr.x, nbr.x)},${Math.min(curr.y, nbr.y)}-${Math.max(curr.x, nbr.x)},${Math.max(curr.y, nbr.y)}`;
                        const overlapCost = (occupiedEdges[edgeKey] || 0) * 1000;
                        const tg = curr.g + 10 + turnCost + overlapCost;
                        const stateKey = `${nbr.x},${nbr.y},${nbr.dir}`;
                        if (closedSet.has(stateKey)) continue;

                        const existing = openMap.get(stateKey);
                        if (!existing || tg < existing.g) {
                            const h = (Math.abs(eox - nbr.x) + Math.abs(eoy - nbr.y)) * 10;
                            if (!existing) {
                                const neighborNode = { x: nbr.x, y: nbr.y, dir: nbr.dir, g: tg, f: tg + h, parent: curr };
                                insertSorted(openSet, neighborNode);
                                openMap.set(stateKey, neighborNode);
                            } else {
                                const exIdx = openSet.indexOf(existing);
                                if (exIdx > -1) openSet.splice(exIdx, 1);
                                existing.g = tg;
                                existing.f = tg + h;
                                existing.parent = curr;
                                insertSorted(openSet, existing);
                            }
                        }
                    }
                }
                restored.forEach(([x, y]) => { globalGrid[getIdx(x, y)] = 1; });
            }

            if (finalNode) {
                let p = finalNode;
                const aStarPts = [];
                while (p) {
                    aStarPts.push({ x: p.x * cs + gMinX + cs / 2, y: p.y * cs + gMinY + cs / 2 });
                    if (p.parent) {
                        const edgeKey = `${Math.min(p.x, p.parent.x)},${Math.min(p.y, p.parent.y)}-${Math.max(p.x, p.parent.x)},${Math.max(p.y, p.parent.y)}`;
                        occupiedEdges[edgeKey] = (occupiedEdges[edgeKey] || 0) + 1;
                    }
                    p = p.parent;
                }
                aStarPts.reverse();
                rawPath = [p1, ...aStarPts, p2];
            } else {
                const esc1 = { x: p1.x + (d === 'e' ? cs : d === 'w' ? -cs : 0), y: p1.y + (d === 's' ? cs : d === 'n' ? -cs : 0) };
                const esc2 = { x: p2.x + (tDir === 'e' ? cs : tDir === 'w' ? -cs : 0), y: p2.y + (tDir === 's' ? cs : tDir === 'n' ? -cs : 0) };
                const midX = (esc1.x + esc2.x) / 2;
                rawPath = [p1, esc1, { x: midX, y: esc1.y }, { x: midX, y: esc2.y }, esc2, p2];
            }

            const simplePath = [rawPath[0]];
            for (let i = 1; i < rawPath.length - 1; i++) {
                const prev = simplePath[simplePath.length - 1];
                const curr = rawPath[i];
                const next = rawPath[i + 1];
                const isCollinearX = Math.abs(prev.x - curr.x) < 1 && Math.abs(curr.x - next.x) < 1;
                const isCollinearY = Math.abs(prev.y - curr.y) < 1 && Math.abs(curr.y - next.y) < 1;
                if (!(isCollinearX || isCollinearY)) simplePath.push(curr);
            }
            if (rawPath.length > 1) simplePath.push(rawPath[rawPath.length - 1]);

            const segments = [];
            for (let i = 0; i < simplePath.length - 1; i++) {
                segments.push([simplePath[i].x, simplePath[i].y, simplePath[i + 1].x, simplePath[i + 1].y]);
            }
            drawnLinks.push({ n1: n, d1: d, n2: target, segments, isWrap: false });
        });
    });

    return drawnLinks;
}

/**
 * Force-directed spring/repulsion grid layout snapped onto integer coordinates.
 */
export function calculateOptimalLayout(stateGraph, sw = 140, sh = 96, rng = Math.random) {
    if (!stateGraph || stateGraph.length === 0) return {};

    const pos = {};
    stateGraph.forEach(n => {
        if (n._imgX !== undefined && n._imgY !== undefined) {
            pos[n.id] = { x: n._imgX / sw, y: n._imgY / sh, vx: 0, vy: 0, pinned: true };
        } else {
            pos[n.id] = { x: (rng() - 0.5) * 5, y: (rng() - 0.5) * 5, vx: 0, vy: 0, pinned: false };
        }
    });

    const K_SPRING = 0.1;
    const K_REPULSION = 0.3;
    const DAMPING = 0.7;

    for (let iter = 0; iter < 500; iter++) {
        const forces = {};
        stateGraph.forEach(n => { forces[n.id] = { x: 0, y: 0 }; });

        for (let i = 0; i < stateGraph.length; i++) {
            for (let j = i + 1; j < stateGraph.length; j++) {
                const id1 = stateGraph[i].id;
                const id2 = stateGraph[j].id;
                let dx = pos[id1].x - pos[id2].x;
                let dy = pos[id1].y - pos[id2].y;
                let distSq = dx * dx + dy * dy;
                if (distSq === 0) {
                    dx = (rng() - 0.5) * 0.1 || 0.05;
                    dy = (rng() - 0.5) * 0.1 || 0.05;
                    distSq = dx * dx + dy * dy;
                }
                if (distSq < 2) {
                    const dist = Math.sqrt(distSq);
                    const f = K_REPULSION / distSq;
                    forces[id1].x += (dx / dist) * f;
                    forces[id1].y += (dy / dist) * f;
                    forces[id2].x -= (dx / dist) * f;
                    forces[id2].y -= (dy / dist) * f;
                }
            }
        }

        stateGraph.forEach(n => {
            [['n', 0, -1], ['s', 0, 1], ['e', 1, 0], ['w', -1, 0]].forEach(([dir, idx, idy]) => {
                const tId = n[dir];
                if (tId !== null && tId !== undefined && pos[tId]) {
                    const dx = pos[tId].x - (pos[n.id].x + idx);
                    const dy = pos[tId].y - (pos[n.id].y + idy);
                    forces[tId].x -= dx * K_SPRING;
                    forces[tId].y -= dy * K_SPRING;
                    forces[n.id].x += dx * K_SPRING;
                    forces[n.id].y += dy * K_SPRING;
                }
            });
        });

        stateGraph.forEach(n => {
            const p = pos[n.id];
            if (!p.pinned) {
                p.vx = (p.vx + forces[n.id].x) * DAMPING;
                p.vy = (p.vy + forces[n.id].y) * DAMPING;
                p.x += p.vx;
                p.y += p.vy;
            }
        });
    }

    const placed = {};
    const occupied = new Set();
    const sortedNodes = stateGraph.slice().sort((a, b) => {
        if (pos[a.id].pinned && !pos[b.id].pinned) return -1;
        if (!pos[a.id].pinned && pos[b.id].pinned) return 1;
        const distA = Math.abs(pos[a.id].x - Math.round(pos[a.id].x)) + Math.abs(pos[a.id].y - Math.round(pos[a.id].y));
        const distB = Math.abs(pos[b.id].x - Math.round(pos[b.id].x)) + Math.abs(pos[b.id].y - Math.round(pos[b.id].y));
        return distA - distB;
    });

    sortedNodes.forEach(n => {
        let bestX = Math.round(pos[n.id].x);
        let bestY = Math.round(pos[n.id].y);
        let radius = 0;
        let found = false;
        while (!found) {
            for (let dx = -radius; dx <= radius && !found; dx++) {
                for (let dy = -radius; dy <= radius && !found; dy++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) === radius) {
                        const key = `${bestX + dx},${bestY + dy}`;
                        if (!occupied.has(key)) {
                            bestX += dx;
                            bestY += dy;
                            occupied.add(key);
                            placed[n.id] = { x: bestX, y: bestY };
                            found = true;
                        }
                    }
                }
            }
            radius++;
        }
    });

    return placed;
}

export function serializeProject(templates, stateGraph) {
    return JSON.stringify({ templates, stateGraph }, null, 2);
}

export function parseProject(jsonStr) {
    const project = JSON.parse(jsonStr);
    if (!project || !Array.isArray(project.templates) || !Array.isArray(project.stateGraph)) {
        throw new Error('Invalid project format: expected { templates: [], stateGraph: [] }');
    }
    return project;
}

/**
 * Generates game-ready hex-packed LEVEL_TEMPLATES and CSV MAP_STATE JS code.
 * Compatible directly with copts-engine.js decodeTemplates() and decodeMapState().
 */
export function exportGameConfigJs(templates, stateGraph) {
    const exportTemplates = JSON.parse(JSON.stringify(templates));
    exportTemplates.forEach(t => {
        const isVault = Boolean(t.vault || (t.metadata && t.metadata.vault));
        const isCastle = Boolean(t.castle || (t.metadata && t.metadata.castle));
        delete t.vault;
        delete t.castle;
        t.metadata = { ...t.metadata };
        if (isVault) {
            t.metadata.vault = true;
        } else if ('vault' in t.metadata) {
            delete t.metadata.vault;
        }
        if (isCastle) {
            t.metadata.castle = true;
        } else if ('castle' in t.metadata) {
            delete t.metadata.castle;
        }
        t.data = encodeTemplateDataToHex(t.data, t.metadata.cols);
    });

    const exportState = encodeMapStateToCsv(stateGraph, true);

    let configStr = '// --- COPY THESE ARRAYS INTO YOUR SOURCE CODE ---\n\n';
    configStr += "// Template 'data' arrays are compacted into Base16 (Hex) strings.\n";
    configStr += `const LEVEL_TEMPLATES = ${JSON.stringify(exportTemplates, null, 2)};\n\n`;
    configStr += '// MAP_STATE format: "id,templateId,color,n,e,s,w,edX,edY" (Blank = null)\n';
    configStr += `const MAP_STATE = ${JSON.stringify(exportState, null, 2)};\n`;

    return { configStr, exportTemplates, exportState };
}
