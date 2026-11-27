// lines.js
import * as AppState from './state.js';
import * as DOM from './dom.js';
import { generateId, getElementWorldMatrix } from './utils.js';
import {
    computeAnchorCoords,
    computeClosestPointOnRect,
    computeClosestPointOnEllipse
} from './bernio-engine.js';
import { updateTextLabelPosition } from './shapes.js';

/**
 * Returns { start: {x,y}, end: {x,y}, mid: {x,y} } for either a <line> or <path class="line">
 * in the line element's parent coordinate space (accounting for any transform on a <path>).
 */
export function getLineGeometryPoints(lineElement) {
    if (!lineElement) {
        return { start: { x: 0, y: 0 }, end: { x: 0, y: 0 }, mid: { x: 0, y: 0 } };
    }
    const tag = lineElement.tagName.toLowerCase();
    if (tag === 'line') {
        const x1 = parseFloat(lineElement.getAttribute('x1') || 0);
        const y1 = parseFloat(lineElement.getAttribute('y1') || 0);
        const x2 = parseFloat(lineElement.getAttribute('x2') || 0);
        const y2 = parseFloat(lineElement.getAttribute('y2') || 0);
        const sx = Number.isNaN(x1) ? 0 : x1;
        const sy = Number.isNaN(y1) ? 0 : y1;
        const ex = Number.isNaN(x2) ? 0 : x2;
        const ey = Number.isNaN(y2) ? 0 : y2;
        return {
            start: { x: sx, y: sy },
            end: { x: ex, y: ey },
            mid: { x: (sx + ex) / 2, y: (sy + ey) / 2 }
        };
    }

    let start = { x: 0, y: 0 };
    let end = { x: 0, y: 0 };
    let mid = { x: 0, y: 0 };

    if (tag === 'path') {
        let computed = false;
        try {
            if (typeof lineElement.getTotalLength === 'function' && typeof lineElement.getPointAtLength === 'function') {
                const len = lineElement.getTotalLength();
                if (Number.isFinite(len) && len >= 0) {
                    const pStart = lineElement.getPointAtLength(0);
                    const pEnd = lineElement.getPointAtLength(len);
                    const pMid = lineElement.getPointAtLength(len / 2);
                    start = { x: pStart.x, y: pStart.y };
                    end = { x: pEnd.x, y: pEnd.y };
                    mid = { x: pMid.x, y: pMid.y };
                    computed = true;
                }
            }
        } catch {
            // Fall through to getBBox
        }
        if (!computed) {
            try {
                const bbox = lineElement.getBBox();
                start = { x: bbox.x, y: bbox.y + bbox.height / 2 };
                end = { x: bbox.x + bbox.width, y: bbox.y + bbox.height / 2 };
                mid = { x: bbox.x + bbox.width / 2, y: bbox.y + bbox.height / 2 };
            } catch {
                // Keep zeroes
            }
        }
        // Apply the path's own local transform so handles/labels follow when translated
        const ownTransform = lineElement.transform?.baseVal?.consolidate();
        if (ownTransform && DOM.svgCanvas?.createSVGPoint) {
            const m = ownTransform.matrix;
            const xform = (p) => {
                const sp = DOM.svgCanvas.createSVGPoint();
                sp.x = p.x;
                sp.y = p.y;
                const tp = sp.matrixTransform(m);
                return { x: Number.isNaN(tp.x) ? 0 : tp.x, y: Number.isNaN(tp.y) ? 0 : tp.y };
            };
            start = xform(start);
            end = xform(end);
            mid = xform(mid);
        }
    }

    return { start, end, mid };
}

export function addLineData(lineElement, textContent = '', startConnectionInfo = null, endConnectionInfo = null) {
    const lineId = lineElement.id;
    let lineData = AppState.lines.find((l) => l.id === lineId);

    let textElement = DOM.svgCanvas?.querySelector(`text.svg-text-label[data-line-id="${lineId}"]`) || null;
    if (!textElement && textContent) {
        textElement = updateTextLabelPosition(
            {
                element: lineElement,
                textContent,
                id: lineId,
                textEl: null,
                type: 'line'
            },
            true
        );
    }

    if (lineData) {
        lineData.element = lineElement;
        lineData.textEl = textElement;
        lineData.textContent = textContent;
        if (startConnectionInfo) {
            lineData.startShapeId = startConnectionInfo.elementId ?? null;
            lineData.startAnchor = startConnectionInfo.anchorType ?? null;
        }
        if (endConnectionInfo) {
            lineData.endShapeId = endConnectionInfo.elementId ?? null;
            lineData.endAnchor = endConnectionInfo.anchorType ?? null;
        }
    } else {
        lineData = {
            id: lineId,
            element: lineElement,
            textEl: textElement,
            centerHandleElement: null,
            startShapeId: startConnectionInfo?.elementId ?? null,
            endShapeId: endConnectionInfo?.elementId ?? null,
            startAnchor: startConnectionInfo?.anchorType ?? null,
            endAnchor: endConnectionInfo?.anchorType ?? null,
            textContent
        };
        AppState.lines.push(lineData);
    }

    recreateLineHandles(lineData);

    if (startConnectionInfo?.elementId) {
        const startShape = AppState.shapes.find((sh) => sh.id === startConnectionInfo.elementId);
        if (startShape && !startShape.connections.find((c) => c.lineId === lineId && c.end === 'start')) {
            startShape.connections.push({ lineId, end: 'start' });
        }
    }
    if (endConnectionInfo?.elementId) {
        const endShape = AppState.shapes.find((sh) => sh.id === endConnectionInfo.elementId);
        if (endShape && !endShape.connections.find((c) => c.lineId === lineId && c.end === 'end')) {
            endShape.connections.push({ lineId, end: 'end' });
        }
    }
    if (textElement) updateTextLabelPosition(lineData);
    return lineData;
}

export function updateAllLineHandles(lineData) {
    if (!lineData?.element) return;
    updateLineEndHandles(lineData);
    updateLineCenterHandlePosition(lineData);
}

export function addLineEndHandles(lineData) {
    const lineElement = lineData.element;
    if (!lineElement) return;
    const handleParent = lineElement.parentNode || DOM.svgCanvas;
    if (!handleParent) return;

    handleParent.querySelectorAll(`.line-handle[data-parent-id="${lineData.id}"]`).forEach((h) => {
        if (h.parentNode === handleParent) h.remove();
    });

    ['start', 'end'].forEach((type) => {
        const handle = document.createElementNS(AppState.SVG_NAMESPACE, 'circle');
        handle.classList.add('line-handle');
        handle.dataset.handleType = type;
        handle.dataset.parentId = lineData.id;
        handle.setAttribute('r', '5');
        handle.style.visibility = lineElement.classList.contains('selected') ? 'visible' : 'hidden';
        handleParent.appendChild(handle);
    });
}

export function updateLineEndHandles(lineData) {
    const lineElement = lineData.element;
    if (!lineElement) return;
    const handleParent = lineElement.parentNode || DOM.svgCanvas;
    if (!handleParent) return;
    const handles = Array.from(handleParent.querySelectorAll(`.line-handle[data-parent-id="${lineData.id}"]`));

    const { start, end } = getLineGeometryPoints(lineElement);

    handles.forEach((h) => {
        if (h.dataset.handleType === 'start') {
            h.setAttribute('cx', String(start.x));
            h.setAttribute('cy', String(start.y));
        } else if (h.dataset.handleType === 'end') {
            h.setAttribute('cx', String(end.x));
            h.setAttribute('cy', String(end.y));
        }
    });
}

export function addLineCenterHandle(lineData) {
    const lineElement = lineData.element;
    if (!lineElement) return;
    const handleParent = lineElement.parentNode || DOM.svgCanvas;
    if (!handleParent) return;

    if (lineData.centerHandleElement) {
        lineData.centerHandleElement.remove();
    }

    const centerHandle = document.createElementNS(AppState.SVG_NAMESPACE, 'circle');
    centerHandle.classList.add('line-center-handle');
    centerHandle.dataset.parentId = lineData.id;
    centerHandle.setAttribute('r', '4');
    centerHandle.style.visibility = lineElement.classList.contains('selected') ? 'visible' : 'hidden';
    handleParent.appendChild(centerHandle);
    lineData.centerHandleElement = centerHandle;
}

export function updateLineCenterHandlePosition(lineData) {
    if (!lineData?.element || !lineData.centerHandleElement) return;
    const { mid } = getLineGeometryPoints(lineData.element);
    lineData.centerHandleElement.setAttribute('cx', String(Number.isNaN(mid.x) ? 0 : mid.x));
    lineData.centerHandleElement.setAttribute('cy', String(Number.isNaN(mid.y) ? 0 : mid.y));
}

export function recreateLineHandles(lineData) {
    addLineEndHandles(lineData);
    addLineCenterHandle(lineData);
    updateAllLineHandles(lineData);
}

export function createLineElement(x1, y1, x2, y2) {
    const id = generateId('line');
    const el = document.createElementNS(AppState.SVG_NAMESPACE, 'line');
    el.id = id;
    el.setAttribute('x1', String(Number.isNaN(x1) ? 0 : x1));
    el.setAttribute('y1', String(Number.isNaN(y1) ? 0 : y1));
    el.setAttribute('x2', String(Number.isNaN(x2) ? 0 : x2));
    el.setAttribute('y2', String(Number.isNaN(y2) ? 0 : y2));
    el.setAttribute('stroke', AppState.nextLineColor);
    el.setAttribute('stroke-width', '2');
    applyLineStyle(el, AppState.nextLineStyle);
    applyArrowStyle(el, AppState.nextArrowStyle);
    el.classList.add('line', 'connectable');

    const defs = DOM.svgCanvas.querySelector('defs');
    const insertBeforeTarget = defs && defs.nextSibling ? defs.nextSibling : DOM.svgCanvas.firstChild;
    DOM.svgCanvas.insertBefore(el, insertBeforeTarget);
    return el;
}

export function applyLineStyle(lineElement, style) {
    if (style === 'dashed') lineElement.setAttribute('stroke-dasharray', '5,5');
    else if (style === 'dotted') lineElement.setAttribute('stroke-dasharray', '2,2');
    else lineElement.removeAttribute('stroke-dasharray');
}

export function applyArrowStyle(lineElement, style) {
    if (style === 'end') {
        lineElement.removeAttribute('marker-start');
        lineElement.setAttribute('marker-end', 'url(#arrowhead)');
    } else if (style === 'start') {
        lineElement.setAttribute('marker-start', 'url(#arrowhead-start)');
        lineElement.removeAttribute('marker-end');
    } else if (style === 'both') {
        lineElement.setAttribute('marker-start', 'url(#arrowhead-start)');
        lineElement.setAttribute('marker-end', 'url(#arrowhead)');
    } else {
        lineElement.removeAttribute('marker-start');
        lineElement.removeAttribute('marker-end');
    }
}

export function updateLineConnections(shapeId) {
    if (!shapeId || !DOM.svgCanvas) return;
    const shapeData = AppState.shapes.find((s) => s.id === shapeId);
    const shapeElement = shapeData?.element || document.getElementById(shapeId);
    if (!shapeElement || shapeElement.classList.contains('text-shape')) return;

    // If this is a group, recursively update connected lines for all grouped descendant shapes
    if (shapeData?.type === 'group' || shapeElement.classList.contains('group')) {
        const descendantIds = new Set(shapeData?.children || []);
        shapeElement.querySelectorAll('.shape[id]').forEach((childEl) => {
            if (childEl.id && childEl !== shapeElement) descendantIds.add(childEl.id);
        });
        descendantIds.forEach((childId) => {
            const childEl = document.getElementById(childId);
            if (!childEl) return;
            if (childEl.classList.contains('line')) {
                const childLineData = AppState.lines.find((l) => l.id === childId);
                if (childLineData) updateAllLineHandles(childLineData);
            } else if (childEl.classList.contains('shape')) {
                updateLineConnections(childId);
            }
        });
        return;
    }

    const visualEl =
        shapeData?.shapeEl ||
        shapeElement.querySelector(':scope > rect, :scope > circle, :scope > ellipse, :scope > path');
    if (!visualEl) return;

    // Match ALL lines referencing this shapeId (works even when the shape is inside a <g.group>!)
    const connectedLines = AppState.lines.filter(
        (l) => l && l.element && (l.startShapeId === shapeId || l.endShapeId === shapeId)
    );
    if (connectedLines.length === 0) return;

    const worldMatrix = getElementWorldMatrix(visualEl, DOM.svgCanvas);

    connectedLines.forEach((lineData) => {
        const lineElement = lineData.element;
        if (!lineElement || lineElement.tagName.toLowerCase() !== 'line') return;

        let targetMatrix = worldMatrix;
        if (lineElement.parentNode && lineElement.parentNode !== DOM.svgCanvas) {
            try {
                const lineParentWorld = getElementWorldMatrix(lineElement.parentNode, DOM.svgCanvas);
                if (lineParentWorld) {
                    targetMatrix = lineParentWorld.inverse().multiply(worldMatrix);
                }
            } catch {
                // Keep worldMatrix if non-invertible
            }
        }

        const projectAnchor = (anchorType) => {
            const anchorCoordsLocal = getAnchorCoords(visualEl, anchorType);
            const svgPoint = DOM.svgCanvas.createSVGPoint();
            svgPoint.x = anchorCoordsLocal.x;
            svgPoint.y = anchorCoordsLocal.y;
            const pt = svgPoint.matrixTransform(targetMatrix);
            return {
                x: Number.isNaN(pt.x) ? 0 : pt.x,
                y: Number.isNaN(pt.y) ? 0 : pt.y
            };
        };

        if (lineData.startShapeId === shapeId && lineData.startAnchor) {
            const pt = projectAnchor(lineData.startAnchor);
            lineElement.setAttribute('x1', String(pt.x));
            lineElement.setAttribute('y1', String(pt.y));
        }
        if (lineData.endShapeId === shapeId && lineData.endAnchor) {
            const pt = projectAnchor(lineData.endAnchor);
            lineElement.setAttribute('x2', String(pt.x));
            lineElement.setAttribute('y2', String(pt.y));
        }
        updateAllLineHandles(lineData);
        updateTextLabelPosition(lineData);
    });
}

export function getAnchorCoords(shapeVisualElement, anchorType) {
    if (!shapeVisualElement || typeof shapeVisualElement.getBBox !== 'function') return { x: 0, y: 0 };
    try {
        const bbox = shapeVisualElement.getBBox();
        return computeAnchorCoords(bbox, anchorType);
    } catch {
        return { x: 0, y: 0 };
    }
}

export function getClosestPointOnShape(shapeGroupElement, globalX, globalY) {
    const shapeData = AppState.shapes.find((s) => s.element === shapeGroupElement);
    if (
        !shapeData ||
        shapeData.type === 'textShape' ||
        shapeData.type === 'group' ||
        !shapeData.shapeEl ||
        typeof shapeData.shapeEl.getBBox !== 'function'
    ) {
        return {
            x: Number.isNaN(globalX) ? 0 : globalX,
            y: Number.isNaN(globalY) ? 0 : globalY,
            anchorType: null
        };
    }

    const visualShapeEl = shapeData.shapeEl;
    const groupTransform = shapeData.element.transform?.baseVal?.consolidate();
    const groupMatrix = groupTransform ? groupTransform.matrix : DOM.svgCanvas.createSVGMatrix();
    const inverseGroupMatrix = groupMatrix.inverse();

    let pointInGroupSpace = DOM.svgCanvas.createSVGPoint();
    pointInGroupSpace.x = globalX;
    pointInGroupSpace.y = globalY;
    pointInGroupSpace = pointInGroupSpace.matrixTransform(inverseGroupMatrix);

    let result = { x: pointInGroupSpace.x, y: pointInGroupSpace.y, anchorType: 'edge' };
    try {
        const bbox = visualShapeEl.getBBox();
        const tagName = visualShapeEl.tagName.toLowerCase();
        if (tagName === 'circle' || tagName === 'ellipse') {
            const cx = parseFloat(visualShapeEl.getAttribute('cx') || 0);
            const cy = parseFloat(visualShapeEl.getAttribute('cy') || 0);
            const rx = parseFloat(visualShapeEl.getAttribute(tagName === 'circle' ? 'r' : 'rx') || 0);
            const ry = parseFloat(visualShapeEl.getAttribute(tagName === 'circle' ? 'r' : 'ry') || 0);
            result = computeClosestPointOnEllipse(cx, cy, rx, ry, pointInGroupSpace);
        } else {
            result = computeClosestPointOnRect(bbox, pointInGroupSpace);
        }
    } catch {
        // Fallback to pointInGroupSpace
    }

    let globalClosestPoint = DOM.svgCanvas.createSVGPoint();
    globalClosestPoint.x = result.x;
    globalClosestPoint.y = result.y;
    globalClosestPoint = globalClosestPoint.matrixTransform(groupMatrix);

    return {
        x: Number.isNaN(globalClosestPoint.x) ? 0 : globalClosestPoint.x,
        y: Number.isNaN(globalClosestPoint.y) ? 0 : globalClosestPoint.y,
        anchorType: result.anchorType
    };
}
