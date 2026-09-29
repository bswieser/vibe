// lines.js

import * as AppState from './state.js';
import * as DOM from './dom.js';
import {generateId} from './utils.js';
import {updateTextLabelPosition, getPointsFromPath} from './shapes.js';

// --- Line Specific Functions (Handles, Style, Connections) ---

/**
 * Updates the 'd' attribute of a curved line (path) for both visual and hitbox elements.
 * @param {object} lineData - The line's data object from AppState.
 * @param {{x,y}} start - The new start point.
 * @param {{x,y}} end - The new end point.
 * @param {{x,y}} control - The new control point.
 */
export function updateCurvePath(lineData, start, end, control) {
    if (!lineData || lineData.type !== 'curved' || !lineData.visualEl || !lineData.hitboxEl) return;
    const d = `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`;
    lineData.visualEl.setAttribute('d', d);
    lineData.hitboxEl.setAttribute('d', d);
    lineData.controlPoint = control; // Ensure the data object is also updated
}

// Adds or updates line data in the AppState and creates/updates its visual handles.
export function addLineData(lineGroupElement, textContent = "", startConnectionInfo = null, endConnectionInfo = null) {
    const lineId = lineGroupElement.id;
    let lineData = AppState.lines.find(l => l.id === lineId);

    const visualEl = lineGroupElement.querySelector('.line-visual');
    const hitboxEl = lineGroupElement.querySelector('.line-hitbox');
    if (!visualEl || !hitboxEl) {
        console.error("Incomplete line group structure for element:", lineId);
        return null;
    }
    const isCurved = visualEl.tagName.toLowerCase() === 'path';
    const lineType = isCurved ? 'curved' : 'straight';

    // Find or create the text label element for this line
    let textElement = lineGroupElement.querySelector(`text.svg-text-label[data-line-id="${lineId}"]`) || DOM.svgCanvas.querySelector(`text.svg-text-label[data-line-id="${lineId}"]`);
    if (!textElement && textContent) {
        textElement = updateTextLabelPosition({
            element: lineGroupElement,
            visualEl: visualEl, // Pass visual element for positioning calculation
            textContent: textContent,
            id: lineId,
            textEl: null, // Signal to create
            type: lineType,
        }, true);
    }

    if (lineData) { // Update existing line data
        lineData.element = lineGroupElement;
        lineData.visualEl = visualEl;
        lineData.hitboxEl = hitboxEl;
        lineData.type = lineType;
        lineData.textEl = textElement;
        lineData.textContent = textContent;
        if (isCurved && !lineData.controlPoint) {
            const pts = getPointsFromPath(visualEl);
            lineData.controlPoint = pts.control;
        }
        if (startConnectionInfo) {
            lineData.startShapeId = startConnectionInfo.elementId;
            lineData.startAnchor = startConnectionInfo.anchorType;
        }
        if (endConnectionInfo) {
            lineData.endShapeId = endConnectionInfo.elementId;
            lineData.endAnchor = endConnectionInfo.anchorType;
        }
    } else { // Create new line data
        let controlPoint = null;
        if (isCurved) {
            const pts = getPointsFromPath(visualEl);
            controlPoint = pts.control;
        }
        lineData = {
            id: lineId,
            type: lineType,
            element: lineGroupElement, // The <g> element
            visualEl: visualEl,
            hitboxEl: hitboxEl,
            textEl: textElement,
            centerHandleElement: null, // Will be created by recreateLineHandles
            controlPoint: controlPoint,
            startShapeId: startConnectionInfo?.elementId,
            endShapeId: endConnectionInfo?.elementId,
            startAnchor: startConnectionInfo?.anchorType,
            endAnchor: endConnectionInfo?.anchorType,
            textContent: textContent
        };
        AppState.lines.push(lineData);
    }

    recreateLineHandles(lineData); // Create/update end and center handles

    // Update connections on shapes if provided
    if (startConnectionInfo?.elementId) {
        const startShape = AppState.shapes.find(sh => sh.id === startConnectionInfo.elementId);
        if (startShape && !startShape.connections.find(c => c.lineId === lineId && c.end === 'start')) {
            startShape.connections.push({lineId: lineId, end: 'start'});
        }
    }
    if (endConnectionInfo?.elementId) {
        const endShape = AppState.shapes.find(sh => sh.id === endConnectionInfo.elementId);
        if (endShape && !endShape.connections.find(c => c.lineId === lineId && c.end === 'end')) {
            endShape.connections.push({lineId: lineId, end: 'end'});
        }
    }
    if(textElement) updateTextLabelPosition(lineData);
    return lineData;
}


// Updates the positions of all handles (end and center) for a given line.
export function updateAllLineHandles(lineData) {
    if (!lineData?.visualEl) return;
    updateLineEndHandles(lineData);
    updateLineCenterHandlePosition(lineData);
    if(lineData.type === 'curved') {
        updateLineControlHandlePosition(lineData);
    }
}

// Creates or updates the end handles (start and end points) for a line.
export function addLineEndHandles(lineData) {
    const handleParent = lineData.element; // Handles are now children of the group
    if (!handleParent) return;

    handleParent.querySelectorAll(`.line-handle[data-handle-type="start"], .line-handle[data-handle-type="end"]`).forEach(h => h.remove());

    ['start', 'end'].forEach(type => {
        const handle = document.createElementNS(AppState.SVG_NAMESPACE, 'circle');
        handle.classList.add('line-handle');
        handle.dataset.handleType = type;
        handle.dataset.parentId = lineData.id;
        handle.setAttribute('r', String(AppState.lineHandleRadius || 5));
        handle.style.visibility = 'hidden';
        handleParent.appendChild(handle);
    });
}

// Updates the positions of the line's end handles based on its current attributes.
export function updateLineEndHandles(lineData) {
    const lineVisualElement = lineData.visualEl;
    if (!lineVisualElement) return;

    const handles = Array.from(lineData.element.querySelectorAll(`.line-handle[data-parent-id="${lineData.id}"]`));
    let p1x, p1y, p2x, p2y;

    if (lineData.type === 'curved') {
        const pts = getPointsFromPath(lineVisualElement);
        p1x = pts.start.x; p1y = pts.start.y;
        p2x = pts.end.x; p2y = pts.end.y;
    } else { // straight
        p1x = parseFloat(lineVisualElement.getAttribute('x1'));
        p1y = parseFloat(lineVisualElement.getAttribute('y1'));
        p2x = parseFloat(lineVisualElement.getAttribute('x2'));
        p2y = parseFloat(lineVisualElement.getAttribute('y2'));
    }

    const finalP1x = isNaN(p1x) ? 0 : p1x;
    const finalP1y = isNaN(p1y) ? 0 : p1y;
    const finalP2x = isNaN(p2x) ? 0 : p2x;
    const finalP2y = isNaN(p2y) ? 0 : p2y;

    handles.forEach(h => {
        if (h.dataset.handleType === 'start') {
            h.setAttribute('cx', String(finalP1x));
            h.setAttribute('cy', String(finalP1y));
        } else if (h.dataset.handleType === 'end') {
            h.setAttribute('cx', String(finalP2x));
            h.setAttribute('cy', String(finalP2y));
        }
    });
}


// Creates or updates the center handle for a line (used for moving the whole line).
export function addLineCenterHandle(lineData) {
    const handleParent = lineData.element;
    if (!handleParent) return;

    if (lineData.centerHandleElement?.parentNode) {
        lineData.centerHandleElement.remove();
    }

    const centerHandle = document.createElementNS(AppState.SVG_NAMESPACE, 'circle');
    centerHandle.classList.add('line-center-handle');
    centerHandle.dataset.parentId = lineData.id;
    centerHandle.setAttribute('r', String(AppState.lineCenterHandleRadius || 4));
    centerHandle.style.visibility = 'hidden';
    handleParent.appendChild(centerHandle);
    lineData.centerHandleElement = centerHandle;
}

// Updates the position of the line's center handle.
export function updateLineCenterHandlePosition(lineData) {
    if (!lineData?.visualEl || !lineData.centerHandleElement) return;
    const lineVisualElement = lineData.visualEl;
    let midX, midY;

    if (lineData.type === 'curved') {
        try {
            const bbox = lineVisualElement.getBBox();
            midX = bbox.x + bbox.width / 2;
            midY = bbox.y + bbox.height / 2;
        } catch (e) { midX = 0; midY = 0; }
    } else { // straight
        const x1 = parseFloat(lineVisualElement.getAttribute('x1'));
        const y1 = parseFloat(lineVisualElement.getAttribute('y1'));
        const x2 = parseFloat(lineVisualElement.getAttribute('x2'));
        const y2 = parseFloat(lineVisualElement.getAttribute('y2'));
        midX = (x1 + x2) / 2;
        midY = (y1 + y2) / 2;
    }

    const finalMidX = isNaN(midX) ? 0 : midX;
    const finalMidY = isNaN(midY) ? 0 : midY;

    lineData.centerHandleElement.setAttribute('cx', String(finalMidX));
    lineData.centerHandleElement.setAttribute('cy', String(finalMidY));
}

// New function for the control point handle
export function addLineControlHandle(lineData) {
    if(lineData.type !== 'curved') return;
    const handleParent = lineData.element;
    if(!handleParent) return;

    handleParent.querySelectorAll(`.line-handle[data-handle-type="control"]`).forEach(h => h.remove());

    const handle = document.createElementNS(AppState.SVG_NAMESPACE, 'circle');
    handle.classList.add('line-handle', 'control-handle');
    handle.dataset.handleType = 'control';
    handle.dataset.parentId = lineData.id;
    handle.setAttribute('r', String(AppState.lineHandleRadius || 5));
    handle.style.fill = '#ffc107'; // A different color for the control handle
    handle.style.visibility = 'hidden';
    handleParent.appendChild(handle);
}

export function updateLineControlHandlePosition(lineData) {
    if(lineData.type !== 'curved' || !lineData.controlPoint) return;
    const handle = lineData.element.querySelector(`.line-handle[data-handle-type="control"]`);
    if(handle) {
        handle.setAttribute('cx', String(lineData.controlPoint.x));
        handle.setAttribute('cy', String(lineData.controlPoint.y));
    }
}


// Recreates all handles for a line.
export function recreateLineHandles(lineData) {
    addLineEndHandles(lineData);
    addLineCenterHandle(lineData);
    if(lineData.type === 'curved') {
        addLineControlHandle(lineData);
    }
    updateAllLineHandles(lineData);
}

// Creates a new SVG line group element with visual and hitbox elements.
export function createLineElement(x1, y1, x2, y2) {
    const groupId = generateId('line');
    const lineType = AppState.nextLineType;

    const groupEl = document.createElementNS(AppState.SVG_NAMESPACE, 'g');
    groupEl.id = groupId;
    groupEl.classList.add('line', 'connectable');

    let visualEl, hitboxEl;
    const finalX1 = isNaN(x1) ? 0 : x1;
    const finalY1 = isNaN(y1) ? 0 : y1;
    const finalX2 = isNaN(x2) ? 0 : x2;
    const finalY2 = isNaN(y2) ? 0 : y2;

    if (lineType === 'curved') {
        visualEl = document.createElementNS(AppState.SVG_NAMESPACE, 'path');
        hitboxEl = document.createElementNS(AppState.SVG_NAMESPACE, 'path');
        const cx = (finalX1 + finalX2) / 2;
        const cy = (finalY1 + finalY2) / 2;
        const d = `M ${finalX1} ${finalY1} Q ${cx} ${cy} ${finalX2} ${finalY2}`;
        [visualEl, hitboxEl].forEach(el => el.setAttribute('d', d));
        [visualEl, hitboxEl].forEach(el => el.setAttribute('fill', 'none'));
    } else { // straight
        visualEl = document.createElementNS(AppState.SVG_NAMESPACE, 'line');
        hitboxEl = document.createElementNS(AppState.SVG_NAMESPACE, 'line');
        [visualEl, hitboxEl].forEach(el => {
            el.setAttribute('x1', String(finalX1));
            el.setAttribute('y1', String(finalY1));
            el.setAttribute('x2', String(finalX2));
            el.setAttribute('y2', String(finalY2));
        });
    }

    // Style Visual Element
    visualEl.classList.add('line-visual');
    visualEl.style.pointerEvents = 'none';
    visualEl.setAttribute('stroke', AppState.nextLineColor);
    visualEl.setAttribute('stroke-width', '2');
    applyLineStyle(visualEl, AppState.nextLineStyle);
    applyArrowStyle(visualEl, AppState.nextArrowStyle);

    // Style Hitbox Element
    hitboxEl.classList.add('line-hitbox');
    hitboxEl.setAttribute('stroke', 'transparent');
    hitboxEl.setAttribute('stroke-width', '10');
    hitboxEl.setAttribute('stroke-linecap', 'round');

    groupEl.appendChild(hitboxEl);
    groupEl.appendChild(visualEl);

    const defs = DOM.svgCanvas.querySelector('defs');
    const insertBeforeTarget = (defs && defs.nextSibling) ? defs.nextSibling : DOM.svgCanvas.firstChild;
    DOM.svgCanvas.insertBefore(groupEl, insertBeforeTarget);
    return groupEl;
}

// Applies a style (solid, dashed, dotted) to a line element.
export function applyLineStyle(lineElement, style) {
    if (!lineElement) return;
    if (style === 'dashed') lineElement.setAttribute('stroke-dasharray', '5,5');
    else if (style === 'dotted') lineElement.setAttribute('stroke-dasharray', '2,2');
    else lineElement.removeAttribute('stroke-dasharray'); // Solid
}

// Applies an arrow style (none, end) to a line element.
export function applyArrowStyle(lineElement, style) {
    if (!lineElement) return;
    const markerId = "arrowEnd"; // ID of the marker defined in HTML's <defs>
    if (style === 'end') {
        lineElement.setAttribute('marker-end', `url(#${markerId})`);
        const markerPath = DOM.svgCanvas.querySelector(`#${markerId}>path`);
        if (markerPath) markerPath.setAttribute('fill', lineElement.getAttribute('stroke') || 'currentColor');
    } else {
        lineElement.removeAttribute('marker-end');
    }
}

// Updates the endpoints of lines connected to a given shape when the shape moves or resizes.
export function updateLineConnections(shapeId) {
    if (!shapeId) return;
    const shapeData = AppState.shapes.find(s => s.id === shapeId);
    if (!shapeData || shapeData.type === 'textShape' || shapeData.type === 'group' || !shapeData.shapeEl) return;

    shapeData.connections.forEach(conn => {
        const lineData = AppState.lines.find(l => l.id === conn.lineId);
        if (!lineData || !lineData.visualEl) return;

        const groupTransform = shapeData.element.transform.baseVal.consolidate();
        const groupMatrix = groupTransform ? groupTransform.matrix : DOM.svgCanvas.createSVGMatrix();

        const anchorCoordsLocal = getAnchorCoords(shapeData.shapeEl, (conn.end === 'start' ? lineData.startAnchor : lineData.endAnchor));
        let svgPoint = DOM.svgCanvas.createSVGPoint();
        svgPoint.x = anchorCoordsLocal.x;
        svgPoint.y = anchorCoordsLocal.y;
        let globalAnchorCoords = svgPoint.matrixTransform(groupMatrix);
        globalAnchorCoords.x = isNaN(globalAnchorCoords.x) ? 0 : globalAnchorCoords.x;
        globalAnchorCoords.y = isNaN(globalAnchorCoords.y) ? 0 : globalAnchorCoords.y;

        if (lineData.type === 'curved') {
            const pts = getPointsFromPath(lineData.visualEl);
            let newStart = pts.start;
            let newEnd = pts.end;
            if (conn.end === 'start' && lineData.startAnchor) {
                newStart = globalAnchorCoords;
            } else if (conn.end === 'end' && lineData.endAnchor) {
                newEnd = globalAnchorCoords;
            }
            updateCurvePath(lineData, newStart, newEnd, pts.control);
        } else { // Straight
            if (conn.end === 'start' && lineData.startAnchor) {
                lineData.visualEl.setAttribute('x1', String(globalAnchorCoords.x));
                lineData.visualEl.setAttribute('y1', String(globalAnchorCoords.y));
                lineData.hitboxEl.setAttribute('x1', String(globalAnchorCoords.x));
                lineData.hitboxEl.setAttribute('y1', String(globalAnchorCoords.y));
            } else if (conn.end === 'end' && lineData.endAnchor) {
                lineData.visualEl.setAttribute('x2', String(globalAnchorCoords.x));
                lineData.visualEl.setAttribute('y2', String(globalAnchorCoords.y));
                lineData.hitboxEl.setAttribute('x2', String(globalAnchorCoords.x));
                lineData.hitboxEl.setAttribute('y2', String(globalAnchorCoords.y));
            }
        }

        updateAllLineHandles(lineData);
        updateTextLabelPosition(lineData);
    });
}

// Calculates the coordinates of a specified anchor point type on a shape's visual element.
export function getAnchorCoords(shapeVisualElement, anchorType) {
    if (!shapeVisualElement || typeof shapeVisualElement.getBBox !== 'function') return {x: 0, y: 0};
    let bbox;
    try {
        bbox = shapeVisualElement.getBBox();
    } catch (e) {
        console.warn("Could not get BBox for anchor calculation:", shapeVisualElement.id, e);
        return {x: 0, y: 0}; // Fallback
    }

    let x = bbox.x + bbox.width / 2; // Default to center x
    let y = bbox.y + bbox.height / 2; // Default to center y

    if (anchorType === 'top') y = bbox.y;
    else if (anchorType === 'bottom') y = bbox.y + bbox.height;
    else if (anchorType === 'left') x = bbox.x;
    else if (anchorType === 'right') x = bbox.x + bbox.width;

    return {x: isNaN(x) ? 0 : x, y: isNaN(y) ? 0 : y};
}

// Calculates the closest point on a shape's boundary to a given global point (gX, gY).
export function getClosestPointOnShape(shapeGroupElement, globalX, globalY) {
    const shapeData = AppState.shapes.find(s => s.element === shapeGroupElement);
    if (!shapeData || shapeData.type === 'textShape' || shapeData.type === 'group' || !shapeData.shapeEl || typeof shapeData.shapeEl.getBBox !== 'function') {
        return {x: isNaN(globalX) ? 0 : globalX, y: isNaN(globalY) ? 0 : globalY, anchorType: null};
    }
    const visualShapeEl = shapeData.shapeEl;
    const groupTransform = shapeData.element.transform.baseVal.consolidate();
    const groupMatrix = groupTransform ? groupTransform.matrix : DOM.svgCanvas.createSVGMatrix();
    const inverseGroupMatrix = groupMatrix.inverse();

    let pointInGroupSpace = DOM.svgCanvas.createSVGPoint();
    pointInGroupSpace.x = globalX;
    pointInGroupSpace.y = globalY;
    pointInGroupSpace = pointInGroupSpace.matrixTransform(inverseGroupMatrix);

    let closestXLocal, closestYLocal;
    let anchorType = 'edge';

    try {
        const bbox = visualShapeEl.getBBox();
        const tagName = visualShapeEl.tagName.toLowerCase();

        if (tagName === 'circle' || tagName === 'ellipse') {
            const shapeCenterX = parseFloat(visualShapeEl.getAttribute('cx') || 0);
            const shapeCenterY = parseFloat(visualShapeEl.getAttribute('cy') || 0);
            const radiusX = parseFloat(visualShapeEl.getAttribute(tagName === 'circle' ? 'r' : 'rx') || 0);
            const radiusY = parseFloat(visualShapeEl.getAttribute(tagName === 'circle' ? 'r' : 'ry') || 0);

            const angle = Math.atan2(pointInGroupSpace.y - shapeCenterY, pointInGroupSpace.x - shapeCenterX);
            closestXLocal = shapeCenterX + radiusX * Math.cos(angle);
            closestYLocal = shapeCenterY + radiusY * Math.sin(angle);

            const PI_4 = Math.PI / 4;
            if (angle > -PI_4 && angle <= PI_4) anchorType = 'right';
            else if (angle > PI_4 && angle <= 3 * PI_4) anchorType = 'bottom';
            else if (angle > 3 * PI_4 || angle <= -3 * PI_4) anchorType = 'left';
            else anchorType = 'top';

        } else { // Rectangle
            closestXLocal = Math.max(bbox.x, Math.min(pointInGroupSpace.x, bbox.x + bbox.width));
            closestYLocal = Math.max(bbox.y, Math.min(pointInGroupSpace.y, bbox.y + bbox.height));

            const distTop = Math.abs(pointInGroupSpace.y - bbox.y);
            const distBottom = Math.abs(pointInGroupSpace.y - (bbox.y + bbox.height));
            const distLeft = Math.abs(pointInGroupSpace.x - bbox.x);
            const distRight = Math.abs(pointInGroupSpace.x - (bbox.x + bbox.width));
            const minDist = Math.min(distTop, distBottom, distLeft, distRight);

            if (minDist === distTop) { closestYLocal = bbox.y; anchorType = 'top'; }
            else if (minDist === distBottom) { closestYLocal = bbox.y + bbox.height; anchorType = 'bottom'; }
            else if (minDist === distLeft) { closestXLocal = bbox.x; anchorType = 'left'; }
            else { closestXLocal = bbox.x + bbox.width; anchorType = 'right'; }
        }
    } catch (e) {
        console.warn("Error in getClosestPointOnShape:", e);
        closestXLocal = pointInGroupSpace.x;
        closestYLocal = pointInGroupSpace.y;
    }

    let globalClosestPoint = DOM.svgCanvas.createSVGPoint();
    globalClosestPoint.x = closestXLocal;
    globalClosestPoint.y = closestYLocal;
    globalClosestPoint = globalClosestPoint.matrixTransform(groupMatrix);

    return {
        x: isNaN(globalClosestPoint.x) ? 0 : globalClosestPoint.x,
        y: isNaN(globalClosestPoint.y) ? 0 : globalClosestPoint.y,
        anchorType: anchorType
    };
}
