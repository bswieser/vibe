// lines.js
import * as AppState from './state.js';
import * as DOM from './dom.js';
import { generateId } from './utils.js';
import {
    computeAnchorCoords,
    computeClosestPointOnRect,
    computeClosestPointOnEllipse
} from './bernio-engine.js';
import { updateTextLabelPosition } from './shapes.js';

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

    let p1x = 0, p1y = 0, p2x = 0, p2y = 0;
    const tag = lineElement.tagName.toLowerCase();
    if (tag === 'line') {
        p1x = parseFloat(lineElement.getAttribute('x1'));
        p1y = parseFloat(lineElement.getAttribute('y1'));
        p2x = parseFloat(lineElement.getAttribute('x2'));
        p2y = parseFloat(lineElement.getAttribute('y2'));
    } else if (tag === 'path') {
        try {
            const bbox = lineElement.getBBox();
            p1x = bbox.x;
            p1y = bbox.y + bbox.height / 2;
            p2x = bbox.x + bbox.width;
            p2y = bbox.y + bbox.height / 2;
        } catch {
            p1x = p1y = p2x = p2y = 0;
        }
    }

    const finalP1x = Number.isNaN(p1x) ? 0 : p1x;
    const finalP1y = Number.isNaN(p1y) ? 0 : p1y;
    const finalP2x = Number.isNaN(p2x) ? 0 : p2x;
    const finalP2y = Number.isNaN(p2y) ? 0 : p2y;

    handles.forEach((h) => {
        if (h.dataset.handleType === 'start') {
            h.setAttribute('cx', String(finalP1x));
            h.setAttribute('cy', String(finalP1y));
        } else if (h.dataset.handleType === 'end') {
            h.setAttribute('cx', String(finalP2x));
            h.setAttribute('cy', String(finalP2y));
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
    const lineElement = lineData.element;
    let midX = 0, midY = 0;
    const tag = lineElement.tagName.toLowerCase();

    if (tag === 'line') {
        const x1 = parseFloat(lineElement.getAttribute('x1'));
        const y1 = parseFloat(lineElement.getAttribute('y1'));
        const x2 = parseFloat(lineElement.getAttribute('x2'));
        const y2 = parseFloat(lineElement.getAttribute('y2'));
        midX = (x1 + x2) / 2;
        midY = (y1 + y2) / 2;
    } else if (tag === 'path') {
        try {
            const bbox = lineElement.getBBox();
            midX = bbox.x + bbox.width / 2;
            midY = bbox.y + bbox.height / 2;
        } catch {
            midX = midY = 0;
        }
    }

    lineData.centerHandleElement.setAttribute('cx', String(Number.isNaN(midX) ? 0 : midX));
    lineData.centerHandleElement.setAttribute('cy', String(Number.isNaN(midY) ? 0 : midY));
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
    const markerId = 'arrowEnd';
    if (style === 'end') {
        lineElement.setAttribute('marker-end', `url(#${markerId})`);
    } else {
        lineElement.removeAttribute('marker-end');
    }
}

export function updateLineConnections(shapeId) {
    if (!shapeId) return;
    const shapeData = AppState.shapes.find((s) => s.id === shapeId);
    if (!shapeData || shapeData.type === 'textShape' || shapeData.type === 'group' || !shapeData.shapeEl) return;

    shapeData.connections.forEach((conn) => {
        const lineData = AppState.lines.find((l) => l.id === conn.lineId);
        if (!lineData || !lineData.element) return;
        const lineElement = lineData.element;

        const groupTransform = shapeData.element.transform?.baseVal?.consolidate();
        const groupMatrix = groupTransform ? groupTransform.matrix : DOM.svgCanvas.createSVGMatrix();

        const anchorCoordsLocal = getAnchorCoords(
            shapeData.shapeEl,
            conn.end === 'start' ? lineData.startAnchor : lineData.endAnchor
        );

        const svgPoint = DOM.svgCanvas.createSVGPoint();
        svgPoint.x = anchorCoordsLocal.x;
        svgPoint.y = anchorCoordsLocal.y;
        const globalAnchorCoords = svgPoint.matrixTransform(groupMatrix);
        const gx = Number.isNaN(globalAnchorCoords.x) ? 0 : globalAnchorCoords.x;
        const gy = Number.isNaN(globalAnchorCoords.y) ? 0 : globalAnchorCoords.y;

        if (conn.end === 'start' && lineData.startAnchor) {
            lineElement.setAttribute('x1', String(gx));
            lineElement.setAttribute('y1', String(gy));
        } else if (conn.end === 'end' && lineData.endAnchor) {
            lineElement.setAttribute('x2', String(gx));
            lineElement.setAttribute('y2', String(gy));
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
