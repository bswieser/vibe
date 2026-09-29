// lines.js

import * as AppState from './state.js';
import * as DOM from './dom.js';
import {generateId} from './utils.js';
import {updateTextLabelPosition} from './shapes.js'; // Used for positioning line text labels

// --- Line Specific Functions (Handles, Style, Connections) ---

// Adds or updates line data in the AppState and creates/updates its visual handles.
export function addLineData(lineElement, textContent = "", startConnectionInfo = null, endConnectionInfo = null) {
    const lineId = lineElement.id;
    let lineData = AppState.lines.find(l => l.id === lineId);

    // Find or create the text label element for this line
    let textElement = DOM.svgCanvas.querySelector(`text.svg-text-label[data-line-id="${lineId}"]`);
    if (!textElement && textContent) { // If text content exists but no element, create it
        const x1 = parseFloat(lineElement.getAttribute('x1') || 0);
        const y1 = parseFloat(lineElement.getAttribute('y1') || 0);
        const x2 = parseFloat(lineElement.getAttribute('x2') || 0);
        const y2 = parseFloat(lineElement.getAttribute('y2') || 0);
        // Use the updateTextLabelPosition from shapes.js, which can also create the label
        textElement = updateTextLabelPosition({
            element: lineElement,
            textContent: textContent,
            id: lineId,
            textEl: null, // Signal to create
            type: 'line' // Specify type for correct positioning logic in updateTextLabelPosition
        }, true); // true to create if not exists
    }


    if (lineData) { // Update existing line data
        lineData.element = lineElement;
        lineData.textEl = textElement;
        lineData.textContent = textContent;
        if (startConnectionInfo) {
            lineData.startShapeId = startConnectionInfo.elementId;
            lineData.startAnchor = startConnectionInfo.anchorType;
        }
        if (endConnectionInfo) {
            lineData.endShapeId = endConnectionInfo.elementId;
            lineData.endAnchor = endConnectionInfo.anchorType;
        }
    } else { // Create new line data
        lineData = {
            id: lineId,
            element: lineElement,
            textEl: textElement,
            centerHandleElement: null, // Will be created by recreateLineHandles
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
    if(textElement) updateTextLabelPosition(lineData); // Position the text label correctly
    return lineData;
}


// Updates the positions of all handles (end and center) for a given line.
export function updateAllLineHandles(lineData) {
    if (!lineData?.element) return;
    updateLineEndHandles(lineData);
    updateLineCenterHandlePosition(lineData);
}

// Creates or updates the end handles (start and end points) for a line.
export function addLineEndHandles(lineData) {
    const lineElement = lineData.element;
    if (!lineElement) return;
    const handleParent = lineElement.parentNode || DOM.svgCanvas; // Handles are siblings or in parent group

    // Remove existing end handles for this line first from the correct parent
    handleParent.querySelectorAll(`.line-handle[data-parent-id="${lineData.id}"]`).forEach(h => {
        if (h.parentNode === handleParent) h.remove(); // Ensure we only remove direct children
    });


    ['start', 'end'].forEach(type => {
        const handle = document.createElementNS(AppState.SVG_NAMESPACE, 'circle');
        handle.classList.add('line-handle');
        handle.dataset.handleType = type; // 'start' or 'end'
        handle.dataset.parentId = lineData.id;
        handle.setAttribute('r', String(AppState.lineHandleRadius || 5));
        handle.style.visibility = 'hidden'; // Initially hidden, shown on selection
        handleParent.appendChild(handle); // Append to the line's current parent
    });
}

// Updates the positions of the line's end handles based on its current x1,y1,x2,y2 attributes.
export function updateLineEndHandles(lineData) {
    const lineElement = lineData.element;
    if (!lineElement) return;

    // Handles are expected to be children of the line's parent (e.g., the group if line is grouped, or svgCanvas)
    const handleParent = lineElement.parentNode || DOM.svgCanvas;
    const handles = Array.from(handleParent.querySelectorAll(`.line-handle[data-parent-id="${lineData.id}"]`));


    let p1x, p1y, p2x, p2y; // Coordinates for handles

    // Get coordinates based on line or path type
    // These coordinates are local to the lineElement's coordinate system.
    // If the line is in a group, these are local to the group.
    // If the line is a direct child of svgCanvas, these are global.
    if (lineElement.tagName.toLowerCase() === 'line') {
        p1x = parseFloat(lineElement.getAttribute('x1'));
        p1y = parseFloat(lineElement.getAttribute('y1'));
        p2x = parseFloat(lineElement.getAttribute('x2'));
        p2y = parseFloat(lineElement.getAttribute('y2'));
    } else if (lineElement.tagName.toLowerCase() === 'path') {
        try { // For paths, use BBox as an approximation for "endpoints"
            const bbox = lineElement.getBBox(); // BBox is local to the path element
            p1x = bbox.x; p1y = bbox.y + bbox.height / 2; // Mid-left
            p2x = bbox.x + bbox.width; p2y = bbox.y + bbox.height / 2; // Mid-right
        } catch (e) {
            console.warn("Could not get BBox for path element (end handles):", lineElement.id, e);
            p1x = 0; p1y = 0; p2x = 0; p2y = 0; // Fallback
        }
    } else {
        console.warn("Unsupported element type for line end handles:", lineElement.tagName);
        p1x = 0; p1y = 0; p2x = 0; p2y = 0; // Default
    }

    // Ensure values are not NaN before setting attributes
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
    const lineElement = lineData.element;
    if (!lineElement) return;
    const handleParent = lineElement.parentNode || DOM.svgCanvas;

    // Remove old if exists from the correct parent
    if (lineData.centerHandleElement?.parentNode === handleParent) {
        lineData.centerHandleElement.remove();
    } else if (lineData.centerHandleElement) { // If parent changed, just remove from old parent
        lineData.centerHandleElement.remove();
    }


    const centerHandle = document.createElementNS(AppState.SVG_NAMESPACE, 'circle');
    centerHandle.classList.add('line-center-handle');
    centerHandle.dataset.parentId = lineData.id;
    centerHandle.setAttribute('r', String(AppState.lineCenterHandleRadius || 4));
    centerHandle.style.visibility = 'hidden'; // Initially hidden
    handleParent.appendChild(centerHandle); // Append to the line's current parent
    lineData.centerHandleElement = centerHandle; // Store reference in lineData
}

// Updates the position of the line's center handle.
export function updateLineCenterHandlePosition(lineData) {
    if (!lineData?.element || !lineData.centerHandleElement) return;
    const lineElement = lineData.element;
    let midX, midY;

    // Coordinates are local to the lineElement's coordinate system
    if (lineElement.tagName.toLowerCase() === 'line') {
        const x1 = parseFloat(lineElement.getAttribute('x1'));
        const y1 = parseFloat(lineElement.getAttribute('y1'));
        const x2 = parseFloat(lineElement.getAttribute('x2'));
        const y2 = parseFloat(lineElement.getAttribute('y2'));
        midX = (x1 + x2) / 2;
        midY = (y1 + y2) / 2;
    } else if (lineElement.tagName.toLowerCase() === 'path') {
        try { // For paths, use BBox center (local to path)
            const bbox = lineElement.getBBox();
            midX = bbox.x + bbox.width / 2;
            midY = bbox.y + bbox.height / 2;
        } catch (e) {
            console.warn("Could not get BBox for path element (center handle):", lineElement.id, e);
            midX = 0; midY = 0; // Fallback
        }
    } else {
        console.warn("Unsupported element type for line center handle:", lineElement.tagName);
        midX = 0; midY = 0; // Default
    }

    const finalMidX = isNaN(midX) ? 0 : midX;
    const finalMidY = isNaN(midY) ? 0 : midY;

    lineData.centerHandleElement.setAttribute('cx', String(finalMidX));
    lineData.centerHandleElement.setAttribute('cy', String(finalMidY));
}

// Recreates all handles for a line (end and center). Useful after line creation or major changes.
export function recreateLineHandles(lineData) {
    addLineEndHandles(lineData); // Will append to line's parent
    addLineCenterHandle(lineData); // Will append to line's parent
    updateAllLineHandles(lineData); // Position them correctly based on line's local coords
}

// Creates a new SVG line element.
export function createLineElement(x1, y1, x2, y2) {
    const id = generateId('line');
    const el = document.createElementNS(AppState.SVG_NAMESPACE, 'line');
    el.id = id;
    el.setAttribute('x1', String(isNaN(x1) ? 0 : x1));
    el.setAttribute('y1', String(isNaN(y1) ? 0 : y1));
    el.setAttribute('x2', String(isNaN(x2) ? 0 : x2));
    el.setAttribute('y2', String(isNaN(y2) ? 0 : y2));
    el.setAttribute('stroke', AppState.nextLineColor);
    el.setAttribute('stroke-width', '2'); // Default stroke width
    applyLineStyle(el, AppState.nextLineStyle); // Apply default line style
    applyArrowStyle(el, AppState.nextArrowStyle); // Apply default arrow style
    el.classList.add('line', 'connectable'); // Add classes for styling and interaction

    // Insert before the first non-defs element or at the start if no defs
    const defs = DOM.svgCanvas.querySelector('defs');
    const insertBeforeTarget = (defs && defs.nextSibling) ? defs.nextSibling : DOM.svgCanvas.firstChild;
    DOM.svgCanvas.insertBefore(el, insertBeforeTarget);
    return el;
}

// Applies a style (solid, dashed, dotted) to a line element.
export function applyLineStyle(lineElement, style) {
    if (style === 'dashed') lineElement.setAttribute('stroke-dasharray', '5,5');
    else if (style === 'dotted') lineElement.setAttribute('stroke-dasharray', '2,2');
    else lineElement.removeAttribute('stroke-dasharray'); // Solid
}

// Applies an arrow style (none, end) to a line element.
export function applyArrowStyle(lineElement, style) {
    const markerId = "arrowEnd"; // ID of the marker defined in HTML's <defs>
    if (style === 'end') {
        lineElement.setAttribute('marker-end', `url(#${markerId})`);
        // Update marker color to match line stroke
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
    // Only proceed if it's a connectable shape (not textShape or group) and has a visual element
    if (!shapeData || shapeData.type === 'textShape' || shapeData.type === 'group' || !shapeData.shapeEl) return;

    shapeData.connections.forEach(conn => {
        const lineData = AppState.lines.find(l => l.id === conn.lineId);
        if (!lineData || !lineData.element) return;
        const lineElement = lineData.element;

        // Get the shape's group transform matrix
        const groupTransform = shapeData.element.transform.baseVal.consolidate();
        const groupMatrix = groupTransform ? groupTransform.matrix : DOM.svgCanvas.createSVGMatrix();

        // Get current line coordinates (fallback if NaN)
        let currentX1 = parseFloat(lineElement.getAttribute('x1')); currentX1 = isNaN(currentX1) ? 0 : currentX1;
        let currentY1 = parseFloat(lineElement.getAttribute('y1')); currentY1 = isNaN(currentY1) ? 0 : currentY1;
        let currentX2 = parseFloat(lineElement.getAttribute('x2')); currentX2 = isNaN(currentX2) ? 0 : currentX2;
        let currentY2 = parseFloat(lineElement.getAttribute('y2')); currentY2 = isNaN(currentY2) ? 0 : currentY2;

        // Get coordinates of the anchor point on the shape (in shape's local space)
        const anchorCoordsLocal = getAnchorCoords(shapeData.shapeEl, (conn.end === 'start' ? lineData.startAnchor : lineData.endAnchor));

        // Transform local anchor coordinates to global SVG space
        let svgPoint = DOM.svgCanvas.createSVGPoint();
        svgPoint.x = anchorCoordsLocal.x;
        svgPoint.y = anchorCoordsLocal.y;
        let globalAnchorCoords = svgPoint.matrixTransform(groupMatrix);
        globalAnchorCoords.x = isNaN(globalAnchorCoords.x) ? 0 : globalAnchorCoords.x;
        globalAnchorCoords.y = isNaN(globalAnchorCoords.y) ? 0 : globalAnchorCoords.y;


        // Update the appropriate end of the line
        if (conn.end === 'start' && lineData.startAnchor) {
            lineElement.setAttribute('x1', String(globalAnchorCoords.x));
            lineElement.setAttribute('y1', String(globalAnchorCoords.y));
        } else if (conn.end === 'end' && lineData.endAnchor) {
            lineElement.setAttribute('x2', String(globalAnchorCoords.x));
            lineElement.setAttribute('y2', String(globalAnchorCoords.y));
        }
        updateAllLineHandles(lineData); // Update visual handles
        updateTextLabelPosition(lineData); // Update text label position
    });
}

// Calculates the coordinates of a specified anchor point type on a shape's visual element.
// Coordinates are relative to the shape's visual element's own coordinate system (local).
export function getAnchorCoords(shapeVisualElement, anchorType) {
    if (!shapeVisualElement || typeof shapeVisualElement.getBBox !== 'function') return {x: 0, y: 0};
    let bbox;
    try {
        bbox = shapeVisualElement.getBBox(); // BBox in the shape's own local coordinate system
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
    // If anchorType is 'edge' or unknown, use center calculated above.

    return {x: isNaN(x) ? 0 : x, y: isNaN(y) ? 0 : y};
}

// Calculates the closest point on a shape's boundary to a given global point (gX, gY).
// Returns global coordinates and the type of anchor ('top', 'bottom', 'left', 'right', 'edge').
export function getClosestPointOnShape(shapeGroupElement, globalX, globalY) {
    const shapeData = AppState.shapes.find(s => s.element === shapeGroupElement);
    // Ensure it's a connectable shape with a visual element
    if (!shapeData || shapeData.type === 'textShape' || shapeData.type === 'group' || !shapeData.shapeEl || typeof shapeData.shapeEl.getBBox !== 'function') {
        return {x: isNaN(globalX) ? 0 : globalX, y: isNaN(globalY) ? 0 : globalY, anchorType: null};
    }
    const visualShapeEl = shapeData.shapeEl; // The <rect>, <circle>, <ellipse>
    const groupTransform = shapeData.element.transform.baseVal.consolidate(); // Transform of the parent <g>
    const groupMatrix = groupTransform ? groupTransform.matrix : DOM.svgCanvas.createSVGMatrix();
    const inverseGroupMatrix = groupMatrix.inverse();

    // Transform global mouse point to the local coordinate system of the shape's <g>
    let pointInGroupSpace = DOM.svgCanvas.createSVGPoint();
    pointInGroupSpace.x = globalX;
    pointInGroupSpace.y = globalY;
    pointInGroupSpace = pointInGroupSpace.matrixTransform(inverseGroupMatrix);

    let closestXLocal, closestYLocal; // Closest point in local coords of the visual shape inside <g>
    let anchorType = 'edge'; // Default anchor type

    try {
        const bbox = visualShapeEl.getBBox(); // BBox of the visual shape in its own coord system (relative to <g>)
        const tagName = visualShapeEl.tagName.toLowerCase();

        if (tagName === 'circle' || tagName === 'ellipse') {
            const shapeCenterX = parseFloat(visualShapeEl.getAttribute('cx') || 0); // Center relative to <g>
            const shapeCenterY = parseFloat(visualShapeEl.getAttribute('cy') || 0);
            const radiusX = parseFloat(visualShapeEl.getAttribute(tagName === 'circle' ? 'r' : 'rx') || 0);
            const radiusY = parseFloat(visualShapeEl.getAttribute(tagName === 'circle' ? 'r' : 'ry') || 0);

            // Angle from shape center to the point in group space
            const angle = Math.atan2(pointInGroupSpace.y - shapeCenterY, pointInGroupSpace.x - shapeCenterX);
            closestXLocal = shapeCenterX + radiusX * Math.cos(angle);
            closestYLocal = shapeCenterY + radiusY * Math.sin(angle);

            // Determine anchor type based on angle
            const PI_4 = Math.PI / 4;
            if (angle > -PI_4 && angle <= PI_4) anchorType = 'right';
            else if (angle > PI_4 && angle <= 3 * PI_4) anchorType = 'bottom';
            else if (angle > 3 * PI_4 || angle <= -3 * PI_4) anchorType = 'left';
            else anchorType = 'top';

        } else { // Rectangle
            // Clamp point to be within or on the boundary of the rectangle's bbox
            closestXLocal = Math.max(bbox.x, Math.min(pointInGroupSpace.x, bbox.x + bbox.width));
            closestYLocal = Math.max(bbox.y, Math.min(pointInGroupSpace.y, bbox.y + bbox.height));

            // Determine which edge is closest for anchorType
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
        closestXLocal = pointInGroupSpace.x; // Fallback to original point in local coords
        closestYLocal = pointInGroupSpace.y;
    }

    // Transform local closest point back to global SVG coordinates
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